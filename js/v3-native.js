/**
 * v3-native.js
 * Zero-Backend Native Android/Browser APIs & Lightweight Plug-and-Play Extensions:
 *  1. Screen Wake Lock API (keeps screen awake while studying / chanting)
 *  2. Android Lock-Screen Media Session API (controls + artwork on notification shade)
 *  3. Haptic Feedback (navigator.vibrate) & View Transitions API
 *  4. Browser Persistent Storage Lock & Live Quota Estimator (IndexedDB/Cache/OPFS)
 *  5. Voice Search (Web SpeechRecognition)
 *  6. Pure-JS Astronomical Panchang (Tithi, Paksha, Vara & Vikram Samvat — 0 KB API)
 *  7. jsDelivr Open Dataset Connectors: Word-by-Word Padaccheda (gita/gita) & Companion Scriptures
 *  8. PeerJS WebRTC 4-Digit Phone <-> PC Direct Sync (Zero Cloud Account)
 *  9. Safe Markdown Renderer (Marked.js) for Study Notes
 * 10. Unicode Print-to-PDF Study Booklet (Full Devanagari/Gujarati/12-Script Support)
 * 11. Canvas-Confetti Milestone Celebrations, Giscus Discussions Q&A & Driver.js Guided Tour
 */

import {
  exportUserLibrary,
  getPrimaryTranslation,
  importUserLibrary
} from './data-engine.js';

import { transliterateSanskrit } from './pro-engines.js';

/* ==========================================================================
   1. Screen Wake Lock API (Keeps Mobile Screen Awake During Study / Parayana)
   ========================================================================== */
class WakeLockController {
  constructor() {
    this.sentinel = null;
    this.desired = false;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.desired) {
        this.acquire();
      }
    });
  }

  async setEnabled(enabled) {
    this.desired = Boolean(enabled);
    if (this.desired) return this.acquire();
    return this.release();
  }

  async acquire() {
    if (!('wakeLock' in navigator) || this.sentinel) return false;
    try {
      this.sentinel = await navigator.wakeLock.request('screen');
      this.sentinel.addEventListener('release', () => {
        this.sentinel = null;
      });
      return true;
    } catch {
      return false;
    }
  }

  async release() {
    if (!this.sentinel) return true;
    try {
      await this.sentinel.release();
    } catch {
      // Ignore release errors
    } finally {
      this.sentinel = null;
    }
    return true;
  }
}

export const wakeLockManager = new WakeLockController();

/* ==========================================================================
   2. Android Lock-Screen Media Session API
   ========================================================================== */
export function updateMediaSession(verseObj, handlers = {}) {
  if (!('mediaSession' in navigator) || !verseObj) return;
  try {
    navigator.mediaSession.metadata = new window.MediaMetadata({
      title: `Bhagavad Gita ${verseObj.chapter}.${verseObj.verse}`,
      artist: 'Shrimad Bhagavad Gita',
      album: `Chapter ${verseObj.chapter} · Open Scripture Archive`,
      artwork: [
        {
          src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'%3E%3Crect width='512' height='512' fill='%23000000'/%3E%3Ctext x='256' y='320' text-anchor='middle' font-size='220' font-family='serif' fill='%23F59E0B'%3E%E0%A5%90%3C/text%3E%3C/svg%3E",
          sizes: '512x512',
          type: 'image/svg+xml'
        }
      ]
    });

    navigator.mediaSession.playbackState = handlers.playing ? 'playing' : 'paused';
    navigator.mediaSession.setActionHandler('play', handlers.onPlay || null);
    navigator.mediaSession.setActionHandler('pause', handlers.onStop || null);
    navigator.mediaSession.setActionHandler('stop', handlers.onStop || null);
    navigator.mediaSession.setActionHandler('previoustrack', handlers.onPrev || null);
    navigator.mediaSession.setActionHandler('nexttrack', handlers.onNext || null);
  } catch {
    // Ignore unsupported action handlers on older browsers
  }
}

/* ==========================================================================
   3. Haptic Feedback & Native View Transitions API
   ========================================================================== */
let hapticsEnabled = true;

export function setHapticsEnabled(enabled) {
  hapticsEnabled = Boolean(enabled);
}

export function triggerHaptic(pattern = 12) {
  if (!hapticsEnabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore browser restriction
    }
  }
}

