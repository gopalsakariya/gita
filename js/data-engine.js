/**
 * data-engine.js (v3.0)
 * Core Scripture API client, 1-Second Static Bundle Loader, Dexie IndexedDB Vault (v3),
 * 20+ Commentator Parser, Google Sheets CSV/GViz Enrichment Layer, SRS Cards,
 * Multi-Color Commentary Highlights, 365-Day Study Heatmap & Streak Engine,
 * Translation Cache Manager, R2/jsDelivr Audio Mirror & Giscus Config Persistence.
 */

export const API_BASE_URL = 'https://vedicscriptures.github.io';
export const STATIC_BUNDLE_URL = './data/gita-bundle.json';
export const TOTAL_VERSES = 700;
const WORKER_CONCURRENCY = 8;

// Canonical verse counts across all 18 Adhyayas
export const CHAPTER_VERSE_COUNTS = [
  47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 35, 27, 20, 24, 28, 78
];

// Metadata registry for vedicscriptures.github.io commentators & translators
export const COMMENTATOR_META = {
  tej:     { name: 'Swami Tejomayananda',            tradition: 'Advaita / Chinmaya Mission',    langs: ['Hindi'],                         order: 1,  wiki: 'Tejomayananda' },
  rams:    { name: 'Swami Ramsukhdas',               tradition: 'Gita Press / Sadhak Sanjivani', langs: ['Hindi', 'Sanskrit'],             order: 2,  wiki: 'Swami_Ramsukhdas' },
  chinmay: { name: 'Swami Chinmayananda',            tradition: 'Advaita Vedanta',               langs: ['Hindi'],                         order: 3,  wiki: 'Chinmayananda_Saraswati' },
  siva:    { name: 'Swami Sivananda',                tradition: 'Divine Life Society',           langs: ['English'],                       order: 4,  wiki: 'Sivananda_Saraswati' },
  purohit: { name: 'Shri Purohit Swami',             tradition: 'Classical Literary',            langs: ['English'],                       order: 5,  wiki: 'Shri_Purohit_Swami' },
  gambir:  { name: 'Swami Gambirananda',             tradition: 'Ramakrishna Order / Advaita',   langs: ['English'],                       order: 6,  wiki: 'Gambhirananda' },
  adi:     { name: 'Swami Adidevananda',             tradition: 'Vishishtadvaita',               langs: ['English'],                       order: 7,  wiki: 'Vishishtadvaita' },
  prabhu:  { name: 'A.C. Bhaktivedanta Prabhupada',  tradition: 'Gaudiya Vaishnava',             langs: ['English'],                       order: 8,  wiki: 'A._C._Bhaktivedanta_Swami_Prabhupada' },
  sankar:  { name: 'Sri Shankaracharya',             tradition: 'Advaita Vedanta (Bhashya)',     langs: ['Sanskrit', 'Hindi', 'English'],  order: 9,  wiki: 'Adi_Shankara' },
  raman:   { name: 'Sri Ramanujacharya',             tradition: 'Vishishtadvaita (Bhashya)',     langs: ['Sanskrit', 'English'],           order: 10, wiki: 'Ramanuja' },
  madhav:  { name: 'Sri Madhvacharya',               tradition: 'Dvaita Vedanta',                langs: ['Sanskrit'],                      order: 11, wiki: 'Madhvacharya' },
  anand:   { name: 'Sri Anandagiri',                 tradition: 'Advaita Sub-commentary',        langs: ['Sanskrit'],                      order: 12, wiki: 'Anandagiri' },
  abhinav: { name: 'Sri Abhinavagupta',              tradition: 'Kashmir Shaivism',              langs: ['Sanskrit', 'English'],           order: 13, wiki: 'Abhinavagupta' },
  srid:    { name: 'Sri Sridhara Swami',             tradition: 'Advaita-Bhakti Synthesis',      langs: ['Sanskrit'],                      order: 14, wiki: 'Sridhara_Svami' },
  ms:      { name: 'Sri Madhusudana Saraswati',      tradition: 'Gudhartha Dipika',              langs: ['Sanskrit'],                      order: 15, wiki: 'Madhusudana_Sarasvati' },
  vallabh: { name: 'Sri Vallabhacharya',             tradition: 'Shuddhadvaita',                 langs: ['Sanskrit'],                      order: 16, wiki: 'Vallabhacharya' },
  jaya:    { name: 'Sri Jayatirtha',                 tradition: 'Dvaita',                        langs: ['Sanskrit'],                      order: 17, wiki: 'Jayatirtha' },
  dhan:    { name: 'Sri Dhanpati',                   tradition: 'Advaita',                       langs: ['Sanskrit'],                      order: 18, wiki: 'Advaita_Vedanta' },
  venkat:  { name: 'Sri Vedantadeshika',             tradition: 'Vishishtadvaita',               langs: ['Sanskrit'],                      order: 19, wiki: 'Vedanta_Desika' },
  puru:    { name: 'Sri Purushottamji',              tradition: 'Shuddhadvaita',                 langs: ['Sanskrit'],                      order: 20, wiki: 'Shuddhadvaita' },
  neel:    { name: 'Sri Neelkanth',                  tradition: 'Classical Sanskrit',            langs: ['Sanskrit'],                      order: 21, wiki: 'Nilakantha_Chaturdhara' },
  san:     { name: 'Dr. S. Sankaranarayan',          tradition: 'Academic Translation',          langs: ['English'],                       order: 22, wiki: 'Bhagavad_Gita' }
};

