import type { LegacyCategory, PriceBand, ProductRecord } from './types';

export interface PriceBandOption {
  value: PriceBand;
  label: string;
  shortLabel: string;
}

export const PRICE_BANDS: PriceBandOption[] = [
  { value: 'under-5', label: 'Under $5', shortLabel: '< $5' },
  { value: 'under-10', label: 'Under $10', shortLabel: '< $10' },
  { value: 'under-25', label: 'Under $25', shortLabel: '< $25' },
  { value: '25-50', label: '$25 – $50', shortLabel: '$25–50' },
  { value: '50-100', label: '$50 – $100', shortLabel: '$50–100' },
  { value: '100+', label: '$100+', shortLabel: '$100+' },
];

export const VALID_PRICE_BANDS = new Set<string>(PRICE_BANDS.map((p) => p.value));

export interface SubcategoryDef {
  slug: string;
  label: string;
  legacyCategory: LegacyCategory;
}

export interface CategoryDef {
  slug: string;
  label: string;
  subcategories: SubcategoryDef[];
}

export const TAXONOMY: CategoryDef[] = [
  {
    slug: 'tech-audio',
    label: 'Tech & Audio',
    subcategories: [
      { slug: 'headphones-earbuds', label: 'Headphones & Earbuds', legacyCategory: 'tech' },
      { slug: 'chargers-power', label: 'Chargers & Power', legacyCategory: 'tech' },
      { slug: 'portable-speakers', label: 'Portable Speakers', legacyCategory: 'tech' },
      { slug: 'smart-desk-gadgets', label: 'Smart Desk Gadgets', legacyCategory: 'tech' },
    ],
  },
  {
    slug: 'home-kitchen',
    label: 'Home & Kitchen',
    subcategories: [
      { slug: 'appliances-vacuums', label: 'Appliances & Vacuums', legacyCategory: 'home' },
      { slug: 'cookware-bakeware', label: 'Cookware & Bakeware', legacyCategory: 'kitchen' },
      { slug: 'kitchen-prep-scales', label: 'Kitchen Prep & Scales', legacyCategory: 'kitchen' },
      { slug: 'home-essentials', label: 'Home Essentials', legacyCategory: 'home' },
    ],
  },
  {
    slug: 'health-fitness',
    label: 'Health & Fitness',
    subcategories: [
      { slug: 'smartwatches-trackers', label: 'Smartwatches & Trackers', legacyCategory: 'fitness' },
      { slug: 'strength-yoga', label: 'Strength & Yoga', legacyCategory: 'fitness' },
      { slug: 'recovery-massage', label: 'Recovery & Massage', legacyCategory: 'fitness' },
      { slug: 'skincare-haircare', label: 'Skincare & Haircare', legacyCategory: 'beauty' },
    ],
  },
  {
    slug: 'outdoor-diy',
    label: 'Outdoor & DIY',
    subcategories: [
      { slug: 'camping-coolers', label: 'Camping & Coolers', legacyCategory: 'outdoor' },
      { slug: 'hydration-bottles', label: 'Hydration & Bottles', legacyCategory: 'outdoor' },
      { slug: 'multi-tools-edc', label: 'Multi-Tools & EDC', legacyCategory: 'tools' },
      { slug: 'workshop-hand-tools', label: 'Workshop & Hand Tools', legacyCategory: 'tools' },
    ],
  },
  {
    slug: 'family-pets',
    label: 'Family & Pets',
    subcategories: [
      { slug: 'baby-monitors-sleep', label: 'Baby Monitors & Sleep', legacyCategory: 'baby' },
      { slug: 'feeding-nursery', label: 'Feeding & Nursery', legacyCategory: 'baby' },
      { slug: 'toys-screen-free-audio', label: 'Toys & Screen-Free Audio', legacyCategory: 'toys' },
      { slug: 'dog-cat-gear', label: 'Dog & Cat Gear', legacyCategory: 'pets' },
    ],
  },
  {
    slug: 'style-gifts',
    label: 'Style & Gifts',
    subcategories: [
      { slug: 'jewelry', label: 'Jewelry', legacyCategory: 'jewelry' },
      { slug: 'footwear-apparel', label: 'Footwear & Apparel', legacyCategory: 'fashion' },
      { slug: 'seasonal-occasion', label: 'Seasonal & Occasion', legacyCategory: 'fashion' },
    ],
  },
];