export function runViewTransition(updateFn) {
  if (typeof document !== 'undefined' && typeof document.startViewTransition === 'function') {
    try {
      return document.startViewTransition(() => updateFn());
    } catch {
      return updateFn();
    }
  }
  return updateFn();
}

/* ==========================================================================
   4. Persistent Browser Storage Lock & Live Disk Quota Estimator
   ========================================================================== */
function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export async function getBrowserStorageReport() {
  const report = {
    usage: 0,
    quota: 0,
    usageLabel: '0 MB',
    quotaLabel: 'Available',
    percent: 0,
    persisted: false,
    supported: Boolean(navigator.storage && navigator.storage.estimate)
  };

  if (!report.supported) return report;

  try {
    const [est, persisted] = await Promise.all([
      navigator.storage.estimate(),
      navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(false)
    ]);
    report.usage = est.usage || 0;
    report.quota = est.quota || 0;
    report.usageLabel = formatBytes(report.usage);
    report.quotaLabel = formatBytes(report.quota);
    report.percent = report.quota > 0 ? Math.min(100, Math.max(1, Math.round((report.usage / report.quota) * 100))) : 0;
    report.persisted = Boolean(persisted);
  } catch {
    // Ignore restricted origin errors
  }
  return report;
}

export async function requestPersistentStorageLock() {
  if (!navigator.storage || typeof navigator.storage.persist !== 'function') {
    return { granted: false, supported: false };
  }
  try {
    const granted = await navigator.storage.persist();
    return { granted: Boolean(granted), supported: true };
  } catch {
    return { granted: false, supported: true };
  }
}

/* ==========================================================================
   5. Voice Search (Web SpeechRecognition API — Hands-Free Mobile Search)
   ========================================================================== */
export function isVoiceSearchSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function startVoiceSearch(langLocale = 'en-IN', { onStart, onResult, onEnd, onError } = {}) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    if (onError) onError('Voice search is not supported in this browser.');
    return null;
  }

  const recognition = new SpeechRec();
  recognition.lang = langLocale || 'en-IN';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => onStart && onStart();
  recognition.onresult = (event) => {
    const raw = event.results?.[0]?.[0]?.transcript || '';
    // Normalize spoken verse phrases like "chapter 2 verse 47" -> "2.47"
    const normalized = raw
      .replace(/(?:chapter|adhyay|अध्याय)\s*(\d{1,2})\s*(?:verse|shloka|slok|श्लोक)\s*(\d{1,2})/i, '$1.$2')
      .trim();
    if (onResult) onResult(normalized || raw);
  };
  recognition.onerror = (e) => onError && onError(e.error || 'Voice capture cancelled');
  recognition.onend = () => onEnd && onEnd();

  try {
    recognition.start();
    return recognition;
  } catch (err) {
    if (onError) onError(err.message);
    return null;
  }
}

/* ==========================================================================
   6. Pure-JS Astronomical Panchang (Daily Tithi, Paksha, Vara & Vikram Samvat)
   ========================================================================== */
const VARA_NAMES = [
  { en: 'Ravivara (Sunday)',    hi: 'रविवार' },
  { en: 'Somavara (Monday)',    hi: 'सोमवार' },
  { en: 'Mangalavara (Tuesday)', hi: 'मंगलवार' },
  { en: 'Budhavara (Wednesday)', hi: 'बुधवार' },
  { en: 'Guruvara (Thursday)',  hi: 'गुरुवार' },
  { en: 'Shukravara (Friday)',  hi: 'शुक्रवार' },
  { en: 'Shanivara (Saturday)', hi: 'शनिवार' }
];

