/**
 * pro-engines.js
 * Complete Zero-Backend Enterprise Engines:
 *  1. 12-Script Live Switcher (Sanscript.js)
 *  2. Speaker Dialogue & Chhanda Poetic Meter (Prosody) Analyzer
 *  3. C-SALT Cologne Sanskrit Dictionary API + Offline Core Gita Glossary
 *  4. Wikipedia REST Acharya & Character Bio Fetcher
 *  5. MyMemory 100+ Language On-Demand Translator (IndexedDB Cached)
 *  6. Web Audio API Synthesized Tanpura Drone (Sa–Pa–Sa)
 *  7. Word-Level Parallel Translation Diff Engine
 *  8. SM-2 Spaced Repetition Flashcard Scheduler
 *  9. Gita Compass (Life-State & Dilemma Pathways) & Structured Reading Plans
 * 10. Concept Knowledge Graph Data (Cytoscape.js)
 * 11. Stateless Shareable Collection URLs (LZ-String) & QR Code Renderer
 * 12. Study Booklet PDF (jsPDF), Obsidian Markdown (.zip) & Anki (.csv) Exporters
 * 13. Optional BYOK Socratic Scholar (Gemini REST grounded in active shloka)
 */

import {
  COMMENTATOR_META,
  getCachedTranslation,
  getPrimaryTranslation,
  getSrsCard,
  makeVerseId,
  saveCachedTranslation,
  upsertSrsCard
} from './data-engine.js';

/* ==========================================================================
   1. 12-Script Live Transliteration Engine (@indic-transliteration/sanscript)
   ========================================================================== */
export const SCRIPT_OPTIONS = [
  { id: 'devanagari', label: 'Devanagari (देवनागरी)' },
  { id: 'gujarati',   label: 'Gujarati (ગુજરાતી)' },
  { id: 'bengali',    label: 'Bengali (বাংলা)' },
  { id: 'tamil',      label: 'Tamil (தமிழ்)' },
  { id: 'telugu',     label: 'Telugu (తెలుగు)' },
  { id: 'kannada',    label: 'Kannada (ಕನ್ನಡ)' },
  { id: 'malayalam',  label: 'Malayalam (മലയാളം)' },
  { id: 'gurmukhi',   label: 'Gurmukhi (ਗੁਰਮੁਖੀ)' },
  { id: 'oriya',      label: 'Odia (ଓଡ଼ିଆ)' },
  { id: 'iast',       label: 'IAST Roman' },
  { id: 'itrans',     label: 'ITRANS' },
  { id: 'hk',         label: 'Harvard-Kyoto' }
];

export function transliterateSanskrit(devanagariText = '', targetScript = 'devanagari') {
  const text = String(devanagariText || '');
  if (!text || !targetScript || targetScript === 'devanagari') return text;
  if (typeof window !== 'undefined' && window.Sanscript && typeof window.Sanscript.t === 'function') {
    try {
      return window.Sanscript.t(text, 'devanagari', targetScript);
    } catch {
      return text;
    }
  }
  return text;
}

/* ==========================================================================
   2. Speaker Detection & Chhanda (Poetic Meter / Prosody) Analyzer
   ========================================================================== */
const CHAPTER_INITIAL_SPEAKER = {
  1: 'Dhritarashtra', 2: 'Sanjaya', 3: 'Arjuna', 4: 'Sri Krishna',
  5: 'Arjuna', 6: 'Sri Krishna', 7: 'Sri Krishna', 8: 'Arjuna',
  9: 'Sri Krishna', 10: 'Sri Krishna', 11: 'Arjuna', 12: 'Arjuna',
  13: 'Sri Krishna', 14: 'Sri Krishna', 15: 'Sri Krishna', 16: 'Sri Krishna',
  17: 'Arjuna', 18: 'Arjuna'
};

export function detectExplicitSpeaker(slok = '') {
  const head = String(slok || '').split('\n')[0] || '';
  if (/श्रीभगवानुवाच|भगवानुवाच/.test(head)) return 'Sri Krishna';
  if (/अर्जुन\s*उवाच/.test(head)) return 'Arjuna';
  if (/सञ्जय\s*उवाच|संजय\s*उवाच/.test(head)) return 'Sanjaya';
  if (/धृतराष्ट्र\s*उवाच/.test(head)) return 'Dhritarashtra';
  return null;
}

export function getSpeakerBadgeClass(speaker) {
  if (speaker === 'Sri Krishna') return 'badge-speaker-krishna';
  if (speaker === 'Arjuna') return 'badge-speaker-arjuna';
  if (speaker === 'Sanjaya') return 'badge-speaker-sanjaya';
  if (speaker === 'Dhritarashtra') return 'badge-speaker-dhritarashtra';
  return '';
}

/**
 * Resolves the exact speaker for every verse in an ordered chapter array
 * by propagating explicit `उवाच` headers forward from verse 1.
 */