export const LEGACY_GROUPS: { key: LegacyCategory | 'occasions'; label: string }[] = [
  { key: 'occasions', label: 'Occasions' },
  { key: 'tech', label: 'Gadgets' },
  { key: 'home', label: 'Home' },
  { key: 'kitchen', label: 'Kitchen' },
  { key: 'tools', label: 'Tools & DIY' },
  { key: 'fitness', label: 'Fitness' },
  { key: 'beauty', label: 'Self-care' },
  { key: 'outdoor', label: 'Outdoor' },
  { key: 'pets', label: 'Pets' },
  { key: 'jewelry', label: 'Jewelry' },
  { key: 'fashion', label: 'Fashion' },
  { key: 'toys', label: 'Toys & Games' },
  { key: 'baby', label: 'Baby' },
];

export function getCategoryDef(slug: string): CategoryDef | undefined {
  return TAXONOMY.find((c) => c.slug === slug);
}

export function getSubcategoryDef(categorySlug: string, subcategorySlug: string): SubcategoryDef | undefined {
  return getCategoryDef(categorySlug)?.subcategories.find((s) => s.slug === subcategorySlug);
}

export function deriveLegacyCategory(
  categorySlug: string,
  subcategorySlug: string,
  fallbackLegacy = ''
): string {
  const sub = getSubcategoryDef(categorySlug, subcategorySlug);
  if (sub) return sub.legacyCategory;
  return fallbackLegacy;
}