const FIELD_LABELS = {
  ht: { label: 'Hindi Translation (हिन्दी अनुवाद)',   lang: 'hi', type: 'translation' },
  hc: { label: 'Hindi Commentary (हिन्दी टीका)',      lang: 'hi', type: 'commentary' },
  et: { label: 'English Translation',                 lang: 'en', type: 'translation' },
  ec: { label: 'English Commentary',                  lang: 'en', type: 'commentary' },
  sc: { label: 'Sanskrit Commentary (संस्कृत टीका)',   lang: 'sa', type: 'commentary' }
};

const RESERVED_RAW_KEYS = new Set([
  '_id', 'chapter', 'verse', 'slok', 'transliteration'
]);

/* ==========================================================================
   Dexie.js IndexedDB Database Initialization (v1 -> v2 -> v3 Seamless Upgrade)
   ========================================================================== */
function createDatabase() {
  if (typeof window === 'undefined' || !window.Dexie) {
    throw new Error('Dexie.js library failed to load. Check network or CDN access.');
  }
  const db = new window.Dexie('BhagavadGitaEnterpriseDB');

  db.version(1).stores({
    chapters:  'chapter_number',
    verses:    'id, chapter, verse',
    sheetMeta: 'id, chapter, verse',
    bookmarks: 'id, chapter, verse, createdAt',
    notes:     'id, chapter, verse, updatedAt',
    history:   'id, chapter, verse, readAt',
    kv:        'key'
  });

  db.version(2).stores({
    chapters:     'chapter_number',
    verses:       'id, chapter, verse',
    sheetMeta:    'id, chapter, verse',
    bookmarks:    'id, chapter, verse, createdAt',
    notes:        'id, chapter, verse, updatedAt',
    history:      'id, chapter, verse, readAt',
    kv:           'key',
    srs:          'id, dueAt, chapter',
    studyLog:     'date',
    translations: 'key, verseId, targetLang',
    plans:        'id'
  });

  db.version(3).stores({
    chapters:     'chapter_number',
    verses:       'id, chapter, verse',
    sheetMeta:    'id, chapter, verse',
    bookmarks:    'id, chapter, verse, createdAt',
    notes:        'id, chapter, verse, updatedAt',
    history:      'id, chapter, verse, readAt',
    kv:           'key',
    srs:          'id, dueAt, chapter',
    studyLog:     'date',
    translations: 'key, verseId, targetLang',
    plans:        'id',
    highlights:   '++id, verseId, chapter, color, createdAt'
  });

  return db;
}

export const db = createDatabase();

const memCache = {
  chapters: null,
  sheetMap: null
};

export function makeVerseId(chapter, verse) {
  return `${Number(chapter)}.${Number(verse)}`;
}

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getRandomVerseRef() {
  const ch = Math.floor(Math.random() * 18) + 1;
  const maxV = CHAPTER_VERSE_COUNTS[ch - 1] || 20;
  const v = Math.floor(Math.random() * maxV) + 1;
  return { chapter: ch, verse: v };
}

/* ==========================================================================
   Resilient Network Fetch with Timeout & Retry
   ========================================================================== */
