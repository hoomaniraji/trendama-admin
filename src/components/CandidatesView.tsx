import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Globe,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  TAXONOMY,
  classifyProductTaxonomy,
  deriveLegacyCategory,
  emptyProduct,
  getCategoryDef,
  getSubcategoryDef,
  normGroupKey,
  normalizePriceBandFromText,
} from '../lib/taxonomy';
import { CATALOG_ENRICHMENT } from '../lib/catalogEnrichment';
import type { BackofficeCandidate, CandidateDecision, ProductRecord } from '../lib/types';
import { YouTubeThumb } from './YouTubeThumb';
import { TrendDiscoveryModal } from './TrendDiscoveryModal';

const DECISION_KEY = 'trendama-backoffice-decisions-v1';

interface CandidatesViewProps {
  onPromoteCandidate: (prefill: ProductRecord) => void;
}

export function CandidatesView({ onPromoteCandidate }: CandidatesViewProps) {
  const [candidates, setCandidates] = useState<BackofficeCandidate[]>([]);
  const [sourceInfo, setSourceInfo] = useState<string>('Loading candidate queue...');

  // Filters - pure button driven, zero comboboxes
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('all');
  const [decisionFilter, setDecisionFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');

  const [decisions, setDecisions] = useState<Record<number, CandidateDecision>>(() => {
    try {
      const raw = localStorage.getItem(DECISION_KEY);
      return raw ? (JSON.parse(raw) as Record<number, CandidateDecision>) : {};
    } catch {
      return {};
    }
  });
  const [reasons, setReasons] = useState<Record<number, string>>({});
  const [taxonomyEdits, setTaxonomyEdits] = useState<
    Record<number, { categorySlug: string; subcategorySlug: string }>
  >({});
  const [exportStatus, setExportStatus] = useState<string>('');
  const [showDiscoveryModal, setShowDiscoveryModal] = useState<boolean>(false);

  const loadCandidates = () => {
    fetch('/api/admin/candidates')
      .then((r) => r.json())
      .then((data: { source?: string; note?: string; candidates?: BackofficeCandidate[]; discoveredCount?: number }) => {
        const list = Array.isArray(data.candidates) ? data.candidates : [];
        setCandidates(list);
        const label =
          data.source === 'sheet'
            ? `Google Sheet CSV (${list.length} candidates)`
            : `Bundled candidates.json (${list.length} candidates)`;
        setSourceInfo(data.note ? `${label} — ${data.note}` : label);
      })
      .catch(() => {
        setSourceInfo('Failed to load candidates queue.');
      });
  };

  useEffect(() => {
    loadCandidates();
  }, []);

  const persistDecisions = (next: Record<number, CandidateDecision>) => {
    setDecisions(next);
    try {
      localStorage.setItem(DECISION_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const getCandidateTaxonomy = (c: BackofficeCandidate, idx: number) => {
    if (taxonomyEdits[idx]) return taxonomyEdits[idx];
    if (decisions[idx]?.categorySlug && decisions[idx]?.subcategorySlug) {
      return {
        categorySlug: decisions[idx].categorySlug!,
        subcategorySlug: decisions[idx].subcategorySlug!,
      };
    }
    if (c.categorySlug && c.subcategorySlug) {
      return { categorySlug: c.categorySlug, subcategorySlug: c.subcategorySlug };
    }
    return classifyProductTaxonomy({
      asin: c.asin,
      title: c.title,
      description: c.description,
      legacyCategory: c.suggestedGroup,
    });
  };

  // Dynamic counts for Level 1 categories and Level 2 subcategories
  const taxonomyCounts = useMemo(() => {
    const catCounts: Record<string, number> = {};
    const subCounts: Record<string, number> = {};

    TAXONOMY.forEach((c) => {
      catCounts[c.slug] = 0;
      c.subcategories.forEach((s) => {
        subCounts[s.slug] = 0;
      });
    });

    candidates.forEach((c, idx) => {
      const tax = getCandidateTaxonomy(c, idx);
      if (tax.categorySlug && catCounts[tax.categorySlug] !== undefined) {
        catCounts[tax.categorySlug]++;
      }
      if (tax.subcategorySlug && subCounts[tax.subcategorySlug] !== undefined) {
        subCounts[tax.subcategorySlug]++;
      }
    });

    return { catCounts, subCounts };
  }, [candidates, taxonomyEdits, decisions]);

  // Decision status counts
  const decisionCounts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    candidates.forEach((_c, idx) => {
      const dec = decisions[idx];
      if (!dec) pending++;
      else if (dec.decision === 'approved') approved++;
      else if (dec.decision === 'rejected') rejected++;
    });
    return { all: candidates.length, pending, approved, rejected };
  }, [candidates, decisions]);

  const selectedCategoryDef = useMemo(
    () => (selectedCategory !== 'all' ? getCategoryDef(selectedCategory) : null),
    [selectedCategory]
  );

  const availableSubcategories = useMemo(() => {
    if (selectedCategoryDef) {
      return selectedCategoryDef.subcategories;
    }
    return TAXONOMY.flatMap((c) => c.subcategories);
  }, [selectedCategoryDef]);

  const visibleIndices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const res: number[] = [];

    candidates.forEach((c, idx) => {
      const tax = getCandidateTaxonomy(c, idx);
      const dec = decisions[idx];

      // 1. Text search
      if (q) {
        const text = [
          c.title,
          c.asin,
          c.description,
          c.source,
          c.trendEvidence,
          c.priceBand,
          c.suggestedGroup,
          tax.categorySlug,
          tax.subcategorySlug,
          dec?.reason,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return;
      }

      // 2. Category (L1) filter
      if (selectedCategory !== 'all' && tax.categorySlug !== selectedCategory) {
        return;
      }

      // 3. Subcategory (L2) filter
      if (selectedSubcategory !== 'all' && tax.subcategorySlug !== selectedSubcategory) {
        return;
      }

      // 4. Decision status filter
      if (decisionFilter === 'pending' && dec) return;
      if (decisionFilter === 'approved' && dec?.decision !== 'approved') return;
      if (decisionFilter === 'rejected' && dec?.decision !== 'rejected') return;

      res.push(idx);
    });

    return res;
  }, [
    candidates,
    searchQuery,
    selectedCategory,
    selectedSubcategory,
    decisionFilter,
    decisions,
    taxonomyEdits,
  ]);

  const handleCategoryButtonClick = (catSlug: string) => {
    setSelectedCategory(catSlug);
    setSelectedSubcategory('all');
  };

  const handleSubcategoryButtonClick = (subSlug: string, parentCatSlug?: string) => {
    setSelectedSubcategory(subSlug);
    if (parentCatSlug && selectedCategory === 'all') {
      setSelectedCategory(parentCatSlug);
    }
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedCategory !== 'all' ||
    selectedSubcategory !== 'all' ||
    decisionFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setDecisionFilter('all');
  };

  const handleDecide = async (idx: number, decision: 'approved' | 'rejected') => {
    const c = candidates[idx];
    const tax = getCandidateTaxonomy(c, idx);
    const group =
      deriveLegacyCategory(tax.categorySlug, tax.subcategorySlug, normGroupKey(c.suggestedGroup)) ||
      'occasions';
    const reason = (reasons[idx] ?? decisions[idx]?.reason ?? '').trim();

    const entry: CandidateDecision = {
      date: new Date().toISOString().slice(0, 10),
      asin: c.asin || '',
      title: c.title || '',
      group,
      categorySlug: tax.categorySlug,
      subcategorySlug: tax.subcategorySlug,
      decision,
      reason,
    };

    const next = { ...decisions, [idx]: entry };
    persistDecisions(next);

    try {
      const resp = await fetch('/api/admin/candidates/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
      const json = (await resp.json()) as { sync?: 'ok' | 'fail' | 'local' };
      persistDecisions({
        ...next,
        [idx]: { ...entry, sync: json.sync || 'local' },
      });
    } catch {
      persistDecisions({
        ...next,
        [idx]: { ...entry, sync: 'fail' },
      });
    }
  };

  const handlePromote = (c: BackofficeCandidate, idx: number) => {
    const tax = getCandidateTaxonomy(c, idx);
    const group = deriveLegacyCategory(
      tax.categorySlug,
      tax.subcategorySlug,
      normGroupKey(c.suggestedGroup)
    );
    const asin = (c.asin || '').trim().toUpperCase();
    const base = emptyProduct();
    const known = CATALOG_ENRICHMENT[asin];
    onPromoteCandidate({
      ...base,
      asin,
      amazonUrl: asin ? `https://www.amazon.com/dp/${asin}` : '',
      title: c.title || '',
      brand: c.brand || base.brand,
      why: c.description || known?.why || '',
      badge: c.badge || known?.badge || '',
      source: [c.source, c.trendEvidence].filter(Boolean).join(' · '),
      videoId: c.videoId || '',
      videoChannel: c.videoChannel || base.videoChannel,
      priceRange: normalizePriceBandFromText(c.priceBand || ''),
      categorySlug: tax.categorySlug,
      subcategorySlug: tax.subcategorySlug,
      category: group,
      internalNotes: c.priceBand ? `Guide band: ${c.priceBand}` : '',
      simpleSpecs: c.simpleSpecs ? { ...c.simpleSpecs } : known ? { ...known.simpleSpecs } : base.simpleSpecs,
      detailedSpecs: c.detailedSpecs ? { ...c.detailedSpecs } : known ? { ...known.detailedSpecs } : base.detailedSpecs,
    });
  };

  const decisionRows = useMemo(() => {
    return Object.keys(decisions)
      .map(Number)
      .sort((a, b) => a - b)
      .map((idx) => {
        const c = candidates[idx];
        const d = decisions[idx];
        return {
          date: d.date,
          asin: d.asin || c?.asin || '',
          title: d.title || c?.title || '',
          group: d.group,
          categorySlug: d.categorySlug || '',
          subcategorySlug: d.subcategorySlug || '',
          decision: d.decision,
          reason: d.reason || '',
        };
      });
  }, [decisions, candidates]);

  const escCsv = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

  const handleCopyJson = async () => {
    const text = JSON.stringify(decisionRows, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setExportStatus(`Copied ${decisionRows.length} decision(s) to clipboard.`);
    } catch {
      setExportStatus('Clipboard blocked.');
    }
  };

  const handleDownloadCsv = () => {
    const head = [
      'date',
      'asin',
      'title',
      'group',
      'categorySlug',
      'subcategorySlug',
      'decision',
      'reason',
    ] as const;
    const csv =
      head.join(',') +
      '\n' +
      decisionRows
        .map((r) => head.map((h) => escCsv(String(r[h] || ''))).join(','))
        .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'trendama-decisions.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setExportStatus(`Downloaded trendama-decisions.csv (${decisionRows.length} rows).`);
  };

  const handleDownloadCandidatesWithSubcategories = () => {
    const head = [
      'asin',
      'title',
      'description',
      'videoId',
      'source',
      'trendEvidence',
      'suggestedGroup',
      'categorySlug',
      'subcategorySlug',
      'priceBand',
      'status',
    ] as const;
    const csv =
      head.join(',') +
      '\n' +
      candidates
        .map((c, idx) => {
          const tax = getCandidateTaxonomy(c, idx);
          const row: Record<string, string> = {
            asin: c.asin || '',
            title: c.title || '',
            description: c.description || '',
            videoId: c.videoId || '',
            source: c.source || '',
            trendEvidence: c.trendEvidence || '',
            suggestedGroup: c.suggestedGroup || '',
            categorySlug: tax.categorySlug,
            subcategorySlug: tax.subcategorySlug,
            priceBand: c.priceBand || '',
            status: c.status || 'pending',
          };
          return head.map((h) => escCsv(row[h])).join(',');
        })
        .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'trendama-candidates-with-subcategories.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setExportStatus(
      `Exported ${candidates.length} Google Sheet candidates with categorySlug & subcategorySlug columns.`
    );
  };

  const activeSubcategoryDef = useMemo(() => {
    if (selectedSubcategory === 'all') return null;
    return getSubcategoryDef(selectedCategory !== 'all' ? selectedCategory : '', selectedSubcategory) ||
      TAXONOMY.flatMap((c) => c.subcategories).find((s) => s.slug === selectedSubcategory);
  }, [selectedCategory, selectedSubcategory]);

  const currentCategoryTotal = useMemo(() => {
    if (selectedCategory === 'all') return candidates.length;
    return taxonomyCounts.catCounts[selectedCategory] || 0;
  }, [selectedCategory, candidates.length, taxonomyCounts.catCounts]);

  return (
    <div className="space-y-5">
      {/* Top Filter and Header Bar — 100% Button-Driven, Zero Comboboxes */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        {/* Header & Quick Action */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>Backoffice Candidate Intake Queue</span>
              <span className="text-xs font-normal text-slate-500">
                (Google Sheet &rarr; 2-Level Subcategory Buttons)
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{sourceInfo}</p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 tabular-nums">
              Showing {visibleIndices.length} of {candidates.length}
            </span>
            <button
              type="button"
              onClick={() => setShowDiscoveryModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Auto-Discover Trends (HTTP)
            </button>
            <button
              type="button"
              onClick={handleDownloadCandidatesWithSubcategories}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Sheet CSV
            </button>
          </div>
        </div>

        {/* Search Bar + Review Status Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, ASIN, notes, trend evidence..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Review Status Buttons */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: `All (${decisionCounts.all})` },
                { id: 'pending', label: `Pending (${decisionCounts.pending})` },
                { id: 'approved', label: `Approved (${decisionCounts.approved})` },
                { id: 'rejected', label: `Rejected (${decisionCounts.rejected})` },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setDecisionFilter(st.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                  decisionFilter === st.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* ROW 1: Category Buttons (Level 1) — No Combobox */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              1. Category (Level 1)
            </span>
            <span className="text-[11px] text-slate-400">
              Click a category to reveal its subcategories
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleCategoryButtonClick('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                selectedCategory === 'all'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              All Categories ({candidates.length})
            </button>

            {TAXONOMY.map((cat) => {
              const count = taxonomyCounts.catCounts[cat.slug] || 0;
              const isActive = selectedCategory === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => handleCategoryButtonClick(cat.slug)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* ROW 2: Subcategory Buttons (Level 2) — No Combobox */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              2. Subcategory (Level 2)
              {selectedCategoryDef ? ` — ${selectedCategoryDef.label}` : ' — All Subcategories'}
            </span>
            <span className="text-[11px] text-slate-400">
              Filtered to matching subcategories
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* "All Subcategories" Button */}
            <button
              type="button"
              onClick={() => setSelectedSubcategory('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                selectedSubcategory === 'all'
                  ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {selectedCategoryDef
                ? `All ${selectedCategoryDef.label} (${currentCategoryTotal})`
                : `All Subcategories (${candidates.length})`}
            </button>

            {/* List of Subcategory Buttons */}
            {availableSubcategories.map((sub) => {
              const count = taxonomyCounts.subCounts[sub.slug] || 0;
              const isActive = selectedSubcategory === sub.slug;
              // Find parent category if in 'all' view
              const parentCat = !selectedCategoryDef
                ? TAXONOMY.find((c) => c.subcategories.some((s) => s.slug === sub.slug))
                : undefined;

              return (
                <button
                  key={sub.slug}
                  type="button"
                  onClick={() => handleSubcategoryButtonClick(sub.slug, parentCat?.slug)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                      : count > 0
                        ? 'bg-white text-slate-800 border-slate-200 hover:bg-blue-50/50 hover:border-blue-200'
                        : 'bg-slate-50 text-slate-400 border-dashed border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{sub.label}</span>{' '}
                  <span className={isActive ? 'text-blue-100' : 'text-slate-500'}>
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Filter Indicator & Reset */}
        {hasActiveFilters && (
          <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-slate-600">Active filter:</span>
              {selectedCategory !== 'all' && (
                <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-900 font-semibold">
                  {selectedCategoryDef?.label || selectedCategory}
                </span>
              )}
              {selectedSubcategory !== 'all' && (
                <span className="px-2 py-0.5 bg-blue-50 text-blue-800 rounded font-semibold">
                  Subcategory: {activeSubcategoryDef?.label || selectedSubcategory}
                </span>
              )}
              {decisionFilter !== 'all' && (
                <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-800 font-medium capitalize">
                  Status: {decisionFilter}
                </span>
              )}
              {searchQuery && (
                <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-800 font-medium">
                  Search: &ldquo;{searchQuery}&rdquo;
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-blue-700 font-semibold hover:underline cursor-pointer ml-auto"
            >
              <RotateCcw className="w-3 h-3" />
              Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Candidates Grid */}
      {visibleIndices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-700">
            No candidates match the selected filters.
          </p>
          <p className="text-xs text-slate-500">
            Try clicking &ldquo;All Categories&rdquo; or resetting your search.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleIndices.map((idx) => {
            const c = candidates[idx];
            const d = decisions[idx];
            const tax = getCandidateTaxonomy(c, idx);
            const catDef = getCategoryDef(tax.categorySlug);

            return (
              <article
                key={`${c.title}-${idx}`}
                className={`bg-white border rounded-xl p-4 flex flex-col gap-3 ${
                  d?.decision === 'approved'
                    ? 'border-emerald-300'
                    : d?.decision === 'rejected'
                      ? 'border-rose-300'
                      : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900" dir="auto">
                        {c.title}
                      </h3>
                      {c.source?.includes('Google Trends') && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                          <Globe className="w-3 h-3 text-blue-600" />
                          Google Trends (HTTP)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600" dir="auto">
                      {c.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePromote(c, idx)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                  >
                    Promote to Editor
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <YouTubeThumb videoId={c.videoId} title={c.title} allowEmbed />

                <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs border-t border-slate-100 pt-3">
                  <div>
                    <dt className="text-slate-400">ASIN</dt>
                    <dd className="font-mono text-slate-800">{c.asin || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Guide Band</dt>
                    <dd className="text-slate-800">{c.priceBand || 'Unchecked'}</dd>
                  </div>
                  {c.brand && (
                    <div>
                      <dt className="text-slate-400">Brand</dt>
                      <dd className="font-semibold text-slate-800">{c.brand}</dd>
                    </div>
                  )}
                  {c.videoChannel && (
                    <div>
                      <dt className="text-slate-400">Video Channel</dt>
                      <dd className="text-slate-800 truncate">{c.videoChannel}</dd>
                    </div>
                  )}
                  <div className="col-span-2">
                    <dt className="text-slate-400">Trend Evidence &amp; Source</dt>
                    <dd className="text-slate-700" dir="auto">
                      {[c.trendEvidence, c.source].filter(Boolean).join(' · ') || '—'}
                    </dd>
                  </div>
                  {(c.simpleSpecs || c.detailedSpecs) && (
                    <div className="col-span-2 flex items-center gap-3 pt-1 text-[11px] text-emerald-700 font-semibold">
                      <span>✓ 4/4 Simple Specs</span>
                      <span>✓ 6/6 Detailed Specs</span>
                      {c.badge && <span className="text-slate-600 font-normal">Badge: {c.badge}</span>}
                    </div>
                  )}
                </dl>

                {/* 2-Level Category -> Subcategory Assignment on the Card */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Assigned Category (L1)
                    </label>
                    <select
                      value={tax.categorySlug}
                      onChange={(e) => {
                        const nextCat = e.target.value;
                        const firstSub = getCategoryDef(nextCat)?.subcategories[0]?.slug || '';
                        setTaxonomyEdits((prev) => ({
                          ...prev,
                          [idx]: { categorySlug: nextCat, subcategorySlug: firstSub },
                        }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="">Select category...</option>
                      {TAXONOMY.map((cat) => (
                        <option key={cat.slug} value={cat.slug}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Assigned Subcategory (L2)
                    </label>
                    <select
                      value={tax.subcategorySlug}
                      disabled={!tax.categorySlug}
                      onChange={(e) =>
                        setTaxonomyEdits((prev) => ({
                          ...prev,
                          [idx]: {
                            categorySlug: tax.categorySlug,
                            subcategorySlug: e.target.value,
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg disabled:bg-slate-50"
                    >
                      <option value="">Select subcategory...</option>
                      {catDef?.subcategories.map((sub) => (
                        <option key={sub.slug} value={sub.slug}>
                          {sub.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {d && (
                  <div
                    className={`rounded-lg px-3 py-2 text-xs font-medium flex items-center justify-between gap-2 ${
                      d.decision === 'approved'
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-rose-50 text-rose-800'
                    }`}
                  >
                    <span>
                      {d.decision === 'approved'
                        ? `Approved for ${d.subcategorySlug || d.group}`
                        : 'Rejected'}{' '}
                      {d.reason ? `— ${d.reason}` : ''} ({d.date})
                    </span>
                    <span className="font-mono text-[11px]">
                      {d.sync === 'ok' ? 'Synced' : d.sync === 'fail' ? 'Local only' : 'Local'}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    dir="auto"
                    value={reasons[idx] ?? d?.reason ?? ''}
                    onChange={(e) =>
                      setReasons((prev) => ({ ...prev, [idx]: e.target.value }))
                    }
                    placeholder="Reason (optional)"
                    className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />

                  <button
                    type="button"
                    onClick={() => handleDecide(idx, 'approved')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDecide(idx, 'rejected')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Decision Export Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-slate-900">
              Backoffice Decisions Export ({decisionRows.length})
            </h3>
            <p className="text-xs text-slate-500">
              Decisions include categorySlug &amp; subcategorySlug and sync to Google Sheet via Apps Script.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy JSON
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Decisions CSV
            </button>
          </div>
        </div>
        {exportStatus && <p className="text-xs text-slate-600">{exportStatus}</p>}
      </div>

      <TrendDiscoveryModal
        isOpen={showDiscoveryModal}
        onClose={() => setShowDiscoveryModal(false)}
        onComplete={() => {
          loadCandidates();
        }}
        onNavigateToCandidates={() => {
          loadCandidates();
        }}
      />
    </div>
  );
}