export function suggestTaxonomyFromLegacy(legacy: string): { categorySlug: string; subcategorySlug: string } {
  const s = legacy.trim().toLowerCase();
  if (s === 'tech' || s === 'gadgets') return { categorySlug: 'tech-audio', subcategorySlug: 'smart-desk-gadgets' };
  if (s === 'home') return { categorySlug: 'home-kitchen', subcategorySlug: 'home-essentials' };
  if (s === 'kitchen') return { categorySlug: 'home-kitchen', subcategorySlug: 'cookware-bakeware' };
  if (s === 'fitness') return { categorySlug: 'health-fitness', subcategorySlug: 'smartwatches-trackers' };
  if (s === 'beauty' || s === 'self-care' || s === 'selfcare') {
    return { categorySlug: 'health-fitness', subcategorySlug: 'skincare-haircare' };
  }
  if (s === 'outdoor') return { categorySlug: 'outdoor-diy', subcategorySlug: 'camping-coolers' };
  if (s === 'tools' || s === 'tools & diy') return { categorySlug: 'outdoor-diy', subcategorySlug: 'multi-tools-edc' };
  if (s === 'baby') return { categorySlug: 'family-pets', subcategorySlug: 'baby-monitors-sleep' };
  if (s === 'toys' || s === 'toys & games') return { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' };
  if (s === 'pets') return { categorySlug: 'family-pets', subcategorySlug: 'dog-cat-gear' };
  if (s === 'jewelry') return { categorySlug: 'style-gifts', subcategorySlug: 'jewelry' };
  if (s === 'fashion') return { categorySlug: 'style-gifts', subcategorySlug: 'footwear-apparel' };
  if (s === 'occasions') return { categorySlug: 'style-gifts', subcategorySlug: 'seasonal-occasion' };
  return { categorySlug: '', subcategorySlug: '' };
}

const ASIN_TAXONOMY_OVERRIDES: Record<string, { categorySlug: string; subcategorySlug: string }> = {
  // amazon-central live catalog (45 items)
  B0CWK6YQ7V: { categorySlug: 'health-fitness', subcategorySlug: 'skincare-haircare' },
  B0H5FZ1G48: { categorySlug: 'health-fitness', subcategorySlug: 'skincare-haircare' },
  B0GWJ2QWXF: { categorySlug: 'family-pets', subcategorySlug: 'dog-cat-gear' },
  '1932188126': { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
  B07N1JP56L: { categorySlug: 'family-pets', subcategorySlug: 'baby-monitors-sleep' },
  B0CT3SGHXL: { categorySlug: 'health-fitness', subcategorySlug: 'smartwatches-trackers' },
  B00CJ5EO2E: { categorySlug: 'outdoor-diy', subcategorySlug: 'workshop-hand-tools' },
  B09BNMWJH9: { categorySlug: 'outdoor-diy', subcategorySlug: 'multi-tools-edc' },
  B00MRZIFD0: { categorySlug: 'family-pets', subcategorySlug: 'feeding-nursery' },
  B07VR1NDSQ: { categorySlug: 'health-fitness', subcategorySlug: 'skincare-haircare' },
  B00006JSUB: { categorySlug: 'home-kitchen', subcategorySlug: 'cookware-bakeware' },
  B0BQCG9VMY: { categorySlug: 'health-fitness', subcategorySlug: 'strength-yoga' },
  B0D541M5C6: { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
  B0FMZRRYFP: { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
  B01AY6CG1A: { categorySlug: 'style-gifts', subcategorySlug: 'footwear-apparel' },
  B0C8WKDXFR: { categorySlug: 'outdoor-diy', subcategorySlug: 'camping-coolers' },
  B00005UP2K: { categorySlug: 'home-kitchen', subcategorySlug: 'appliances-vacuums' },
  B00RYURFSY: { categorySlug: 'style-gifts', subcategorySlug: 'jewelry' },
  B085DVHQ57: { categorySlug: 'outdoor-diy', subcategorySlug: 'hydration-bottles' },
  B0CT9552BL: { categorySlug: 'home-kitchen', subcategorySlug: 'appliances-vacuums' },
  B0113UZJE2: { categorySlug: 'home-kitchen', subcategorySlug: 'kitchen-prep-scales' },
  B07PLCYTFZ: { categorySlug: 'home-kitchen', subcategorySlug: 'kitchen-prep-scales' },
  B079MJ6MLV: { categorySlug: 'outdoor-diy', subcategorySlug: 'multi-tools-edc' },
  B00002X204: { categorySlug: 'outdoor-diy', subcategorySlug: 'workshop-hand-tools' },
  B0CG6NBJ61: { categorySlug: 'health-fitness', subcategorySlug: 'smartwatches-trackers' },
  B002YRB35I: { categorySlug: 'health-fitness', subcategorySlug: 'strength-yoga' },
  B085DTZQNZ: { categorySlug: 'outdoor-diy', subcategorySlug: 'hydration-bottles' },
  B08M8YSFC7: { categorySlug: 'health-fitness', subcategorySlug: 'recovery-massage' },
  B086BNZTSF: { categorySlug: 'health-fitness', subcategorySlug: 'strength-yoga' },
  B09KNX51D2: { categorySlug: 'outdoor-diy', subcategorySlug: 'camping-coolers' },
  B082YSZHTQ: { categorySlug: 'outdoor-diy', subcategorySlug: 'multi-tools-edc' },
  B0CLB4ZBWF: { categorySlug: 'family-pets', subcategorySlug: 'dog-cat-gear' },
  B000BRTADK: { categorySlug: 'family-pets', subcategorySlug: 'dog-cat-gear' },
  B0146QXOB0: { categorySlug: 'family-pets', subcategorySlug: 'dog-cat-gear' },
  B0814YG11S: { categorySlug: 'style-gifts', subcategorySlug: 'jewelry' },
  B0FX3KW535: { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
  B01J94K9OY: { categorySlug: 'family-pets', subcategorySlug: 'baby-monitors-sleep' },
  B00171WXII: { categorySlug: 'family-pets', subcategorySlug: 'feeding-nursery' },
  B0F3PQHWTZ: { categorySlug: 'tech-audio', subcategorySlug: 'headphones-earbuds' },
  B09S4PVZ81: { categorySlug: 'health-fitness', subcategorySlug: 'skincare-haircare' },
  B0CC63GZ3R: { categorySlug: 'health-fitness', subcategorySlug: 'smartwatches-trackers' },
  B0G1MRLXMV: { categorySlug: 'tech-audio', subcategorySlug: 'chargers-power' },
  B092RCLKHN: { categorySlug: 'health-fitness', subcategorySlug: 'smartwatches-trackers' },
  B0CTNWBT1Z: { categorySlug: 'tech-audio', subcategorySlug: 'portable-speakers' },
  B085W3GN5J: { categorySlug: 'home-kitchen', subcategorySlug: 'appliances-vacuums' },

  // Google Sheet Candidates (additional items)
  B0G2296B3J: { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
  B0CCQD5X5D: { categorySlug: 'style-gifts', subcategorySlug: 'seasonal-occasion' },
  B00EXYG7FG: { categorySlug: 'style-gifts', subcategorySlug: 'seasonal-occasion' },
  B0FNTYR2BT: { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
  B000CBSNRY: { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
  B0G3Y3RNZQ: { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
  B07NQRM6ML: { categorySlug: 'tech-audio', subcategorySlug: 'smart-desk-gadgets' },
  B004VBC0FM: { categorySlug: 'family-pets', subcategorySlug: 'dog-cat-gear' },
  B07DD69QN3: { categorySlug: 'outdoor-diy', subcategorySlug: 'multi-tools-edc' },
  B0CT68X4NR: { categorySlug: 'outdoor-diy', subcategorySlug: 'hydration-bottles' },
  B004NSVIRY: { categorySlug: 'family-pets', subcategorySlug: 'dog-cat-gear' },
  B009VUHLHA: { categorySlug: 'home-kitchen', subcategorySlug: 'appliances-vacuums' },
  B0BNLZJRCT: { categorySlug: 'outdoor-diy', subcategorySlug: 'hydration-bottles' },
  B07YVL8SF3: { categorySlug: 'home-kitchen', subcategorySlug: 'kitchen-prep-scales' },
  B00TTD9BRC: { categorySlug: 'health-fitness', subcategorySlug: 'skincare-haircare' },
  B0F8LNT9H7: { categorySlug: 'family-pets', subcategorySlug: 'dog-cat-gear' },
  B0BKMKPNJ3: { categorySlug: 'health-fitness', subcategorySlug: 'skincare-haircare' },
  B0D7QHY574: { categorySlug: 'outdoor-diy', subcategorySlug: 'camping-coolers' },
  B00FLYWNYQ: { categorySlug: 'home-kitchen', subcategorySlug: 'appliances-vacuums' },
  B09SBPWHS7: { categorySlug: 'outdoor-diy', subcategorySlug: 'hydration-bottles' },
  B097TFC15Z: { categorySlug: 'home-kitchen', subcategorySlug: 'appliances-vacuums' },
  B00004OCKR: { categorySlug: 'home-kitchen', subcategorySlug: 'kitchen-prep-scales' },
  B001DDWKNS: { categorySlug: 'outdoor-diy', subcategorySlug: 'camping-coolers' },
  B073ZGWN12: { categorySlug: 'home-kitchen', subcategorySlug: 'appliances-vacuums' },
  B0G2TC2HG8: { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
  B0DR3JPPTX: { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
  B0FMS7PPHV: { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
  B0CFXZG8WD: { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' },
};

export function classifyProductTaxonomy(input: {
  asin?: string;
  title?: string;
  description?: string;
  legacyCategory?: string;
}): { categorySlug: string; subcategorySlug: string } {
  const cleanAsin = String(input.asin || '').trim().toUpperCase();
  if (cleanAsin && ASIN_TAXONOMY_OVERRIDES[cleanAsin]) {
    return ASIN_TAXONOMY_OVERRIDES[cleanAsin];
  }

  const hay = `${input.title || ''} ${input.description || ''}`.toLowerCase();
  if (/headphone|earbud|airpod|wh-1000/.test(hay)) return { categorySlug: 'tech-audio', subcategorySlug: 'headphones-earbuds' };
  if (/charger|power bank|adapter|usb-c/.test(hay)) return { categorySlug: 'tech-audio', subcategorySlug: 'chargers-power' };
  if (/speaker|soundbar|bluetooth speaker/.test(hay)) return { categorySlug: 'tech-audio', subcategorySlug: 'portable-speakers' };
  if (/smart mug|desk|webcam|monitor light/.test(hay)) return { categorySlug: 'tech-audio', subcategorySlug: 'smart-desk-gadgets' };
  if (/vacuum|air fryer|espresso|mixer|instant pot|sodastream/.test(hay)) return { categorySlug: 'home-kitchen', subcategorySlug: 'appliances-vacuums' };
  if (/skillet|pan|pot|bakeware|cast iron/.test(hay)) return { categorySlug: 'home-kitchen', subcategorySlug: 'cookware-bakeware' };
  if (/scale|peeler|salad spinner|coffee press|prep/.test(hay)) return { categorySlug: 'home-kitchen', subcategorySlug: 'kitchen-prep-scales' };
  if (/watch|fitbit|garmin|tracker/.test(hay)) return { categorySlug: 'health-fitness', subcategorySlug: 'smartwatches-trackers' };
  if (/yoga|weight|bangles|trx|dumbbell/.test(hay)) return { categorySlug: 'health-fitness', subcategorySlug: 'strength-yoga' };
  if (/massage|foam roller|recovery/.test(hay)) return { categorySlug: 'health-fitness', subcategorySlug: 'recovery-massage' };
  if (/skin|hair|curling|cream|serum|moisturiz|parfum|cologne|airwrap|booster pro/.test(hay)) return { categorySlug: 'health-fitness', subcategorySlug: 'skincare-haircare' };
  if (/cooler|tent|hammock|camp/.test(hay)) return { categorySlug: 'outdoor-diy', subcategorySlug: 'camping-coolers' };
  if (/bottle|tumbler|rambler|hydro flask|owala|filter straw/.test(hay)) return { categorySlug: 'outdoor-diy', subcategorySlug: 'hydration-bottles' };
  if (/multi-?tool|leatherman|gerber|carabiner|edc|fastback/.test(hay)) return { categorySlug: 'outdoor-diy', subcategorySlug: 'multi-tools-edc' };
  if (/knife|glue|wrench|drill|saw|tool/.test(hay)) return { categorySlug: 'outdoor-diy', subcategorySlug: 'workshop-hand-tools' };
  if (/dog|cat|pet|fountain|harness|kong|furbo/.test(hay)) return { categorySlug: 'family-pets', subcategorySlug: 'dog-cat-gear' };
  if (/cup|bottle|aspirator|feeding|nursery/.test(hay)) return { categorySlug: 'family-pets', subcategorySlug: 'feeding-nursery' };
  if (/otter|monitor|sleep|crib|activity center/.test(hay)) return { categorySlug: 'family-pets', subcategorySlug: 'baby-monitors-sleep' };
  if (/christmas|advent|elf|holiday|valentine/.test(hay)) return { categorySlug: 'style-gifts', subcategorySlug: 'seasonal-occasion' };
  if (/lego|toy|game|plush|toniebox|magna-tiles|pikachu|elmo/.test(hay)) return { categorySlug: 'family-pets', subcategorySlug: 'toys-screen-free-audio' };
  if (/necklace|earring|bracelet|ring|pendant|jewelry/.test(hay)) return { categorySlug: 'style-gifts', subcategorySlug: 'jewelry' };
  if (/boot|shoe|ugg|jacket|apparel/.test(hay)) return { categorySlug: 'style-gifts', subcategorySlug: 'footwear-apparel' };

  return suggestTaxonomyFromLegacy(input.legacyCategory || '');
}

export function normGroupKey(v: string): string {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === 'gadgets' || s === 'tech') return 'tech';
  if (s === 'self-care' || s === 'selfcare' || s === 'beauty') return 'beauty';
  if (s === 'toys & games' || s === 'toys') return 'toys';
  if (s === 'tools & diy' || s === 'tools') return 'tools';
  if (s === 'occasions') return 'occasions';
  const known = ['home', 'kitchen', 'fitness', 'outdoor', 'pets', 'jewelry', 'fashion', 'baby'];
  return known.includes(s) ? s : '';
}

export interface ParsedAmazonUrl {
  isValidUrl: boolean;
  isAmazonDomain: boolean;
  asin: string;
  cleanedUrl: string;
  canonicalPreview: string;
}

const AMAZON_HOST_RE = /^([a-z0-9-]+\.)*amazon\.[a-z.]{2,}$/i;
const ASIN_PATH_RE = /\/(?:dp|gp\/product)\/([A-Za-z0-9]{10})(?:[/?#]|$)/i;

export function parseAmazonUrl(rawUrl: string, tagLabel = '<server-tag>'): ParsedAmazonUrl {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { isValidUrl: false, isAmazonDomain: false, asin: '', cleanedUrl: '', canonicalPreview: '' };
  }
  try {
    const parsed = new URL(trimmed);
    const isHttp = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    const isAmazonDomain = isHttp && AMAZON_HOST_RE.test(parsed.hostname);
    const match = parsed.pathname.match(ASIN_PATH_RE);
    const asin = match ? match[1].toUpperCase() : '';

    // Strip any existing tag= query parameter
    parsed.searchParams.delete('tag');
    const cleanedUrl = parsed.toString();
    const canonicalPreview = asin ? buildCanonicalAmazonUrl(asin, tagLabel) : '';

    return {
      isValidUrl: isHttp,
      isAmazonDomain,
      asin,
      cleanedUrl,
      canonicalPreview,
    };
  } catch {
    const match = trimmed.match(ASIN_PATH_RE);
    const asin = match ? match[1].toUpperCase() : '';
    return {
      isValidUrl: false,
      isAmazonDomain: false,
      asin,
      cleanedUrl: trimmed,
      canonicalPreview: asin ? buildCanonicalAmazonUrl(asin, tagLabel) : '',
    };
  }
}

export function buildCanonicalAmazonUrl(asin: string, tagLabel = '<server-tag>'): string {
  const cleanAsin = asin.trim().toUpperCase();
  if (!/^[A-Z0-9]{10}$/.test(cleanAsin)) return '';
  return `https://www.amazon.com/dp/${cleanAsin}?tag=${tagLabel}`;
}

export function stripAmazonTagParam(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    u.searchParams.delete('tag');
    return u.toString();
  } catch {
    return trimmed.replace(/([?&])tag=[^&#]*(&|$)/gi, (_m, sep, tail) => (sep === '?' && tail ? '?' : tail ? '&' : ''));
  }
}

export function parseYouTubeVideoId(input: string): string {
  const s = input.trim();
  if (!s) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;

  try {
    const u = new URL(s);
    const v = u.searchParams.get('v');
    if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;

    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    const parts = u.pathname.split('/').filter(Boolean);
    if (host === 'youtu.be' && parts[0] && /^[A-Za-z0-9_-]{11}$/.test(parts[0])) {
      return parts[0];
    }
    if ((host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') && parts.length >= 2) {
      if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v') && /^[A-Za-z0-9_-]{11}$/.test(parts[1])) {
        return parts[1];
      }
    }
  } catch {
    // Fall back to regex extraction
  }

  const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : s;
}

export function emptyProduct(): ProductRecord {
  return {
    id: `prod_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    asin: '',
    amazonUrl: '',
    brand: '',
    title: '',
    priceRange: '',
    categorySlug: '',
    subcategorySlug: '',
    category: '',
    videoId: '',
    videoChannel: '',
    image: '',
    url: '',
    badge: '',
    why: '',
    hot: false,
    event: null,
    keywords: [],
    source: '',
    internalNotes: '',
    simpleSpecs: {
      bestFor: '',
      standoutFeature: '',
      easeOfUse: '',
      portability: '',
    },
    detailedSpecs: {
      dimensionsWeight: '',
      powerOrBattery: '',
      material: '',
      capacityOrSize: '',
      includedInBox: '',
      warranty: '',
    },
  };
}

export function normalizePriceBandFromText(raw: string): PriceBand | '' {
  const s = raw.trim().toLowerCase();
  if (VALID_PRICE_BANDS.has(s)) return s as PriceBand;
  if (s.startsWith('under-5')) return 'under-5';
  if (s.startsWith('under-10')) return 'under-10';
  if (s.startsWith('under-25')) return 'under-25';
  if (s.startsWith('25-50')) return '25-50';
  if (s.startsWith('50-100')) return '50-100';
  if (s.startsWith('100+')) return '100+';
  return '';
}
