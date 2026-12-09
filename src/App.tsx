import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarRange,
  ClipboardCheck,
  FileSpreadsheet,
  Grid3X3,
  Inbox,
  Menu,
  PackagePlus,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import { AuditView, type AuditFilterState } from './components/AuditView';
import { CandidatesView } from './components/CandidatesView';
import { EventsManager } from './components/EventsManager';
import { MatrixView } from './components/MatrixView';
import { ProductEditor } from './components/ProductEditor';
import { PublishModal } from './components/PublishModal';
import { emptyProduct } from './lib/taxonomy';
import type {
  CatalogPayload,
  EventWindow,
  PriceBand,
  ProductRecord,
  WorkspaceView,
} from './lib/types';
import { validateProduct } from './lib/validator';

const NAV_ITEMS: { id: WorkspaceView; label: string; icon: typeof ClipboardCheck }[] = [
  { id: 'audit', label: 'Bulk Audit', icon: ClipboardCheck },
  { id: 'matrix', label: 'Coverage Matrix', icon: Grid3X3 },
  { id: 'editor', label: 'Product Editor', icon: PackagePlus },
  { id: 'events', label: 'Event Windows', icon: CalendarRange },
  { id: 'candidates', label: 'Candidate Queue', icon: Inbox },
];

const VIEW_TITLES: Record<WorkspaceView, string> = {
  audit: 'Bulk Verification & Audit',
  matrix: 'Virtual Cell Matrix',
  editor: 'Product Editor',
  events: 'Event Window Manager',
  candidates: 'Backoffice Candidate Queue',
};