async function fetchJsonWithRetry(url, retries = 2, timeoutMs = 12000) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function runWorkerPool(items, concurrency, workerFn) {
  const results = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await workerFn(items[idx], idx);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

/* ==========================================================================
   Dynamic 20+ Commentator Extractor & Verse Normalizer
   ========================================================================== */
export function extractCommentaries(raw) {
  if (!raw || typeof raw !== 'object') return [];

  const list = [];
  for (const [key, val] of Object.entries(raw)) {
    if (RESERVED_RAW_KEYS.has(key) || !val || typeof val !== 'object') continue;

    const blocks = [];
    for (const [fieldKey, meta] of Object.entries(FIELD_LABELS)) {
      const text = typeof val[fieldKey] === 'string' ? val[fieldKey].trim() : '';
      if (text && text !== 'No commentary.' && text !== 'Not available') {
        blocks.push({
          field: fieldKey,
          type: meta.type,
          lang: meta.lang,
          label: meta.label,
          text
        });
      }
    }

    if (blocks.length === 0) continue;

    const registry = COMMENTATOR_META[key] || {};
    const detectedLangs = [...new Set(blocks.map((b) =>
      b.lang === 'hi' ? 'Hindi' : b.lang === 'en' ? 'English' : 'Sanskrit'
    ))];

    list.push({
      key,
      author: val.author || registry.name || key.toUpperCase(),
      tradition: registry.tradition || 'Classical / Modern Commentary',
      wiki: registry.wiki || '',
      langs: detectedLangs,
      order: registry.order || 99,
      blocks
    });
  }

  return list.sort((a, b) => a.order - b.order);
}

export function normalizeVerse(raw, sheetEntry = null) {
  const chapter = Number(raw.chapter);
  const verse = Number(raw.verse);
  const id = makeVerseId(chapter, verse);
  const commentaries = extractCommentaries(raw);

  const hindiBlob = commentaries
    .flatMap((c) => c.blocks.filter((b) => b.lang === 'hi').map((b) => b.text))
    .join(' ');
  const englishBlob = commentaries
    .flatMap((c) => c.blocks.filter((b) => b.lang === 'en').map((b) => b.text))
    .join(' ');

  return {
    id,
    chapter,
    verse,
    slok: (raw.slok || '').trim(),
    transliteration: (raw.transliteration || '').trim(),
    commentaries,
    searchHi: hindiBlob,
    searchEn: englishBlob,
    sheet: sheetEntry || null,
    raw
  };
}

export function getPrimaryTranslation(verseObj, preferredKey = 'tej') {
  if (!verseObj) return { text: 'Translation unavailable', author: '', lang: 'en', key: '' };

  if (verseObj.sheet?.custom_hi && preferredKey === 'sheet_hi') {
    return { text: verseObj.sheet.custom_hi, author: 'Custom Sheet (Hindi)', lang: 'hi', key: 'sheet_hi' };
  }
  if (verseObj.sheet?.custom_en && preferredKey === 'sheet_en') {
    return { text: verseObj.sheet.custom_en, author: 'Custom Sheet (English)', lang: 'en', key: 'sheet_en' };
  }

  const list = verseObj.commentaries || [];
  const fallbackOrder = [preferredKey, 'tej', 'rams', 'siva', 'purohit', 'gambir', 'chinmay'];

  for (const key of fallbackOrder) {
    const match = list.find((c) => c.key === key);
    if (match && match.blocks.length > 0) {
      const preferredBlock =
        match.blocks.find((b) => b.type === 'translation') || match.blocks[0];
      return {
        text: preferredBlock.text,
        author: match.author,
        lang: preferredBlock.lang,
        key: match.key
      };
    }
  }

  const first = list[0];
  if (first && first.blocks[0]) {
    return {
      text: first.blocks[0].text,
      author: first.author,
      lang: first.blocks[0].lang,
      key: first.key
    };
  }

  return { text: 'Translation unavailable', author: '', lang: 'en', key: '' };
}

/* ==========================================================================
   Chapters & Verses Access Layer (IndexedDB-First + API Fallback)
   ========================================================================== */
async function getSheetMap() {
  if (memCache.sheetMap) return memCache.sheetMap;
  const rows = await db.sheetMeta.toArray();
  const map = new Map();
  for (const row of rows) map.set(row.id, row);
  memCache.sheetMap = map;
  return map;
}

function attachSheet(verseRecord, sheetMap) {
  if (!verseRecord) return null;
  const sheet = sheetMap.get(verseRecord.id) || null;
  return sheet ? { ...verseRecord, sheet } : verseRecord;
}

export async function getChapters(forceRefresh = false) {
  if (!forceRefresh && memCache.chapters) return memCache.chapters;

  if (!forceRefresh) {
    const cached = await db.chapters.orderBy('chapter_number').toArray();
    if (cached.length === 18) {
      memCache.chapters = cached;
      return cached;
    }
  }

  try {
    const fresh = await fetchJsonWithRetry(`${API_BASE_URL}/chapters`);
    const sorted = [...fresh].sort((a, b) => a.chapter_number - b.chapter_number);
    await db.chapters.bulkPut(sorted);
    memCache.chapters = sorted;
    return sorted;
  } catch (err) {
    const fallback = await db.chapters.orderBy('chapter_number').toArray();
    if (fallback.length > 0) {
      memCache.chapters = fallback;
      return fallback;
    }
    throw err;
  }
}

export async function getChapter(chapterNum) {
  const num = Number(chapterNum);
  const chapters = await getChapters();
  return chapters.find((c) => Number(c.chapter_number) === num) || null;
}

export async function getVerse(chapterNum, verseNum, forceRefresh = false) {
  const ch = Number(chapterNum);
  const v = Number(verseNum);
  const id = makeVerseId(ch, v);
  const sheetMap = await getSheetMap();

  if (!forceRefresh) {
    const cached = await db.verses.get(id);
    if (cached) return attachSheet(cached, sheetMap);
  }

  const raw = await fetchJsonWithRetry(`${API_BASE_URL}/slok/${ch}/${v}`);
  const normalized = normalizeVerse(raw, sheetMap.get(id) || null);
  await db.verses.put(normalized);
  return normalized;
}

export async function getChapterVerses(chapterNum, onProgress = null) {
  const ch = Number(chapterNum);
  const chapterMeta = await getChapter(ch);
  const total = chapterMeta?.verses_count || CHAPTER_VERSE_COUNTS[ch - 1] || 0;
  const sheetMap = await getSheetMap();

  const existing = await db.verses.where('chapter').equals(ch).toArray();
  const existingMap = new Map(existing.map((item) => [item.verse, item]));

  const missingVerseNums = [];
  for (let v = 1; v <= total; v++) {
    if (!existingMap.has(v)) missingVerseNums.push(v);
  }

  let completed = existing.length;
  if (onProgress) onProgress(completed, total);

  if (missingVerseNums.length > 0) {
    const newlyFetched = [];
    await runWorkerPool(missingVerseNums, WORKER_CONCURRENCY, async (vNum) => {
      try {
        const raw = await fetchJsonWithRetry(`${API_BASE_URL}/slok/${ch}/${vNum}`);
        const norm = normalizeVerse(raw, sheetMap.get(makeVerseId(ch, vNum)) || null);
        newlyFetched.push(norm);
        existingMap.set(vNum, norm);
      } catch (err) {
        console.warn(`Failed to fetch ${ch}.${vNum}:`, err);
      } finally {
        completed++;
        if (onProgress) onProgress(completed, total);
      }
    });

    if (newlyFetched.length > 0) {
      await db.verses.bulkPut(newlyFetched);
    }
  }

  const ordered = [];
  for (let v = 1; v <= total; v++) {
    const item = existingMap.get(v);
    if (item) ordered.push(attachSheet(item, sheetMap));
  }
  return ordered;
}

export async function getAllCachedVerses() {
  const [verses, sheetMap] = await Promise.all([
    db.verses.toArray(),
    getSheetMap()
  ]);
  return verses
    .sort((a, b) => (a.chapter - b.chapter) || (a.verse - b.verse))
    .map((v) => attachSheet(v, sheetMap));
}

/* ==========================================================================
   Full 700-Verse Offline Vault Sync Engine (1-Request Bundle Fast Path + Fallback)
   ========================================================================== */
let activeSyncPromise = null;

async function tryFastStaticBundleSync(sheetMap, onProgress) {
  try {
    const res = await fetch(STATIC_BUNDLE_URL, { cache: 'no-cache' });
    if (!res.ok) return null;
    const bundle = await res.json();
    if (!Array.isArray(bundle?.chapters) || !Array.isArray(bundle?.verses) || bundle.verses.length < 600) {
      return null;
    }

    const total = bundle.verses.length;
    if (onProgress) onProgress({ synced: Math.round(total * 0.3), total, failed: 0, mode: 'bundle' });

    const sortedChapters = [...bundle.chapters].sort((a, b) => a.chapter_number - b.chapter_number);
    await db.chapters.bulkPut(sortedChapters);
    memCache.chapters = sortedChapters;

    const normalized = bundle.verses.map((raw) => {
      const id = makeVerseId(raw.chapter, raw.verse);
      return normalizeVerse(raw, sheetMap.get(id) || null);
    });

    await db.verses.bulkPut(normalized);
    await db.kv.put({ key: 'lastFullSync', value: Date.now() });

    if (onProgress) onProgress({ synced: normalized.length, total, failed: 0, mode: 'bundle' });
    return { synced: normalized.length, total, failed: 0, mode: 'bundle' };
  } catch {
    return null;
  }
}

export async function syncFullVault(onProgress = null) {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    const sheetMap = await getSheetMap();

    const fastResult = await tryFastStaticBundleSync(sheetMap, onProgress);
    if (fastResult) return fastResult;

    const chapters = await getChapters();
    const existingKeys = new Set(await db.verses.toCollection().primaryKeys());

    const queue = [];
    let grandTotal = 0;
    for (const ch of chapters) {
      const count = Number(ch.verses_count);
      grandTotal += count;
      for (let v = 1; v <= count; v++) {
        const id = makeVerseId(ch.chapter_number, v);
        if (!existingKeys.has(id)) {
          queue.push({ chapter: ch.chapter_number, verse: v, id });
        }
      }
    }

    let syncedCount = existingKeys.size;
    let failedCount = 0;
    if (onProgress) onProgress({ synced: syncedCount, total: grandTotal, failed: 0, mode: 'api' });

    if (queue.length === 0) {
      await db.kv.put({ key: 'lastFullSync', value: Date.now() });
      return { synced: syncedCount, total: grandTotal, failed: 0, mode: 'api' };
    }

    const batchBuffer = [];
    const flushBatch = async () => {
      if (batchBuffer.length === 0) return;
      const chunk = batchBuffer.splice(0, batchBuffer.length);
      await db.verses.bulkPut(chunk);
    };

    await runWorkerPool(queue, WORKER_CONCURRENCY, async (task) => {
      try {
        const raw = await fetchJsonWithRetry(
          `${API_BASE_URL}/slok/${task.chapter}/${task.verse}`,
          2
        );
        const norm = normalizeVerse(raw, sheetMap.get(task.id) || null);
        batchBuffer.push(norm);
        syncedCount++;
        if (batchBuffer.length >= 25) {
          await flushBatch();
        }
      } catch {
        failedCount++;
      } finally {
        if (onProgress) {
          onProgress({ synced: syncedCount, total: grandTotal, failed: failedCount, mode: 'api' });
        }
      }
    });

    await flushBatch();
    await db.kv.put({ key: 'lastFullSync', value: Date.now() });
    return { synced: syncedCount, total: grandTotal, failed: failedCount, mode: 'api' };
  })();

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}