const TITHI_NAMES = [
  ['Pratipada', 'प्रतिपदा'], ['Dwitiya', 'द्वितीया'], ['Tritiya', 'तृतीया'],
  ['Chaturthi', 'चतुर्थी'], ['Panchami', 'पञ्चमी'], ['Shashthi', 'षष्ठी'],
  ['Saptami', 'सप्तमी'], ['Ashtami', 'अष्टमी'], ['Navami', 'नवमी'],
  ['Dashami', 'दशमी'], ['Ekadashi', 'एकादशी'], ['Dwadashi', 'द्वादशी'],
  ['Trayodashi', 'त्रयोदशी'], ['Chaturdashi', 'चतुर्दशी'], ['Purnima', 'पूर्णिमा'],
  ['Pratipada', 'प्रतिपदा'], ['Dwitiya', 'द्वितीया'], ['Tritiya', 'तृतीया'],
  ['Chaturthi', 'चतुर्थी'], ['Panchami', 'पञ्चमी'], ['Shashthi', 'षष्ठी'],
  ['Saptami', 'सप्तमी'], ['Ashtami', 'अष्टमी'], ['Navami', 'नवमी'],
  ['Dashami', 'दशमी'], ['Ekadashi', 'एकादशी'], ['Dwadashi', 'द्वादशी'],
  ['Trayodashi', 'त्रयोदशी'], ['Chaturdashi', 'चतुर्दशी'], ['Amavasya', 'अमावस्या']
];

export function computeDailyPanchang(date = new Date(), langCode = 'en') {
  // Reference astronomical New Moon epoch: Jan 6, 2000 18:14 UTC
  const SYNODIC_MONTH = 29.53058867;
  const epochMs = Date.UTC(2000, 0, 6, 18, 14, 0);
  const diffDays = (date.getTime() - epochMs) / 86400000;
  const lunationAge = ((diffDays % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const tithiIndex = Math.min(29, Math.floor((lunationAge / SYNODIC_MONTH) * 30));

  const isShukla = tithiIndex < 15;
  const vara = VARA_NAMES[date.getDay()];
  const tithiPair = TITHI_NAMES[tithiIndex];

  // Vikram Samvat advances around Chaitra Shukla Pratipada (approx. late March)
  const month = date.getMonth(); // 0-indexed
  const vikramSamvat = date.getFullYear() + (month > 2 || (month === 2 && date.getDate() >= 22) ? 57 : 56);

  if (langCode === 'hi') {
    const paksha = isShukla ? 'शुक्ल पक्ष' : 'कृष्ण पक्ष';
    return `${vara.hi} · ${paksha} ${tithiPair[1]} · विक्रम संवत् ${vikramSamvat}`;
  }
  const paksha = isShukla ? 'Shukla Paksha' : 'Krishna Paksha';
  return `${vara.en} · ${paksha} ${tithiPair[0]} · Vikram Samvat ${vikramSamvat}`;
}

/* ==========================================================================
   7. jsDelivr Open Dataset Connectors: Word-by-Word Padaccheda & Companion Texts
   ========================================================================== */
const JSDELIVR_GITA_VERSES = 'https://cdn.jsdelivr.net/gh/gita/gita@main/data/verse.json';
let wordMeaningsIndexPromise = null;

async function loadWordMeaningsIndex() {
  if (wordMeaningsIndexPromise) return wordMeaningsIndexPromise;
  wordMeaningsIndexPromise = (async () => {
    try {
      const res = await fetch(JSDELIVR_GITA_VERSES);
      if (!res.ok) return new Map();
      const arr = await res.json();
      const map = new Map();
      if (Array.isArray(arr)) {
        for (const item of arr) {
          const ch = Number(item.chapter_number || item.chapter_id);
          const v = Number(item.verse_number);
          if (ch && v && item.word_meanings) {
            map.set(`${ch}.${v}`, String(item.word_meanings));
          }
        }
      }
      return map;
    } catch {
      return new Map();
    }
  })();
  return wordMeaningsIndexPromise;
}

export async function getVerseWordMeanings(chapter, verse) {
  const map = await loadWordMeaningsIndex();
  const raw = map.get(`${Number(chapter)}.${Number(verse)}`);
  if (!raw) return [];

  return raw
    .split(';')
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const parts = pair.split(/\s*[—–-]\s*/);
      const term = (parts[0] || '').trim();
      const gloss = parts.slice(1).join(' - ').trim();
      return { term, gloss };
    })
    .filter((p) => p.term && p.gloss);
}

/**
 * Companion Open-Access Vedic & Itihasa Datasets (via jsDelivr CDN — Zero Local Bloat)
 */