export function resolveChapterSpeakers(chapterNum, verses = []) {
  const map = new Map();
  let active = CHAPTER_INITIAL_SPEAKER[Number(chapterNum)] || 'Sri Krishna';
  for (const v of verses) {
    const explicit = detectExplicitSpeaker(v.slok);
    if (explicit) active = explicit;
    map.set(v.id, active);
  }
  return map;
}

/**
 * Counts Devanagari vowel-bearing aksharas and estimates Chhanda (Anushtup vs Trishtup)
 * plus Laghu (।) / Guru (ऽ) cadence pattern for the main verse body.
 */
export function analyzeChhanda(slok = '') {
  const lines = String(slok || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/उवाच/.test(l));

  const cleaned = lines
    .join(' ')
    .replace(/\|\|[\d०-९.\-\s]+\|\|/g, '')
    .replace(/[।॥\d०-९.,\-]/g, '')
    .trim();

  if (!cleaned) {
    return { meter: 'Prose / Invocation', syllables: 0, pattern: '' };
  }

  // Approximate Sanskrit syllables via SLP1 vowel nuclei for precision
  let slp1 = '';
  if (typeof window !== 'undefined' && window.Sanscript) {
    try {
      slp1 = window.Sanscript.t(cleaned, 'devanagari', 'slp1');
    } catch {
      slp1 = '';
    }
  }

  if (slp1) {
    const vowelRegex = /[aAiIuUfFxXeEoO]/g;
    const longVowels = new Set(['A', 'I', 'U', 'F', 'X', 'e', 'E', 'o', 'O']);
    const matches = [...slp1.matchAll(vowelRegex)];
    const syllables = matches.length;

    let pattern = '';
    for (let i = 0; i < Math.min(matches.length, 32); i++) {
      const m = matches[i];
      const vChar = m[0];
      const nextSlice = slp1.slice(m.index + 1, m.index + 4).replace(/\s+/g, '');
      const hasAnusvaraVisarga = /^[MH]/.test(nextSlice);
      const hasConjunct = /^[^aAiIuUfFxXeEoO]{2}/.test(nextSlice);
      const isGuru = longVowels.has(vChar) || hasAnusvaraVisarga || hasConjunct;
      pattern += isGuru ? 'ऽ' : '।';
      if ((i + 1) % 8 === 0 && i < 31) pattern += ' ';
    }

    let meter = 'Anushtup (अनुष्टुप् · 8×4)';
    if (syllables >= 40 && syllables <= 48) {
      meter = 'Trishtup (त्रिष्टुप् · 11×4)';
    } else if (syllables > 48) {
      meter = 'Extended Chhanda (दीर्घ छन्द)';
    } else if (syllables < 28) {
      meter = 'Short / Partial Meter';
    }

    return { meter, syllables, pattern: pattern.trim() };
  }

  // Fallback syllable heuristic if Sanscript CDN is unavailable
  const devVowels = cleaned.match(/[अ-औक-ह]/g) || [];
  const viramas = cleaned.match(/्/g) || [];
  const est = Math.max(0, devVowels.length - viramas.length);
  const meter = est >= 40 ? 'Trishtup (त्रिष्टुप् · 11×4)' : 'Anushtup (अनुष्टुप् · 8×4)';
  return { meter, syllables: est, pattern: '' };
}

/* ==========================================================================
   3. C-SALT Cologne Sanskrit Dictionary API + Offline Core Gita Glossary
   ========================================================================== */
