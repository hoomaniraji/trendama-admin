import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  PRICE_BANDS,
  TAXONOMY,
  buildCanonicalAmazonUrl,
  deriveLegacyCategory,
  getCategoryDef,
  parseAmazonUrl,
  parseYouTubeVideoId,
  suggestTaxonomyFromLegacy,
} from '../lib/taxonomy';
import type { EventWindow, PriceBand, ProductRecord } from '../lib/types';
import {
  DETAILED_SPEC_FIELDS,
  SIMPLE_SPEC_FIELDS,
  validateProduct,
} from '../lib/validator';
import { YouTubeThumb } from './YouTubeThumb';

interface ProductEditorProps {
  initialProduct: ProductRecord;
  events: EventWindow[];
  hasAssociatesTag: boolean;
  isNew: boolean;
  onSave: (product: ProductRecord) => Promise<{ ok: boolean; error?: string }>;
  onDelete?: (id: string) => Promise<void>;
  onCancel: () => void;
}

export function ProductEditor({
  initialProduct,
  events,
  hasAssociatesTag,
  isNew,
  onSave,
  onDelete,
  onCancel,
}: ProductEditorProps) {
  const [draft, setDraft] = useState<ProductRecord>(() => ({
    ...initialProduct,
    simpleSpecs: { ...initialProduct.simpleSpecs },
    detailedSpecs: { ...initialProduct.detailedSpecs },
    keywords: [...(initialProduct.keywords || [])],
  }));
  const [keywordsText, setKeywordsText] = useState<string>(
    (initialProduct.keywords || []).join(', ')
  );
  const [videoInput, setVideoInput] = useState<string>(initialProduct.videoId || '');
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [showAllErrors, setShowAllErrors] = useState(false);

  const parsedUrl = useMemo(
    () => parseAmazonUrl(draft.amazonUrl, hasAssociatesTag ? 'configured-tag' : '<server-tag>'),
    [draft.amazonUrl, hasAssociatesTag]
  );

  const canonicalPreview = useMemo(() => {
    const cleanAsin = draft.asin.trim().toUpperCase();
    if (/^[A-Z0-9]{10}$/.test(cleanAsin)) {
      return buildCanonicalAmazonUrl(cleanAsin, hasAssociatesTag ? 'configured-tag' : '<server-tag>');
    }
    return parsedUrl.canonicalPreview;
  }, [draft.asin, parsedUrl.canonicalPreview, hasAssociatesTag]);

  const subcategories = useMemo(
    () => getCategoryDef(draft.categorySlug)?.subcategories || [],
    [draft.categorySlug]
  );

  const derivedLegacy = useMemo(
    () => deriveLegacyCategory(draft.categorySlug, draft.subcategorySlug, draft.category),
    [draft.categorySlug, draft.subcategorySlug, draft.category]
  );

  const validation = useMemo(() => validateProduct(draft), [draft]);

  const handleAmazonUrlChange = (value: string) => {
    const parsed = parseAmazonUrl(value);
    setSaveSuccess(null);
    setServerError(null);
    setDraft((prev) => ({
      ...prev,
      amazonUrl: parsed.isValidUrl ? parsed.cleanedUrl : value,
      asin: parsed.asin || prev.asin,
    }));
  };

  const handleVideoInputChange = (value: string) => {
    setVideoInput(value);
    const extracted = parseYouTubeVideoId(value);
    setSaveSuccess(null);
    setDraft((prev) => ({
      ...prev,
      videoId: extracted,
      image: /^[A-Za-z0-9_-]{11}$/.test(extracted)
        ? `https://i.ytimg.com/vi/${extracted}/maxresdefault.jpg`
        : prev.image,
    }));
  };

  const handleParentCategoryChange = (slug: string) => {
    const cat = getCategoryDef(slug);
    const validSub = cat?.subcategories.some((s) => s.slug === draft.subcategorySlug)
      ? draft.subcategorySlug
      : '';
    setDraft((prev) => ({
      ...prev,
      categorySlug: slug,
      subcategorySlug: validSub,
      category: deriveLegacyCategory(slug, validSub, prev.category),
    }));
  };

  const handleSubcategoryChange = (subSlug: string) => {
    setDraft((prev) => ({
      ...prev,
      subcategorySlug: subSlug,
      category: deriveLegacyCategory(prev.categorySlug, subSlug, prev.category),
    }));
  };

  const handleKeywordsChange = (raw: string) => {
    setKeywordsText(raw);
    const parsed = raw
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    setDraft((prev) => ({ ...prev, keywords: parsed }));
  };

  const handleSuggestFromLegacy = () => {
    if (!draft.category) return;
    const suggestion = suggestTaxonomyFromLegacy(draft.category);
    if (suggestion.categorySlug) {
      setDraft((prev) => ({
        ...prev,
        categorySlug: suggestion.categorySlug,
        subcategorySlug: suggestion.subcategorySlug,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowAllErrors(true);
    setServerError(null);
    setSaveSuccess(null);

    if (!validation.valid) {
      return;
    }

    setSaving(true);
    const payload: ProductRecord = {
      ...draft,
      asin: draft.asin.trim().toUpperCase(),
      amazonUrl: parsedUrl.isValidUrl ? parsedUrl.cleanedUrl : draft.amazonUrl.trim(),
      category: derivedLegacy,
      videoId: draft.videoId.trim(),
    };
    const res = await onSave(payload);
    setSaving(false);
    if (!res.ok) {
      setServerError(res.error || 'Failed to save product.');
    } else {
      setSaveSuccess('Product validated and saved to catalog.');
    }
  };

  const fieldError = (fieldKey: string) => {
    const errs = validation.byField[fieldKey];
    if (!errs || errs.length === 0) return null;
    const isAssociates = validation.errors.some(
      (e) => e.field === fieldKey && e.kind === 'associates'
    );
    if (!showAllErrors && !isAssociates) return null;
    return errs[0];
  };

  const badgeLength = draft.badge.length;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Header action bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl px-5 py-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isNew ? 'New Product Record' : `Edit Product · ${draft.asin || 'Unassigned ASIN'}`}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            All compliance checks and 10 comparison specs must pass before saving or publishing.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border ${
              validation.valid
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {validation.valid ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Compliance Pass
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span className="tabular-nums">{validation.errors.length}</span> Blocker
                {validation.errors.length === 1 ? '' : 's'}
              </>
            )}
          </span>

          {!isNew && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(draft.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}

          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Back to Audit
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Validate & Save Product'}
          </button>
        </div>
      </div>

      {/* Inline Compliance Summary Banner */}
      {(showAllErrors || validation.associatesViolationCount > 0) && !validation.valid && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-700 mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-rose-900">
                Save blocked — {validation.errors.length} compliance issue
                {validation.errors.length === 1 ? '' : 's'} must be resolved
              </p>
              <ul className="mt-2 space-y-1 text-xs text-rose-800 list-disc pl-4">
                {validation.errors.slice(0, 8).map((err, idx) => (
                  <li key={`${err.field}-${idx}`}>
                    <span className="font-semibold">{err.label}:</span> {err.message}
                  </li>
                ))}
                {validation.errors.length > 8 && (
                  <li className="font-semibold">
                    ...and {validation.errors.length - 8} more field error(s) highlighted below.
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {serverError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-800 font-medium">
          {serverError}
        </div>
      )}

      {saveSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-800 font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          {saveSuccess}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Main 2-column form flow */}
        <div className="lg:col-span-2 space-y-6">
          {/* Section A: Identity & Exact Amazon Link */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  1. Identity &amp; Exact Amazon Link
                </h3>
                <p className="text-xs text-slate-500">
                  Paste the exact browser URL to auto-extract ASIN and strip foreign tag parameters.
                </p>
              </div>
              {parsedUrl.isAmazonDomain && parsedUrl.cleanedUrl ? (
                <a
                  href={parsedUrl.cleanedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open &amp; Verify on Amazon
                </a>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-400 bg-slate-50 border border-slate-200 rounded-lg whitespace-nowrap shrink-0">
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open &amp; Verify on Amazon
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Exact Amazon Product URL <span className="text-rose-600">*</span>
              </label>
              <input
                type="url"
                value={draft.amazonUrl}
                onChange={(e) => handleAmazonUrlChange(e.target.value)}
                placeholder="https://www.amazon.com/dp/B09BNMWJH9"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
              {fieldError('amazonUrl') && (
                <p className="mt-1 text-xs text-rose-700">{fieldError('amazonUrl')}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  ASIN (Auto-Synced) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={draft.asin}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, asin: e.target.value.toUpperCase() }))
                  }
                  placeholder="B09BNMWJH9"
                  className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {fieldError('asin') && (
                  <p className="mt-1 text-xs text-rose-700">{fieldError('asin')}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Canonical Affiliate Preview
                </label>
                <div className="px-3 py-2 text-xs font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-lg truncate">
                  {canonicalPreview || 'https://www.amazon.com/dp/<ASIN>?tag=<server-tag>'}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Existing <code className="font-mono">tag=</code> params are stripped; server injects{' '}
                  <code className="font-mono">AMAZON_ASSOCIATES_TAG</code> at publish time.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Brand <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={draft.brand}
                  onChange={(e) => setDraft((prev) => ({ ...prev, brand: e.target.value }))}
                  placeholder="e.g. Sony"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {fieldError('brand') && (
                  <p className="mt-1 text-xs text-rose-700">{fieldError('brand')}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Product Title (Exact Amazon Variant) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  dir="auto"
                  value={draft.title}
                  onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Sony WH-1000XM6 Wireless Noise Canceling Headphones (Black, 2026)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {fieldError('title') && (
                  <p className="mt-1 text-xs text-rose-700">{fieldError('title')}</p>
                )}
              </div>
            </div>
          </section>

          {/* Section B: 3-Dimensional Categorization */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  2. 3-Dimensional Categorization
                </h3>
                <p className="text-xs text-slate-500">
                  [Price Band] &rarr; [Category] &rarr; [Subcategory]. Legacy category auto-derives in background.
                </p>
              </div>
              {draft.category && (!draft.categorySlug || !draft.subcategorySlug) && (
                <button
                  type="button"
                  onClick={handleSuggestFromLegacy}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Map from legacy “{draft.category}”
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Price Band <span className="text-rose-600">*</span>
                </label>
                <select
                  value={draft.priceRange}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      priceRange: e.target.value as PriceBand | '',
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Select band...</option>
                  {PRICE_BANDS.map((band) => (
                    <option key={band.value} value={band.value}>
                      {band.label} ({band.value})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Editorial Budget Band — not a live Amazon price
                </p>
                {fieldError('priceRange') && (
                  <p className="mt-1 text-xs text-rose-700">{fieldError('priceRange')}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Parent Category (Level 1) <span className="text-rose-600">*</span>
                </label>
                <select
                  value={draft.categorySlug}
                  onChange={(e) => handleParentCategoryChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Select category...</option>
                  {TAXONOMY.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.label} ({cat.slug})
                    </option>
                  ))}
                </select>
                {fieldError('categorySlug') && (
                  <p className="mt-1 text-xs text-rose-700">{fieldError('categorySlug')}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Subcategory (Level 2) <span className="text-rose-600">*</span>
                </label>
                <select
                  value={draft.subcategorySlug}
                  disabled={!draft.categorySlug}
                  onChange={(e) => handleSubcategoryChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">
                    {draft.categorySlug ? 'Select subcategory...' : 'Select parent first...'}
                  </option>
                  {subcategories.map((sub) => (
                    <option key={sub.slug} value={sub.slug}>
                      {sub.label} ({sub.slug})
                    </option>
                  ))}
                </select>
                {fieldError('subcategorySlug') && (
                  <p className="mt-1 text-xs text-rose-700">{fieldError('subcategorySlug')}</p>
                )}
              </div>
            </div>

            <div className="text-xs text-slate-500 pt-1">
              Derived Legacy Category:{' '}
              <span className="font-mono font-semibold text-slate-700">
                {derivedLegacy || 'unassigned'}
              </span>
            </div>
          </section>

          {/* Section C: Editorial Copy & Merchandising */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                4. Editorial Copy &amp; Merchandising
              </h3>
              <p className="text-xs text-slate-500">
                Amazon Associates Text Guard actively blocks $ prices, % off, star/review counts, and internal QA terms.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">Short Badge</label>
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      badgeLength > 24 ? 'text-amber-700 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {badgeLength}/24
                  </span>
                </div>
                <input
                  type="text"
                  value={draft.badge}
                  onChange={(e) => setDraft((prev) => ({ ...prev, badge: e.target.value }))}
                  placeholder="45W smart display"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {fieldError('badge') && (
                  <p className="mt-1 text-xs text-rose-700">{fieldError('badge')}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Event Tag
                </label>
                <select
                  value={draft.event || ''}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, event: e.target.value || null }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">None</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name} ({ev.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={draft.hot}
                    onChange={(e) => setDraft((prev) => ({ ...prev, hot: e.target.checked }))}
                    className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span className="text-xs font-semibold text-slate-700">
                    Featured Pick (<code className="font-mono">hot</code>)
                  </span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Public Description (<code className="font-mono">why</code>) <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                dir="auto"
                value={draft.why}
                onChange={(e) => setDraft((prev) => ({ ...prev, why: e.target.value }))}
                placeholder="1–2 concise sentences explaining why this product stands out without mentioning prices or review counts."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {fieldError('why') && (
                <p className="mt-1 text-xs text-rose-700">{fieldError('why')}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Keywords (comma-separated SEO tags)
                </label>
                <input
                  type="text"
                  value={keywordsText}
                  onChange={(e) => handleKeywordsChange(e.target.value)}
                  placeholder="wireless headphones, travel tech, gift idea"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Trend Evidence / Source Reference
                </label>
                <input
                  type="text"
                  value={draft.source || ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, source: e.target.value }))}
                  placeholder="e.g. 2026 launch · Google Trends +180%"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Internal QA Notes (Private Only — stripped from public API payloads)
              </label>
              <textarea
                rows={2}
                dir="auto"
                value={draft.internalNotes || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, internalNotes: e.target.value }))}
                placeholder="Private curator notes, .ca price verification details, or follow-up reminders..."
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </section>

          {/* Section D: Dual Comparison Table Spec Editors */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                5. Dual Comparison Table Specs
              </h3>
              <p className="text-xs text-slate-500">
                All 4 Quick &amp; Simple specs and all 6 Detailed Technical specs are required and checked by Associates Text Guard.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                Quick &amp; Simple Specs (<code className="font-mono lowercase">simpleSpecs</code> — 4 required)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {SIMPLE_SPEC_FIELDS.map((spec) => {
                  const err = fieldError(`simpleSpecs.${spec.key}`);
                  return (
                    <div key={spec.key}>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {spec.label} <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={draft.simpleSpecs[spec.key]}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            simpleSpecs: { ...prev.simpleSpecs, [spec.key]: e.target.value },
                          }))
                        }
                        placeholder={spec.placeholder}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      {err && <p className="mt-1 text-xs text-rose-700">{err}</p>}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                Detailed Technical Specs (<code className="font-mono lowercase">detailedSpecs</code> — 6 required)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {DETAILED_SPEC_FIELDS.map((spec) => {
                  const err = fieldError(`detailedSpecs.${spec.key}`);
                  return (
                    <div key={spec.key}>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {spec.label} <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={draft.detailedSpecs[spec.key]}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            detailedSpecs: { ...prev.detailedSpecs, [spec.key]: e.target.value },
                          }))
                        }
                        placeholder={spec.placeholder}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      {err && <p className="mt-1 text-xs text-rose-700">{err}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Right sticky column: Official Brand Video & Compliance Checklist */}
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">3. Official Brand Video</h3>
              <p className="text-xs text-slate-500">
                Paste a YouTube watch/share/embed URL or 11-char ID. Confirm exact product &amp; model year.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                YouTube Video URL or ID <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={videoInput}
                onChange={(e) => handleVideoInputChange(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=zvgBLwsNNhk"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Extracted ID: <code className="font-mono font-semibold">{draft.videoId || '—'}</code>
              </p>
              {fieldError('videoId') && (
                <p className="mt-1 text-xs text-rose-700">{fieldError('videoId')}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Channel Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={draft.videoChannel}
                onChange={(e) => setDraft((prev) => ({ ...prev, videoChannel: e.target.value }))}
                placeholder="e.g. Sony Electronics"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {fieldError('videoChannel') && (
                <p className="mt-1 text-xs text-rose-700">{fieldError('videoChannel')}</p>
              )}
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Live Thumbnail &amp; Embed Preview
              </span>
              <YouTubeThumb videoId={draft.videoId} title={draft.title} allowEmbed />
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Compliance Readiness</h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">ASIN &amp; Amazon Domain Match</span>
                <span
                  className={
                    !validation.byField.asin && !validation.byField.amazonUrl
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-rose-700'
                  }
                >
                  {!validation.byField.asin && !validation.byField.amazonUrl ? 'Pass' : 'Action needed'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">3D Taxonomy (Band / L1 / L2)</span>
                <span
                  className={
                    !validation.byField.priceRange &&
                    !validation.byField.categorySlug &&
                    !validation.byField.subcategorySlug
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-rose-700'
                  }
                >
                  {!validation.byField.priceRange &&
                  !validation.byField.categorySlug &&
                  !validation.byField.subcategorySlug
                    ? 'Pass'
                    : 'Action needed'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Official Video &amp; Channel</span>
                <span
                  className={
                    !validation.byField.videoId && !validation.byField.videoChannel
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-rose-700'
                  }
                >
                  {!validation.byField.videoId && !validation.byField.videoChannel
                    ? 'Pass'
                    : 'Action needed'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Dual Comparison Specs (10/10)</span>
                <span
                  className={
                    !validation.errors.some(
                      (e) =>
                        e.field.startsWith('simpleSpecs.') ||
                        e.field.startsWith('detailedSpecs.')
                    )
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-rose-700'
                  }
                >
                  {!validation.errors.some(
                    (e) =>
                      e.field.startsWith('simpleSpecs.') || e.field.startsWith('detailedSpecs.')
                  )
                    ? 'Pass'
                    : 'Incomplete'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-600">Associates Text Guard</span>
                <span
                  className={
                    validation.associatesViolationCount === 0
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-rose-700'
                  }
                >
                  {validation.associatesViolationCount === 0
                    ? 'Clean'
                    : `${validation.associatesViolationCount} Violation(s)`}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </form>
  );
}