export async function getVaultStats() {
  const [
    cachedVerses,
    cachedChapters,
    sheetRows,
    bookmarksCount,
    notesCount,
    readCount,
    srsCount,
    highlightsCount,
    translationsCount
  ] = await Promise.all([
    db.verses.count(),
    db.chapters.count(),
    db.sheetMeta.count(),
    db.bookmarks.count(),
    db.notes.count(),
    db.history.count(),
    db.srs.count(),
    db.highlights.count(),
    db.translations.count()
  ]);

  return {
    cachedVerses,
    totalVerses: TOTAL_VERSES,
    percent: Math.min(100, Math.round((cachedVerses / TOTAL_VERSES) * 100)),
    isComplete: cachedVerses >= TOTAL_VERSES,
    cachedChapters,
    sheetRows,
    bookmarksCount,
    notesCount,
    readCount,
    srsCount,
    highlightsCount,
    translationsCount
  };
}

/* ==========================================================================
   Optional Google Sheets CSV / GViz Enrichment Connector
   ========================================================================== */
export function normalizeSheetUrl(inputUrl) {
  const trimmed = (inputUrl || '').trim();
  if (!trimmed) return '';

  if (trimmed.includes('output=csv') || trimmed.includes('format=csv') || trimmed.includes('tqx=out:csv')) {
    return trimmed;
  }

  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (idMatch) {
    const gidMatch = trimmed.match(/[?#&]gid=(\d+)/);
    const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : '';
    return `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=csv${gidParam}`;
  }

  return trimmed;
}

export function parseCsv(csvText) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        row.push(field.trim());
        field = '';
      } else if (char === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (char === '\n' || char === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += char;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.toLowerCase().replace(/\s+/g, '_'));

  return rows.slice(1)
    .filter((r) => r.some((cell) => cell !== ''))
    .map((cells) => {
      const obj = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = cells[idx] ?? '';
      });
      return obj;
    });
}