const CORE_GITA_GLOSSARY = {
  'धर्म':     'Dharma — cosmic order, righteous duty, ethical law, essential nature.',
  'कर्म':     'Karma — intentional action, deed, work, and its causal consequence.',
  'योग':      'Yoga — union, disciplined balance, skill in action, spiritual path.',
  'आत्मा':    'Atman — the eternal, unchanging indwelling Self / pure consciousness.',
  'ब्रह्म':   'Brahman — the infinite, supreme reality and ground of all existence.',
  'गुण':      'Guna — fundamental quality of nature (Prakriti): Sattva, Rajas, Tamas.',
  'सत्त्व':   'Sattva — clarity, harmony, luminosity, wisdom, and equilibrium.',
  'रजस्':     'Rajas — passion, restless activity, desire, and kinetic drive.',
  'तमस्':     'Tamas — inertia, darkness, confusion, and sloth.',
  'भक्ति':    'Bhakti — steadfast love, devotion, and surrender to the Divine.',
  'ज्ञान':    'Jnana — direct spiritual knowledge, discernment of eternal vs. transient.',
  'बुद्धि':   'Buddhi — higher discerning intellect and faculty of steady wisdom.',
  'मनस्':     'Manas — the sensory/emotional mind that deliberates and fluctuates.',
  'मोक्ष':    'Moksha — ultimate liberation from the cycle of bondage and rebirth.',
  'संन्यास':  'Sannyasa — complete renunciation of selfish attachment and ego-claim.',
  'त्याग':    'Tyaga — relinquishment of clinging to the fruits of action.',
  'स्थितप्रज्ञ': 'Sthitaprajna — one of steady wisdom, unshaken by pleasure or sorrow.',
  'स्वधर्म':  'Swadharma — one’s own authentic vocation, nature-aligned duty.',
  'प्रकृति':  'Prakriti — material nature, creative energy composed of the three Gunas.',
  'पुरुष':    'Purusha — the conscious witness, spirit, or Supreme Person.',
  'माया':     'Maya — divine creative power and the veil of apparent duality.',
  'क्षेत्र':  'Kshetra — "the field", referring to the body-mind complex.',
  'क्षेत्रज्ञ': 'Kshetrajna — "knower of the field", the observing Self.',
  'यज्ञ':     'Yajna — selfless offering, sacrifice performed for the welfare of all.',
  'तपस्':     'Tapas — disciplined austerity, focused spiritual effort and self-mastery.',
  'दान':      'Dana — selfless generosity given at the right time without expectation.',
  'श्रद्धा':  'Shraddha — deep-rooted faith, conviction, and wholehearted orientation.',
  'शान्ति':   'Shanti — abiding inner peace born of equanimity and detachment.',
  'समत्व':    'Samatva — evenness of mind in success and failure ("Samatvam Yoga Uchyate").',
  'कुरुक्षेत्र': 'Kurukshetra — the historical battlefield of the Mahabharata and field of Dharma.',
  'पार्थ':    'Partha — "Son of Pritha (Kunti)", affectionate epithet of Arjuna.',
  'कौन्तेय':  'Kaunteya — "Son of Kunti", epithet of Arjuna.',
  'अर्जुन':   'Arjuna — the Pandava archer and seeker to whom the Gita is spoken.',
  'कृष्ण':    'Krishna — Sri Bhagavan, charioteer of Arjuna and teacher of the Gita.',
  'विश्वरूप': 'Vishvarupa — the cosmic universal form revealed in Chapter 11.',
  'अक्षर':    'Akshara — the Imperishable, indestructible Supreme Reality.',
  'वैराग्य':  'Vairagya — dispassion, freedom from compulsive craving.',
  'अभ्यास':   'Abhyasa — persistent, steady spiritual practice.',
  'ध्यान':    'Dhyana — sustained meditative absorption.'
};

const lexiconMemCache = new Map();

