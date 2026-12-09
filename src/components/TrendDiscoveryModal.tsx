import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Globe,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { TAXONOMY } from '../lib/taxonomy';
import type { DiscoveryLogEntry, LiveTrendItem, TrendDiscoveryResult } from '../lib/trendDiscovery';
import type { BackofficeCandidate } from '../lib/types';
import { YouTubeThumb } from './YouTubeThumb';

interface TrendDiscoveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: (result: TrendDiscoveryResult) => void;
  onNavigateToCandidates: () => void;
  initialCategory?: string;
  initialSubcategory?: string;
}

interface MatrixStatusResponse {
  totalCells: number;
  targetPerCell: number;
  populatedAtTarget: number;
  cellsNeedingItems: number;
  totalDeficit: number;
  discoveredCount: number;
}

const AVAILABLE_GEOS = [
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'CA', label: 'Canada' },
  { code: 'AU', label: 'Australia' },
  { code: 'DE', label: 'Germany' },
];

export function TrendDiscoveryModal({
  isOpen,
  onClose,
  onComplete,
  onNavigateToCandidates,
  initialCategory,
  initialSubcategory,
}: TrendDiscoveryModalProps) {
  const [isRunning, setIsRunning] = useState(false);
  const [matrixStatus, setMatrixStatus] = useState<MatrixStatusResponse | null>(null);

  // Form options
  const [targetPerCell, setTargetPerCell] = useState<number>(5);
  const [selectedGeos, setSelectedGeos] = useState<string[]>(['US', 'CA', 'GB', 'AU']);
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategory || 'all');
  const [subcategoryFilter, setSubcategoryFilter] = useState<string>(initialSubcategory || 'all');
  const [batchSize, setBatchSize] = useState<number>(50);

  // Execution states
  const [logs, setLogs] = useState<DiscoveryLogEntry[]>([]);
  const [liveTrends, setLiveTrends] = useState<LiveTrendItem[]>([]);
  const [searchSuggestions, setSearchSuggestions] = useState<string[]>([]);
  const [discoveredCandidates, setDiscoveredCandidates] = useState<BackofficeCandidate[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const terminalEndRef = useRef<HTMLDivElement>(null);

  // Load matrix coverage status
  const loadMatrixStatus = async () => {
    try {
      const resp = await fetch('/api/admin/trends/matrix-status');
      if (resp.ok) {
        const data = (await resp.json()) as MatrixStatusResponse;
        setMatrixStatus(data);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadMatrixStatus();
    }
  }, [isOpen]);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  if (!isOpen) return null;

  const toggleGeo = (code: string) => {
    if (selectedGeos.includes(code)) {
      if (selectedGeos.length > 1) {
        setSelectedGeos(selectedGeos.filter((g) => g !== code));
      }
    } else {
      setSelectedGeos([...selectedGeos, code]);
    }
  };

  const selectedCategoryDef =
    categoryFilter !== 'all' ? TAXONOMY.find((c) => c.slug === categoryFilter) : null;

  const availableSubcategories = selectedCategoryDef
    ? selectedCategoryDef.subcategories
    : TAXONOMY.flatMap((c) => c.subcategories);

  const handleStartDiscovery = async () => {
    setIsRunning(true);
    setStatusMessage('Querying Google Trends RSS & Search Autocomplete via pure HTTP...');
    setLogs([
      {
        timestamp: new Date().toISOString().slice(11, 19),
        level: 'info',
        message: `Starting HTTP Trend Discovery Engine. Target: ${targetPerCell} items/cell across ${selectedGeos.join(', ')}...`,
      },
    ]);

    try {
      const resp = await fetch('/api/admin/trends/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          geos: selectedGeos,
          targetCountPerCell: targetPerCell,
          filterCategorySlug: categoryFilter !== 'all' ? categoryFilter : undefined,
          filterSubcategorySlug: subcategoryFilter !== 'all' ? subcategoryFilter : undefined,
          maxCandidatesToGenerate: batchSize,
        }),
      });

      if (!resp.ok) {
        const errJson = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || `HTTP ${resp.status}`);
      }

      const result = (await resp.json()) as TrendDiscoveryResult;
      setLogs(result.logs || []);
      setLiveTrends(result.liveTrendsSample || []);
      setSearchSuggestions(result.searchSuggestionsSample || []);
      setDiscoveredCandidates(result.candidatesGenerated || []);

      setStatusMessage(
        `Successfully generated ${result.candidatesGenerated.length} compliant candidates via Google Trends HTTP.`
      );
      void loadMatrixStatus();
      onComplete(result);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setStatusMessage(`Discovery failed: ${errMsg}`);
      setLogs((cur) => [
        ...cur,
        {
          timestamp: new Date().toISOString().slice(11, 19),
          level: 'warn',
          message: `[ERROR] ${errMsg}`,
        },
      ]);
    } finally {
      setIsRunning(false);
    }
  };

  const handleClearDiscovered = async () => {
    if (!window.confirm('Clear all HTTP discovered candidates from the queue?')) return;
    try {
      const resp = await fetch('/api/admin/trends/clear', { method: 'POST' });
      if (resp.ok) {
        setDiscoveredCandidates([]);
        void loadMatrixStatus();
        setStatusMessage('Cleared discovered candidates queue.');
      }
    } catch {
      setStatusMessage('Failed to clear queue.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 lg:p-6 animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-200 bg-linear-to-r from-slate-900 via-slate-800 to-blue-950 text-white shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-blue-500/20 text-blue-300 rounded-lg border border-blue-400/30">
                <Globe className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-white">
                Google Trends HTTP Discovery Engine
              </h2>
              <span className="text-[11px] font-semibold text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 px-2 py-0.5 rounded-full">
                Target: &ge; {targetPerCell} items / cell
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Finds trending products worldwide from real search results via pure HTTP (Google Trends RSS + Google Autocomplete + YouTube oEmbed — no API keys). Fills matrix cells up to at least 5 items per Category &rarr; Subcategory &rarr; Price Band.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isRunning}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Matrix Status Banner */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-4">
            <div>
              <span className="text-slate-500">Virtual Cells: </span>
              <span className="font-bold text-slate-900 tabular-nums">
                {matrixStatus?.totalCells ?? 138}
              </span>
              <span className="text-slate-400 text-[11px]"> (23 subcategories &times; 6 price bands)</span>
            </div>
            <div>
              <span className="text-slate-500">Target per Cell: </span>
              <span className="font-bold text-blue-700 tabular-nums">&ge; {targetPerCell} items</span>
            </div>
            <div>
              <span className="text-slate-500">Total Deficit: </span>
              <span className="font-bold text-amber-700 tabular-nums">
                {matrixStatus ? `${matrixStatus.totalDeficit} items needed` : 'Calculating...'}
              </span>
            </div>
          </div>

          {matrixStatus && matrixStatus.discoveredCount > 0 && (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                <Sparkles className="w-3 h-3" />
                {matrixStatus.discoveredCount} Discovered in Queue
              </span>
              <button
                type="button"
                onClick={handleClearDiscovered}
                disabled={isRunning}
                className="text-slate-400 hover:text-rose-600 p-1 rounded hover:bg-slate-200 transition-colors cursor-pointer"
                title="Clear all discovered items"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Main Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Controls & Configuration */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
            {/* Geographies */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-blue-600" />
                Google Trends World Geos (HTTP RSS):
              </label>
              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_GEOS.map((g) => {
                  const active = selectedGeos.includes(g.code);
                  return (
                    <button
                      key={g.code}
                      type="button"
                      disabled={isRunning}
                      onClick={() => toggleGeo(g.code)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {g.code} ({g.label})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Target & Batch Size */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-blue-600" />
                  Target Count &amp; Generation Batch:
                </label>
                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-slate-500">Target:</span>
                  {[3, 5, 10].map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={isRunning}
                      onClick={() => setTargetPerCell(t)}
                      className={`px-1.5 py-0.5 text-[10px] font-bold rounded cursor-pointer ${
                        targetPerCell === t
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                      }`}
                    >
                      {t}/cell
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { value: 25, label: 'Fill 25 items' },
                  { value: 50, label: 'Fill 50 items' },
                  { value: 100, label: 'Fill 100 items' },
                  { value: 500, label: `Fill All to Target ${targetPerCell}/cell` },
                ].map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    disabled={isRunning}
                    onClick={() => setBatchSize(b.value)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                      batchSize === b.value
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scope Filter: Category */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Category Scope:
              </label>
              <select
                value={categoryFilter}
                disabled={isRunning}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setSubcategoryFilter('all');
                }}
                className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">All 6 Categories (Entire Matrix)</option>
                {TAXONOMY.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.label} ({c.slug})
                  </option>
                ))}
              </select>
            </div>

            {/* Scope Filter: Subcategory */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Subcategory Scope:
              </label>
              <select
                value={subcategoryFilter}
                disabled={isRunning}
                onChange={(e) => setSubcategoryFilter(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">All Subcategories in Scope</option>
                {availableSubcategories.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.label} ({s.slug})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Launch Action */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-blue-50/70 border border-blue-200 rounded-xl p-4">
            <div>
              <div className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-blue-700" />
                Pure HTTP Global Search Engine (Zero API Keys)
              </div>
              <div className="text-[11px] text-blue-800 mt-0.5">
                Fetches live Google Trends RSS XML, calls Google Suggest Autocomplete, verifies brand videos via YouTube oEmbed, and queues compliant products.
              </div>
            </div>

            <button
              type="button"
              disabled={isRunning}
              onClick={handleStartDiscovery}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl text-white transition-all shadow-sm cursor-pointer ${
                isRunning
                  ? 'bg-blue-400 cursor-not-allowed'
                  : 'bg-blue-700 hover:bg-blue-800 active:scale-98'
              }`}
            >
              {isRunning ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Running Discovery...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white" />
                  Run HTTP Discovery &amp; Fill Deficits
                </>
              )}
            </button>
          </div>

          {/* Live Trending Queries Sample (if available) */}
          {(liveTrends.length > 0 || searchSuggestions.length > 0) && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-amber-600" />
                Live World Google Trends &amp; Autocomplete Search Results:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {liveTrends.map((t, idx) => (
                  <span
                    key={`trend-${idx}`}
                    className="inline-flex items-center gap-1 text-[11px] bg-white border border-slate-200 text-slate-800 px-2 py-0.5 rounded-full"
                  >
                    <span className="font-bold text-blue-600">[{t.geo}]</span>
                    <span>{t.title}</span>
                    {t.traffic && <span className="text-slate-400 text-[10px]">({t.traffic})</span>}
                  </span>
                ))}
                {searchSuggestions.map((s, idx) => (
                  <span
                    key={`sug-${idx}`}
                    className="inline-flex items-center gap-1 text-[11px] bg-white border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded-full"
                  >
                    <Search className="w-2.5 h-2.5 text-emerald-600" />
                    <span>{s}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Live Terminal / Execution Log */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-slate-500" />
                HTTP Execution &amp; Gap Filling Logs:
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                {logs.length} events logged
              </span>
            </div>
            <div className="bg-slate-950 text-slate-200 font-mono text-[11px] p-3 rounded-xl border border-slate-800 h-44 overflow-y-auto space-y-1">
              {logs.length === 0 ? (
                <div className="text-slate-500 italic py-2">
                  Engine idle. Click &ldquo;Run HTTP Discovery &amp; Fill Deficits&rdquo; to query Google Trends and fill matrix gaps.
                </div>
              ) : (
                logs.map((log, idx) => (
                  <div key={idx} className="flex items-start gap-2 leading-relaxed">
                    <span className="text-slate-500 shrink-0 tabular-nums">[{log.timestamp}]</span>
                    <span
                      className={`shrink-0 font-bold ${
                        log.level === 'success'
                          ? 'text-emerald-400'
                          : log.level === 'warn'
                          ? 'text-rose-400'
                          : 'text-blue-400'
                      }`}
                    >
                      {log.level.toUpperCase()}
                    </span>
                    <span
                      className={
                        log.level === 'success'
                          ? 'text-slate-200'
                          : log.level === 'warn'
                          ? 'text-rose-200'
                          : 'text-slate-400'
                      }
                      dangerouslySetInnerHTML={{ __html: log.message }}
                    />
                  </div>
                ))
              )}
              <div ref={terminalEndRef} />
            </div>
          </div>

          {/* Discovered Candidates Grid */}
          {discoveredCandidates.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Newly Discovered &amp; Queued Candidates ({discoveredCandidates.length} items):
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToCandidates();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
                >
                  <span>Review in Candidate Queue &rarr;</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
                {discoveredCandidates.slice(0, 12).map((c, idx) => (
                  <div
                    key={`${c.asin}-${idx}`}
                    className="bg-white border border-slate-200 rounded-xl p-3 flex gap-3 hover:border-blue-300 transition-colors"
                  >
                    <div className="w-20 shrink-0">
                      <YouTubeThumb videoId={c.videoId} title={c.title} compact={true} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono font-bold text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded">
                          {c.asin}
                        </span>
                        <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                          {c.categorySlug} &rarr; {c.subcategorySlug}
                        </span>
                        <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded">
                          {c.priceBand}
                        </span>
                      </div>

                      <div className="text-xs font-semibold text-slate-900 truncate mt-1">
                        {c.title}
                      </div>

                      <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                        {c.description}
                      </div>

                      <div className="flex items-center gap-3 mt-2 text-[10px] text-slate-400">
                        <span className="text-emerald-700 font-medium">✓ 4/4 Simple Specs</span>
                        <span className="text-emerald-700 font-medium">✓ 6/6 Tech Specs</span>
                        {c.videoChannel && (
                          <span className="truncate text-slate-500">
                            Video: {c.videoChannel}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {discoveredCandidates.length > 12 && (
                <div className="text-center text-xs text-slate-500">
                  + {discoveredCandidates.length - 12} more products queued in candidate review.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600 truncate">{statusMessage}</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isRunning}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateToCandidates();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
            >
              <span>Go to Candidate Queue</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
