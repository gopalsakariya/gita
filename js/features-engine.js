/**
 * features-engine.js (v3.0 — 4-Tier Authentic Audio, Media Session, Fuzzy Search,
 * Localized Command Palette & High-DPI Poster Studio v2.1)
 */

import {
  CHAPTER_VERSE_COUNTS,
  getAllCachedVerses,
  getChapters,
  getPrimaryTranslation,
  getSavedAudioBaseUrl,
  getVerse
} from './data-engine.js';

import {
  GITA_COMPASS_TOPICS,
  transliterateSanskrit
} from './pro-engines.js';

import {
  APP_LANGUAGES,
  getActiveLang,
  getPreferredCommentatorForLang,
  t
} from './i18n.js';

import {
  resolveAuthenticAudioUrl,
  updateMediaSession
} from './v3-native.js';

/* ==========================================================================
   Safe HTML & Snippet Highlighting Utilities
   ========================================================================== */
export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function highlightQuery(text = '', query = '') {
  const safeText = escapeHtml(text);
  const terms = String(query || '')
    .trim()
    .split(/\s+/)
    .filter((term) => term.length >= 2)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  if (terms.length === 0) return safeText;
  const regex = new RegExp(`(${terms.join('|')})`, 'gi');
  return safeText.replace(regex, '<mark>$1</mark>');
}