export const COMPANION_SCRIPTURES = [
  {
    id: 'rigveda',
    title: 'Rigveda Mandala 1 (Open Vedic Archive)',
    desc: 'Hymns from the oldest Vedic Samhita loaded on-demand via jsDelivr.',
    url: 'https://cdn.jsdelivr.net/gh/bhavykhatri/DharmicData@main/Rigveda/rigveda_tier_1.json',
    fallbackUrl: 'https://vedicscriptures.github.io/chapters',
    repoUrl: 'https://github.com/bhavykhatri/DharmicData'
  },
  {
    id: 'ramayana',
    title: 'Valmiki Ramayana (Bala Kanda Sampler)',
    desc: 'Structured Sanskrit shlokas & translations from DharmicData via jsDelivr.',
    url: 'https://cdn.jsdelivr.net/gh/bhavykhatri/DharmicData@main/ValmikiRamayana/balakanda.json',
    repoUrl: 'https://github.com/bhavykhatri/DharmicData'
  },
  {
    id: 'gita-cdn',
    title: 'Gita Open JSON Mirror (gita/gita)',
    desc: 'Word-by-word padaccheda & alternate editions via jsDelivr global edge CDN.',
    url: JSDELIVR_GITA_VERSES,
    repoUrl: 'https://github.com/gita/gita'
  }
];

export async function fetchCompanionSample(scriptureId) {
  const entry = COMPANION_SCRIPTURES.find((s) => s.id === scriptureId);
  if (!entry) throw new Error('Unknown companion dataset.');

  const res = await fetch(entry.url);
  if (!res.ok) throw new Error(`Dataset unavailable (HTTP ${res.status}).`);
  const data = await res.json();

  if (Array.isArray(data)) {
    return {
      title: entry.title,
      repoUrl: entry.repoUrl,
      totalRecords: data.length,
      items: data.slice(0, 12).map((row, idx) => ({
        ref: row.verse_number ? `${row.chapter_number || 1}.${row.verse_number}` : `#${idx + 1}`,
        text: row.text || row.shloka || row.slok || row.sanskrit || row.verse || JSON.stringify(row).slice(0, 180),
        meaning: row.word_meanings || row.explanation || row.translation || row.meaning || ''
      }))
    };
  }

  return {
    title: entry.title,
    repoUrl: entry.repoUrl,
    totalRecords: Object.keys(data || {}).length,
    items: Object.entries(data || {}).slice(0, 10).map(([k, v]) => ({
      ref: k,
      text: typeof v === 'string' ? v : JSON.stringify(v).slice(0, 220),
      meaning: ''
    }))
  };
}

/* ==========================================================================
   8. PeerJS WebRTC 4-Digit Phone <-> PC Direct Sync (Zero Cloud Server)
   ========================================================================== */
const PEER_PREFIX = 'gita-archive-sync-v3-';
let activePeer = null;

export function stopPeerSync() {
  if (activePeer) {
    try { activePeer.destroy(); } catch { /* ignore */ }
    activePeer = null;
  }
}

export async function startPeerSender({ onCodeReady, onStatus, onComplete, onError } = {}) {
  if (typeof window.Peer !== 'function') {
    if (onError) onError('PeerJS library unavailable offline.');
    return;
  }
  stopPeerSync();

  const code = String(Math.floor(1000 + Math.random() * 9000));
  const peerId = `${PEER_PREFIX}${code}`;
  const payload = await exportUserLibrary();

  const peer = new window.Peer(peerId);
  activePeer = peer;

  peer.on('open', () => {
    if (onCodeReady) onCodeReady(code);
    if (onStatus) onStatus(`Code ${code} active — enter it on your other device within 2 minutes.`);
  });

  peer.on('connection', (conn) => {
    if (onStatus) onStatus('Device connected! Transferring library...');
    conn.on('open', () => {
      conn.send(payload);
      setTimeout(() => {
        if (onComplete) onComplete(code);
        stopPeerSync();
      }, 600);
    });
  });

  peer.on('error', (err) => {
    if (onError) onError(err?.message || 'Peer connection error');
    stopPeerSync();
  });
}

