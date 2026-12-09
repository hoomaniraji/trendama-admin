import express, { type Request, type Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PRICE_BANDS,
  TAXONOMY,
  buildCanonicalAmazonUrl,
  classifyProductTaxonomy,
  deriveLegacyCategory,
  parseAmazonUrl,
  stripAmazonTagParam,
} from './src/lib/taxonomy.ts';
import { CATALOG_ENRICHMENT, getFallbackEnrichment } from './src/lib/catalogEnrichment.ts';
import type {
  BackofficeCandidate,
  CatalogPayload,
  EventWindow,
  ProductRecord,
} from './src/lib/types.ts';
import { validateEvent, validateProduct } from './src/lib/validator.ts';
import {
  runMatrixDiscoveryAlgorithm,
  type TrendDiscoveryOptions,
} from './src/lib/trendDiscovery.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const AMAZON_CENTRAL_READ_URL =
  process.env.AMAZON_CENTRAL_READ_URL ||
  'https://amazon-central-ten.vercel.app/api/amazon-data?site=trendama';
const AMAZON_CENTRAL_PUBLISH_URL = (process.env.AMAZON_CENTRAL_PUBLISH_URL || '').trim();
const AMAZON_CENTRAL_API_KEY = (process.env.AMAZON_CENTRAL_API_KEY || '').trim();
const AMAZON_ASSOCIATES_TAG = (process.env.AMAZON_ASSOCIATES_TAG || '').trim();

const SHEET_CSV_URL =
  process.env.SHEET_CSV_URL ||
  'https://docs.google.com/spreadsheets/d/1GS4OcsDdo6k7YQSVIyKafgiPQDGyCVhE3l8Qmt6MG0Y/gviz/tq?tqx=out:csv&sheet=Candidates';
const APPS_SCRIPT_URL =
  process.env.APPS_SCRIPT_URL ||
  'https://script.google.com/macros/s/AKfycbwxH__l5IW5G31e6Q7DWqyOLHRCCKhaYKdo8XFyLCWDGtT84qH_LM1p2uTDz8gQdmb-bA/exec';

const DATA_DIR = path.join(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'admin-store.json');
const PUBLISHED_FILE = path.join(DATA_DIR, 'published-amazon-data.json');
const DISCOVERED_CANDIDATES_FILE = path.join(DATA_DIR, 'discovered-candidates.json');

async function readDiscoveredCandidates(): Promise<BackofficeCandidate[]> {
  try {
    const raw = await fs.readFile(DISCOVERED_CANDIDATES_FILE, 'utf-8');
    return JSON.parse(raw) as BackofficeCandidate[];
  } catch {
    return [];
  }
}