export function truncateText(text = '', maxLen = 200) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trim()}…`;
}

/* ==========================================================================
   Verse Navigation Math (Prev / Next across 18 Chapters & 700 Verses)
   ========================================================================== */
export function getAdjacentVerses(chapter, verse) {
  const ch = Number(chapter);
  const v = Number(verse);
  const currentMax = CHAPTER_VERSE_COUNTS[ch - 1] || 1;

  let prev = null;
  if (v > 1) {
    prev = { chapter: ch, verse: v - 1 };
  } else if (ch > 1) {
    prev = { chapter: ch - 1, verse: CHAPTER_VERSE_COUNTS[ch - 2] };
  }

  let next = null;
  if (v < currentMax) {
    next = { chapter: ch, verse: v + 1 };
  } else if (ch < 18) {
    next = { chapter: ch + 1, verse: 1 };
  }

  return { prev, next };
}

/* ==========================================================================
   Deterministic Verse of the Day (Curated Iconic Pool + Date Hash)
   ========================================================================== */
const ICONIC_VERSES = [
  [2, 47], [2, 20], [2, 22], [2, 48], [2, 62], [2, 70],
  [3, 19], [3, 21], [3, 35], [4, 7],  [4, 8],  [4, 38],
  [5, 18], [6, 5],  [6, 6],  [6, 26], [6, 35], [7, 7],
  [8, 6],  [9, 22], [9, 26], [10, 20],[11, 32],[12, 13],
  [12, 15],[13, 28],[14, 24],[15, 7], [15, 15],[16, 1],
  [17, 3], [18, 46],[18, 55],[18, 65],[18, 66],[18, 78]
];

export function getVerseOfTheDayRef(date = new Date()) {
  const dayIndex = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  );
  const [chapter, verse] = ICONIC_VERSES[Math.abs(dayIndex) % ICONIC_VERSES.length];
  return { chapter, verse };
}

export async function loadVerseOfTheDay() {
  const { chapter, verse } = getVerseOfTheDayRef();
  return getVerse(chapter, verse);
}

/* ==========================================================================
   Fuse.js Client-Side Fuzzy Search Engine + 18-Chapter Concordance Counter
   ========================================================================== */
let fuseInstance = null;
let indexedCorpus = [];
let indexedCount = -1;

export function invalidateSearchIndex() {
  fuseInstance = null;
  indexedCorpus = [];
  indexedCount = -1;
}

export async function ensureSearchIndex(forceRebuild = false) {
  const verses = await getAllCachedVerses();
  if (!forceRebuild && fuseInstance && verses.length === indexedCount) {
    return { fuse: fuseInstance, count: indexedCount };
  }

  indexedCorpus = verses.map((v) => ({
    id: v.id,
    chapter: v.chapter,
    verse: v.verse,
    slok: v.slok,
    transliteration: v.transliteration,
    searchHi: v.searchHi || '',
    searchEn: v.searchEn || '',
    sheetTags: Array.isArray(v.sheet?.tags) ? v.sheet.tags.join(' ') : '',
    sheetNotes: v.sheet?.notes || '',
    ref: v
  }));

  indexedCount = indexedCorpus.length;

  if (typeof window !== 'undefined' && window.Fuse && indexedCorpus.length > 0) {
    fuseInstance = new window.Fuse(indexedCorpus, {
      includeScore: true,
      ignoreLocation: true,
      threshold: 0.34,
      minMatchCharLength: 2,
      keys: [
        { name: 'id', weight: 3.0 },
        { name: 'sheetTags', weight: 2.4 },
        { name: 'slok', weight: 2.0 },
        { name: 'transliteration', weight: 1.6 },
        { name: 'searchHi', weight: 1.5 },
        { name: 'searchEn', weight: 1.4 },
        { name: 'sheetNotes', weight: 1.1 }
      ]
    });
  } else {
    fuseInstance = null;
  }

  return { fuse: fuseInstance, count: indexedCount };
}

export async function searchScripture(query, options = {}) {
  const {
    chapter = 'all',
    lang = 'all',
    limit = 60
  } = options;

  const trimmed = String(query || '').trim();
  const { fuse, count } = await ensureSearchIndex();
  const chapterCounts = new Array(18).fill(0);

  const refMatch = trimmed.match(/^(\d{1,2})[.:/\s-]+(\d{1,2})$/);
  if (refMatch) {
    const ch = Number(refMatch[1]);
    const v = Number(refMatch[2]);
    if (ch >= 1 && ch <= 18 && v >= 1 && v <= CHAPTER_VERSE_COUNTS[ch - 1]) {
      try {
        const directVerse = await getVerse(ch, v);
        chapterCounts[ch - 1] = 1;
        return {
          results: [{ item: directVerse, score: 0, direct: true }],
          totalIndexed: Math.max(count, 1),
          totalMatched: 1,
          chapterCounts
        };
      } catch {
        // Fall through to cached search
      }
    }
  }

  if (!trimmed) {
    const subset = indexedCorpus
      .filter((row) => chapter === 'all' || row.chapter === Number(chapter))
      .slice(0, limit)
      .map((row) => ({ item: row.ref, score: 0 }));
    for (const row of indexedCorpus) {
      if (row.chapter >= 1 && row.chapter <= 18) chapterCounts[row.chapter - 1]++;
    }
    return { results: subset, totalIndexed: count, totalMatched: indexedCorpus.length, chapterCounts };
  }

  if (count === 0) {
    return { results: [], totalIndexed: 0, totalMatched: 0, chapterCounts };
  }

  let matches = [];
  if (fuse) {
    if (lang === 'all') {
      matches = fuse.search(trimmed, { limit: 700 });
    } else {
      const langKeys =
        lang === 'sa' ? ['slok', 'transliteration'] :
        lang === 'hi' ? ['searchHi', 'slok', 'sheetTags'] :
        ['searchEn', 'transliteration', 'sheetTags'];

      const scopedFuse = new window.Fuse(indexedCorpus, {
        includeScore: true,
        ignoreLocation: true,
        threshold: 0.35,
        minMatchCharLength: 2,
        keys: langKeys
      });
      matches = scopedFuse.search(trimmed, { limit: 700 });
    }
  } else {
    const qLower = trimmed.toLowerCase();
    matches = indexedCorpus
      .filter((row) =>
        row.id.includes(qLower) ||
        row.slok.toLowerCase().includes(qLower) ||
        row.transliteration.toLowerCase().includes(qLower) ||
        row.searchHi.toLowerCase().includes(qLower) ||
        row.searchEn.toLowerCase().includes(qLower) ||
        row.sheetTags.toLowerCase().includes(qLower)
      )
      .map((row) => ({ item: row, score: 0.2 }));
  }

  // Build exact 18-chapter concordance frequency distribution before chapter filter
  for (const m of matches) {
    const ch = Number(m.item.chapter);
    if (ch >= 1 && ch <= 18) chapterCounts[ch - 1]++;
  }

  const chapterScoped = matches.filter(
    (m) => chapter === 'all' || m.item.chapter === Number(chapter)
  );

  const filtered = chapterScoped
    .slice(0, limit)
    .map((m) => ({
      item: m.item.ref,
      score: m.score ?? 0
    }));

  return {
    results: filtered,
    totalIndexed: count,
    totalMatched: chapterScoped.length,
    chapterCounts
  };
}

/* ==========================================================================
   Localized Command Palette v3 (Ctrl+K) Quick-Jump & Intent Resolver
   ========================================================================== */
function getLocalizedCommands() {
  return [
    { type: 'route', title: t('chaptersHeading'), subtitle: t('chaptersSub'), route: '#/', badge: t('navChapters') },
    { type: 'route', title: t('tabCompass'), subtitle: t('proHubSub'), route: '#/explore?tab=compass', badge: t('navProHub') },
    { type: 'route', title: t('tabGraph'), subtitle: t('proHubSub'), route: '#/explore?tab=graph', badge: 'GRAPH' },
    { type: 'route', title: t('tabMemorizer'), subtitle: t('proHubSub'), route: '#/explore?tab=memorizer', badge: 'MEMO' },
    { type: 'route', title: t('tabFlashcards'), subtitle: t('proHubSub'), route: '#/explore?tab=flashcards', badge: 'SRS' },
    { type: 'route', title: t('tabPlans'), subtitle: t('proHubSub'), route: '#/explore?tab=plans', badge: 'PLANS' },
    { type: 'route', title: t('tabCompanion', 'Companion Vedic Texts'), subtitle: 'Rigveda, Valmiki Ramayana & Gita CDN datasets', route: '#/explore?tab=companion', badge: 'TEXTS' },
    { type: 'route', title: t('searchHeading'), subtitle: t('searchSub'), route: '#/search', badge: t('navSearch') },
    { type: 'route', title: t('compareHeading'), subtitle: t('compareSub'), route: '#/compare/2/47', badge: t('navCompare') },
    { type: 'route', title: t('libraryHeading'), subtitle: t('librarySub'), route: '#/library', badge: t('navLibrary') },
    { type: 'route', title: t('analyticsHeading'), subtitle: t('analyticsSub'), route: '#/analytics', badge: t('navAnalytics') }
  ];
}

export async function resolveCommandPalette(rawQuery) {
  const q = String(rawQuery || '').trim();
  const activeLang = getActiveLang();
  const primaryScholar = getPreferredCommentatorForLang(activeLang);
  const staticCommands = getLocalizedCommands();
  const items = [];

  if (!q) {
    items.push(...staticCommands);
    const votd = getVerseOfTheDayRef();
    items.unshift({
      type: 'verse',
      title: `${t('votdBadge')} — BG ${votd.chapter}.${votd.verse}`,
      subtitle: t('btnStudyShloka'),
      route: `#/slok/${votd.chapter}/${votd.verse}`,
      badge: `${votd.chapter}.${votd.verse}`
    });
    return items.slice(0, 12);
  }

  const verseMatch = q.match(/^(?:bg\s*)?(\d{1,2})[.:/\s-]+(\d{1,2})$/i);
  if (verseMatch) {
    const ch = Number(verseMatch[1]);
    const v = Number(verseMatch[2]);
    if (ch >= 1 && ch <= 18 && v >= 1 && v <= CHAPTER_VERSE_COUNTS[ch - 1]) {
      items.push({
        type: 'verse',
        title: `${t('btnStudyStudio')}: BG ${ch}.${v}`,
        subtitle: `${t('chapterLabel')} ${ch}, ${t('verseLabel')} ${v}`,
        route: `#/slok/${ch}/${v}`,
        badge: `${ch}.${v}`
      });
      items.push({
        type: 'compare',
        title: `${t('compareHeading')}: BG ${ch}.${v}`,
        subtitle: t('compareSub'),
        route: `#/compare/${ch}/${v}`,
        badge: t('navCompare')
      });
      items.push({
        type: 'memo',
        title: `${t('tabMemorizer')}: BG ${ch}.${v}`,
        subtitle: t('btnMemorize'),
        route: `#/explore?tab=memorizer&v=${ch}.${v}`,
        badge: 'MEMO'
      });
    }
  }

  const chOnly = q.match(/^(?:ch(?:apter)?\s*|अध्याय\s*|અધ્યાય\s*)?(\d{1,2})$/i);
  if (chOnly) {
    const ch = Number(chOnly[1]);
    if (ch >= 1 && ch <= 18) {
      const chapters = await getChapters().catch(() => []);
      const meta = chapters.find((c) => Number(c.chapter_number) === ch);
      const chName = activeLang === 'hi' ? (meta?.name || '') : (meta?.translation || meta?.name || '');
      items.push({
        type: 'chapter',
        title: `${t('chapterLabel')} ${ch}: ${chName}`,
        subtitle: `${CHAPTER_VERSE_COUNTS[ch - 1]} ${t('versesLabel')}`,
        route: `#/chapter/${ch}`,
        badge: `CH ${ch}`
      });
    }
  }

  const qLower = q.toLowerCase();

  for (const topic of GITA_COMPASS_TOPICS) {
    if (`${topic.title} ${topic.hindi} ${topic.desc}`.toLowerCase().includes(qLower)) {
      items.push({
        type: 'topic',
        title: `${t('tabCompass')}: ${activeLang === 'hi' ? topic.hindi : topic.title}`,
        subtitle: `${topic.verses.length} ${t('versesLabel')}`,
        route: `#/explore?tab=compass&topic=${topic.id}`,
        badge: 'TOPIC'
      });
    }
  }

  const chapters = await getChapters().catch(() => []);
  for (const ch of chapters) {
    const hay = `${ch.name || ''} ${ch.translation || ''} ${ch.meaning?.en || ''} ${ch.meaning?.hi || ''}`.toLowerCase();
    if (hay.includes(qLower)) {
      const chName = activeLang === 'hi' ? ch.name : (ch.translation || ch.name);
      items.push({
        type: 'chapter',
        title: `${t('chapterLabel')} ${ch.chapter_number}: ${chName}`,
        subtitle: `${ch.verses_count} ${t('versesLabel')}`,
        route: `#/chapter/${ch.chapter_number}`,
        badge: `CH ${ch.chapter_number}`
      });
    }
  }

  for (const cmd of staticCommands) {
    if (`${cmd.title} ${cmd.subtitle}`.toLowerCase().includes(qLower)) {
      items.push(cmd);
    }
  }

  if (q.length >= 2) {
    const { results } = await searchScripture(q, { limit: 6 });
    for (const r of results) {
      const v = r.item;
      const trans = getPrimaryTranslation(v, primaryScholar);
      items.push({
        type: 'verse',
        title: `BG ${v.chapter}.${v.verse} — ${truncateText(v.slok.replace(/\n/g, ' '), 55)}`,
        subtitle: truncateText(trans.text, 90),
        route: `#/slok/${v.chapter}/${v.verse}`,
        badge: `${v.chapter}.${v.verse}`
      });
    }
  }

  items.push({
    type: 'search',
    title: `${t('navSearch')}: “${q}”`,
    subtitle: t('searchSub'),
    route: `#/search?q=${encodeURIComponent(q)}`,
    badge: t('navSearch')
  });

  const seen = new Set();
  return items.filter((it) => {
    if (seen.has(it.route)) return false;
    seen.add(it.route);
    return true;
  }).slice(0, 12);
}

