import { AIMathProfile, AISketchRule, AITaughtSketchExample } from '../types/aiSketch';
import {
  loadAISketchExamples,
  loadAISketchRules,
  saveAISketchExamples,
  saveAISketchRules,
} from './aiSketchTraining';
import { loadAIMathProfile, saveAIMathProfile } from './inchSootMath';

const DB_NAME = 'upvc_ai_dataset_db';
const DB_VERSION = 1;
const STORE_NAME = 'samples';

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDatasetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open dataset DB'));
  });
}

function syncTopExamplesToLocalStorage(allSamples: AITaughtSketchExample[]): void {
  // Keep localStorage within safe ~4MB limits by syncing latest 25 examples (preferring ones with visualFingerprint)
  const sorted = [...allSamples].sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt))
  );
  saveAISketchExamples(sorted.slice(0, 25));
}

/**
 * Loads ALL collected training samples (merging IndexedDB + localStorage, newest first).
 */
export async function getAllDatasetSamples(): Promise<AITaughtSketchExample[]> {
  const lsExamples = loadAISketchExamples();
  if (!isIndexedDbAvailable()) {
    return lsExamples;
  }

  try {
    const db = await openDatasetDb();
    const idbItems: AITaughtSketchExample[] = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    const map = new Map<string, AITaughtSketchExample>();
    for (const item of lsExamples) {
      if (item?.id) map.set(item.id, item);
    }
    for (const item of idbItems) {
      if (item?.id) map.set(item.id, item);
    }

    return Array.from(map.values()).sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
  } catch (err) {
    console.warn('IndexedDB read fallback to localStorage:', err);
    return lsExamples;
  }
}

/**
 * Saves or updates a single training sample into IndexedDB and syncs active memory to localStorage.
 */