async function saveDiscoveredCandidates(list: BackofficeCandidate[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const seenAsin = new Set<string>();
  const seenTitle = new Set<string>();
  const uniqueList: BackofficeCandidate[] = [];
  for (const c of list) {
    const asin = (c.asin || '').trim().toUpperCase();
    const title = (c.title || '').trim().toLowerCase();
    if ((asin && seenAsin.has(asin)) || (title && seenTitle.has(title))) {
      continue;
    }
    if (asin) seenAsin.add(asin);
    if (title) seenTitle.add(title);
    uniqueList.push(c);
  }
  await fs.writeFile(DISCOVERED_CANDIDATES_FILE, JSON.stringify(uniqueList, null, 2), 'utf-8');
}

interface StoreState {
  updated: string;
  products: ProductRecord[];
  events: EventWindow[];
  categories: unknown[];
  lastPublishedAt: string | null;
  lastPublishedPayload: Record<string, unknown> | null;
}

const DEFAULT_EVENTS: EventWindow[] = [
  {
    id: 'christmas',
    name: 'Christmas picks',
    start: '2026-11-01',
    end: '2026-12-26',
    bg: '#1F4D36',
    ink: '#FFF6EE',
    accent: '#E5574B',
  },
  {
    id: 'blackfriday',
    name: 'Black Friday picks',
    start: '2026-11-20',
    end: '2026-11-30',
    bg: '#1A1A20',
    ink: '#FFF3C4',
    accent: '#FFC53D',
  },
  {
    id: 'valentines',
    name: "Valentine's Day picks",
    start: '2027-01-25',
    end: '2027-02-15',
    bg: '#F9DCE4',
    ink: '#5A1630',
    accent: '#D43D6B',
  },
];

let store: StoreState = {
  updated: new Date().toISOString().slice(0, 10),
  products: [],
  events: DEFAULT_EVENTS,
  categories: [],
  lastPublishedAt: null,
  lastPublishedPayload: null,
};

function normalizeIncomingProduct(
  raw: Record<string, unknown>,
  index: number,
  enrichLegacy = true
): ProductRecord {
  const asin = String(raw.asin || '').trim().toUpperCase();
  const rawUrl = String(raw.amazonUrl || raw.url || '').trim();
  const cleanedAmazonUrl = rawUrl
    ? stripAmazonTagParam(rawUrl)
    : asin
      ? `https://www.amazon.com/dp/${asin}`
      : '';

  let categorySlug = String(raw.categorySlug || '').trim();
  let subcategorySlug = String(raw.subcategorySlug || '').trim();
  const rawLegacy = String(raw.category || '').trim();
  if (enrichLegacy && (!categorySlug || !subcategorySlug)) {
    const classified = classifyProductTaxonomy({
      asin,
      title: String(raw.title || ''),
      description: String(raw.why || ''),
      legacyCategory: rawLegacy,
    });
    if (!categorySlug) categorySlug = classified.categorySlug;
    if (!subcategorySlug) subcategorySlug = classified.subcategorySlug;
  }
  const legacyCategory = deriveLegacyCategory(categorySlug, subcategorySlug, rawLegacy);

  const simpleRaw = (raw.simpleSpecs as Record<string, unknown>) || {};
  const detailedRaw = (raw.detailedSpecs as Record<string, unknown>) || {};
  const videoId = String(raw.videoId || '').trim();

  const brand = String(raw.brand || '').trim();
  const title = String(raw.title || '').trim();
  const enrichment = enrichLegacy
    ? CATALOG_ENRICHMENT[asin] || getFallbackEnrichment(title, brand)
    : undefined;

  const simpleSpecs = {
    bestFor: String(simpleRaw.bestFor || '').trim() || (enrichment?.simpleSpecs.bestFor ?? ''),
    standoutFeature:
      String(simpleRaw.standoutFeature || '').trim() ||
      (enrichment?.simpleSpecs.standoutFeature ?? ''),
    easeOfUse: String(simpleRaw.easeOfUse || '').trim() || (enrichment?.simpleSpecs.easeOfUse ?? ''),
    portability:
      String(simpleRaw.portability || '').trim() || (enrichment?.simpleSpecs.portability ?? ''),
  };

  const detailedSpecs = {
    dimensionsWeight:
      String(detailedRaw.dimensionsWeight || '').trim() ||
      (enrichment?.detailedSpecs.dimensionsWeight ?? ''),
    powerOrBattery:
      String(detailedRaw.powerOrBattery || '').trim() ||
      (enrichment?.detailedSpecs.powerOrBattery ?? ''),
    material:
      String(detailedRaw.material || '').trim() || (enrichment?.detailedSpecs.material ?? ''),
    capacityOrSize:
      String(detailedRaw.capacityOrSize || '').trim() ||
      (enrichment?.detailedSpecs.capacityOrSize ?? ''),
    includedInBox:
      String(detailedRaw.includedInBox || '').trim() ||
      (enrichment?.detailedSpecs.includedInBox ?? ''),
    warranty:
      String(detailedRaw.warranty || '').trim() || (enrichment?.detailedSpecs.warranty ?? ''),
  };

  const rawWhy = String(raw.why || '').trim();
  const rawBadge = String(raw.badge || '').trim();
  const rawNotes = String(raw.internalNotes || '').trim();

  const why = enrichLegacy && enrichment?.why ? enrichment.why : rawWhy;
  const badge = enrichLegacy && enrichment?.badge ? enrichment.badge : rawBadge;
  const internalNotes =
    rawNotes || (enrichLegacy && enrichment?.internalNotes ? enrichment.internalNotes : '');

  return {
    id: String(raw.id || asin || `prod_${index}_${Date.now()}`),
    asin,
    amazonUrl: cleanedAmazonUrl,
    brand,
    title,
    priceRange: (String(raw.priceRange || '').trim() as ProductRecord['priceRange']) || '',
    categorySlug,
    subcategorySlug,
    category: legacyCategory,
    videoId,
    videoChannel: String(raw.videoChannel || '').trim(),
    image:
      String(raw.image || '').trim() ||
      (videoId ? `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg` : ''),
    url: asin
      ? AMAZON_ASSOCIATES_TAG
        ? buildCanonicalAmazonUrl(asin, AMAZON_ASSOCIATES_TAG)
        : `https://www.amazon.com/dp/${asin}`
      : cleanedAmazonUrl,
    badge,
    why,
    hot: Boolean(raw.hot),
    event: raw.event ? String(raw.event) : null,
    keywords: Array.isArray(raw.keywords)
      ? raw.keywords.map((k) => String(k).trim()).filter(Boolean)
      : [],
    source: String(raw.source || '').trim(),
    internalNotes,
    simpleSpecs,
    detailedSpecs,
  };
}

function toPublicProduct(p: ProductRecord): Record<string, unknown> {
  const asin = p.asin.trim().toUpperCase();
  const parsed = parseAmazonUrl(p.amazonUrl);
  const effectiveAsin = asin || parsed.asin;
  const publicUrl = effectiveAsin
    ? AMAZON_ASSOCIATES_TAG
      ? buildCanonicalAmazonUrl(effectiveAsin, AMAZON_ASSOCIATES_TAG)
      : `https://www.amazon.com/dp/${effectiveAsin}`
    : stripAmazonTagParam(p.amazonUrl);

  const legacyCategory = deriveLegacyCategory(p.categorySlug, p.subcategorySlug, p.category);

  // internalNotes is deliberately excluded from public payloads
  return {
    asin: effectiveAsin,
    amazonUrl: stripAmazonTagParam(p.amazonUrl),
    brand: p.brand.trim(),
    title: p.title.trim(),
    category: legacyCategory,
    categorySlug: p.categorySlug,
    subcategorySlug: p.subcategorySlug,
    priceRange: p.priceRange,
    badge: p.badge.trim(),
    hot: Boolean(p.hot),
    why: p.why.trim(),
    source: p.source?.trim() || '',
    videoId: p.videoId.trim(),
    videoChannel: p.videoChannel.trim(),
    image: p.videoId
      ? `https://i.ytimg.com/vi/${p.videoId.trim()}/maxresdefault.jpg`
      : p.image || '',
    url: publicUrl,
    event: p.event || null,
    keywords: p.keywords,
    simpleSpecs: p.simpleSpecs,
    detailedSpecs: p.detailedSpecs,
  };
}

async function persistStore(): Promise<void> {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Could not persist admin store to disk:', err);
  }
}