export function startPeerReceiver(rawCode, { onStatus, onComplete, onError } = {}) {
  if (typeof window.Peer !== 'function') {
    if (onError) onError('PeerJS library unavailable offline.');
    return;
  }
  const cleanCode = String(rawCode || '').replace(/\D/g, '').slice(0, 6);
  if (cleanCode.length < 4) {
    if (onError) onError('Enter the 4-digit code shown on the sender device.');
    return;
  }

  stopPeerSync();
  const peer = new window.Peer();
  activePeer = peer;

  peer.on('open', () => {
    if (onStatus) onStatus(`Connecting to code ${cleanCode}...`);
    const conn = peer.connect(`${PEER_PREFIX}${cleanCode}`, { reliable: true });

    conn.on('data', async (payload) => {
      try {
        const res = await importUserLibrary(payload);
        if (onComplete) onComplete(res.restored);
      } catch (err) {
        if (onError) onError(err.message);
      } finally {
        stopPeerSync();
      }
    });

    conn.on('error', (err) => {
      if (onError) onError(err?.message || 'Transfer failed');
      stopPeerSync();
    });
  });

  peer.on('error', (err) => {
    if (onError) onError(err?.message || 'Could not reach sender code');
    stopPeerSync();
  });
}

/* ==========================================================================
   9. Safe Markdown Renderer (Marked.js) for Study Notes
   ========================================================================== */
