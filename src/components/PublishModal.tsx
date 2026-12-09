import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  UploadCloud,
  X,
} from 'lucide-react';
import type { EventWindow, ProductRecord } from '../lib/types';
import { validateEvent, validateProduct } from '../lib/validator';

interface PublishModalProps {
  products: ProductRecord[];
  events: EventWindow[];
  updated: string;
  publishTargetConfigured: boolean;
  hasAssociatesTag: boolean;
  onEditProduct: (p: ProductRecord) => void;
  onPublished: (result: { updated: string; publishedCount: number; message: string }) => void;
  onClose: () => void;
}

export function PublishModal({
  products,
  events,
  updated,
  publishTargetConfigured,
  hasAssociatesTag,
  onEditProduct,
  onPublished,
  onClose,
}: PublishModalProps) {
  const [updatedDate, setUpdatedDate] = useState<string>(
    new Date().toISOString().slice(0, 10) || updated
  );
  const [excludeBlocked, setExcludeBlocked] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    message: string;
    payload: unknown;
  } | null>(null);

  const auditSummary = useMemo(() => {
    const compliant: ProductRecord[] = [];
    const blocked: { product: ProductRecord; errors: string[] }[] = [];

    for (const p of products) {
      const v = validateProduct(p);
      if (v.valid) {
        compliant.push(p);
      } else {
        blocked.push({
          product: p,
          errors: v.errors.map((e) => `${e.label}: ${e.message}`),
        });
      }
    }

    const eventErrors = events
      .map((ev) => ({ ev, check: validateEvent(ev, events, ev.id) }))
      .filter((item) => !item.check.valid);

    return { compliant, blocked, eventErrors };
  }, [products, events]);

  const canPublish =
    auditSummary.eventErrors.length === 0 &&
    (auditSummary.blocked.length === 0 || (excludeBlocked && auditSummary.compliant.length > 0));

  const handlePublish = async () => {
    if (!canPublish) return;
    setPublishing(true);
    setErrorMsg(null);

    try {
      const excludeIds = excludeBlocked
        ? auditSummary.blocked.map((b) => b.product.id)
        : [];
      const resp = await fetch('/api/admin/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updated: updatedDate,
          products,
          events,
          excludeIds,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        updated?: string;
        publishedCount?: number;
        upstream?: { message?: string };
        payload?: unknown;
      };
      if (!resp.ok || !data.ok) {
        setErrorMsg(data.error || 'Publish failed validation.');
        setPublishing(false);
        return;
      }

      const msg =
        data.upstream?.message ||
        `Published ${data.publishedCount} compliant product(s) for ${data.updated}.`;
      setSuccessInfo({ message: msg, payload: data.payload });
      onPublished({
        updated: data.updated || updatedDate,
        publishedCount: data.publishedCount || 0,
        message: msg,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error during publish.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDownloadJson = () => {
    if (!successInfo?.payload) return;
    const blob = new Blob([JSON.stringify(successInfo.payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `trendama-amazon-data-${updatedDate}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Publish to amazon-central (<span className="font-mono text-sm">/api/amazon-data?site=trendama</span>)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Writes validated <code className="font-mono">updated</code> date,{' '}
              <code className="font-mono">products[]</code> (with{' '}
              <code className="font-mono">internalNotes</code> stripped), and{' '}
              <code className="font-mono">events[]</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="border border-slate-200 rounded-lg p-3">
            <div className="text-slate-500">Compliant Products</div>
            <div className="text-xl font-bold text-emerald-700 tabular-nums mt-0.5">
              {auditSummary.compliant.length}
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-3">
            <div className="text-slate-500">Blocked Products</div>
            <div className="text-xl font-bold text-amber-700 tabular-nums mt-0.5">
              {auditSummary.blocked.length}
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-3">
            <div className="text-slate-500">Event Windows</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {events.length}
            </div>
          </div>
        </div>

        {/* Config Notes */}
        <div className="text-xs text-slate-600 space-y-1 bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div>
            <span className="font-semibold">Associates Tag:</span>{' '}
            {hasAssociatesTag
              ? 'Server AMAZON_ASSOCIATES_TAG active'
              : 'No AMAZON_ASSOCIATES_TAG env var set — canonical URLs emit clean /dp/<ASIN> links'}
          </div>
          <div>
            <span className="font-semibold">Target Store:</span>{' '}
            {publishTargetConfigured
              ? 'Remote AMAZON_CENTRAL_PUBLISH_URL + local /api/amazon-data store'
              : 'Local /api/amazon-data?site=trendama store (set AMAZON_CENTRAL_PUBLISH_URL in server env to also push upstream)'}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-slate-700">
            Catalog <code className="font-mono">updated</code> Date:
          </label>
          <input
            type="date"
            value={updatedDate}
            onChange={(e) => setUpdatedDate(e.target.value)}
            className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
          />
        </div>

        {/* Blocked Items List */}
        {auditSummary.blocked.length > 0 && (
          <div className="border border-amber-200 bg-amber-50 rounded-xl p-4 space-y-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
              <div className="text-xs text-amber-900">
                <p className="font-bold">
                  {auditSummary.blocked.length} product(s) fail pre-publish compliance checks
                </p>
                <p className="mt-0.5">
                  Legacy items imported from amazon-central need 2-level taxonomy slugs, exact Amazon URL, and all 10 comparison specs before they can be published.
                </p>
              </div>
            </div>

            <div className="max-h-40 overflow-y-auto divide-y divide-amber-200/70 bg-white border border-amber-200 rounded-lg">
              {auditSummary.blocked.map(({ product, errors }) => (
                <div
                  key={product.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">
                      {product.title || '(Untitled)'}
                    </div>
                    <div className="text-[11px] text-amber-800 truncate">
                      {errors[0]} ({errors.length} issue{errors.length === 1 ? '' : 's'})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditProduct(product);
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Fix in Editor
                  </button>
                </div>
              ))}
            </div>

            {auditSummary.compliant.length > 0 && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-950 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={excludeBlocked}
                  onChange={(e) => setExcludeBlocked(e.target.checked)}
                  className="w-4 h-4 rounded border-amber-400 text-blue-700"
                />
                Exclude {auditSummary.blocked.length} incomplete record(s) and publish only the{' '}
                {auditSummary.compliant.length} compliant product(s)
              </label>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-xs text-rose-800 font-medium">
            {errorMsg}
          </div>
        )}

        {successInfo && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              {successInfo.message}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Validated Payload JSON
              </button>
              <a
                href="/api/amazon-data?site=trendama"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-emerald-800 underline"
              >
                Inspect /api/amazon-data?site=trendama
              </a>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!canPublish || publishing}
            onClick={handlePublish}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            {publishing ? 'Publishing...' : 'Publish Validated Catalog'}
          </button>
        </div>
      </div>
    </div>
  );
}