/* ==========================================================================
   4-Tier Authentic Audio Recitation Engine v3 + Android Media Session Controls
   Tier 1: Sheet audio_url -> Tier 2: R2/jsDelivr Base -> Tier 3: IITK Chanting -> Tier 4: Web Speech
   ========================================================================== */
function getSpeechLocaleForLang(langCode) {
  const entry = APP_LANGUAGES.find((l) => l.code === langCode);
  if (entry?.speech) return entry.speech;
  if (langCode === 'hi' || langCode === 'sa') return 'hi-IN';
  return 'en-IN';
}

class AudioRecitationEngine {
  constructor() {
    this.audioEl = null;
    this.isPlaying = false;
    this.loop = false;
    this.rate = 0.95;
    this.listeners = new Set();
    this.queue = [];
    this.currentVerseObj = null;
    this.currentOptions = {};
    this.loopTimer = null;
    this.navHandlers = { onPrev: null, onNext: null };
  }

  setNavigationHandlers({ onPrev = null, onNext = null } = {}) {
    this.navHandlers = { onPrev, onNext };
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(state) {
    this.listeners.forEach((fn) => fn(state));
  }

  setRate(rate) {
    this.rate = Math.max(0.6, Math.min(1.6, Number(rate) || 1));
    if (this.audioEl) this.audioEl.playbackRate = this.rate;
  }

  setLoop(enabled) {
    this.loop = Boolean(enabled);
    if (this.audioEl && this.currentOptions.mode !== 'both') {
      this.audioEl.loop = this.loop;
    }
    this.emit({
      playing: this.isPlaying,
      loop: this.loop,
      verseId: this.currentVerseObj?.id || null,
      mode: this.currentOptions.mode || 'both'
    });
  }

  stop() {
    clearTimeout(this.loopTimer);
    this.queue = [];
    if (this.audioEl) {
      this.audioEl.onended = null;
      this.audioEl.onerror = null;
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
      this.audioEl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const prevVerse = this.currentVerseObj;
    this.isPlaying = false;
    this.currentVerseObj = null;
    if (prevVerse) {
      updateMediaSession(prevVerse, {
        playing: false,
        onPlay: () => this.playVerse(prevVerse, this.currentOptions),
        onStop: () => this.stop(),
        onPrev: this.navHandlers.onPrev,
        onNext: this.navHandlers.onNext
      });
    }
    this.emit({ playing: false, loop: this.loop, verseId: null, mode: 'idle' });
  }

  pickVoice(speechLocale) {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;

    const full = String(speechLocale || 'en-IN').toLowerCase();
    const short = full.split('-')[0];

    return (
      voices.find((v) => v.lang && v.lang.toLowerCase() === full) ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(short)) ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en-in')) ||
      voices[0]
    );
  }

  async playVerse(verseObj, options = {}) {
    const {
      mode = 'both',
      preferredCommentator = 'tej',
      loop = this.loop,
      overrideTranslationText = '',
      overrideLang = ''
    } = options;

    this.stop();
    if (!verseObj) return;

    this.currentVerseObj = verseObj;
    this.currentOptions = { mode, preferredCommentator, overrideTranslationText, overrideLang };
    this.loop = Boolean(loop);

    updateMediaSession(verseObj, {
      playing: true,
      onPlay: () => this.playVerse(verseObj, this.currentOptions),
      onStop: () => this.stop(),
      onPrev: this.navHandlers.onPrev,
      onNext: this.navHandlers.onNext
    });

    // Try authentic MP3 audio first for Sanskrit/Sheet/Both modes, with instant Web Speech fallback
    if (mode === 'sheet' || mode === 'sanskrit' || mode === 'both') {
      const customBase = await getSavedAudioBaseUrl().catch(() => '');
      const audioUrl = resolveAuthenticAudioUrl(verseObj, customBase);

      if (audioUrl) {
        const playedMp3 = await this._tryPlayAudioStream(verseObj, audioUrl, mode);
        if (playedMp3) return;
      }
    }

    this._speakSegments(verseObj, this.currentOptions);
  }

  _tryPlayAudioStream(verseObj, audioUrl, mode) {
    return new Promise((resolve) => {
      let settled = false;
      const audio = new Audio(audioUrl);
      audio.playbackRate = this.rate;
      audio.loop = this.loop && mode !== 'both';
      audio.preload = 'auto';

      const fallbackTimeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          audio.pause();
          resolve(false);
        }
      }, 4500);

      audio.oncanplay = () => {
        if (settled) return;
        clearTimeout(fallbackTimeout);
        settled = true;
        if (this.currentVerseObj?.id !== verseObj.id) {
          audio.pause();
          resolve(true);
          return;
        }
        this.audioEl = audio;
        this.isPlaying = true;
        this.emit({ playing: true, loop: this.loop, verseId: verseObj.id, mode: 'authentic' });
        audio.play().catch(() => {
          this.audioEl = null;
          this._speakSegments(verseObj, this.currentOptions);
        });
        resolve(true);
      };

      audio.onerror = () => {
        clearTimeout(fallbackTimeout);
        if (!settled) {
          settled = true;
          resolve(false);
        } else if (this.currentVerseObj?.id === verseObj.id) {
          this.audioEl = null;
          this._speakSegments(verseObj, this.currentOptions);
        }
      };

      audio.onended = () => {
        if (this.currentVerseObj?.id !== verseObj.id) return;
        this.audioEl = null;
        if (mode === 'both') {
          this._speakSegments(verseObj, { ...this.currentOptions, mode: 'translation', restartFullOnLoop: true });
        } else if (!this.loop) {
          this.stop();
        }
      };

      audio.load();
    });
  }

  _speakSegments(verseObj, opts) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.emit({ playing: false, loop: this.loop, verseId: null, error: 'Web Speech API not supported.' });
      return;
    }

    const {
      mode = 'both',
      preferredCommentator = 'tej',
      overrideTranslationText = '',
      overrideLang = '',
      restartFullOnLoop = false
    } = opts;
    const segments = [];

    if (mode === 'sanskrit' || mode === 'both') {
      const cleanSlok = (verseObj.slok || '').replace(/\|\|[\d०-९.\-\s]+\|\|/g, '').trim();
      if (cleanSlok) {
        segments.push({ text: cleanSlok, locale: 'hi-IN' });
      }
    }

    if (mode === 'translation' || mode === 'both') {
      const trans = getPrimaryTranslation(verseObj, preferredCommentator);
      const textToRead = (overrideTranslationText || trans.text || '').trim();
      if (textToRead) {
        const langCode = overrideLang || (trans.lang === 'hi' || /[\u0900-\u097F]/.test(textToRead) ? 'hi' : 'en');
        segments.push({ text: textToRead, locale: getSpeechLocaleForLang(langCode) });
      }
    }

    if (segments.length === 0) {
      this.stop();
      return;
    }

    this.queue = segments;
    this.isPlaying = true;
    this.emit({ playing: true, loop: this.loop, verseId: verseObj.id, mode });
    this._playNextSegment(verseObj.id, restartFullOnLoop);
  }

  _playNextSegment(verseId, restartFullOnLoop = false) {
    if (!this.isPlaying) return;

    if (this.queue.length === 0) {
      if (this.loop && this.currentVerseObj && this.currentVerseObj.id === verseId) {
        this.loopTimer = setTimeout(() => {
          if (this.isPlaying && this.currentVerseObj?.id === verseId) {
            if (restartFullOnLoop) {
              this.playVerse(this.currentVerseObj, { ...this.currentOptions, loop: true });
            } else {
              this._speakSegments(this.currentVerseObj, this.currentOptions);
            }
          }
        }, 900);
        return;
      }
      this.stop();
      return;
    }

    const seg = this.queue.shift();
    const utter = new SpeechSynthesisUtterance(seg.text);
    utter.lang = seg.locale;
    utter.rate = this.rate;
    const voice = this.pickVoice(seg.locale);
    if (voice) utter.voice = voice;

    utter.onend = () => {
      if (this.isPlaying && this.currentVerseObj?.id === verseId) {
        this._playNextSegment(verseId, restartFullOnLoop);
      }
    };
    utter.onerror = () => this.stop();

    window.speechSynthesis.speak(utter);
  }
}