export function renderSafeMarkdown(mdText = '') {
  const raw = String(mdText || '').trim();
  if (!raw) return '';
  if (window.marked && typeof window.marked.parse === 'function') {
    const html = window.marked.parse(raw, { breaks: true, gfm: true });
    // Strip script/iframe tags and inline event handlers
    return html
      .replace(/<\s*(script|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  }
  return raw.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
}

/* ==========================================================================
   10. Unicode Print-to-PDF Booklet (Crisp Devanagari, Hindi, Gujarati & 12 Scripts)
   ========================================================================== */
export function openUnicodePrintBooklet(title, verses = [], { script = 'devanagari', commentator = 'tej' } = {}) {
  const win = window.open('', '_blank');
  if (!win) {
    throw new Error('Popup blocked — allow popups for this site to generate a Unicode PDF booklet.');
  }

  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cards = verses
    .map((v) => {
      const slok = transliterateSanskrit(v.slok, script);
      const trans = getPrimaryTranslation(v, commentator);
      return `
        <article class="v">
          <div class="ref">BG ${v.chapter}.${v.verse}</div>
          <p class="sa">${esc(slok)}</p>
          ${v.transliteration ? `<p class="iast">${esc(v.transliteration)}</p>` : ''}
          <p class="tr">${esc(trans.text)}</p>
          <p class="au">— ${esc(trans.author)}</p>
        </article>
      `;
    })
    .join('');

  win.document.write(`<!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <title>${esc(title)}</title>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Noto+Sans+Devanagari:wght@400;600;700&family=Tiro+Devanagari+Sanskrit&display=swap" rel="stylesheet">
        <style>
          body { font-family: 'Inter', 'Noto Sans Devanagari', sans-serif; max-width: 780px; margin: 30px auto; padding: 0 24px; color: #111; line-height: 1.65; }
          h1 { font-size: 24px; border-bottom: 2px solid #b45309; padding-bottom: 8px; margin-bottom: 6px; }
          .sub { font-size: 12px; color: #555; margin-bottom: 24px; }
          .v { border-bottom: 1px solid #e2e8f0; padding: 14px 0; break-inside: avoid; }
          .ref { font-weight: 700; font-size: 12px; color: #b45309; margin-bottom: 6px; }
          .sa { font-family: 'Tiro Devanagari Sanskrit', 'Noto Sans Devanagari', serif; font-size: 17px; white-space: pre-line; margin: 0 0 6px; color: #1e3a8a; }
          .iast { font-style: italic; font-size: 12.5px; color: #64748b; white-space: pre-line; margin: 0 0 8px; }
          .tr { font-size: 14px; margin: 0 0 4px; }
          .au { font-size: 12px; color: #64748b; margin: 0; }
        </style>
      </head>
      <body>
        <h1>${esc(title)}</h1>
        <div class="sub">Shrimad Bhagavad Gita Open Scripture Archive · ${verses.length} Verses · Save as PDF via Print Dialog</div>
        ${cards}
        <script>window.onload = () => setTimeout(() => window.print(), 450);</script>
      </body>
    </html>`);
  win.document.close();
}

/* ==========================================================================
   11. Milestone Confetti, Giscus Discussions Q&A & Driver.js Guided Tour
   ========================================================================== */
export function celebrateMilestone() {
  if (typeof window.confetti === 'function') {
    window.confetti({
      particleCount: 70,
      spread: 68,
      origin: { y: 0.65 },
      colors: ['#f59e0b', '#fcd34d', '#38bdf8', '#22c55e']
    });
  }
}

export function mountGiscusWidget(containerEl, repoSlug, termId, theme = 'amoled') {
  if (!containerEl || !repoSlug || !repoSlug.includes('/')) return;
  containerEl.innerHTML = '';
  const script = document.createElement('script');
  script.src = 'https://giscus.app/client.js';
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.setAttribute('data-repo', repoSlug);
  script.setAttribute('data-mapping', 'specific');
  script.setAttribute('data-term', `BG-${termId}`);
  script.setAttribute('data-reactions-enabled', '1');
  script.setAttribute('data-emit-metadata', '0');
  script.setAttribute('data-input-position', 'top');
  script.setAttribute('data-theme', theme === 'amoled' ? 'noborder_dark' : 'light');
  script.setAttribute('data-lang', 'en');
  containerEl.appendChild(script);
}

export function runGuidedTour() {
  const driverFactory = window.driver?.js?.driver;
  if (typeof driverFactory !== 'function') return false;

  const steps = [
    {
      element: '#cmd-trigger',
      popover: {
        title: 'Instant Jump & Voice Search',
        description: 'Press Ctrl+K or tap here to jump straight to any verse (like 2.47), chapter, topic, or speak via the microphone.'
      }
    },
    {
      element: '#tanpura-quick-btn',
      popover: {
        title: 'Meditative Tanpura Drone',
        description: 'Start a synthesized Sa–Pa–Sa harmonic Tanpura drone (0 KB audio files) while reading or memorizing shlokas.'
      }
    },
    {
      element: '#settings-trigger',
      popover: {
        title: 'Unified Language, 12 Scripts & Vault',
        description: 'Switch the entire site + 20 commentaries into any language, change the Sanskrit script, lock browser storage, or sync Phone ↔ PC.'
      }
    },
    {
      element: '#app',
      popover: {
        title: 'Offline-First Open Study Studio',
        description: 'Tap any chapter or shloka for word-by-word Padaccheda, Sanskrit dictionary lookup, multi-color highlights, Parayana book mode, and Poster Studio.'
      }
    }
  ];

  const tour = driverFactory({
    showProgress: true,
    animate: true,
    steps
  });
  tour.drive();
  return true;
}

/* ==========================================================================
   12. 4-Tier Authentic Sanskrit Audio URL Cascade Helper
   ========================================================================== */
export function resolveAuthenticAudioUrl(verseObj, customAudioBaseUrl = '') {
  if (!verseObj) return '';
  if (verseObj.sheet?.audio_url) return verseObj.sheet.audio_url;

  const ch = Number(verseObj.chapter);
  const v = Number(verseObj.verse);
  if (customAudioBaseUrl) {
    return `${customAudioBaseUrl.replace(/\/+$/, '')}/${ch}-${v}.mp3`;
  }

  // Open public Sanskrit chanting archive (IITK Gita Supersite) with automatic Web Speech fallback on error
  return `https://www.gitasupersite.iitk.ac.in/sites/default/files/audio/CHAP${ch}/${ch}-${v}.MP3`;
}

/* ==========================================================================
   V4 LAUNCH POLISH: Key Verses per Chapter, Related Shlokas & Certificates
   ========================================================================== */
export const KEY_VERSES_BY_CHAPTER = {
  1:  ['1.1', '1.28', '1.47'],
  2:  ['2.11', '2.20', '2.22', '2.47', '2.48', '2.62'],
  3:  ['3.8', '3.19', '3.21', '3.35'],
  4:  ['4.7', '4.8', '4.34', '4.38'],
  5:  ['5.10', '5.18', '5.23'],
  6:  ['6.5', '6.6', '6.17', '6.26', '6.35'],
  7:  ['7.7', '7.14', '7.19'],
  8:  ['8.5', '8.6', '8.7'],
  9:  ['9.22', '9.26', '9.27'],
  10: ['10.8', '10.20', '10.41'],
  11: ['11.15', '11.32', '11.55'],
  12: ['12.8', '12.13', '12.15'],
  13: ['13.2', '13.28', '13.34'],
  14: ['14.5', '14.24', '14.26'],
  15: ['15.1', '15.7', '15.15'],
  16: ['16.1', '16.2', '16.21'],
  17: ['17.3', '17.15', '17.23'],
  18: ['18.46', '18.55', '18.65', '18.66', '18.78']
};

export function estimateChapterReadMinutes(versesCount = 30) {
  return Math.max(2, Math.round(Number(versesCount || 30) * 0.22));
}

const RELATED_CLUSTERS = [
  ['2.47', '2.48', '2.50', '3.19', '3.35', '18.46'],
  ['2.11', '2.14', '2.20', '2.22', '13.28', '15.7'],
  ['2.56', '2.62', '2.63', '5.23', '6.5', '6.6', '6.35'],
  ['4.7', '4.8', '4.34', '4.38', '10.20', '11.32'],
  ['9.22', '9.26', '12.13', '12.15', '15.15', '18.65', '18.66'],
  ['14.5', '14.24', '16.1', '17.3', '18.78']
];

export function getRelatedVerseRefs(chapter, verse) {
  const id = `${Number(chapter)}.${Number(verse)}`;
  const picks = [];

  for (const cluster of RELATED_CLUSTERS) {
    if (cluster.includes(id)) {
      for (const item of cluster) {
        if (item !== id && !picks.includes(item)) picks.push(item);
      }
    }
  }

  // Fallback: iconic verses from same chapter + core Gita pillars
  const sameCh = (KEY_VERSES_BY_CHAPTER[Number(chapter)] || []).filter((x) => x !== id);
  for (const x of [...sameCh, '2.47', '6.5', '12.13', '18.66']) {
    if (x !== id && !picks.includes(x)) picks.push(x);
  }

  return picks.slice(0, 4);
}

export function downloadCompletionCertificate(planTitle, subtitle = 'Shrimad Bhagavad Gita Open Scripture Archive') {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 1120;
  const ctx = canvas.getContext('2d');

  // Deep AMOLED Gold Manuscript Background
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#0b0b10');
  grad.addColorStop(1, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Double Gold Frame
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(56, 56, canvas.width - 112, canvas.height - 112);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(74, 74, canvas.width - 148, canvas.height - 148);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f59e0b';
  ctx.font = '600 72px "Tiro Devanagari Sanskrit", "Noto Sans Devanagari", serif';
  ctx.fillText('ॐ', canvas.width / 2, 190);

  ctx.font = '700 24px "Inter", sans-serif';
  ctx.fillStyle = '#a1a1b5';
  ctx.fillText('CERTIFICATE OF COMPLETION', canvas.width / 2, 265);

  ctx.font = '700 54px "Inter", "Noto Sans Devanagari", sans-serif';
  ctx.fillStyle = '#fcd34d';
  ctx.fillText(String(planTitle || 'Bhagavad Gita Study Track'), canvas.width / 2, 410);

  ctx.font = '400 28px "Inter", "Noto Sans Devanagari", sans-serif';
  ctx.fillStyle = '#f5f5f7';
  ctx.fillText('Awarded for dedicated study and reflection on the timeless wisdom of', canvas.width / 2, 520);
  ctx.font = '600 34px "Tiro Devanagari Sanskrit", "Noto Sans Devanagari", serif';
  ctx.fillStyle = '#f59e0b';
  ctx.fillText('श्रीमद्भगवद्गीता · Shrimad Bhagavad Gita', canvas.width / 2, 585);

  // Divider
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2 - 220, 665);
  ctx.lineTo(canvas.width / 2 + 220, 665);
  ctx.stroke();

  const dateStr = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  ctx.font = '500 24px "JetBrains Mono", monospace';
  ctx.fillStyle = '#a1a1b5';
  ctx.fillText(`COMPLETED ON ${dateStr.toUpperCase()}`, canvas.width / 2, 745);

  ctx.font = '600 22px "Inter", sans-serif';
  ctx.fillStyle = '#6e6e82';
  ctx.fillText(subtitle.toUpperCase(), canvas.width / 2, 970);

  const link = document.createElement('a');
  link.download = `gita-certificate-${new Date().toISOString().slice(0, 10)}.png`;
  link.href = canvas.toDataURL('image/png', 1.0);
  link.click();
}
