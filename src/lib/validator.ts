import { getSubcategoryDef, parseAmazonUrl, VALID_PRICE_BANDS } from './taxonomy';
import type { DetailedSpecs, EventWindow, ProductRecord, SimpleSpecs } from './types';

export interface FieldValidationError {
  field: string;
  label: string;
  message: string;
  kind: 'missing' | 'format' | 'associates';
}

export interface ProductValidationResult {
  valid: boolean;
  errors: FieldValidationError[];
  byField: Record<string, string[]>;
  missingCount: number;
  associatesViolationCount: number;
}

export const SIMPLE_SPEC_FIELDS: { key: keyof SimpleSpecs; label: string; placeholder: string }[] = [
  { key: 'bestFor', label: 'Best For', placeholder: 'e.g. Daily commuters & frequent flyers' },
  { key: 'standoutFeature', label: 'Standout Feature', placeholder: 'e.g. Adaptive noise cancellation with 30h battery' },
  { key: 'easeOfUse', label: 'Ease of Use', placeholder: 'e.g. One-tap multipoint pairing out of the box' },
  { key: 'portability', label: 'Portability', placeholder: 'e.g. Foldable headband with compact travel case' },
];

export const DETAILED_SPEC_FIELDS: { key: keyof DetailedSpecs; label: string; placeholder: string }[] = [
  { key: 'dimensionsWeight', label: 'Dimensions & Weight', placeholder: 'e.g. 254 g · 7.3 x 3.0 x 10.1 in' },
  { key: 'powerOrBattery', label: 'Power / Battery', placeholder: 'e.g. USB-C rechargeable, up to 30 hrs ANC' },
  { key: 'material', label: 'Material', placeholder: 'e.g. Recycled ABS polymer & memory-foam leatherette' },
  { key: 'capacityOrSize', label: 'Capacity / Size', placeholder: 'e.g. 40 mm dynamic drivers (Over-ear)' },
  { key: 'includedInBox', label: 'Included in Box', placeholder: 'e.g. Headphones, carry case, USB-C cable, 3.5mm cable' },
  { key: 'warranty', label: 'Warranty', placeholder: 'e.g. 1-year limited manufacturer warranty' },
];

const ASIN_RE = /^[A-Z0-9]{10}$/;
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const DOLLAR_PRICE_RE = /\$\d+/;
const DISCOUNT_PCT_RE = /\d+%\s*off/i;
const STAR_REVIEW_RE = /\b\d+(?:\.\d+)?\s*(?:stars?|ratings?|reviews?)\b/i;
const INTERNAL_QA_RE = /(?:\bevergreen\s+fill\b|\basin\s+verified\b|\.ca\s+edge\b|\btodo\b)/i;

export function checkAssociatesTextGuard(text: string): string[] {
  const issues: string[] = [];
  if (!text) return issues;
  if (DOLLAR_PRICE_RE.test(text)) {
    issues.push('Contains a dollar price ($...). Remove pricing to comply with Amazon Associates policy.');
  }
  if (DISCOUNT_PCT_RE.test(text)) {
    issues.push('Contains a discount percentage (% off). Prohibited by Amazon Associates policy.');
  }
  if (STAR_REVIEW_RE.test(text)) {
    issues.push('Contains star rating or review count wording. Prohibited by Amazon Associates policy.');
  }
  if (INTERNAL_QA_RE.test(text)) {
    issues.push('Contains internal QA jargon ("evergreen fill", "asin verified", ".ca edge", or "todo"). Move to Internal QA Notes.');
  }
  return issues;
}