export async function lookupSanskritWord(rawWord) {
  const clean = String(rawWord || '')
    .replace(/[।॥.,;:'"?!()\[\]\d०-९|]/g, '')
    .trim();

  if (!clean) return { word: '', source: 'none', entries: [] };
  if (lexiconMemCache.has(clean)) return lexiconMemCache.get(clean);

  // 1. Check built-in Gita glossary (exact or root prefix match)
  const localMatches = [];
  for (const [term, def] of Object.entries(CORE_GITA_GLOSSARY)) {
    if (clean === term || clean.includes(term) || term.includes(clean)) {
      localMatches.push({ headword: term, meaning: def, source: 'Core Gita Philosophical Glossary' });
    }
  }

  // 2. Query Cologne University C-SALT Monier-Williams Sanskrit API (SLP1 key)
  let slp1Key = '';
  if (typeof window !== 'undefined' && window.Sanscript) {
    try {
      slp1Key = window.Sanscript.t(clean, 'devanagari', 'slp1')
        .replace(/[^a-zA-Z]/g, '');
    } catch {
      slp1Key = '';
    }
  }

  const remoteMatches = [];
  if (slp1Key && slp1Key.length >= 2) {
    // Try full stem and common stripped inflections (Visarga/Anusvara/Case endings)
    const candidates = [
      slp1Key,
      slp1Key.replace(/[HMm]$/, ''),
      slp1Key.replace(/(asya|ena|Aya|At|ezu|AnAm|am|AH|aH)$/, 'a')
    ].filter((v, i, a) => v && v.length >= 2 && a.indexOf(v) === i);

    for (const key of candidates) {
      try {
        const url = `https://sanskrit-lexicon.uni-koeln.de/scans/csl-apidev/getword.php?dict=mw&key=${encodeURIComponent(key)}&output=json`;
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          for (const item of data.slice(0, 4)) {
            const stripped = String(item.html || item.text || '')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
            if (stripped) {
              remoteMatches.push({
                headword: item.key || key,
                meaning: stripped.slice(0, 420),
                source: 'Monier-Williams Sanskrit-English Dictionary (Cologne C-SALT)'
              });
            }
          }
          if (remoteMatches.length > 0) break;
        }
      } catch {
        // Offline or CORS fallback
      }
    }
  }

  const iast = transliterateSanskrit(clean, 'iast');
  const result = {
    word: clean,
    iast,
    slp1: slp1Key,
    entries: [...localMatches, ...remoteMatches]
  };
  lexiconMemCache.set(clean, result);
  return result;
}

/* ==========================================================================
   4. Wikipedia REST Acharya & Character Bio Fetcher
   ========================================================================== */
const wikiCache = new Map();

export async function fetchAcharyaBio(commentatorKey) {
  const meta = COMMENTATOR_META[commentatorKey] || {};
  const wikiTitle = meta.wiki || 'Bhagavad_Gita';
  if (wikiCache.has(wikiTitle)) return wikiCache.get(wikiTitle);

  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Wikipedia summary unavailable offline.');
  const data = await res.json();

  const summary = {
    title: data.title || meta.name || wikiTitle,
    description: data.description || meta.tradition || '',
    extract: data.extract || 'No summary text available.',
    thumbnail: data.thumbnail?.source || '',
    url: data.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${wikiTitle}`
  };
  wikiCache.set(wikiTitle, summary);
  return summary;
}

/* ==========================================================================
   5. MyMemory 100+ Language On-Demand Translator (IndexedDB Cached)
   ========================================================================== */
export const TARGET_LANGUAGES = [
  { code: 'gu', label: 'Gujarati (ગુજરાતી)' },
  { code: 'mr', label: 'Marathi (मराठी)' },
  { code: 'ta', label: 'Tamil (தமிழ்)' },
  { code: 'te', label: 'Telugu (తెలుగు)' },
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
  { code: 'ml', label: 'Malayalam (മലയാളം)' },
  { code: 'bn', label: 'Bengali (বাংলা)' },
  { code: 'pa', label: 'Punjabi (ਪੰਜਾਬੀ)' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'de', label: 'German (Deutsch)' },
  { code: 'ja', label: 'Japanese (日本語)' },
  { code: 'ru', label: 'Russian (Русский)' }
];

export async function translateVerseOnDemand(verseObj, targetLangCode, preferredCommentator = 'siva') {
  if (!verseObj || !targetLangCode) throw new Error('Missing verse or target language.');

  const cached = await getCachedTranslation(verseObj.id, targetLangCode);
  if (cached) return { text: cached.text, fromCache: true };

  // Prefer English source text for highest MyMemory translation accuracy
  const engBlock =
    verseObj.commentaries.find((c) => c.key === 'siva')?.blocks.find((b) => b.lang === 'en') ||
    verseObj.commentaries.find((c) => c.key === 'purohit')?.blocks.find((b) => b.lang === 'en') ||
    verseObj.commentaries.flatMap((c) => c.blocks).find((b) => b.lang === 'en');

  const fallback = getPrimaryTranslation(verseObj, preferredCommentator);
  const sourceText = (engBlock?.text || fallback.text || '').slice(0, 480);
  const sourceLang = engBlock ? 'en' : (fallback.lang === 'hi' ? 'hi' : 'en');

  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(sourceText)}&langpair=${sourceLang}|${encodeURIComponent(targetLangCode)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Translation service error (HTTP ${res.status}).`);
  const data = await res.json();
  const translated = data?.responseData?.translatedText;
  if (!translated) throw new Error('Translation response empty.');

  await saveCachedTranslation(verseObj.id, targetLangCode, translated);
  return { text: translated, fromCache: false };
}

/* ==========================================================================
   6. Web Audio API Synthesized Meditative Tanpura Drone (0 KB Audio Files)
   ========================================================================== */
class TanpuraDroneEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.nodes = [];
    this.isPlaying = false;
    this.baseFreq = 146.83; // D3 default
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.listeners.forEach((fn) => fn({ playing: this.isPlaying, freq: this.baseFreq }));
  }

  setPitch(freq) {
    this.baseFreq = Number(freq) || 146.83;
    if (this.isPlaying) {
      this.stop();
      this.start();
    } else {
      this.emit();
    }
  }

  start() {
    if (this.isPlaying) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    const master = this.ctx.createGain();
    master.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.11, this.ctx.currentTime + 1.2);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 920;
    filter.Q.value = 1.4;

    filter.connect(master);
    master.connect(this.ctx.destination);
    this.masterGain = master;

    // 4-string classical Tanpura tuning: Low Sa, Pa (1.5x), Sa (2x), Sa slightly detuned for jawari shimmer
    const ratios = [
      { mult: 0.5, type: 'triangle', gain: 0.35, detune: 0 },
      { mult: 0.75, type: 'sawtooth', gain: 0.16, detune: -3 },
      { mult: 1.0, type: 'sawtooth', gain: 0.22, detune: 2 },
      { mult: 1.0, type: 'triangle', gain: 0.28, detune: -4 },
      { mult: 2.0, type: 'sine', gain: 0.12, detune: 1.5 }
    ];

    this.nodes = [];
    ratios.forEach((cfg, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();

      osc.type = cfg.type;
      osc.frequency.value = this.baseFreq * cfg.mult;
      osc.detune.value = cfg.detune;

      // Slow breathing amplitude modulation mimics gentle string pluck cycle
      lfo.type = 'sine';
      lfo.frequency.value = 0.18 + idx * 0.05;
      lfoGain.gain.value = cfg.gain * 0.35;

      gain.gain.value = cfg.gain;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);

      osc.connect(gain);
      gain.connect(filter);

      osc.start();
      lfo.start();
      this.nodes.push(osc, lfo);
    });

    this.isPlaying = true;
    this.emit();
  }

  stop() {
    if (!this.isPlaying && !this.ctx) return;
    try {
      this.nodes.forEach((n) => {
        try { n.stop(); } catch { /* ignore */ }
      });
      this.nodes = [];
      if (this.ctx) {
        this.ctx.close().catch(() => {});
        this.ctx = null;
      }
    } finally {
      this.isPlaying = false;
      this.emit();
    }
  }

  toggle() {
    if (this.isPlaying) this.stop();
    else this.start();
  }
}