export async function saveDatasetSample(sample: AITaughtSketchExample): Promise<AITaughtSketchExample[]> {
  if (isIndexedDbAvailable()) {
    try {
      const db = await openDatasetDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(sample);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (err) {
      console.warn('IndexedDB save failed, saving to localStorage only:', err);
    }
  }

  const all = await getAllDatasetSamples();
  const deduped = [sample, ...all.filter((x) => x.id !== sample.id)];
  syncTopExamplesToLocalStorage(deduped);
  return deduped;
}

/**
 * Deletes a training sample from both IndexedDB and localStorage.
 */
export async function deleteDatasetSample(id: string): Promise<AITaughtSketchExample[]> {
  if (isIndexedDbAvailable()) {
    try {
      const db = await openDatasetDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (err) {
      console.warn('IndexedDB delete failed:', err);
    }
  }

  const remaining = (await getAllDatasetSamples()).filter((x) => x.id !== id);
  syncTopExamplesToLocalStorage(remaining);
  return remaining;
}

export interface DatasetInsightReport {
  totalSamples: number;
  totalFrames: number;
  coupledDesignsCount: number;
  topSeries: { name: string; count: number }[];
  topSashes: { name: string; count: number }[];
  autoDiscoveredRules: AISketchRule[];
}

/**
 * Analyzes all collected samples locally and derives summary statistics + reusable rules.
 */
export function compileDatasetInsights(
  samples: AITaughtSketchExample[],
  existingRules: AISketchRule[]
): DatasetInsightReport {
  let totalFrames = 0;
  let coupledDesignsCount = 0;
  const seriesCounts = new Map<string, number>();
  const sashCounts = new Map<string, number>();

  for (const s of samples) {
    const bp = s.blueprint;
    totalFrames += bp.frames?.length || 0;
    if ((bp.couplings?.length || 0) > 0 || (bp.frames?.length || 0) > 1) {
      coupledDesignsCount++;
    }
    for (const f of bp.frames || []) {
      seriesCounts.set(f.series, (seriesCounts.get(f.series) || 0) + 1);
      for (const p of f.pockets || []) {
        sashCounts.set(p.sashType, (sashCounts.get(p.sashType) || 0) + 1);
      }
    }
  }

  // Discover recurring OCR/keyword -> Sash rules from collected dataset
  const autoDiscoveredRules: AISketchRule[] = [];
  const keywordMap = new Map<string, Map<string, number>>();
  const hasRuleSymbol = (sym: string) =>
    existingRules.some((r) => r.symbolOrPattern.toLowerCase() === sym.toLowerCase()) ||
    autoDiscoveredRules.some((r) => r.symbolOrPattern.toLowerCase() === sym.toLowerCase());

  for (const s of samples) {
    const text = `${s.ocrText || ''} ${s.userNote || ''} ${s.title || ''}`.toLowerCase();
    const tokens = text
      .replace(/[^\p{L}\p{N}_-]+/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2 && t.length <= 16 && !/^\d+$/.test(t));
    const uniqueTokens = Array.from(new Set(tokens));
    const primarySash = s.blueprint.frames?.[0]?.pockets?.[0]?.sashType;
    if (!primarySash) continue;

    for (const tok of uniqueTokens) {
      if (!keywordMap.has(tok)) keywordMap.set(tok, new Map());
      const counts = keywordMap.get(tok)!;
      counts.set(primarySash, (counts.get(primarySash) || 0) + 1);
    }
  }

  for (const [tok, sashMap] of keywordMap.entries()) {
    const entries = Array.from(sashMap.entries()).sort((a, b) => b[1] - a[1]);
    if (entries.length > 0 && entries[0][1] >= 2 && !hasRuleSymbol(tok)) {
      autoDiscoveredRules.push({
        id: `dataset-rule-${Date.now()}-${autoDiscoveredRules.length}`,
        symbolOrPattern: tok,
        meaning: `${entries[0][0]} (डेटासेट के ${entries[0][1]} स्केच से सीखा गया)`,
        category: 'sash',
        enabled: true,
      });
      if (autoDiscoveredRules.length >= 8) break;
    }
  }

  return {
    totalSamples: samples.length,
    totalFrames,
    coupledDesignsCount,
    topSeries: Array.from(seriesCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    topSashes: Array.from(sashCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    autoDiscoveredRules,
  };
}

export interface ExportedTrainingDatasetBundle {
  version: 3;
  appName: string;
  exportedAt: string;
  totalSamples: number;
  stats: Omit<DatasetInsightReport, 'autoDiscoveredRules'>;
  mathProfile: AIMathProfile;
  rules: AISketchRule[];
  samples: AITaughtSketchExample[];
}

/**
 * Builds the complete JSON bundle for downloading & sharing back with the developer/assistant.
 */
export async function buildDatasetExportBundle(): Promise<ExportedTrainingDatasetBundle> {
  const samples = await getAllDatasetSamples();
  const rules = loadAISketchRules();
  const mathProfile = loadAIMathProfile();
  const insights = compileDatasetInsights(samples, rules);

  return {
    version: 3,
    appName: 'uPVC CAD Studio — Offline AI Training Dataset',
    exportedAt: new Date().toISOString(),
    totalSamples: samples.length,
    stats: {
      totalSamples: insights.totalSamples,
      totalFrames: insights.totalFrames,
      coupledDesignsCount: insights.coupledDesignsCount,
      topSeries: insights.topSeries,
      topSashes: insights.topSashes,
    },
    mathProfile,
    rules,
    samples,
  };
}

/**
 * Imports a JSON training dataset bundle (supporting v1/v2/v3 packs) into IndexedDB & localStorage.
 */
export async function importDatasetBundleFromJson(rawJson: string): Promise<{
  importedSamplesCount: number;
  importedRulesCount: number;
  samples: AITaughtSketchExample[];
}> {
  const parsed = JSON.parse(rawJson);
  const incomingSamples: AITaughtSketchExample[] = Array.isArray(parsed?.samples)
    ? parsed.samples
    : Array.isArray(parsed?.examples)
      ? parsed.examples
      : [];
  const incomingRules: AISketchRule[] = Array.isArray(parsed?.rules) ? parsed.rules : [];

  if (parsed?.mathProfile && typeof parsed.mathProfile === 'object') {
    saveAIMathProfile({ ...loadAIMathProfile(), ...parsed.mathProfile });
  }

  let rulesAdded = 0;
  if (incomingRules.length > 0) {
    const existing = loadAISketchRules();
    const existingIds = new Set(existing.map((r) => r.id));
    const mergedRules = [...existing];
    for (const r of incomingRules) {
      if (r?.symbolOrPattern && r?.meaning && !existingIds.has(r.id)) {
        mergedRules.unshift(r);
        rulesAdded++;
      }
    }
    saveAISketchRules(mergedRules);
  }

  let allSamples = await getAllDatasetSamples();
  const existingMap = new Map(allSamples.map((s) => [s.id, s]));
  let addedSamples = 0;

  for (const s of incomingSamples) {
    if (s?.id && s?.blueprint) {
      if (!existingMap.has(s.id)) addedSamples++;
      allSamples = await saveDatasetSample(s);
    }
  }

  return {
    importedSamplesCount: addedSamples,
    importedRulesCount: rulesAdded,
    samples: allSamples,
  };
}