async function fetchUpstreamCatalog(): Promise<boolean> {
  try {
    const resp = await fetch(AMAZON_CENTRAL_READ_URL, {
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as {
      updated?: string;
      products?: Record<string, unknown>[];
      events?: EventWindow[];
      categories?: unknown[];
    };
    const products = Array.isArray(data.products)
      ? data.products.map((p, idx) => normalizeIncomingProduct(p, idx))
      : [];
    const events = Array.isArray(data.events) && data.events.length ? data.events : DEFAULT_EVENTS;
    store = {
      updated: data.updated || new Date().toISOString().slice(0, 10),
      products,
      events,
      categories: Array.isArray(data.categories) ? data.categories : [],
      lastPublishedAt: store.lastPublishedAt,
      lastPublishedPayload: store.lastPublishedPayload,
    };
    await persistStore();
    return true;
  } catch (err) {
    console.warn('Failed to fetch upstream amazon-central catalog:', err);
    return false;
  }
}

async function initStore(): Promise<void> {
  try {
    const raw = await fs.readFile(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as StoreState;
    if (Array.isArray(parsed.products) && parsed.products.length > 0) {
      store = {
        ...parsed,
        products: parsed.products.map((p, i) =>
          normalizeIncomingProduct(p as unknown as Record<string, unknown>, i, true)
        ),
        events: Array.isArray(parsed.events) && parsed.events.length ? parsed.events : DEFAULT_EVENTS,
      };
      await persistStore();
      return;
    }
  } catch {
    // No local store yet; seed from upstream
  }
  await fetchUpstreamCatalog();
}

function parseCsv(text: string): BackofficeCandidate[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQ = false;
        }
      } else {
        cur += c;
      }
    } else if (c === '"') {
      inQ = true;
    } else if (c === ',') {
      row.push(cur);
      cur = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      cur = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else {
      cur += c;
    }
  }
  if (cur !== '' || row.length) {
    row.push(cur);
    rows.push(row);
  }
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim());
  return rows
    .slice(1)
    .filter((r) => r.some((v) => String(v).trim() !== ''))
    .map((r) => {
      const o: Record<string, string> = {};
      head.forEach((h, j) => {
        o[h] = (r[j] || '').trim();
      });
      const suggestedGroup = o.suggestedGroup || '';
      const rawCatSlug = o.categorySlug || '';
      const rawSubSlug = o.subcategorySlug || '';
      const classified =
        rawCatSlug && rawSubSlug
          ? { categorySlug: rawCatSlug, subcategorySlug: rawSubSlug }
          : classifyProductTaxonomy({
              asin: o.asin || '',
              title: o.title || '',
              description: o.description || '',
              legacyCategory: suggestedGroup,
            });
      return {
        title: o.title || '',
        description: o.description || '',
        source: o.source || '',
        trendEvidence: o.trendEvidence || '',
        suggestedGroup,
        categorySlug: rawCatSlug || classified.categorySlug,
        subcategorySlug: rawSubSlug || classified.subcategorySlug,
        priceBand: o.priceBand || '',
        asin: o.asin || '',
        videoId: o.videoId || '',
        status: o.status || 'pending',
      };
    });
}

