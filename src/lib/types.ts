export type PriceBand = 'under-5' | 'under-10' | 'under-25' | '25-50' | '50-100' | '100+';

export type LegacyCategory =
  | 'tech'
  | 'home'
  | 'kitchen'
  | 'tools'
  | 'fitness'
  | 'beauty'
  | 'outdoor'
  | 'pets'
  | 'jewelry'
  | 'fashion'
  | 'toys'
  | 'baby';

export interface SimpleSpecs {
  bestFor: string;
  standoutFeature: string;
  easeOfUse: string;
  portability: string;
}

export interface DetailedSpecs {
  dimensionsWeight: string;
  powerOrBattery: string;
  material: string;
  capacityOrSize: string;
  includedInBox: string;
  warranty: string;
}

export interface ProductRecord {
  id: string;
  asin: string;
  amazonUrl: string;
  brand: string;
  title: string;
  priceRange: PriceBand | '';
  categorySlug: string;
  subcategorySlug: string;
  category: string;
  videoId: string;
  videoChannel: string;
  image?: string;
  url?: string;
  badge: string;
  why: string;
  hot: boolean;
  event: string | null;
  keywords: string[];
  source?: string;
  internalNotes?: string;
  simpleSpecs: SimpleSpecs;
  detailedSpecs: DetailedSpecs;
}

export interface EventWindow {
  id: string;
  name: string;
  start: string;
  end: string;
  bg: string;
  ink: string;
  accent: string;
}

export interface CatalogPayload {
  site: string;
  updated: string;
  count: number;
  products: ProductRecord[];
  events: EventWindow[];
  hasAssociatesTag?: boolean;
  publishTargetConfigured?: boolean;
  lastPublishedAt?: string | null;
}

export interface BackofficeCandidate {
  title: string;
  description: string;
  source: string;
  trendEvidence: string;
  suggestedGroup: string;
  categorySlug?: string;
  subcategorySlug?: string;
  priceBand: string;
  asin: string;
  videoId: string;
  status: string;
  brand?: string;
  videoChannel?: string;
  badge?: string;
  simpleSpecs?: {
    bestFor: string;
    standoutFeature: string;
    easeOfUse: string;
    portability: string;
  };
  detailedSpecs?: {
    dimensionsWeight: string;
    powerOrBattery: string;
    material: string;
    capacityOrSize: string;
    includedInBox: string;
    warranty: string;
  };
}

export interface CandidateDecision {
  date: string;
  asin: string;
  title: string;
  group: string;
  categorySlug?: string;
  subcategorySlug?: string;
  decision: 'approved' | 'rejected';
  reason: string;
  sync?: 'local' | 'ok' | 'fail';
}

export type WorkspaceView = 'audit' | 'matrix' | 'editor' | 'events' | 'candidates';