export async function syncGoogleSheet(rawUrl) {
  const csvUrl = normalizeSheetUrl(rawUrl);
  if (!csvUrl) {
    await db.sheetMeta.clear();
    await db.kv.delete('sheetUrl');
    memCache.sheetMap = new Map();
    return { rowsMerged: 0 };
  }

  const res = await fetch(csvUrl);
  if (!res.ok) {
    throw new Error(`Could not fetch Google Sheet (HTTP ${res.status}). Ensure link sharing is set to "Anyone with the link".`);
  }
  const csvText = await res.text();
  const parsed = parseCsv(csvText);

  const records = [];
  for (const row of parsed) {
    let ch = Number(row.chapter || row.ch || row.adhyay || row.chapter_number);
    let v = Number(row.verse || row.slok || row.shloka || row.verse_number);

    if ((!ch || !v) && (row.id || row.ref || row.verse_id)) {
      const parts = String(row.id || row.ref || row.verse_id).split(/[.:/-]/);
      ch = Number(parts[0]);
      v = Number(parts[1]);
    }

    if (!ch || !v || ch < 1 || ch > 18) continue;

    const tagsRaw = row.tags || row.topics || row.theme || '';
    const tags = tagsRaw
      ? tagsRaw.split(/[,;|]/).map((t) => t.trim()).filter(Boolean)
      : [];

    records.push({
      ...row,
      id: makeVerseId(ch, v),
      chapter: ch,
      verse: v,
      tags,
      audio_url: row.audio_url || row.audio || '',
      custom_hi: row.custom_hi || row.hindi || '',
      custom_en: row.custom_en || row.english || '',
      notes: row.notes || row.insight || ''
    });
  }

  await db.sheetMeta.clear();
  if (records.length > 0) {
    await db.sheetMeta.bulkPut(records);
  }
  await db.kv.put({ key: 'sheetUrl', value: rawUrl.trim() });

  memCache.sheetMap = new Map(records.map((r) => [r.id, r]));
  return { rowsMerged: records.length };
}