export const tanpuraEngine = new TanpuraDroneEngine();

/* ==========================================================================
   7. Word-Level Parallel Translation Diff Engine (LCS Algorithm)
   ========================================================================== */
export function computeWordDiffHtml(textA = '', textB = '') {
  const esc = (s) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const a = String(textA || '').trim().split(/\s+/).filter(Boolean).slice(0, 180);
  const b = String(textB || '').trim().split(/\s+/).filter(Boolean).slice(0, 180);
  const m = a.length;
  const n = b.length;

  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i].toLowerCase() === b[j].toLowerCase()) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const out = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i].toLowerCase() === b[j].toLowerCase()) {
      out.push(esc(b[j]));
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push(`<span class="diff-del">${esc(a[i])}</span>`);
      i++;
    } else {
      out.push(`<span class="diff-add">${esc(b[j])}</span>`);
      j++;
    }
  }
  while (i < m) out.push(`<span class="diff-del">${esc(a[i++])}</span>`);
  while (j < n) out.push(`<span class="diff-add">${esc(b[j++])}</span>`);

  return out.join(' ');
}

/* ==========================================================================
   8. SM-2 Spaced Repetition Flashcard Scheduler (Anki Algorithm)
   ========================================================================== */
export async function enrollVerseInSrs(chapter, verse) {
  const existing = await getSrsCard(chapter, verse);
  if (existing) return existing;
  const card = {
    id: makeVerseId(chapter, verse),
    chapter: Number(chapter),
    verse: Number(verse),
    ease: 2.5,
    intervalDays: 0,
    repetitions: 0,
    dueAt: Date.now(),
    lastReviewedAt: null
  };
  return upsertSrsCard(card);
}

/**
 * quality: 1 (Again), 3 (Hard), 4 (Good), 5 (Easy)
 */
export async function reviewSrsCard(chapter, verse, quality) {
  let card = await enrollVerseInSrs(chapter, verse);
  const q = Math.max(0, Math.min(5, Number(quality)));
  let { ease, intervalDays, repetitions } = card;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * ease);
    repetitions += 1;
  }

  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  const nextDue = Date.now() + intervalDays * 86400000;

  card = {
    ...card,
    ease: Number(ease.toFixed(2)),
    intervalDays,
    repetitions,
    dueAt: nextDue,
    lastReviewedAt: Date.now()
  };

  return upsertSrsCard(card);
}

/* ==========================================================================
   9. Gita Compass (Life-State Pathways) & Structured Reading Plans
   ========================================================================== */
export const GITA_COMPASS_TOPICS = [
  {
    id: 'anxiety',
    title: 'Anxiety, Grief & Overthinking',
    hindi: 'चिन्ता, शोक एवं भय निवारण',
    desc: 'Grounding verses when the mind feels overwhelmed by uncertainty or loss.',
    verses: ['2.11', '2.14', '2.20', '2.56', '6.35', '18.66']
  },
  {
    id: 'duty',
    title: 'Career, Action & Results',
    hindi: 'कर्मयोग एवं कर्तव्य बोध',
    desc: 'Mastering focused execution without burning out over uncontrollable outcomes.',
    verses: ['2.47', '2.48', '2.50', '3.8', '3.19', '3.35', '18.46']
  },
  {
    id: 'anger',
    title: 'Anger, Impulse & Self-Mastery',
    hindi: 'क्रोध एवं इन्द्रिय संयम',
    desc: 'The psychological chain from craving to anger and how to reclaim clarity.',
    verses: ['2.62', '2.63', '3.37', '5.23', '6.5', '6.6', '16.21']
  },
  {
    id: 'focus',
    title: 'Focus, Meditation & Discipline',
    hindi: 'ध्यान, अभ्यास एवं एकाग्रता',
    desc: 'Practical mechanics for training a restless mind through steady habit.',
    verses: ['6.17', '6.26', '6.34', '6.35', '8.7', '12.9']
  },
  {
    id: 'leadership',
    title: 'Leadership, Courage & Ethics',
    hindi: 'नेतृत्व, धर्म एवं लोकसंग्रह',
    desc: 'Setting the standard for society through composure, vision, and fearlessness.',
    verses: ['2.3', '3.20', '3.21', '4.7', '4.8', '16.1', '18.78']
  },
  {
    id: 'devotion',
    title: 'Devotion, Equanimity & Surrender',
    hindi: 'भक्ति, समत्व एवं शरणागति',
    desc: 'Cultivating compassion, freedom from envy, and unshakable inner peace.',
    verses: ['9.22', '9.26', '12.13', '12.14', '12.15', '15.15', '18.65']
  }
];

