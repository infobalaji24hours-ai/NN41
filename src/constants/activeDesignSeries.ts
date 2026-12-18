/**
 * Active Design Series Configuration
 * Controls which Casement and Sliding series names appear in popups when creating/editing designs.
 */

export interface ActiveDesignSeriesItem {
  id: string;
  name: string;
  type: 'casement' | 'sliding';
  brand?: string;
  frameWidthMm: number;
  sashWidthMm: number;
  tracks?: 2 | 3 | 4;
  isActive: boolean;
  isDefault?: boolean;
}

export const STORAGE_KEY_ACTIVE_DESIGN_SERIES_V1 = 'upvc_active_design_series_v1';
export const STORAGE_KEY_ACTIVE_DESIGN_SERIES = 'upvc_active_design_series_v2';
export const EVENT_ACTIVE_SERIES_UPDATED = 'upvc_active_series_updated';

export const DEFAULT_ACTIVE_DESIGN_SERIES: ActiveDesignSeriesItem[] = [
  // Casement Series (DURON 60MM Exact Specs First)
  {
    id: 'casement-60',
    name: 'DURON 60MM Casement Series',
    type: 'casement',
    brand: 'DURON 60MM',
    frameWidthMm: 58,
    sashWidthMm: 78,
    isActive: true,
    isDefault: true,
  },
  {
    id: 'case-duron-60-28',
    name: 'DURON 60MM Casement Slim (28/46mm)',
    type: 'casement',
    brand: 'DURON 60MM',
    frameWidthMm: 46,
    sashWidthMm: 78,
    isActive: true,
    isDefault: true,
  },
  {
    id: 'prominance-casement-60',
    name: 'Prominance Optima Casement 60',
    type: 'casement',
    brand: 'Prominance',
    frameWidthMm: 60,
    sashWidthMm: 80,
    isActive: true,
    isDefault: true,
  },
  {
    id: 'case-65-heavy',
    name: 'Casement 65mm Heavy Luxury Series',
    type: 'casement',
    brand: 'Luxury',
    frameWidthMm: 65,
    sashWidthMm: 78,
    isActive: false,
    isDefault: true,
  },

  // Sliding Series (DURON 60MM Exact Specs First)
  {
    id: 'sliding-60',
    name: 'DURON 60MM Sliding Series (2-Track 62mm)',
    type: 'sliding',
    brand: 'DURON 60MM',
    frameWidthMm: 62,
    sashWidthMm: 57,
    tracks: 2,
    isActive: true,
    isDefault: true,
  },
  {
    id: 'slide-duron-112-3t',
    name: 'DURON 60MM 3-Track Slider (112mm + Mesh)',
    type: 'sliding',
    brand: 'DURON 60MM',
    frameWidthMm: 112,
    sashWidthMm: 66,
    tracks: 3,
    isActive: true,
    isDefault: true,
  },
  {
    id: 'slide-88-3t',
    name: '2.5-Track / 3-Track 88mm Slider (with Mesh)',
    type: 'sliding',
    brand: 'Standard',
    frameWidthMm: 88,
    sashWidthMm: 75,
    tracks: 3,
    isActive: true,
    isDefault: true,
  },
  {
    id: 'prominance-sliding-60',
    name: 'Prominance Optima Sliding 60',
    type: 'sliding',
    brand: 'Prominance',
    frameWidthMm: 62,
    sashWidthMm: 57,
    tracks: 2,
    isActive: false,
    isDefault: true,
  },
];

/**
 * Read all series (active and inactive) from storage or default
 */
export function getAllDesignSeries(): ActiveDesignSeriesItem[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY_ACTIVE_DESIGN_SERIES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
      // One-time upgrade from v1: load DURON 60MM defaults + preserve user custom series
      const rawV1 = localStorage.getItem(STORAGE_KEY_ACTIVE_DESIGN_SERIES_V1);
      if (rawV1) {
        const parsedV1 = JSON.parse(rawV1);
        if (Array.isArray(parsedV1)) {
          const custom = parsedV1.filter((item: ActiveDesignSeriesItem) => !item.isDefault);
          const merged = [...DEFAULT_ACTIVE_DESIGN_SERIES, ...custom];
          localStorage.setItem(STORAGE_KEY_ACTIVE_DESIGN_SERIES, JSON.stringify(merged));
          return merged;
        }
      }
    }
  } catch {
    // fallback
  }
  return DEFAULT_ACTIVE_DESIGN_SERIES;
}

/**
 * Save all series to storage and trigger event
 */
export function saveAllDesignSeries(items: ActiveDesignSeriesItem[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_ACTIVE_DESIGN_SERIES, JSON.stringify(items));
      window.dispatchEvent(new CustomEvent(EVENT_ACTIVE_SERIES_UPDATED, { detail: items }));
    }
  } catch (err) {
    console.error('Failed to save active design series', err);
  }
}

/**
 * Get ONLY active series for design creation popups
 */
export function getActiveDesignSeries(type?: 'casement' | 'sliding'): ActiveDesignSeriesItem[] {
  const all = getAllDesignSeries();
  const active = all.filter((s) => s.isActive);
  if (!type) return active;
  return active.filter((s) => s.type === type);
}