export async function getSavedSheetUrl() {
  const row = await db.kv.get('sheetUrl');
  return row?.value || '';
}

/* ==========================================================================
   Personal Study Library (Bookmarks, Notes, Highlights, History, Streaks, SRS)
   ========================================================================== */
export async function toggleBookmark(chapter, verse, label = '') {
  const id = makeVerseId(chapter, verse);
  const existing = await db.bookmarks.get(id);
  if (existing) {
    await db.bookmarks.delete(id);
    return false;
  }
  await db.bookmarks.put({
    id,
    chapter: Number(chapter),
    verse: Number(verse),
    label,
    createdAt: Date.now()
  });
  return true;
}

export async function isBookmarked(chapter, verse) {
  return Boolean(await db.bookmarks.get(makeVerseId(chapter, verse)));
}

export async function getBookmarks() {
  return db.bookmarks.orderBy('createdAt').reverse().toArray();
}

export async function saveNote(chapter, verse, content) {
  const id = makeVerseId(chapter, verse);
  const trimmed = (content || '').trim();
  if (!trimmed) {
    await db.notes.delete(id);
    return null;
  }
  const record = {
    id,
    chapter: Number(chapter),
    verse: Number(verse),
    content: trimmed,
    updatedAt: Date.now()
  };
  await db.notes.put(record);
  return record;
}

export async function getNote(chapter, verse) {
  return (await db.notes.get(makeVerseId(chapter, verse))) || null;
}