export const audioEngine = new AudioRecitationEngine();

/* ==========================================================================
   High-DPI HTML5 Canvas Shloka Poster Studio v2.1 (Localized Header + Meaning)
   ========================================================================== */
const POSTER_THEMES = {
  amoled: {
    bgTop: '#08080c',
    bgBottom: '#000000',
    border: 'rgba(245, 158, 11, 0.38)',
    accent: '#f59e0b',
    sanskrit: '#fcd34d',
    body: '#e4e4ec',
    muted: '#8c8ca1',
    glow: 'rgba(245, 158, 11, 0.14)',
    stroke: '#000000'
  },
  sepia: {
    bgTop: '#f6eedb',
    bgBottom: '#eadbc0',
    border: 'rgba(154, 52, 18, 0.35)',
    accent: '#9a3412',
    sanskrit: '#7c2d12',
    body: '#2c2015',
    muted: '#6e573e',
    glow: 'rgba(154, 52, 18, 0.08)',
    stroke: '#ffffff'
  },
  indigo: {
    bgTop: '#0f1b3d',
    bgBottom: '#060c1f',
    border: 'rgba(251, 191, 36, 0.42)',
    accent: '#fbbf24',
    sanskrit: '#fef08a',
    body: '#e2e8f0',
    muted: '#94a3b8',
    glow: 'rgba(56, 189, 248, 0.16)',
    stroke: '#020617'
  },
  crimson: {
    bgTop: '#3b0d0c',
    bgBottom: '#140404',
    border: 'rgba(251, 146, 60, 0.45)',
    accent: '#fb923c',
    sanskrit: '#fed7aa',
    body: '#f8fafc',
    muted: '#cbd5e1',
    glow: 'rgba(249, 115, 22, 0.2)',
    stroke: '#000000'
  }
};