export const READING_PLANS = [
  {
    id: 'essence-7',
    title: '7-Day Core Essence Track',
    desc: 'The 7 foundational pillars of the Bhagavad Gita in one focused week.',
    days: [
      { day: 1, title: 'The Crisis & Eternal Self',       verses: ['1.28', '2.11', '2.20', '2.22'] },
      { day: 2, title: 'Science of Karma Yoga',           verses: ['2.47', '2.48', '3.19', '3.21'] },
      { day: 3, title: 'Divine Purpose & Wisdom',         verses: ['4.7',  '4.8',  '4.34', '4.38'] },
      { day: 4, title: 'Mastering the Restless Mind',     verses: ['6.5',  '6.6',  '6.26', '6.35'] },
      { day: 5, title: 'Cosmic Unity & Vision',           verses: ['7.7',  '9.22', '10.20', '11.32'] },
      { day: 6, title: 'Traits of a Balanced Seeker',     verses: ['12.13', '12.15', '14.24', '16.1'] },
      { day: 7, title: 'Freedom, Duty & Final Synthesis', verses: ['18.46', '18.65', '18.66', '18.78'] }
    ]
  },
  {
    id: 'adhyaya-18',
    title: '18-Day Complete Adhyaya Journey',
    desc: 'One full chapter per day — finish all 18 chapters and 700 verses systematically.',
    days: Array.from({ length: 18 }, (_, i) => ({
      day: i + 1,
      title: `Adhyaya ${i + 1} Complete Study`,
      chapter: i + 1,
      verses: [`${i + 1}.1`]
    }))
  }
];

/* ==========================================================================
   10. Concept Knowledge Graph Elements (Cytoscape.js)
   ========================================================================== */
export function buildKnowledgeGraphElements() {
  const concepts = [
    { id: 'c_karma',    label: 'Karma Yoga\n(कर्मयोग)' },
    { id: 'c_jnana',    label: 'Jnana & Atman\n(ज्ञान / आत्मा)' },
    { id: 'c_bhakti',   label: 'Bhakti\n(भक्तियोग)' },
    { id: 'c_dhyana',   label: 'Dhyana\n(ध्यान / संयम)' },
    { id: 'c_gunas',    label: 'Three Gunas\n(त्रिगुण)' },
    { id: 'c_dharma',   label: 'Swadharma\n(स्वधर्म)' },
    { id: 'c_samatva',  label: 'Equanimity\n(समत्व)' },
    { id: 'c_moksha',   label: 'Liberation\n(मोक्ष)' }
  ];

  const verseLinks = [
    ['2.20', 'c_jnana'], ['2.22', 'c_jnana'], ['13.28', 'c_jnana'], ['4.38', 'c_jnana'],
    ['2.47', 'c_karma'], ['2.48', 'c_karma'], ['2.48', 'c_samatva'], ['3.19', 'c_karma'],
    ['3.21', 'c_dharma'], ['3.35', 'c_dharma'], ['18.46', 'c_dharma'], ['18.46', 'c_karma'],
    ['2.56', 'c_samatva'], ['5.18', 'c_samatva'], ['14.24', 'c_samatva'], ['14.24', 'c_gunas'],
    ['6.5',  'c_dhyana'], ['6.26', 'c_dhyana'], ['6.35', 'c_dhyana'], ['2.62', 'c_dhyana'],
    ['9.22', 'c_bhakti'], ['9.26', 'c_bhakti'], ['12.13', 'c_bhakti'], ['12.13', 'c_samatva'],
    ['14.5', 'c_gunas'],  ['17.3', 'c_gunas'],
    ['18.66', 'c_moksha'], ['18.66', 'c_bhakti'], ['18.55', 'c_moksha'], ['18.55', 'c_jnana']
  ];

  const conceptEdges = [
    ['c_karma', 'c_samatva'],
    ['c_karma', 'c_dharma'],
    ['c_dhyana', 'c_samatva'],
    ['c_jnana', 'c_moksha'],
    ['c_bhakti', 'c_moksha'],
    ['c_gunas', 'c_dharma']
  ];

  const nodes = [];
  const edges = [];
  const verseSet = new Set();

  for (const c of concepts) {
    nodes.push({ data: { id: c.id, label: c.label, kind: 'concept' } });
  }

  for (const [vId, cId] of verseLinks) {
    if (!verseSet.has(vId)) {
      verseSet.add(vId);
      nodes.push({ data: { id: `v_${vId}`, label: `BG ${vId}`, verseId: vId, kind: 'verse' } });
    }
    edges.push({ data: { id: `e_${vId}_${cId}`, source: `v_${vId}`, target: cId } });
  }

  for (const [src, dst] of conceptEdges) {
    edges.push({ data: { id: `ec_${src}_${dst}`, source: src, target: dst, kind: 'concept-edge' } });
  }

  return [...nodes, ...edges];
}

