import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  PRICE_BANDS,
  TAXONOMY,
  getCategoryDef,
  getSubcategoryDef,
} from '../lib/taxonomy';
import type { PriceBand, ProductRecord } from '../lib/types';
import { validateProduct } from '../lib/validator';
import { YouTubeThumb } from './YouTubeThumb';

export interface AuditFilterState {
  search: string;
  categorySlug: string;
  subcategorySlug: string;
  priceRange: PriceBand | '';
  status: 'all' | 'pass' | 'missing';
}

interface AuditViewProps {
  products: ProductRecord[];
  filter: AuditFilterState;
  onFilterChange: (next: AuditFilterState) => void;
  onEdit: (product: ProductRecord) => void;
  onCreateNew: () => void;
}

export function AuditView({
  products,
  filter,
  onFilterChange,
  onEdit,
  onCreateNew,
}: AuditViewProps) {
  const [previewProduct, setPreviewProduct] = useState<ProductRecord | null>(null);

  const audited = useMemo(() => {
    return products.map((p) => ({
      product: p,
      validation: validateProduct(p),
    }));
  }, [products]);

  const passCount = useMemo(
    () => audited.filter((a) => a.validation.valid).length,
    [audited]
  );
  const missingCount = audited.length - passCount;

  const filtered = useMemo(() => {
    const q = filter.search.trim().toLowerCase();
    return audited.filter(({ product: p, validation }) => {
      if (filter.categorySlug && p.categorySlug !== filter.categorySlug) return false;
      if (filter.subcategorySlug && p.subcategorySlug !== filter.subcategorySlug) return false;
      if (filter.priceRange && p.priceRange !== filter.priceRange) return false;
      if (filter.status === 'pass' && !validation.valid) return false;
      if (filter.status === 'missing' && validation.valid) return false;
      if (q) {
        const hay = [
          p.title,
          p.brand,
          p.asin,
          p.category,
          p.categorySlug,
          p.subcategorySlug,
          p.videoChannel,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [audited, filter]);

  const selectedCategoryDef = getCategoryDef(filter.categorySlug);

  const hasActiveFilter =
    Boolean(filter.search) ||
    Boolean(filter.categorySlug) ||
    Boolean(filter.subcategorySlug) ||
    Boolean(filter.priceRange) ||
    filter.status !== 'all';

  return (
    <div className="space-y-4">
      {/* Summary & Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Bulk Verification &amp; Audit View
            </h2>
            <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 tabular-nums">
              <span>{products.length} total</span>
              <span aria-hidden="true">&middot;</span>
              <span className="text-emerald-700 font-semibold">{passCount} Pass</span>
              <span aria-hidden="true">&middot;</span>
              <span className="text-amber-700 font-semibold">{missingCount} Missing / Blocked</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Product
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filter.search}
              onChange={(e) => onFilterChange({ ...filter, search: e.target.value })}
              placeholder="Search title, brand, ASIN..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={filter.categorySlug}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                categorySlug: e.target.value,
                subcategorySlug: '',
              })
            }
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">All L1 Categories</option>
            {TAXONOMY.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={filter.subcategorySlug}
            disabled={!filter.categorySlug}
            onChange={(e) =>
              onFilterChange({ ...filter, subcategorySlug: e.target.value })
            }
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">All L2 Subcategories</option>
            {selectedCategoryDef?.subcategories.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            value={filter.priceRange}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                priceRange: e.target.value as PriceBand | '',
              })
            }
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">All Budget Bands</option>
            {PRICE_BANDS.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label} ({b.value})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
            {(['all', 'pass', 'missing'] as const).map((statusKey) => (
              <button
                key={statusKey}
                type="button"
                onClick={() => onFilterChange({ ...filter, status: statusKey })}
                className={`flex-1 py-1 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filter.status === statusKey
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {statusKey === 'all' ? 'All' : statusKey === 'pass' ? 'Pass' : 'Missing'}
              </button>
            ))}
          </div>
        </div>

        {hasActiveFilter && (
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="tabular-nums">
              Showing {filtered.length} of {products.length} products
            </span>
            <button
              type="button"
              onClick={() =>
                onFilterChange({
                  search: '',
                  categorySlug: '',
                  subcategorySlug: '',
                  priceRange: '',
                  status: 'all',
                })
              }
              className="text-blue-700 font-semibold hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Audit Data Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800">
            No products match the active filters.
          </p>
          <p className="text-xs text-slate-500">
            Clear your search/category filters or add a new product record directly.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() =>
                  onFilterChange({
                    search: '',
                    categorySlug: '',
                    subcategorySlug: '',
                    priceRange: '',
                    status: 'all',
                  })
                }
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Show All Products
              </button>
            )}
            <button
              type="button"
              onClick={onCreateNew}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              Add Product
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[960px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-3">Category / Subcategory</th>
                <th className="py-3 px-3">Budget Band</th>
                <th className="py-3 px-3">Exact Amazon Link</th>
                <th className="py-3 px-3">Video Preview</th>
                <th className="py-3 px-3">Spec Completeness</th>
                <th className="py-3 px-4 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map(({ product: p, validation }) => {
                const subDef = getSubcategoryDef(p.categorySlug, p.subcategorySlug);
                const catDef = getCategoryDef(p.categorySlug);
                const bandDef = PRICE_BANDS.find((b) => b.value === p.priceRange);
                const amazonHref = p.amazonUrl || (p.asin ? `https://www.amazon.com/dp/${p.asin}` : '');

                return (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 max-w-[260px] align-top">
                      <div className="font-semibold text-slate-900 line-clamp-2" dir="auto">
                        {p.title || '(Untitled)'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                        <span>{p.brand || 'No brand'}</span>
                        <span aria-hidden="true">&middot;</span>
                        <span className="font-mono text-slate-700">{p.asin || 'No ASIN'}</span>
                        {p.hot && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span className="font-semibold text-blue-700">Featured</span>
                          </>
                        )}
                        {p.event && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span className="font-mono text-slate-600">{p.event}</span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top">
                      {catDef && subDef ? (
                        <div>
                          <div className="font-semibold text-slate-800">{catDef.label}</div>
                          <div className="text-slate-600">{subDef.label}</div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                            legacy: {p.category || '—'}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <span className="font-semibold text-amber-700">Unmapped</span>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            legacy: {p.category || 'none'}
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 align-top whitespace-nowrap">
                      {bandDef ? (
                        <div>
                          <div className="font-semibold text-slate-800 tabular-nums">
                            {bandDef.label}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {bandDef.value}
                          </div>
                        </div>
                      ) : (
                        <span className="text-rose-700 font-semibold">Missing</span>
                      )}
                    </td>

                    <td className="py-3 px-3 align-top">
                      {amazonHref ? (
                        <a
                          href={amazonHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-blue-700 hover:underline whitespace-nowrap"
                        >
                          <span>/dp/{p.asin || 'link'}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-rose-700 font-semibold">Missing URL</span>
                      )}
                    </td>

                    <td className="py-3 px-3 align-top">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setPreviewProduct(p)}
                          className="cursor-pointer text-left group"
                          title="Click to play video preview"
                        >
                          <YouTubeThumb videoId={p.videoId} title={p.title} compact allowEmbed={false} />
                        </button>
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 truncate max-w-[120px]">
                            {p.videoChannel || 'No channel'}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400">
                            {p.videoId || '—'}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top">
                      {validation.valid ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          Pass
                        </span>
                      ) : (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            Missing ({validation.errors.length})
                          </span>
                          <div className="text-[11px] text-slate-500 max-w-[180px] line-clamp-2">
                            {validation.errors.slice(0, 2).map((e) => e.label).join(', ')}
                            {validation.errors.length > 2 ? '…' : ''}
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right align-top">
                      <button
                        type="button"
                        onClick={() => onEdit(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Video preview modal */}
      {previewProduct && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setPreviewProduct(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{previewProduct.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Channel: {previewProduct.videoChannel || 'Unassigned'} &middot;{' '}
                  <span className="font-mono">{previewProduct.videoId}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <YouTubeThumb
              videoId={previewProduct.videoId}
              title={previewProduct.title}
              allowEmbed
            />
          </div>
        </div>
      )}
    </div>
  );
}