export async function getAllNotes() {
  return db.notes.orderBy('updatedAt').reverse().toArray();
}

/* Multi-Color Commentary Highlights (Gold / Blue / Green) */
export async function addHighlight(chapter, verse, scholarName, text, color = 'gold') {
  const clean = String(text || '').trim();
  if (!clean) return null;
  const record = {
    verseId: makeVerseId(chapter, verse),
    chapter: Number(chapter),
    verse: Number(verse),
    scholar: scholarName || '',
    text: clean.slice(0, 600),
    color: ['gold', 'blue', 'green'].includes(color) ? color : 'gold',
    createdAt: Date.now()
  };
  const id = await db.highlights.add(record);
  return { ...record, id };
}

export async function getHighlightsForVerse(chapter, verse) {
  return db.highlights.where('verseId').equals(makeVerseId(chapter, verse)).reverse().toArray();
}

export async function getAllHighlights() {
  return db.highlights.orderBy('createdAt').reverse().toArray();
}

export async function deleteHighlight(id) {
  await db.highlights.delete(Number(id));
}

export async function recordVerseRead(chapter, verse) {
  const id = makeVerseId(chapter, verse);
  const existing = await db.history.get(id);
  const now = Date.now();
  await db.history.put({
    id,
    chapter: Number(chapter),
    verse: Number(verse),
    readAt: now,
    readCount: (existing?.readCount || 0) + 1
  });

  const dateKey = getLocalDateKey(new Date(now));
  const dayRow = await db.studyLog.get(dateKey);
  await db.studyLog.put({
    date: dateKey,
    count: (dayRow?.count || 0) + 1
  });
}

export async function getReadingHistory(limit = 50) {
  return db.history.orderBy('readAt').reverse().limit(limit).toArray();
}

export async function getLastReadVerse() {
  const list = await db.history.orderBy('readAt').reverse().limit(1).toArray();
  return list[0] || null;
}

export async function getChapterProgressMap() {
  const historyRows = await db.history.toArray();
  const counts = new Map();
  for (const row of historyRows) {
    counts.set(row.chapter, (counts.get(row.chapter) || 0) + 1);
  }

  const map = new Map();
  for (let ch = 1; ch <= 18; ch++) {
    const total = CHAPTER_VERSE_COUNTS[ch - 1];
    const readCount = counts.get(ch) || 0;
    map.set(ch, {
      readCount,
      total,
      percent: Math.min(100, Math.round((readCount / total) * 100))
    });
  }
  return map;
}

export async function getStudyHeatmapData() {
  const rows = await db.studyLog.toArray();
  return new Map(rows.map((r) => [r.date, r.count]));
}

export async function getTodayStudyStats(dailyGoal = 3) {
  const map = await getStudyHeatmapData();
  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const todayCount = map.get(todayKey) || 0;
  const goal = Math.max(1, Number(dailyGoal) || 3);
  const goalPct = Math.min(100, Math.round((todayCount / goal) * 100));

  // Count consecutive active study days ending today (or yesterday if today hasn't started yet)
  let streakDays = 0;
  let offset = todayCount > 0 ? 0 : 1;
  while (offset < 366) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    if ((map.get(getLocalDateKey(d)) || 0) > 0) {
      streakDays++;
      offset++;
    } else {
      break;
    }
  }

  return { todayCount, dailyGoal: goal, goalPct, streakDays };
}

/* ==========================================================================
   SM-2 Spaced Repetition Flashcard Persistence
   ========================================================================== */
export async function getSrsCards() {
  return db.srs.toArray();
}

export async function getSrsCard(chapter, verse) {
  return (await db.srs.get(makeVerseId(chapter, verse))) || null;
}

export async function getDueSrsCards(now = Date.now()) {
  const all = await db.srs.where('dueAt').belowOrEqual(now).toArray();
  return all.sort((a, b) => a.dueAt - b.dueAt);
}

export async function upsertSrsCard(card) {
  await db.srs.put(card);
  return card;
}

export async function deleteSrsCard(chapter, verse) {
  await db.srs.delete(makeVerseId(chapter, verse));
}

/* ==========================================================================
   Structured Reading Plans, Translation Cache & Optional Integration Keys
   ========================================================================== */
export async function getPlanProgress(planId) {
  const row = await db.plans.get(planId);
  return row?.completedDays || [];
}