export function validateProduct(product: ProductRecord): ProductValidationResult {
  const errors: FieldValidationError[] = [];

  const addError = (
    field: string,
    label: string,
    message: string,
    kind: FieldValidationError['kind']
  ) => {
    errors.push({ field, label, message, kind });
  };

  // 1. ASIN & Amazon URL
  const cleanAsin = (product.asin || '').trim().toUpperCase();
  if (!cleanAsin) {
    addError('asin', 'ASIN', 'ASIN is required (10 alphanumeric characters).', 'missing');
  } else if (!ASIN_RE.test(cleanAsin)) {
    addError('asin', 'ASIN', 'ASIN must be exactly 10 uppercase letters or digits (/^[A-Z0-9]{10}$/).', 'format');
  }

  const rawAmazonUrl = (product.amazonUrl || '').trim();
  if (!rawAmazonUrl) {
    addError('amazonUrl', 'Exact Amazon URL', 'Exact Amazon Product URL is required.', 'missing');
  } else {
    const parsed = parseAmazonUrl(rawAmazonUrl);
    if (!parsed.isValidUrl || !parsed.isAmazonDomain) {
      addError('amazonUrl', 'Exact Amazon URL', 'URL must be a valid https://amazon.* product link.', 'format');
    } else if (!parsed.asin) {
      addError('amazonUrl', 'Exact Amazon URL', 'URL must include /dp/<ASIN> or /gp/product/<ASIN>.', 'format');
    } else if (cleanAsin && parsed.asin !== cleanAsin) {
      addError(
        'amazonUrl',
        'Exact Amazon URL',
        `URL ASIN (${parsed.asin}) does not match ASIN field (${cleanAsin}).`,
        'format'
      );
    }
  }

  // 2. Brand & Title
  if (!(product.brand || '').trim()) {
    addError('brand', 'Brand', 'Brand name is required.', 'missing');
  }
  if (!(product.title || '').trim()) {
    addError('title', 'Product Title', 'Product Title matching exact Amazon listing variant is required.', 'missing');
  }

  // 3. 3-Dimensional Categorization
  if (!product.priceRange) {
    addError('priceRange', 'Price Band', 'Editorial Budget Band is required.', 'missing');
  } else if (!VALID_PRICE_BANDS.has(product.priceRange)) {
    addError('priceRange', 'Price Band', `Invalid priceRange value "${product.priceRange}".`, 'format');
  }

  if (!product.categorySlug) {
    addError('categorySlug', 'Parent Category', 'Level-1 Parent Category is required.', 'missing');
  }
  if (!product.subcategorySlug) {
    addError('subcategorySlug', 'Subcategory', 'Level-2 Subcategory is required.', 'missing');
  } else if (product.categorySlug && !getSubcategoryDef(product.categorySlug, product.subcategorySlug)) {
    addError(
      'subcategorySlug',
      'Subcategory',
      `Subcategory "${product.subcategorySlug}" does not belong to "${product.categorySlug}".`,
      'format'
    );
  }

  // 4. Official Brand Video
  const cleanVideoId = (product.videoId || '').trim();
  if (!cleanVideoId) {
    addError('videoId', 'YouTube Video ID', 'Official brand YouTube Video ID is required.', 'missing');
  } else if (!VIDEO_ID_RE.test(cleanVideoId)) {
    addError('videoId', 'YouTube Video ID', 'YouTube Video ID must be 11 characters (/^[A-Za-z0-9_-]{11}$/).', 'format');
  }

  if (!(product.videoChannel || '').trim()) {
    addError('videoChannel', 'Channel Name', 'Official YouTube channel name is required.', 'missing');
  }

  // 5. Public editorial copy
  if (!(product.why || '').trim()) {
    addError('why', 'Public Description', 'Public description (why) is required (1–2 sentences).', 'missing');
  }

  // 6. Dual Comparison Table Specs (all 4 simpleSpecs + all 6 detailedSpecs)
  for (const spec of SIMPLE_SPEC_FIELDS) {
    const val = (product.simpleSpecs?.[spec.key] || '').trim();
    if (!val) {
      addError(`simpleSpecs.${spec.key}`, `Quick Spec: ${spec.label}`, `${spec.label} is required.`, 'missing');
    }
  }
  for (const spec of DETAILED_SPEC_FIELDS) {
    const val = (product.detailedSpecs?.[spec.key] || '').trim();
    if (!val) {
      addError(`detailedSpecs.${spec.key}`, `Tech Spec: ${spec.label}`, `${spec.label} is required.`, 'missing');
    }
  }

  // 7. Amazon Associates Text Guard
  const textChecks: { field: string; label: string; value: string }[] = [
    { field: 'title', label: 'Product Title', value: product.title || '' },
    { field: 'badge', label: 'Short Badge', value: product.badge || '' },
    { field: 'why', label: 'Public Description (why)', value: product.why || '' },
    ...SIMPLE_SPEC_FIELDS.map((s) => ({
      field: `simpleSpecs.${s.key}`,
      label: `Quick Spec: ${s.label}`,
      value: product.simpleSpecs?.[s.key] || '',
    })),
    ...DETAILED_SPEC_FIELDS.map((s) => ({
      field: `detailedSpecs.${s.key}`,
      label: `Tech Spec: ${s.label}`,
      value: product.detailedSpecs?.[s.key] || '',
    })),
  ];

  for (const item of textChecks) {
    const issues = checkAssociatesTextGuard(item.value);
    for (const msg of issues) {
      addError(item.field, item.label, msg, 'associates');
    }
  }

  const byField: Record<string, string[]> = {};
  for (const err of errors) {
    if (!byField[err.field]) byField[err.field] = [];
    byField[err.field].push(err.message);
  }

  return {
    valid: errors.length === 0,
    errors,
    byField,
    missingCount: errors.filter((e) => e.kind === 'missing').length,
    associatesViolationCount: errors.filter((e) => e.kind === 'associates').length,
  };
}

export interface EventValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateEvent(
  event: EventWindow,
  existingEvents: EventWindow[],
  editingOriginalId?: string
): EventValidationResult {
  const errors: Record<string, string> = {};
  const id = (event.id || '').trim();
  if (!id) {
    errors.id = 'Event ID is required (lowercase slug, e.g. valentines).';
  } else if (!/^[a-z0-9-]+$/.test(id)) {
    errors.id = 'Event ID may only contain lowercase letters, numbers, and hyphens.';
  } else if (
    existingEvents.some((e) => e.id === id && e.id !== editingOriginalId)
  ) {
    errors.id = `Event ID "${id}" already exists.`;
  }

  if (!(event.name || '').trim()) {
    errors.name = 'Event display name is required.';
  }

  if (!ISO_DATE_RE.test(event.start || '')) {
    errors.start = 'Start date must be YYYY-MM-DD.';
  }
  if (!ISO_DATE_RE.test(event.end || '')) {
    errors.end = 'End date must be YYYY-MM-DD.';
  }
  if (
    ISO_DATE_RE.test(event.start || '') &&
    ISO_DATE_RE.test(event.end || '') &&
    event.start > event.end
  ) {
    errors.end = 'End date must be on or after start date (start <= end).';
  }

  if (!HEX_COLOR_RE.test(event.bg || '')) {
    errors.bg = 'Background color must be a 6-digit hex color (e.g. #1F4D36).';
  }
  if (!HEX_COLOR_RE.test(event.ink || '')) {
    errors.ink = 'Text color must be a 6-digit hex color (e.g. #FFF6EE).';
  }
  if (!HEX_COLOR_RE.test(event.accent || '')) {
    errors.accent = 'Accent color must be a 6-digit hex color (e.g. #E5574B).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