async function startServer(): Promise<void> {
  await initStore();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Public amazon-central-compatible feed endpoint (never exposes internalNotes)
  app.get('/api/amazon-data', (req: Request, res: Response) => {
    const site = String(req.query.site || 'trendama');
    if (store.lastPublishedPayload) {
      res.json({
        ...store.lastPublishedPayload,
        site,
        servedAt: new Date().toISOString(),
      });
      return;
    }
    const publicProducts = store.products.map(toPublicProduct);
    res.json({
      site,
      updated: store.updated,
      servedAt: new Date().toISOString(),
      count: publicProducts.length,
      products: publicProducts,
      events: store.events,
      categories: store.categories,
    });
  });

  // Admin catalog read
  app.get('/api/admin/catalog', (_req: Request, res: Response) => {
    const payload: CatalogPayload = {
      site: 'trendama',
      updated: store.updated,
      count: store.products.length,
      products: store.products,
      events: store.events,
      hasAssociatesTag: Boolean(AMAZON_ASSOCIATES_TAG),
      publishTargetConfigured: Boolean(AMAZON_CENTRAL_PUBLISH_URL),
      lastPublishedAt: store.lastPublishedAt,
    };
    res.json(payload);
  });

  // Refresh/sync from upstream amazon-central
  app.post('/api/admin/catalog/sync', async (_req: Request, res: Response) => {
    const ok = await fetchUpstreamCatalog();
    if (!ok) {
      res.status(502).json({ error: 'Could not reach upstream amazon-central endpoint.' });
      return;
    }
    res.json({
      ok: true,
      updated: store.updated,
      count: store.products.length,
      products: store.products,
      events: store.events,
    });
  });

  // Save/update a single product (enforces compliance validator)
  app.put('/api/admin/product', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const normalized = normalizeIncomingProduct(body, store.products.length, false);
    const validation = validateProduct(normalized);
    if (!validation.valid) {
      res.status(422).json({
        ok: false,
        error: 'Product failed compliance validation.',
        validation,
      });
      return;
    }

    const idx = store.products.findIndex((p) => p.id === normalized.id);
    if (idx >= 0) {
      store.products[idx] = normalized;
    } else {
      store.products.unshift(normalized);
    }
    store.updated = new Date().toISOString().slice(0, 10);
    await persistStore();
    res.json({ ok: true, product: normalized, updated: store.updated });
  });

  // Delete product
  app.delete('/api/admin/product/:id', async (req: Request, res: Response) => {
    const targetId = String(req.params.id || '');
    const before = store.products.length;
    store.products = store.products.filter((p) => p.id !== targetId);
    if (store.products.length === before) {
      res.status(404).json({ ok: false, error: 'Product not found.' });
      return;
    }
    store.updated = new Date().toISOString().slice(0, 10);
    await persistStore();
    res.json({ ok: true, count: store.products.length, updated: store.updated });
  });

  // Save events CRUD
  app.put('/api/admin/events', async (req: Request, res: Response) => {
    const events = Array.isArray((req.body as { events?: unknown[] })?.events)
      ? ((req.body as { events: EventWindow[] }).events)
      : [];

    const allErrors: Record<string, Record<string, string>> = {};
    events.forEach((ev, idx) => {
      const check = validateEvent(ev, events, ev.id);
      if (!check.valid) {
        allErrors[ev.id || String(idx)] = check.errors;
      }
    });

    if (Object.keys(allErrors).length > 0) {
      res.status(422).json({ ok: false, error: 'One or more events failed validation.', errors: allErrors });
      return;
    }

    store.events = events;
    await persistStore();
    res.json({ ok: true, events: store.events });
  });

  // Publish Action: validates products[] + events[], writes updated YYYY-MM-DD, strips internalNotes
  app.post('/api/admin/publish', async (req: Request, res: Response) => {
    const body = req.body as {
      updated?: string;
      products?: Record<string, unknown>[];
      events?: EventWindow[];
      excludeIds?: string[];
    };

    const incomingProducts = Array.isArray(body.products)
      ? body.products.map((p, i) => normalizeIncomingProduct(p, i))
      : store.products;
    const incomingEvents = Array.isArray(body.events) ? body.events : store.events;
    const excludeSet = new Set(Array.isArray(body.excludeIds) ? body.excludeIds : []);

    const publishProducts = incomingProducts.filter((p) => !excludeSet.has(p.id));
    if (publishProducts.length === 0) {
      res.status(422).json({
        ok: false,
        error: 'At least one compliant product is required to publish.',
      });
      return;
    }

    const blockedProducts: { id: string; title: string; asin: string; errors: string[] }[] = [];
    for (const p of publishProducts) {
      const v = validateProduct(p);
      if (!v.valid) {
        blockedProducts.push({
          id: p.id,
          title: p.title || '(Untitled)',
          asin: p.asin || '—',
          errors: v.errors.map((e) => `${e.label}: ${e.message}`),
        });
      }
    }

    const blockedEvents: { id: string; name: string; errors: Record<string, string> }[] = [];
    for (const ev of incomingEvents) {
      const v = validateEvent(ev, incomingEvents, ev.id);
      if (!v.valid) {
        blockedEvents.push({ id: ev.id, name: ev.name, errors: v.errors });
      }
    }

    if (blockedProducts.length > 0 || blockedEvents.length > 0) {
      res.status(422).json({
        ok: false,
        error: `Publish blocked: ${blockedProducts.length} product(s) and ${blockedEvents.length} event(s) failed compliance checks.`,
        blockedProducts,
        blockedEvents,
      });
      return;
    }

    const updatedDate =
      body.updated && /^\d{4}-\d{2}-\d{2}$/.test(body.updated)
        ? body.updated
        : new Date().toISOString().slice(0, 10);

    const publicProducts = publishProducts.map(toPublicProduct);
    const publishPayload = {
      site: 'trendama',
      updated: updatedDate,
      count: publicProducts.length,
      products: publicProducts,
      events: incomingEvents,
      categories: store.categories,
    };

    let upstreamResult: { pushed: boolean; status?: number; message: string } = {
      pushed: false,
      message: 'Saved to local amazon-central data store (/api/amazon-data?site=trendama). Set AMAZON_CENTRAL_PUBLISH_URL to also push remotely.',
    };

    if (AMAZON_CENTRAL_PUBLISH_URL) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (AMAZON_CENTRAL_API_KEY) {
          headers.Authorization = `Bearer ${AMAZON_CENTRAL_API_KEY}`;
        }
        const upRes = await fetch(AMAZON_CENTRAL_PUBLISH_URL, {
          method: 'POST',
          headers,
          body: JSON.stringify(publishPayload),
        });
        if (!upRes.ok) {
          const text = await upRes.text().catch(() => '');
          res.status(502).json({
            ok: false,
            error: `Upstream amazon-central publish failed (HTTP ${upRes.status}): ${text.slice(0, 200)}`,
          });
          return;
        }
        upstreamResult = {
          pushed: true,
          status: upRes.status,
          message: 'Published to remote amazon-central store and local feed.',
        };
      } catch (err) {
        res.status(502).json({
          ok: false,
          error: `Upstream publish request error: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      }
    }

    store.updated = updatedDate;
    store.products = incomingProducts;
    store.events = incomingEvents;
    store.lastPublishedAt = new Date().toISOString();
    store.lastPublishedPayload = publishPayload;

    try {
      await fs.mkdir(DATA_DIR, { recursive: true });
      await fs.writeFile(PUBLISHED_FILE, JSON.stringify(publishPayload, null, 2), 'utf-8');
    } catch (err) {
      console.warn('Could not write published-amazon-data.json:', err);
    }
    await persistStore();

    res.json({
      ok: true,
      updated: updatedDate,
      publishedCount: publicProducts.length,
      eventsCount: incomingEvents.length,
      lastPublishedAt: store.lastPublishedAt,
      upstream: upstreamResult,
      payload: publishPayload,
    });
  });

  // Backoffice candidate queue (Google Sheet CSV + bundled candidates.json + HTTP discovered candidates)
  app.get('/api/admin/candidates', async (_req: Request, res: Response) => {
    let bundled: BackofficeCandidate[] = [];
    try {
      const raw = await fs.readFile(path.join(__dirname, 'candidates.json'), 'utf-8');
      bundled = JSON.parse(raw) as BackofficeCandidate[];
    } catch {
      bundled = [];
    }

    const enrichment = new Map<string, BackofficeCandidate>();
    for (const item of bundled) {
      if (item.title) enrichment.set(item.title.trim().toLowerCase(), item);
    }

    const discovered = await readDiscoveredCandidates();
    let baseList: BackofficeCandidate[] = [];
    let sourceName = 'bundled';
    let noteText = '';

    if (SHEET_CSV_URL) {
      try {
        const resp = await fetch(SHEET_CSV_URL);
        if (resp.ok) {
          const text = await resp.text();
          const parsed = parseCsv(text);
          if (parsed.length > 0) {
            let filled = 0;
            for (const c of parsed) {
              const e = enrichment.get(c.title.trim().toLowerCase());
              if (e) {
                if (!c.asin && e.asin) {
                  c.asin = e.asin;
                  filled++;
                }
                if (!c.videoId && e.videoId) {
                  c.videoId = e.videoId;
                  filled++;
                }
                if (!c.priceBand && e.priceBand) {
                  c.priceBand = e.priceBand;
                  filled++;
                }
              }
            }
            sourceName = 'sheet';
            noteText = filled ? `${filled} blank fields enriched from verified cache.` : '';
            baseList = parsed;
          }
        }
      } catch {
        // Fallback to bundled
      }
    }

    if (baseList.length === 0) {
      baseList = bundled.map((c) => {
        if (c.categorySlug && c.subcategorySlug) return c;
        const classified = classifyProductTaxonomy({
          asin: c.asin,
          title: c.title,
          description: c.description,
          legacyCategory: c.suggestedGroup,
        });
        return {
          ...c,
          categorySlug: c.categorySlug || classified.categorySlug,
          subcategorySlug: c.subcategorySlug || classified.subcategorySlug,
        };
      });
      noteText = 'Loaded from bundled candidates.json';
    }

    // Merge discovered candidates (deduplicated by ASIN)
    const existingAsins = new Set(
      baseList
        .map((c) => c.asin?.toUpperCase())
        .filter(Boolean)
    );

    let addedDiscovered = 0;
    for (const disc of discovered) {
      if (!disc.asin || !existingAsins.has(disc.asin.toUpperCase())) {
        baseList.push(disc);
        if (disc.asin) existingAsins.add(disc.asin.toUpperCase());
        addedDiscovered++;
      }
    }

    if (addedDiscovered > 0) {
      noteText = noteText
        ? `${noteText} + ${addedDiscovered} Google Trends discovered candidates`
        : `${addedDiscovered} Google Trends discovered candidates`;
    }

    res.json({
      source: sourceName,
      note: noteText,
      candidates: baseList,
      discoveredCount: discovered.length,
    });
  });

  // Run HTTP Google Trends Discovery Algorithm
  app.post('/api/admin/trends/discover', async (req: Request, res: Response) => {
    try {
      const options = (req.body || {}) as TrendDiscoveryOptions;
      const currentDiscovered = await readDiscoveredCandidates();

      // Read current base candidates for gap calculation
      let bundled: BackofficeCandidate[] = [];
      try {
        const raw = await fs.readFile(path.join(__dirname, 'candidates.json'), 'utf-8');
        bundled = JSON.parse(raw) as BackofficeCandidate[];
      } catch {
        bundled = [];
      }

      const allExistingCandidates = [...bundled, ...currentDiscovered];
      const discoveryResult = await runMatrixDiscoveryAlgorithm(
        store.products,
        allExistingCandidates,
        options
      );

      if (discoveryResult.candidatesGenerated.length > 0) {
        const combinedDiscovered = [...currentDiscovered, ...discoveryResult.candidatesGenerated];
        await saveDiscoveredCandidates(combinedDiscovered);
      }

      res.json(discoveryResult);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: `Trend discovery failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  });

  // Clear discovered candidates
  app.post('/api/admin/trends/clear', async (_req: Request, res: Response) => {
    try {
      await saveDiscoveredCandidates([]);
      res.json({ ok: true, message: 'Discovered candidates queue cleared.' });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // Matrix status and gap report endpoint
  app.get('/api/admin/trends/matrix-status', async (_req: Request, res: Response) => {
    const currentDiscovered = await readDiscoveredCandidates();
    let bundled: BackofficeCandidate[] = [];
    try {
      const raw = await fs.readFile(path.join(__dirname, 'candidates.json'), 'utf-8');
      bundled = JSON.parse(raw) as BackofficeCandidate[];
    } catch {
      bundled = [];
    }
    const allCandidates = [...bundled, ...currentDiscovered];

    const target = 5;
    const cellCounts: Record<string, { catalog: number; candidates: number; total: number }> = {};
    for (const cat of TAXONOMY) {
      for (const sub of cat.subcategories) {
        for (const band of PRICE_BANDS) {
          cellCounts[`${cat.slug}::${sub.slug}::${band.value}`] = { catalog: 0, candidates: 0, total: 0 };
        }
      }
    }

    for (const p of store.products) {
      if (p.categorySlug && p.subcategorySlug && p.priceRange) {
        const k = `${p.categorySlug}::${p.subcategorySlug}::${p.priceRange}`;
        if (cellCounts[k]) {
          cellCounts[k].catalog++;
          cellCounts[k].total++;
        }
      }
    }

    for (const c of allCandidates) {
      if (c.categorySlug && c.subcategorySlug && c.priceBand) {
        const cleanBand = c.priceBand.replace(/\s*\(.*?\)/, '').trim();
        const k = `${c.categorySlug}::${c.subcategorySlug}::${cleanBand}`;
        if (cellCounts[k]) {
          cellCounts[k].candidates++;
          cellCounts[k].total++;
        }
      }
    }

    const cells = Object.entries(cellCounts).map(([key, counts]) => {
      const [cat, sub, band] = key.split('::');
      return {
        key,
        categorySlug: cat,
        subcategorySlug: sub,
        priceBand: band,
        ...counts,
        target,
        deficit: Math.max(0, target - counts.total),
      };
    });

    const totalCells = cells.length;
    const populatedAtTarget = cells.filter((c) => c.total >= target).length;
    const totalDeficit = cells.reduce((sum, c) => sum + c.deficit, 0);

    res.json({
      totalCells,
      targetPerCell: target,
      populatedAtTarget,
      cellsNeedingItems: totalCells - populatedAtTarget,
      totalDeficit,
      discoveredCount: currentDiscovered.length,
      cells,
    });
  });

  // Forward decision to Google Apps Script bridge if configured
  app.post('/api/admin/candidates/decide', async (req: Request, res: Response) => {
    const entry = req.body as Record<string, unknown>;
    if (!APPS_SCRIPT_URL) {
      res.json({ ok: true, sync: 'local' });
      return;
    }
    try {
      const resp = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(entry),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json().catch(() => ({}))) as { ok?: boolean };
      res.json({ ok: json.ok !== false, sync: json.ok === false ? 'fail' : 'ok' });
    } catch {
      res.json({ ok: false, sync: 'fail' });
    }
  });

  // Mount Vite middleware in dev, or serve dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Trendama Admin Panel running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