/* ==========================================================================
   11. Stateless Shareable Collection URLs (LZ-String) & QR Renderer
   ========================================================================== */
export function encodeSharedCollection(title, verseIds = []) {
  const payload = JSON.stringify({
    t: String(title || 'Shared Gita Collection').slice(0, 60),
    v: [...new Set(verseIds)].slice(0, 60)
  });

  let compressed = '';
  if (typeof window !== 'undefined' && window.LZString) {
    compressed = window.LZString.compressToEncodedURIComponent(payload);
  } else {
    compressed = btoa(unescape(encodeURIComponent(payload)));
  }

  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/explore?tab=shared&c=${compressed}`;
}

export function decodeSharedCollection(encoded) {
  if (!encoded) return null;
  try {
    let jsonStr = '';
    if (typeof window !== 'undefined' && window.LZString) {
      jsonStr = window.LZString.decompressFromEncodedURIComponent(encoded);
    }
    if (!jsonStr) {
      jsonStr = decodeURIComponent(escape(atob(encoded)));
    }
    const parsed = JSON.parse(jsonStr);
    if (!parsed || !Array.isArray(parsed.v)) return null;
    return {
      title: String(parsed.t || 'Shared Gita Collection'),
      verses: parsed.v.filter((id) => /^\d{1,2}\.\d{1,2}$/.test(String(id)))
    };
  } catch {
    return null;
  }
}

export function generateQrSvgMarkup(text) {
  if (typeof window === 'undefined' || typeof window.qrcode !== 'function') {
    return '<p style="font-size:0.8rem;">QR library offline</p>';
  }
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 2 });
}

/* ==========================================================================
   12. Study Exporters: Print PDF (jsPDF), Obsidian Markdown (.zip) & Anki (.csv)
   ========================================================================== */
function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportStudyBookletPdf(title, verses = [], preferredCommentator = 'siva') {
  const jsPDFCtor = window.jspdf?.jsPDF;
  if (!jsPDFCtor) {
    throw new Error('jsPDF library unavailable offline. Use Print -> Save as PDF instead.');
  }

  const doc = new jsPDFCtor({ unit: 'pt', format: 'a4' });
  const margin = 44;
  const maxW = doc.internal.pageSize.getWidth() - margin * 2;
  const pageH = doc.internal.pageSize.getHeight();
  let y = 56;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(title, margin, y);
  y += 22;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(`Generated by Shrimad Bhagavad Gita Open Scripture Archive • ${verses.length} Verses`, margin, y);
  doc.setTextColor(20);
  y += 26;

  for (const v of verses) {
    // Use IAST + English translation for clean built-in Helvetica PDF glyph rendering
    const engBlock =
      v.commentaries.find((c) => c.key === preferredCommentator)?.blocks.find((b) => b.lang === 'en') ||
      v.commentaries.find((c) => c.key === 'siva')?.blocks.find((b) => b.lang === 'en') ||
      v.commentaries.flatMap((c) => c.blocks).find((b) => b.lang === 'en');

    const iastText = (v.transliteration || '').replace(/\n+/g, ' / ');
    const transText = engBlock?.text || 'English translation unavailable for this entry.';

    const iastLines = doc.splitTextToSize(iastText, maxW);
    const transLines = doc.splitTextToSize(transText, maxW);
    const blockHeight = 24 + iastLines.length * 13 + transLines.length * 13 + 18;

    if (y + blockHeight > pageH - 48) {
      doc.addPage();
      y = 52;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(`Bhagavad Gita ${v.chapter}.${v.verse}`, margin, y);
    y += 15;

    if (iastLines.length) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(10);
      doc.text(iastLines, margin, y);
      y += iastLines.length * 13 + 4;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(transLines, margin, y);
    y += transLines.length * 13 + 16;
  }

  doc.save(`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
}