const POSTER_DIMENSIONS = {
  square:   { w: 1080, h: 1080 },
  portrait: { w: 1080, h: 1350 },
  reel:     { w: 1080, h: 1920 },
  wide:     { w: 1920, h: 1080 }
};

function wrapCanvasLines(ctx, text, maxWidth) {
  const paragraphs = String(text || '').split('\n');
  const lines = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

export function renderShlokaPoster(canvas, verseObj, options = {}) {
  if (!canvas || !verseObj) return;

  const {
    theme = 'amoled',
    ratio = 'square',
    includeTranslation = true,
    textOutline = false,
    watermark = 'OPEN SCRIPTURE ARCHIVE',
    displayScript = 'devanagari',
    preferredCommentator = 'tej',
    chapterName = '',
    overrideTranslationText = ''
  } = options;

  const dims = POSTER_DIMENSIONS[ratio] || POSTER_DIMENSIONS.square;
  const W = dims.w;
  const H = dims.h;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  const palette = POSTER_THEMES[theme] || POSTER_THEMES.amoled;
  const isWide = ratio === 'wide';
  const isReel = ratio === 'reel';

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, palette.bgTop);
  grad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const aura = ctx.createRadialGradient(W / 2, H * 0.3, 50, W / 2, H * 0.3, Math.max(W, H) * 0.55);
  aura.addColorStop(0, palette.glow);
  aura.addColorStop(1, 'transparent');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, W, H);

  const pad = isWide ? 56 : 48;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 3;
  ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
  ctx.lineWidth = 1;
  ctx.strokeRect(pad + 14, pad + 14, W - (pad + 14) * 2, H - (pad + 14) * 2);

  const corners = [
    [pad + 26, pad + 26],
    [W - pad - 26, pad + 26],
    [pad + 26, H - pad - 26],
    [W - pad - 26, H - pad - 26]
  ];
  ctx.fillStyle = palette.accent;
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const topOffset = isReel ? 220 : isWide ? 118 : 138;
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.accent;
  ctx.font = `600 ${isWide ? 48 : 56}px "Tiro Devanagari Sanskrit", "Noto Sans Devanagari", serif`;
  ctx.fillText('ॐ', W / 2, topOffset);

  ctx.font = '600 24px "Inter", "Noto Sans Devanagari", sans-serif';
  ctx.fillStyle = palette.muted;
  ctx.fillText(
    `${t('brandTitle')}  •  ${t('chapterLabel')} ${verseObj.chapter}, ${t('verseLabel')} ${verseObj.verse}`,
    W / 2,
    topOffset + 48
  );

  if (chapterName) {
    ctx.font = '500 21px "Inter", "Noto Sans Devanagari", sans-serif';
    ctx.fillStyle = palette.accent;
    ctx.fillText(chapterName, W / 2, topOffset + 84);
  }

  const divY = topOffset + 114;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 160, divY);
  ctx.lineTo(W / 2 + 160, divY);
  ctx.stroke();

  const renderedSlok = transliterateSanskrit(verseObj.slok, displayScript);
  const maxTextW = W - (isWide ? 320 : 180);
  const baseSlokSize = isWide ? 46 : isReel ? 44 : 40;
  const sanskritFontSize = renderedSlok.length > 160 ? baseSlokSize - 7 : baseSlokSize;

  ctx.font = `600 ${sanskritFontSize}px "Tiro Devanagari Sanskrit", "Noto Sans Devanagari", serif`;
  const slokLines = wrapCanvasLines(ctx, renderedSlok, maxTextW).slice(0, isReel ? 10 : 7);
  const slokLineH = sanskritFontSize * 1.56;

  let cursorY = includeTranslation
    ? divY + (isReel ? 110 : 78)
    : H / 2 - (slokLines.length * slokLineH) / 2 + 45;

  for (const line of slokLines) {
    if (textOutline) {
      ctx.lineWidth = 5;
      ctx.strokeStyle = palette.stroke;
      ctx.strokeText(line, W / 2, cursorY);
    }
    ctx.fillStyle = palette.sanskrit;
    ctx.fillText(line, W / 2, cursorY);
    cursorY += slokLineH;
  }

  if (includeTranslation) {
    const trans = getPrimaryTranslation(verseObj, preferredCommentator);
    const meaningText = (overrideTranslationText || trans.text || '').trim();
    cursorY += isReel ? 42 : 24;

    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(W / 2, cursorY - 12, 4.5, 0, Math.PI * 2);
    ctx.fill();

    cursorY += isReel ? 46 : 34;
    const transFontSize = isWide ? 28 : isReel ? 32 : ratio === 'portrait' ? 29 : 26;
    ctx.font = `400 ${transFontSize}px "Inter", "Noto Sans Devanagari", sans-serif`;
    ctx.fillStyle = palette.body;

    const maxLines = isReel ? 15 : ratio === 'portrait' ? 10 : isWide ? 6 : 7;
    const transLines = wrapCanvasLines(ctx, meaningText, maxTextW);
    const clipped = transLines.slice(0, maxLines);
    if (transLines.length > maxLines && clipped.length > 0) {
      clipped[clipped.length - 1] = `${clipped[clipped.length - 1].slice(0, -3)}…`;
    }

    const transLineH = transFontSize * 1.56;
    for (const line of clipped) {
      ctx.fillText(line, W / 2, cursorY);
      cursorY += transLineH;
    }

    if (trans.author) {
      ctx.font = '500 21px "Inter", "Noto Sans Devanagari", sans-serif';
      ctx.fillStyle = palette.muted;
      ctx.fillText(`— ${trans.author}`, W / 2, Math.min(cursorY + 28, H - 150));
    }
  }

  const cleanBrand = String(watermark || 'OPEN SCRIPTURE ARCHIVE').trim().toUpperCase();
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillStyle = palette.muted;
  ctx.fillText(`BHAGAVAD GITA  •  BG ${verseObj.chapter}.${verseObj.verse}  •  ${cleanBrand}`, W / 2, H - (isReel ? 120 : 90));
}

export function downloadPosterCanvas(canvas, chapter, verse) {
  if (!canvas) return;
  const link = document.createElement('a');
  link.download = `bhagavad-gita-${chapter}-${verse}.png`;
  link.href = canvas.toDataURL('image/png', 1.0);
  link.click();
}