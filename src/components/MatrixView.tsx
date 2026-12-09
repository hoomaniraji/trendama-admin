import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Plus,
  Sparkles,
} from 'lucide-react';
import { PRICE_BANDS, TAXONOMY } from '../lib/taxonomy';
import type { PriceBand, ProductRecord } from '../lib/types';
import { TrendDiscoveryModal } from './TrendDiscoveryModal';

interface MatrixViewProps {
  products: ProductRecord[];
  onDrillDown: (filter: {
    categorySlug: string;
    subcategorySlug: string;
    priceRange?: PriceBand;
  }) => void;
  onCreateInCell: (prefill: {
    categorySlug: string;
    subcategorySlug: string;
    priceRange: PriceBand;
  }) => void;
  onNavigateToCandidates?: () => void;
  onRefreshCatalog?: () => void;
}

export function MatrixView({
  products,
  onDrillDown,
  onCreateInCell,
  onNavigateToCandidates,
  onRefreshCatalog,
}: MatrixViewProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'deficit' | 'empty'>('all');
  const [showDiscoveryModal, setShowDiscoveryModal] = useState(false);
  const [discoveryCategory, setDiscoveryCategory] = useState<string | undefined>();
  const [discoverySubcategory, setDiscoverySubcategory] = useState<string | undefined>();

  const TARGET_PER_CELL = 5;

  const stats = useMemo(() => {
    const cellCounts: Record<string, number> = {};
    const subTotals: Record<string, number> = {};
    const bandTotals: Record<string, number> = {};
    let unmappedCount = 0;

    for (const band of PRICE_BANDS) bandTotals[band.value] = 0;

    for (const cat of TAXONOMY) {
      for (const sub of cat.subcategories) {
        subTotals[sub.slug] = 0;
        for (const band of PRICE_BANDS) {
          cellCounts[`${cat.slug}::${sub.slug}::${band.value}`] = 0;
        }
      }
    }

    for (const p of products) {
      if (!p.categorySlug || !p.subcategorySlug || !p.priceRange) {
        unmappedCount++;
        continue;
      }
      const key = `${p.categorySlug}::${p.subcategorySlug}::${p.priceRange}`;
      if (key in cellCounts) {
        cellCounts[key]++;
        subTotals[p.subcategorySlug]++;
        bandTotals[p.priceRange]++;
      } else {
        unmappedCount++;
      }
    }

    const totalCells = TAXONOMY.reduce((acc, c) => acc + c.subcategories.length, 0) * PRICE_BANDS.length;
    const emptyCells = Object.values(cellCounts).filter((n) => n === 0).length;
    const cellsReachingTarget = Object.values(cellCounts).filter((n) => n >= TARGET_PER_CELL).length;
    const deficitCells = Object.values(cellCounts).filter((n) => n < TARGET_PER_CELL).length;
    const totalDeficitItems = Object.values(cellCounts).reduce(
      (sum, n) => sum + Math.max(0, TARGET_PER_CELL - n),
      0
    );
    const lowSubcategories = Object.values(subTotals).filter((n) => n < 2).length;

    return {
      cellCounts,
      subTotals,
      bandTotals,
      unmappedCount,
      totalCells,
      emptyCells,
      cellsReachingTarget,
      deficitCells,
      totalDeficitItems,
      lowSubcategories,
    };
  }, [products]);

  const openDiscoveryForCell = (categorySlug?: string, subcategorySlug?: string) => {
    setDiscoveryCategory(categorySlug);
    setDiscoverySubcategory(subcategorySlug);
    setShowDiscoveryModal(true);
  };

  return (
    <div className="space-y-5">
      {/* Top summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Virtual Matrix Cells</div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {stats.totalCells}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            23 subcategories &times; 6 budget bands
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Reaching Target (&ge; 5 items)</div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1 flex items-center gap-2">
            <span>{stats.cellsReachingTarget}</span>
            <span className="text-xs font-normal text-slate-400">/ {stats.totalCells}</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {Math.round((stats.cellsReachingTarget / stats.totalCells) * 100)}% coverage
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 font-medium">Cells Needing Items (&lt; 5)</div>
          <div className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {stats.deficitCells}
          </div>
          <div className="text-xs text-amber-800 mt-1 font-medium">
            {stats.totalDeficitItems} total items needed
          </div>
        </div>

        <div className="bg-linear-to-br from-blue-900 to-indigo-950 text-white rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-blue-200 font-semibold flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              Google Trends HTTP Auto-Fill
            </div>
            <div className="text-xs text-blue-100 mt-1">
              Finds trending products worldwide via pure HTTP and queues them for approval.
            </div>
          </div>
          <button
            type="button"
            onClick={() => openDiscoveryForCell()}
            className="mt-3 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-500 hover:bg-blue-400 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Auto-Discover Trends (5/cell)
          </button>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <span>Coverage Matrix ([Category] &rarr; [Subcategory] &times; [Price Band])</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              Target: At least 5 items per cell
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Click any cell to inspect products, or click Auto-Discover Trends to fill gaps via Google Trends RSS.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-xs">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-white text-slate-900 font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Rows
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('deficit')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                filterMode === 'deficit'
                  ? 'bg-white text-amber-900 font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Deficit Rows (&lt; 5 items)
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('empty')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                filterMode === 'empty'
                  ? 'bg-white text-rose-900 font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Has Empty Cells (0)
            </button>
          </div>

          <button
            type="button"
            onClick={() => openDiscoveryForCell()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Fill Matrix via Trends
          </button>
        </div>
      </div>

      {/* Matrix Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[840px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="py-3 px-4 text-xs font-bold text-slate-700 w-72">
                Category &rarr; Subcategory
              </th>
              <th className="py-3 px-3 text-xs font-bold text-slate-700 text-right w-24">
                Total
              </th>
              {PRICE_BANDS.map((band) => (
                <th
                  key={band.value}
                  className="py-3 px-3 text-xs font-bold text-slate-700 text-right"
                >
                  <div>{band.shortLabel}</div>
                  <div className="text-[10px] font-mono font-normal text-slate-400">
                    {band.value}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {TAXONOMY.map((cat) => {
              const visibleSubs = cat.subcategories.filter((s) => {
                if (filterMode === 'all') return true;
                const counts = PRICE_BANDS.map(
                  (b) => stats.cellCounts[`${cat.slug}::${s.slug}::${b.value}`] || 0
                );
                if (filterMode === 'deficit') {
                  return counts.some((c) => c < TARGET_PER_CELL);
                }
                if (filterMode === 'empty') {
                  return counts.some((c) => c === 0);
                }
                return true;
              });
              if (visibleSubs.length === 0) return null;

              return visibleSubs.map((sub, subIdx) => {
                const subTotal = stats.subTotals[sub.slug] || 0;
                const isLow = subTotal < 2;

                return (
                  <tr
                    key={`${cat.slug}-${sub.slug}`}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="py-2.5 px-4 align-middle">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onDrillDown({
                              categorySlug: cat.slug,
                              subcategorySlug: sub.slug,
                            })
                          }
                          className="text-left group cursor-pointer"
                        >
                          {subIdx === 0 || filterMode !== 'all' ? (
                            <div className="text-[11px] font-semibold text-slate-500">
                              {cat.label}
                            </div>
                          ) : null}
                          <div className="text-xs font-semibold text-slate-900 group-hover:text-blue-700">
                            {sub.label}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {sub.slug}
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isLow && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">
                              <AlertCircle className="w-3 h-3" />
                              &lt;2 items
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openDiscoveryForCell(cat.slug, sub.slug)}
                            title={`Discover Google Trends for ${sub.label}`}
                            className="text-slate-400 hover:text-blue-700 p-1 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right align-middle">
                      <span
                        className={`text-xs font-mono font-bold tabular-nums ${
                          isLow ? 'text-rose-700' : 'text-slate-900'
                        }`}
                      >
                        {subTotal}
                      </span>
                    </td>

                    {PRICE_BANDS.map((band) => {
                      const count = stats.cellCounts[`${cat.slug}::${sub.slug}::${band.value}`] || 0;
                      const reachesTarget = count >= TARGET_PER_CELL;

                      return (
                        <td key={band.value} className="py-2 px-2 text-right align-middle">
                          {reachesTarget ? (
                            <button
                              type="button"
                              onClick={() =>
                                onDrillDown({
                                  categorySlug: cat.slug,
                                  subcategorySlug: sub.slug,
                                  priceRange: band.value,
                                })
                              }
                              title={`Target reached: ${count} product(s) in ${sub.label} · ${band.label}`}
                              className="w-full py-1.5 px-2 rounded-lg text-xs font-mono font-semibold tabular-nums border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                            >
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>{count}</span>
                            </button>
                          ) : count > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                onDrillDown({
                                  categorySlug: cat.slug,
                                  subcategorySlug: sub.slug,
                                  priceRange: band.value,
                                })
                              }
                              title={`Deficit: ${count}/${TARGET_PER_CELL} products in ${sub.label} · ${band.label} (${TARGET_PER_CELL - count} needed)`}
                              className="w-full py-1.5 px-2 rounded-lg text-xs font-mono font-semibold tabular-nums border border-amber-300 bg-amber-50/80 text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer inline-flex items-center justify-between"
                            >
                              <span>{count}</span>
                              <span className="text-[10px] text-amber-600 font-normal">/{TARGET_PER_CELL}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onCreateInCell({
                                  categorySlug: cat.slug,
                                  subcategorySlug: sub.slug,
                                  priceRange: band.value,
                                })
                              }
                              title={`Empty cell: 0/${TARGET_PER_CELL}. Click to add product directly`}
                              className="w-full py-1.5 px-2 rounded-lg text-xs font-mono text-slate-400 border border-dashed border-slate-200 hover:border-blue-400 hover:text-blue-700 hover:bg-blue-50/40 transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                            >
                              <span className="tabular-nums">0</span>
                              <Plus className="w-3 h-3 opacity-60" />
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              });
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
              <td className="py-3 px-4 text-xs text-slate-700">Mapped Totals by Band</td>
              <td className="py-3 px-3 text-right text-xs font-mono tabular-nums text-slate-900">
                {products.length - stats.unmappedCount}
              </td>
              {PRICE_BANDS.map((band) => (
                <td
                  key={band.value}
                  className="py-3 px-3 text-right text-xs font-mono tabular-nums text-slate-900"
                >
                  {stats.bandTotals[band.value] || 0}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Discovery Modal */}
      <TrendDiscoveryModal
        isOpen={showDiscoveryModal}
        onClose={() => setShowDiscoveryModal(false)}
        initialCategory={discoveryCategory}
        initialSubcategory={discoverySubcategory}
        onComplete={() => {
          onRefreshCatalog?.();
        }}
        onNavigateToCandidates={() => {
          onNavigateToCandidates?.();
        }}
      />
    </div>
  );
}