export async function exportObsidianMarkdownZip(verses = [], notesMap = new Map(), preferredCommentator = 'tej') {
  if (!window.JSZip) throw new Error('JSZip library unavailable offline.');
  const zip = new window.JSZip();
  const folder = zip.folder('Bhagavad-Gita-Vault');

  const indexLines = ['# Bhagavad Gita Open Study Vault', '', `Exported ${verses.length} verses.`, ''];

  for (const v of verses) {
    const trans = getPrimaryTranslation(v, preferredCommentator);
    const note = notesMap.get(v.id)?.content || '';
    const fileName = `BG-${String(v.chapter).padStart(2, '0')}-${String(v.verse).padStart(2, '0')}.md`;
    indexLines.push(`- [[${fileName.replace('.md', '')}|BG ${v.chapter}.${v.verse}]]`);

    const md = [
      '---',
      `verse_id: "${v.id}"`,
      `chapter: ${v.chapter}`,
      `verse: ${v.verse}`,
      `tags: [bhagavad-gita, chapter-${v.chapter}]`,
      '---',
      '',
      `# श्रीमद्भगवद्गीता ${v.chapter}.${v.verse}`,
      '',
      '## Sanskrit',
      v.slok,
      '',
      '## Transliteration',
      v.transliteration || '_N/A_',
      '',
      `## Translation (${trans.author})`,
      trans.text,
      '',
      note ? `## Personal Study Notes\n${note}\n` : ''
    ].join('\n');

    folder.file(fileName, md);
  }

  folder.file('00-Index.md', indexLines.join('\n'));
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `gita-obsidian-vault-${new Date().toISOString().slice(0, 10)}.zip`);
}

export function exportAnkiFlashcardsCsv(verses = [], preferredCommentator = 'tej') {
  const escCsv = (val) => `"${String(val || '').replace(/"/g, '""').replace(/\r?\n/g, '<br>')}"`;
  const lines = ['Front,Back,Tags'];

  for (const v of verses) {
    const trans = getPrimaryTranslation(v, preferredCommentator);
    const front = `BG ${v.chapter}.${v.verse}<br><br>${v.slok}`;
    const back = `${v.transliteration ? `${v.transliteration}<br><br>` : ''}${trans.text}<br>— ${trans.author}`;
    const tags = `bhagavad_gita chapter_${v.chapter}`;
    lines.push([escCsv(front), escCsv(back), escCsv(tags)].join(','));
  }

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `gita-anki-deck-${new Date().toISOString().slice(0, 10)}.csv`);
}

/* ==========================================================================
   13. Optional BYOK Socratic Scholar (Grounded Client-Side RAG via Gemini API)
   ========================================================================== */
const GEMINI_FREE_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.1-flash-lite'
];

async function discoverActiveGeminiModel(apiKey) {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const models = (data?.models || []).filter(
      (m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent')
    );
    const preferred =
      models.find((m) => /hydrogen|flash-lite|flash/i.test(m.name) && !/2\.5|2\.0|1\.5|image|tts|live|audio/i.test(m.name)) ||
      models.find((m) => /gemini/i.test(m.name) && !/image|tts|live|audio/i.test(m.name));
    return preferred ? preferred.name.replace(/^models\//, '') : null;
  } catch {
    return null;
  }
}

export async function askSocraticScholar(verseObj, question, apiKey) {
  if (!apiKey) {
    throw new Error('Add your free Gemini API key in Settings -> Optional Socratic Scholar API Key.');
  }
  if (!question || !question.trim()) {
    throw new Error('Please enter a question about this shloka.');
  }

  const topCommentaries = (verseObj.commentaries || [])
    .slice(0, 5)
    .map((c) => `${c.author}: ${c.blocks.map((b) => b.text).join(' ')}`)
    .join('\n\n')
    .slice(0, 4500);

  const systemPrompt = [
    `You are a grounded Sanskrit & Bhagavad Gita scholar answering strictly from Bhagavad Gita ${verseObj.chapter}.${verseObj.verse} and the commentaries provided below.`,
    'Be concise, accurate, structured, and respond in the same language as the user question (Hindi, Gujarati, English, etc.).',
    `Sanskrit:\n${verseObj.slok}`,
    `IAST:\n${verseObj.transliteration}`,
    `Commentaries:\n${topCommentaries}`
  ].join('\n\n');

  const body = JSON.stringify({
    contents: [
      { role: 'user', parts: [{ text: `${systemPrompt}\n\nUser Question: ${question.trim()}` }] }
    ]
  });

  const candidates = [...GEMINI_FREE_MODELS];
  let lastError = 'No compatible Gemini model responded.';

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body
    });

    if (res.ok) {
      const data = await res.json();
      const answer = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n').trim();
      if (answer) return answer;
      lastError = `Empty response from ${model}.`;
      continue;
    }

    const errText = await res.text().catch(() => '');
    lastError = `API error (${res.status} on ${model}): ${errText.slice(0, 180) || 'Verify your API key.'}`;

    // Auth / bad key -> stop immediately instead of retrying other models
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      throw new Error(lastError);
    }

    // If last static candidate failed with 404, auto-discover an available model from the account
    if (i === candidates.length - 1 && res.status === 404) {
      const discovered = await discoverActiveGeminiModel(apiKey);
      if (discovered && !candidates.includes(discovered)) {
        candidates.push(discovered);
      }
    }
  }

  throw new Error(lastError);
}