export async function togglePlanDay(planId, dayIndex) {
  const existing = await getPlanProgress(planId);
  const set = new Set(existing);
  if (set.has(dayIndex)) set.delete(dayIndex);
  else set.add(dayIndex);
  const updated = [...set].sort((a, b) => a - b);
  await db.plans.put({ id: planId, completedDays: updated, updatedAt: Date.now() });
  return updated;
}

export async function getCachedTranslation(verseId, targetLang) {
  return (await db.translations.get(`${verseId}:${targetLang}`)) || null;
}

export async function saveCachedTranslation(verseId, targetLang, translatedText) {
  const rec = {
    key: `${verseId}:${targetLang}`,
    verseId,
    targetLang,
    text: translatedText,
    savedAt: Date.now()
  };
  await db.translations.put(rec);
  return rec;
}

export async function clearTranslationCache() {
  const count = await db.translations.count();
  await db.translations.clear();
  return count;
}

export async function getByokApiKey() {
  const row = await db.kv.get('byokGeminiKey');
  return row?.value || '';
}

export async function saveByokApiKey(key) {
  const clean = String(key || '').trim();
  if (!clean) {
    await db.kv.delete('byokGeminiKey');
    return '';
  }
  await db.kv.put({ key: 'byokGeminiKey', value: clean });
  return clean;
}

export async function getSavedAudioBaseUrl() {
  const row = await db.kv.get('audioBaseUrl');
  return row?.value || '';
}

export async function saveAudioBaseUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (!clean) {
    await db.kv.delete('audioBaseUrl');
    return '';
  }
  await db.kv.put({ key: 'audioBaseUrl', value: clean });
  return clean;
}

export async function getSavedGiscusRepo() {
  const row = await db.kv.get('giscusRepo');
  return row?.value || '';
}

export async function saveGiscusRepo(repo) {
  const clean = String(repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  if (!clean) {
    await db.kv.delete('giscusRepo');
    return '';
  }
  await db.kv.put({ key: 'giscusRepo', value: clean });
  return clean;
}

/* ==========================================================================
   JSON Export / Import Backup (Portable User Library — v1/v2/v3 Compatible)
   ========================================================================== */
export async function exportUserLibrary() {
  const [bookmarks, notes, highlights, history, sheetUrl, audioBaseUrl, giscusRepo, srs, studyLog, plans] =
    await Promise.all([
      db.bookmarks.toArray(),
      db.notes.toArray(),
      db.highlights.toArray(),
      db.history.toArray(),
      getSavedSheetUrl(),
      getSavedAudioBaseUrl(),
      getSavedGiscusRepo(),
      db.srs.toArray(),
      db.studyLog.toArray(),
      db.plans.toArray()
    ]);

  return {
    app: 'BhagavadGitaEnterpriseArchive',
    version: 3,
    exportedAt: new Date().toISOString(),
    sheetUrl,
    audioBaseUrl,
    giscusRepo,
    bookmarks,
    notes,
    highlights,
    history,
    srs,
    studyLog,
    plans
  };
}

export async function importUserLibrary(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid JSON backup file.');
  }

  let restored = 0;
  const tables = [
    ['bookmarks', db.bookmarks],
    ['notes', db.notes],
    ['history', db.history],
    ['srs', db.srs],
    ['studyLog', db.studyLog],
    ['plans', db.plans]
  ];

  for (const [field, table] of tables) {
    if (Array.isArray(payload[field]) && payload[field].length) {
      await table.bulkPut(payload[field]);
      restored += payload[field].length;
    }
  }

  if (Array.isArray(payload.highlights) && payload.highlights.length) {
    const cleaned = payload.highlights.map(({ id: _ignored, ...rest }) => rest);
    await db.highlights.bulkAdd(cleaned);
    restored += cleaned.length;
  }

  if (typeof payload.sheetUrl === 'string' && payload.sheetUrl.trim()) {
    await db.kv.put({ key: 'sheetUrl', value: payload.sheetUrl.trim() });
  }
  if (typeof payload.audioBaseUrl === 'string' && payload.audioBaseUrl.trim()) {
    await saveAudioBaseUrl(payload.audioBaseUrl);
  }
  if (typeof payload.giscusRepo === 'string' && payload.giscusRepo.trim()) {
    await saveGiscusRepo(payload.giscusRepo);
  }

  return { restored };
}