export default function App() {
  const [view, setView] = useState<WorkspaceView>('audit');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [events, setEvents] = useState<EventWindow[]>([]);
  const [updated, setUpdated] = useState<string>(new Date().toISOString().slice(0, 10));
  const [hasAssociatesTag, setHasAssociatesTag] = useState(false);
  const [publishTargetConfigured, setPublishTargetConfigured] = useState(false);

  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [editingIsNew, setEditingIsNew] = useState(false);
  const [showPublishModal, setShowPublishModal] = useState(false);

  const [auditFilter, setAuditFilter] = useState<AuditFilterState>({
    search: '',
    categorySlug: '',
    subcategorySlug: '',
    priceRange: '',
    status: 'all',
  });

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const resp = await fetch('/api/admin/catalog');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as CatalogPayload;
      setProducts(Array.isArray(data.products) ? data.products : []);
      setEvents(Array.isArray(data.events) ? data.events : []);
      setUpdated(data.updated || new Date().toISOString().slice(0, 10));
      setHasAssociatesTag(Boolean(data.hasAssociatesTag));
      setPublishTargetConfigured(Boolean(data.publishTargetConfigured));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 4000);
  };

  const handleSyncFromUpstream = async () => {
    setSyncing(true);
    try {
      const resp = await fetch('/api/admin/catalog/sync', { method: 'POST' });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        products?: ProductRecord[];
        events?: EventWindow[];
        updated?: string;
      };
      if (!resp.ok || !data.ok) {
        showToast(data.error || 'Sync failed.');
        return;
      }
      setProducts(data.products || []);
      setEvents(data.events || []);
      if (data.updated) setUpdated(data.updated);
      showToast(`Synced ${data.products?.length ?? 0} products from amazon-central.`);
    } catch {
      showToast('Could not reach amazon-central.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveProduct = async (
    product: ProductRecord
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const resp = await fetch('/api/admin/product', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(product),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        product?: ProductRecord;
        updated?: string;
      };
      if (!resp.ok || !data.ok || !data.product) {
        return { ok: false, error: data.error || 'Validation failed.' };
      }

      const saved = data.product;
      setProducts((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev];
      });
      if (data.updated) setUpdated(data.updated);
      setEditingProduct(saved);
      setEditingIsNew(false);
      showToast(`Saved "${saved.title}" (${saved.asin}).`);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error.',
      };
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      const resp = await fetch(`/api/admin/product/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!resp.ok) return;
      setProducts((prev) => prev.filter((p) => p.id !== id));
      setEditingProduct(null);
      setView('audit');
      showToast('Product removed from catalog.');
    } catch {
      showToast('Failed to delete product.');
    }
  };

  const handleSaveEvents = async (
    nextEvents: EventWindow[]
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const resp = await fetch('/api/admin/events', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: nextEvents }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        events?: EventWindow[];
      };
      if (!resp.ok || !data.ok) {
        return { ok: false, error: data.error || 'Failed to save events.' };
      }
      setEvents(data.events || nextEvents);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error.',
      };
    }
  };

  const openNewProduct = (prefill?: Partial<ProductRecord>) => {
    const base = emptyProduct();
    setEditingProduct({ ...base, ...prefill });
    setEditingIsNew(true);
    setView('editor');
  };

  const openEditProduct = (product: ProductRecord) => {
    setEditingProduct(product);
    setEditingIsNew(false);
    setView('editor');
  };

  const compliantCount = useMemo(
    () => products.filter((p) => validateProduct(p).valid).length,
    [products]
  );

  const handleNavClick = (target: WorkspaceView) => {
    if (target === 'editor' && !editingProduct) {
      setEditingProduct(emptyProduct());
      setEditingIsNew(true);
    }
    setView(target);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar (248px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-62 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Trendama Admin
          </span>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-900"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3 text-xs">
          <div className="space-y-1.5 text-slate-600">
            <div className="flex items-center justify-between">
              <span>Catalog Updated</span>
              <span className="font-mono tabular-nums text-slate-900">{updated}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Total Products</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {products.length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Compliance Pass</span>
              <span className="font-mono tabular-nums font-semibold text-emerald-700">
                {compliantCount}/{products.length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Active Events</span>
              <span className="font-mono tabular-nums text-slate-900">{events.length}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncFromUpstream}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Reload Live Catalog'}
          </button>

          <a
            href="/api/amazon-data?site=trendama"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-mono text-slate-500 hover:text-slate-900 hover:underline whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            /api/amazon-data?site=trendama
          </a>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumbs left, 1 primary CTA right */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-semibold text-slate-700 whitespace-nowrap">
                Trendama
              </span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {VIEW_TITLES[view]}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowPublishModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            Publish Catalog
          </button>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1320px] w-full mx-auto">
          {toast && (
            <div className="mb-4 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg flex items-center justify-between gap-3">
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {loadError && (
            <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium px-4 py-3 rounded-xl">
              Error loading catalog: {loadError}
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : view === 'audit' ? (
            <AuditView
              products={products}
              filter={auditFilter}
              onFilterChange={setAuditFilter}
              onEdit={openEditProduct}
              onCreateNew={() => openNewProduct()}
            />
          ) : view === 'matrix' ? (
            <MatrixView
              products={products}
              onDrillDown={(cell) => {
                setAuditFilter({
                  search: '',
                  categorySlug: cell.categorySlug,
                  subcategorySlug: cell.subcategorySlug,
                  priceRange: cell.priceRange || '',
                  status: 'all',
                });
                setView('audit');
              }}
              onCreateInCell={(prefill: {
                categorySlug: string;
                subcategorySlug: string;
                priceRange: PriceBand;
              }) => {
                openNewProduct(prefill);
              }}
              onNavigateToCandidates={() => {
                setView('candidates');
              }}
              onRefreshCatalog={() => {
                void loadCatalog();
              }}
            />
          ) : view === 'editor' ? (
            <ProductEditor
              key={editingProduct?.id || 'new'}
              initialProduct={editingProduct || emptyProduct()}
              events={events}
              hasAssociatesTag={hasAssociatesTag}
              isNew={editingIsNew}
              onSave={handleSaveProduct}
              onDelete={editingIsNew ? undefined : handleDeleteProduct}
              onCancel={() => setView('audit')}
            />
          ) : view === 'events' ? (
            <EventsManager
              events={events}
              products={products}
              onSaveEvents={handleSaveEvents}
            />
          ) : (
            <CandidatesView
              onPromoteCandidate={(prefill) => {
                openNewProduct(prefill);
              }}
            />
          )}
        </main>
      </div>

      {showPublishModal && (
        <PublishModal
          products={products}
          events={events}
          updated={updated}
          publishTargetConfigured={publishTargetConfigured}
          hasAssociatesTag={hasAssociatesTag}
          onEditProduct={openEditProduct}
          onPublished={(res) => {
            setUpdated(res.updated);
            showToast(res.message);
          }}
          onClose={() => setShowPublishModal(false)}
        />
      )}
    </div>
  );
}
