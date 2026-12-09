import { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { EventWindow, ProductRecord } from '../lib/types';
import { validateEvent } from '../lib/validator';

interface EventsManagerProps {
  events: EventWindow[];
  products: ProductRecord[];
  onSaveEvents: (nextEvents: EventWindow[]) => Promise<{ ok: boolean; error?: string }>;
}

const BLANK_EVENT: EventWindow = {
  id: '',
  name: '',
  start: '2026-12-01',
  end: '2026-12-31',
  bg: '#1F4D36',
  ink: '#FFF6EE',
  accent: '#E5574B',
};

export function EventsManager({ events, products, onSaveEvents }: EventsManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [draft, setDraft] = useState<EventWindow>(BLANK_EVENT);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const productCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of products) {
      if (p.event) map[p.event] = (map[p.event] || 0) + 1;
    }
    return map;
  }, [products]);

  const validation = useMemo(
    () => validateEvent(draft, events, isCreating ? undefined : editingId || undefined),
    [draft, events, isCreating, editingId]
  );

  const startCreate = () => {
    setIsCreating(true);
    setEditingId(null);
    setDraft({ ...BLANK_EVENT });
    setStatusMsg(null);
  };

  const startEdit = (ev: EventWindow) => {
    setIsCreating(false);
    setEditingId(ev.id);
    setDraft({ ...ev });
    setStatusMsg(null);
  };

  const cancelEdit = () => {
    setIsCreating(false);
    setEditingId(null);
    setStatusMsg(null);
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) return;

    const clean: EventWindow = {
      ...draft,
      id: draft.id.trim().toLowerCase(),
      name: draft.name.trim(),
    };

    const next = isCreating
      ? [...events, clean]
      : events.map((ev) => (ev.id === editingId ? clean : ev));

    setSaving(true);
    const res = await onSaveEvents(next);
    setSaving(false);
    if (!res.ok) {
      setStatusMsg({ kind: 'err', text: res.error || 'Failed to save event.' });
      return;
    }
    setIsCreating(false);
    setEditingId(null);
    setStatusMsg({ kind: 'ok', text: `Saved event "${clean.name}".` });
  };

  const handleDelete = async (id: string) => {
    const next = events.filter((e) => e.id !== id);
    setSaving(true);
    const res = await onSaveEvents(next);
    setSaving(false);
    if (!res.ok) {
      setStatusMsg({ kind: 'err', text: res.error || 'Failed to delete event.' });
      return;
    }
    if (editingId === id) cancelEdit();
    setStatusMsg({ kind: 'ok', text: `Removed event "${id}".` });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-5 py-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Seasonal Event Window Manager</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure seasonal promo windows, date ranges (start &le; end), and banner hex palettes.
          </p>
        </div>

        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Event Window
        </button>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-medium border flex items-center gap-2 ${
            statusMsg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {statusMsg.text}
        </div>
      )}

      {(isCreating || editingId) && (
        <form
          onSubmit={handleSaveDraft}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">
              {isCreating ? 'Create Seasonal Event' : `Edit Event: ${editingId}`}
            </h3>
            <button
              type="button"
              onClick={cancelEdit}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Event ID (slug) <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={draft.id}
                disabled={!isCreating}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                  }))
                }
                placeholder="valentines"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {validation.errors.id && (
                <p className="mt-1 text-xs text-rose-700">{validation.errors.id}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Display Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Valentine's Day picks"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {validation.errors.name && (
                <p className="mt-1 text-xs text-rose-700">{validation.errors.name}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Start Date <span className="text-rose-600">*</span>
              </label>
              <input
                type="date"
                value={draft.start}
                onChange={(e) => setDraft((prev) => ({ ...prev, start: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {validation.errors.start && (
                <p className="mt-1 text-xs text-rose-700">{validation.errors.start}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                End Date <span className="text-rose-600">*</span>
              </label>
              <input
                type="date"
                value={draft.end}
                onChange={(e) => setDraft((prev) => ({ ...prev, end: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {validation.errors.end && (
                <p className="mt-1 text-xs text-rose-700">{validation.errors.end}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {(
              [
                { key: 'bg', label: 'Background Hex (bg)' },
                { key: 'ink', label: 'Text Hex (ink)' },
                { key: 'accent', label: 'Accent Hex (accent)' },
              ] as const
            ).map((colorField) => (
              <div key={colorField.key}>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {colorField.label}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={/^#[0-9A-Fa-f]{6}$/.test(draft[colorField.key]) ? draft[colorField.key] : '#000000'}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        [colorField.key]: e.target.value.toUpperCase(),
                      }))
                    }
                    className="w-10 h-9 p-0.5 border border-slate-300 rounded-lg bg-white cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={draft[colorField.key]}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        [colorField.key]: e.target.value.toUpperCase(),
                      }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                {validation.errors[colorField.key] && (
                  <p className="mt-1 text-xs text-rose-700">
                    {validation.errors[colorField.key]}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Live Banner Preview */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-600">Live Banner Preview</span>
            <div
              className="rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 border border-slate-200"
              style={{
                backgroundColor: draft.bg,
                color: draft.ink,
              }}
            >
              <div>
                <div className="text-sm font-bold">{draft.name || 'Event Title'}</div>
                <div className="text-xs opacity-80 font-mono tabular-nums">
                  {draft.start} &rarr; {draft.end}
                </div>
              </div>
              <span
                className="px-3 py-1.5 rounded-lg text-xs font-bold"
                style={{
                  backgroundColor: draft.accent,
                  color: '#FFFFFF',
                }}
              >
                Shop {draft.name || 'Event'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={cancelEdit}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!validation.valid || saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Event'}
            </button>
          </div>
        </form>
      )}

      {/* Existing Events List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[720px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
              <th className="py-3 px-4">Event</th>
              <th className="py-3 px-3">Date Window</th>
              <th className="py-3 px-3">Palette</th>
              <th className="py-3 px-3 text-right">Assigned Picks</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {events.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-500">
                  No seasonal events configured yet.
                </td>
              </tr>
            ) : (
              events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{ev.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">{ev.id}</div>
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {ev.start} &rarr; {ev.end}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2 font-mono text-[11px] text-slate-600">
                      <span
                        className="inline-block w-4 h-4 rounded border border-slate-300"
                        style={{ backgroundColor: ev.bg }}
                        title={`bg: ${ev.bg}`}
                      />
                      <span
                        className="inline-block w-4 h-4 rounded border border-slate-300"
                        style={{ backgroundColor: ev.ink }}
                        title={`ink: ${ev.ink}`}
                      />
                      <span
                        className="inline-block w-4 h-4 rounded border border-slate-300"
                        style={{ backgroundColor: ev.accent }}
                        title={`accent: ${ev.accent}`}
                      />
                      <span>{ev.bg}</span>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {productCounts[ev.id] || 0}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(ev)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ev.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
