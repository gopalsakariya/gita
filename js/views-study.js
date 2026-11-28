/**
 * views-study.js (v3.0)
 * Renders Deep Study, Comparison, Personal Library & Analytics views:
 *  - Immersive Single-Shloka Study Studio (#/slok/:ch/:v)
 *    + Word-by-Word Padaccheda (jsDelivr), Multi-Color Highlights, Markdown Notes,
 *      Lock-Screen Prev/Next Audio, Optional Giscus Discussions Q&A, Goal Confetti
 *  - Parallel Side-by-Side Commentator Comparator with Same-Language Diff (#/compare/:ch/:v)
 *  - Zero-Login Open Personal Library with Highlights Tab, Unicode PDF, Obsidian ZIP, Anki CSV & QR Share (#/library)
 *  - Chart.js Scripture Telemetry & 365-Day Study Heatmap (#/analytics)
 */

import {
  CHAPTER_VERSE_COUNTS,
  COMMENTATOR_META,
  TOTAL_VERSES,
  addHighlight,
  deleteHighlight,
  getAllCachedVerses,
  getAllHighlights,
  getAllNotes,
  getBookmarks,
  getByokApiKey,
  getChapter,
  getChapterProgressMap,
  getChapters,
  getHighlightsForVerse,
  getLocalDateKey,
  getNote,
  getPrimaryTranslation,
  getReadingHistory,
  getSavedGiscusRepo,
  getSrsCard,
  getStudyHeatmapData,
  getTodayStudyStats,
  getVaultStats,
  getVerse,
  isBookmarked,
  recordVerseRead,
  saveNote,
  toggleBookmark
} from './data-engine.js';

import {
  audioEngine,
  escapeHtml,
  getAdjacentVerses,
  truncateText
} from './features-engine.js';

import {
  TARGET_LANGUAGES,
  analyzeChhanda,
  askSocraticScholar,
  computeWordDiffHtml,
  detectExplicitSpeaker,
  encodeSharedCollection,
  enrollVerseInSrs,
  exportAnkiFlashcardsCsv,
  exportObsidianMarkdownZip,
  getSpeakerBadgeClass,
  translateVerseOnDemand,
  transliterateSanskrit
} from './pro-engines.js';

import {
  getActiveLang,
  getPreferredCommentatorForLang,
  observeAutoTranslations,
  t,
  translateContent,
  translateSourceLangName,
  translateSpeakerName
} from './i18n.js';

import {
  celebrateMilestone,
  getRelatedVerseRefs,
  getVerseWordMeanings,
  mountGiscusWidget,
  openUnicodePrintBooklet,
  renderSafeMarkdown,
  triggerHaptic
} from './v3-native.js';

function resolveCommentator(ctx) {
  const pref = ctx.prefs.commentator;
  if (!pref || pref === 'auto') {
    return getPreferredCommentatorForLang(getActiveLang());
  }
  return pref;
}

/* ==========================================================================
   Helper: Render Interactive Clickable Sanskrit Words (Untranslated Sanskrit)
   ========================================================================== */
function renderInteractiveSanskritHtml(devanagariSlok = '', targetScript = 'devanagari') {
  return String(devanagariSlok || '')
    .split('\n')
    .map((line) =>
      line
        .split(/(\s+)/)
        .map((token) => {
          if (!token || /^\s+$/.test(token)) return token;
          const display = transliterateSanskrit(token, targetScript);
          if (/^[|।॥\d०-९.\-()]+$/.test(token)) {
            return escapeHtml(display);
          }
          return `<button type="button" class="slok-word-btn" data-word-dev="${escapeHtml(token)}" title="${escapeHtml(t('tapWordHint'))}">${escapeHtml(display)}</button>`;
        })
        .join('')
    )
    .join('\n');
}

/* ==========================================================================
   1. Immersive Single-Shloka Study Studio (#/slok/:ch/:v)
   ========================================================================== */
export async function renderShlokaView(container, chapterNum, verseNum, ctx) {
  const ch = Math.max(1, Math.min(18, Number(chapterNum) || 1));
  const maxV = CHAPTER_VERSE_COUNTS[ch - 1] || 1;
  const v = Math.max(1, Math.min(maxV, Number(verseNum) || 1));
  const activeLang = getActiveLang();
  const autoTrans = ctx.prefs.autoTranslate !== false;
  const primaryScholar = resolveCommentator(ctx);

  container.innerHTML = `
    <div class="container">
      <div class="boot-skeleton">
        <div class="skeleton-line lg"></div>
        <div class="skeleton-card" style="height:260px;margin-bottom:1rem;"></div>
        <div class="skeleton-card" style="height:200px;"></div>
      </div>
    </div>
  `;

  try {
    const [verseObj, chapterMeta, savedBookmark, savedNote, existingSrs, savedByok, verseHighlights, giscusRepo] =
      await Promise.all([
        getVerse(ch, v),
        getChapter(ch).catch(() => null),
        isBookmarked(ch, v),
        getNote(ch, v),
        getSrsCard(ch, v),
        getByokApiKey(),
        getHighlightsForVerse(ch, v),
        getSavedGiscusRepo()
      ]);

    const dailyGoal = Number(ctx.prefs.dailyGoal) || 3;
    const beforeStats = await getTodayStudyStats(dailyGoal).catch(() => ({ todayCount: 0, dailyGoal }));
    await recordVerseRead(ch, v);
    const afterStats = await getTodayStudyStats(dailyGoal).catch(() => ({ todayCount: 0, dailyGoal }));
    if (beforeStats.todayCount < dailyGoal && afterStats.todayCount >= dailyGoal) {
      celebrateMilestone();
      ctx.showToast(`Daily study goal reached (${afterStats.todayCount}/${dailyGoal})!`, 'success');
    }

    ctx.updateVaultBadge();

    const { prev, next } = getAdjacentVerses(ch, v);
    const totalInChapter = chapterMeta?.verses_count || maxV;
    const explicitSpeaker = detectExplicitSpeaker(verseObj.slok);
    const prosody = analyzeChhanda(verseObj.slok);
    const chDisplayName = activeLang === 'hi'
      ? (chapterMeta?.name || '')
      : (chapterMeta?.translation || chapterMeta?.name || '');

    // Wire Android lock-screen media controls to prev/next shloka
    audioEngine.setNavigationHandlers({
      onPrev: prev ? () => ctx.navigate(`#/slok/${prev.chapter}/${prev.verse}`) : null,
      onNext: next ? () => ctx.navigate(`#/slok/${next.chapter}/${next.verse}`) : null
    });

    let bookmarked = savedBookmark;
    let inSrs = Boolean(existingSrs);
    let activeLangFilter = 'all';
    let notePreviewMode = false;
    let currentHighlights = verseHighlights;
    let disconnectObserver = () => {};
    let disconnectPadaObserver = () => {};

    container.innerHTML = `
      <div class="container">
        <!-- Prev / Breadcrumb / Next Stepper -->
        <div class="stepper-bar">
          ${
            prev
              ? `<a href="#/slok/${prev.chapter}/${prev.verse}" class="btn btn-secondary btn-sm" id="nav-prev-verse">
                   <i data-lucide="arrow-left"></i>
                   <span>BG ${prev.chapter}.${prev.verse}</span>
                 </a>`
              : `<span class="btn btn-ghost btn-sm" style="opacity:0.4;pointer-events:none;">${escapeHtml(t('startOfGita'))}</span>`
          }

          <div class="breadcrumb" style="margin:0;">
            <a href="#/">${escapeHtml(t('homeBreadcrumb'))}</a>
            <span>/</span>
            <a href="#/chapter/${ch}">${escapeHtml(t('chapterLabel'))} ${ch}</a>
            <span>/</span>
            <strong>${escapeHtml(t('verseLabel'))} ${v}</strong>
          </div>

          ${
            next
              ? `<a href="#/slok/${next.chapter}/${next.verse}" class="btn btn-secondary btn-sm" id="nav-next-verse">
                   <span>BG ${next.chapter}.${next.verse}</span>
                   <i data-lucide="arrow-right"></i>
                 </a>`
              : `<span class="btn btn-ghost btn-sm" style="opacity:0.4;pointer-events:none;">${escapeHtml(t('endOfGita'))}</span>`
          }
        </div>

        <div class="study-layout">
          <!-- Main Reading & Commentary Column -->
          <div>
            <section class="shloka-hero" id="shloka-swipe-surface">
              <div class="btn-row" style="justify-content:center;">
                <span class="badge badge-accent">${escapeHtml(t('chapterLabel'))} ${ch} · ${escapeHtml(t('verseLabel'))} ${v}</span>
                ${chDisplayName ? `<span class="badge">${escapeHtml(chDisplayName)}</span>` : ''}
                ${
                  ctx.prefs.showMeta && explicitSpeaker
                    ? `<span class="badge ${getSpeakerBadgeClass(explicitSpeaker)}">${escapeHtml(translateSpeakerName(explicitSpeaker))}</span>`
                    : ''
                }
                ${
                  ctx.prefs.showMeta && prosody.meter
                    ? `<span class="badge" title="${prosody.syllables} syllables">${escapeHtml(prosody.meter)}</span>`
                    : ''
                }
              </div>

              ${
                ctx.prefs.showSanskrit
                  ? `<div class="sanskrit-text" id="interactive-sanskrit-box">${renderInteractiveSanskritHtml(verseObj.slok, ctx.prefs.script)}</div>
                     <p class="pref-help" style="margin-top:-0.35rem;margin-bottom:0.75rem;">${escapeHtml(t('tapWordHint'))}</p>`
                  : ''
              }
              ${
                ctx.prefs.showIast && verseObj.transliteration
                  ? `<p class="iast-text">${escapeHtml(verseObj.transliteration)}</p>`
                  : ''
              }
              ${
                ctx.prefs.showMeta && prosody.pattern
                  ? `<p class="pref-help" style="font-family:var(--font-mono);font-size:0.74rem;margin-bottom:0.65rem;">${escapeHtml(t('chhandaLabel'))}: ${escapeHtml(prosody.pattern)}</p>`
                  : ''
              }

              ${
                ctx.prefs.showSheet && Array.isArray(verseObj.sheet?.tags) && verseObj.sheet.tags.length
                  ? `<div class="chip-group" style="justify-content:center;margin-top:0.65rem;">
                       ${verseObj.sheet.tags.map((tag) => `<span class="badge badge-accent">#${escapeHtml(tag)}</span>`).join('')}
                     </div>`
                  : ''
              }

              <!-- 4-Tier Hybrid Audio Recitation & A-B Loop Dock -->
              <div class="audio-dock">
                <button type="button" class="btn btn-primary btn-sm" id="audio-play-both">
                  <i data-lucide="play"></i>
                  <span>${escapeHtml(t('btnReciteBoth'))}</span>
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="audio-play-slok">
                  <i data-lucide="volume-2"></i>
                  <span>${escapeHtml(verseObj.sheet?.audio_url ? t('btnSheetAudio') : t('btnSanskritAudio'))}</span>
                </button>
                <button type="button" class="btn btn-ghost btn-sm ${audioEngine.loop ? 'active' : ''}" id="audio-loop-btn">
                  <i data-lucide="repeat"></i>
                  <span>${escapeHtml(t('btnLoop'))}</span>
                </button>
                <button type="button" class="btn btn-ghost btn-sm" id="audio-stop-btn" disabled>
                  <i data-lucide="square"></i>
                  <span>${escapeHtml(t('btnStop'))}</span>
                </button>
                <select id="audio-rate-select" class="select-input" style="width:auto;min-height:36px;padding:0.32rem 0.6rem;font-size:0.8rem;" aria-label="Playback Speed">
                  <option value="0.75">0.75x</option>
                  <option value="0.95" selected>1.0x</option>
                  <option value="1.15">1.15x</option>
                  <option value="1.4">1.4x</option>
                </select>
              </div>

              <!-- Quick Study Action Bar -->
              <div class="btn-row" style="justify-content:center;margin-top:0.95rem;">
                <button type="button" class="btn btn-ghost btn-sm ${bookmarked ? 'active' : ''}" id="study-bookmark-btn">
                  <i data-lucide="bookmark"></i>
                  <span>${escapeHtml(bookmarked ? t('btnBookmarked') : t('btnBookmark'))}</span>
                </button>
                <button type="button" class="btn btn-ghost btn-sm ${inSrs ? 'active' : ''}" id="study-srs-btn">
                  <i data-lucide="layers"></i>
                  <span>${escapeHtml(inSrs ? t('btnInFlashcards') : t('btnAddFlashcard'))}</span>
                </button>
                <button type="button" class="btn btn-ghost btn-sm" id="study-zen-btn">
                  <i data-lucide="maximize-2"></i>
                  <span>${escapeHtml(t('btnZenMode'))}</span>
                </button>
                <a href="#/explore?tab=memorizer&v=${ch}.${v}" class="btn btn-ghost btn-sm">
                  <i data-lucide="brain"></i>
                  <span>${escapeHtml(t('btnMemorize'))}</span>
                </a>
                <button type="button" class="btn btn-ghost btn-sm" id="study-poster-btn">
                  <i data-lucide="image"></i>
                  <span>${escapeHtml(t('btnPoster'))}</span>
                </button>
                <button type="button" class="btn btn-ghost btn-sm" id="study-copy-btn">
                  <i data-lucide="copy"></i>
                  <span>${escapeHtml(t('btnCopy'))}</span>
                </button>
                <button type="button" class="btn btn-ghost btn-sm" id="study-share-btn">
                  <i data-lucide="share-2"></i>
                  <span>${escapeHtml(t('btnShare'))}</span>
                </button>
                <a href="#/compare/${ch}/${v}" class="btn btn-ghost btn-sm">
                  <i data-lucide="columns-2"></i>
                  <span>${escapeHtml(t('btnCompare'))}</span>
                </a>
                <button type="button" class="btn btn-ghost btn-sm desktop-only" id="study-print-btn">
                  <i data-lucide="printer"></i>
                  <span>${escapeHtml(t('btnPrint'))}</span>
                </button>
              </div>
            </section>

            <!-- Word-by-Word Padaccheda Panel (Loaded On-Demand from jsDelivr gita/gita) -->
            <section class="commentary-card" id="padaccheda-card" hidden>
              <div class="pref-row-between">
                <div>
                  <strong style="font-size:0.95rem;">Word-by-Word Breakdown (Padaccheda)</strong>
                  <p class="pref-help">Word-by-word Sanskrit meaning breakdown</p>
                </div>
                <span class="badge">Word Meanings</span>
              </div>
              <div class="padaccheda-grid" id="padaccheda-grid"></div>
            </section>

            <!-- Optional Google Sheet Curated Insights -->
            ${
              ctx.prefs.showSheet && verseObj.sheet && (verseObj.sheet.notes || verseObj.sheet.custom_hi || verseObj.sheet.custom_en)
                ? `
                  <section class="commentary-card" style="border-color:var(--accent-border);">
                    <div class="commentary-card-head">
                      <div>
                        <div class="commentary-author">${escapeHtml(t('sheetInsightsTitle'))}</div>
                        <span class="pref-help">${escapeHtml(t('sheetInsightsSub'))}</span>
                      </div>
                      <span class="badge badge-accent">Sheet</span>
                    </div>
                    ${verseObj.sheet.custom_hi ? `<div class="commentary-block"><div class="commentary-block-label">${escapeHtml(t('langNameHi'))}</div><p class="commentary-body" ${autoTrans && activeLang !== 'hi' ? `data-auto-translate="1" data-src-lang="hi" data-cache-key="sheet-hi-${ch}.${v}" data-orig-text="${escapeHtml(verseObj.sheet.custom_hi)}"` : ''}>${escapeHtml(verseObj.sheet.custom_hi)}</p><div class="btn-row" data-trans-status style="margin-top:0.35rem;"></div></div>` : ''}
                    ${verseObj.sheet.custom_en ? `<div class="commentary-block"><div class="commentary-block-label">${escapeHtml(t('langNameEn'))}</div><p class="commentary-body" ${autoTrans && activeLang !== 'en' ? `data-auto-translate="1" data-src-lang="en" data-cache-key="sheet-en-${ch}.${v}" data-orig-text="${escapeHtml(verseObj.sheet.custom_en)}"` : ''}>${escapeHtml(verseObj.sheet.custom_en)}</p><div class="btn-row" data-trans-status style="margin-top:0.35rem;"></div></div>` : ''}
                    ${verseObj.sheet.notes ? `<div class="commentary-block"><div class="commentary-block-label">${escapeHtml(t('tabNotes'))}</div><p class="commentary-body" ${autoTrans ? `data-auto-translate="1" data-src-lang="auto" data-cache-key="sheet-note-${ch}.${v}" data-orig-text="${escapeHtml(verseObj.sheet.notes)}"` : ''}>${escapeHtml(verseObj.sheet.notes)}</p><div class="btn-row" data-trans-status style="margin-top:0.35rem;"></div></div>` : ''}
                  </section>
                `
                : ''
            }

            <!-- Commentaries Filter & Multi-Color Highlight Bar -->
            <div class="toolbar-bar">
              <div>
                <strong>${escapeHtml(t('commentariesHeading'))} (${verseObj.commentaries.length})</strong>
                <p class="pref-help">${escapeHtml(t('commentariesSub'))}</p>
              </div>
              <div class="btn-row">
                <div class="hl-toolbar" title="Select any text in a commentary, then click a color to save highlight">
                  <span class="pref-help" style="font-size:0.72rem;">Highlight:</span>
                  <button type="button" class="hl-dot gold" data-save-hl="gold" aria-label="Save Gold Highlight"></button>
                  <button type="button" class="hl-dot blue" data-save-hl="blue" aria-label="Save Blue Highlight"></button>
                  <button type="button" class="hl-dot green" data-save-hl="green" aria-label="Save Green Highlight"></button>
                </div>
                <div class="chip-group" id="commentary-lang-tabs">
                  <button type="button" class="chip active" data-clang="all">${escapeHtml(t('tabAll'))} (${verseObj.commentaries.length})</button>
                  <button type="button" class="chip" data-clang="hi">${escapeHtml(t('tabHindi'))}</button>
                  <button type="button" class="chip" data-clang="en">${escapeHtml(t('tabEnglish'))}</button>
                  <button type="button" class="chip" data-clang="sa">${escapeHtml(t('tabSanskrit'))}</button>
                </div>
              </div>
            </div>

            <div id="commentary-stack"></div>

            <!-- Related Shlokas (Continue Exploring) -->
            <section class="commentary-card" id="related-shlokas-section" style="margin-top:1.15rem;">
              <div class="pref-row-between">
                <div>
                  <strong style="font-size:0.95rem;">Continue Exploring · Related Shlokas</strong>
                  <p class="pref-help">Thematically connected verses across the Bhagavad Gita.</p>
                </div>
              </div>
              <div class="related-grid">
                ${getRelatedVerseRefs(ch, v)
                  .map((ref) => {
                    const [rc, rv] = ref.split('.');
                    return `
                      <a href="#/slok/${rc}/${rv}" class="related-card">
                        <span class="verse-ref" style="width:max-content;">BG ${ref}</span>
                        <span class="pref-help">${escapeHtml(t('chapterLabel'))} ${rc} · ${escapeHtml(t('verseLabel'))} ${rv}</span>
                      </a>
                    `;
                  })
                  .join('')}
              </div>
            </section>

            <!-- Optional GitHub Discussions Community Q&A (Giscus) -->
            <section class="commentary-card" style="margin-top:1.15rem;">
              <div class="pref-row-between" style="flex-wrap:wrap;gap:0.6rem;">
                <div>
                  <strong style="font-size:0.95rem;">Community Q&amp;A &amp; Reflections</strong>
                  <p class="pref-help">
                    ${
                      giscusRepo
                        ? `Powered by GitHub Discussions on <code>${escapeHtml(giscusRepo)}</code>`
                        : 'Enable Community Q&amp;A in Advanced Settings to join verse discussions.'
                    }
                  </p>
                </div>
                ${
                  giscusRepo
                    ? `<button type="button" class="btn btn-secondary btn-sm" id="load-giscus-btn">Load Discussions</button>`
                    : `<button type="button" class="btn btn-ghost btn-sm" id="config-giscus-btn">Configure in Settings</button>`
                }
              </div>
              <div id="giscus-mount" style="margin-top:0.85rem;"></div>
            </section>
          </div>

          <!-- Sticky Study Sidebar -->
          <aside class="study-sidebar">
            <!-- Saved Verse Highlights Box -->
            <div class="panel-card" style="padding:1.15rem;" id="verse-highlights-box" ${currentHighlights.length ? '' : 'hidden'}>
              <div class="pref-row-between" style="margin-bottom:0.55rem;">
                <strong style="font-size:0.92rem;">Saved Highlights (${currentHighlights.length})</strong>
                <a href="#/library" class="pref-help" style="color:var(--accent);">All →</a>
              </div>
              <div id="verse-highlights-list" style="display:flex;flex-direction:column;gap:0.5rem;"></div>
            </div>

            <!-- Extra On-Demand 100+ Language Translator -->
            <div class="pro-widget-box">
              <div class="pref-row-between">
                <strong style="font-size:0.92rem;">${escapeHtml(t('translatorWidgetTitle'))}</strong>
                <span class="badge">100+ Languages</span>
              </div>
              <p class="pref-help">${escapeHtml(t('translatorWidgetSub'))}</p>
              <div class="btn-row">
                <select id="translate-lang-select" class="select-input" style="flex:1;min-width:130px;">
                  ${TARGET_LANGUAGES.map((l) => `<option value="${l.code}">${escapeHtml(l.label)}</option>`).join('')}
                </select>
                <button type="button" class="btn btn-secondary btn-sm" id="translate-run-btn">
                  <i data-lucide="languages"></i>
                  <span>${escapeHtml(t('btnTranslate'))}</span>
                </button>
              </div>
              <div id="translate-output" class="ai-answer-box" hidden></div>
            </div>

            <!-- Optional BYOK Socratic Scholar -->
            <div class="pro-widget-box">
              <div class="pref-row-between">
                <strong style="font-size:0.92rem;">${escapeHtml(t('scholarWidgetTitle'))}</strong>
                <span class="mono-badge">${savedByok ? 'ACTIVE' : 'OPTIONAL'}</span>
              </div>
              <p class="pref-help">${escapeHtml(t('scholarWidgetSub'))}</p>
              <div class="btn-row">
                <input
                  type="text"
                  id="socratic-question-input"
                  class="text-input"
                  placeholder="${escapeHtml(t('scholarPlaceholder'))}"
                >
                <button type="button" class="btn btn-primary btn-sm full" id="socratic-ask-btn">
                  <i data-lucide="sparkles"></i>
                  <span>${escapeHtml(savedByok ? t('scholarAskBtn') : t('scholarConfigBtn'))}</span>
                </button>
              </div>
              <div id="socratic-answer-box" class="ai-answer-box" hidden></div>
            </div>

            <!-- Personal Study Notes with Markdown Preview -->
            <div class="panel-card" style="padding:1.2rem;">
              <div class="pref-row-between" style="margin-bottom:0.6rem;">
                <strong style="font-size:0.95rem;">${escapeHtml(t('notesWidgetTitle'))}</strong>
                <button type="button" class="wiki-link-btn" id="toggle-note-preview">Markdown Preview</button>
              </div>
              <textarea
                id="study-note-input"
                class="textarea-input"
                placeholder="${escapeHtml(t('notePlaceholder'))} (Supports **bold**, lists, > quotes)"
              >${escapeHtml(savedNote?.content || '')}</textarea>
              <div id="study-note-preview" class="md-preview" hidden></div>
              <div class="pref-row-between" style="margin-top:0.65rem;">
                <div class="btn-row">
                  <button type="button" class="btn btn-primary btn-sm" id="save-note-btn">
                    <i data-lucide="save"></i>
                    <span>${escapeHtml(t('btnSaveNote'))}</span>
                  </button>
                  <button type="button" class="btn btn-ghost btn-sm" id="clear-note-btn">${escapeHtml(t('btnClear'))}</button>
                </div>
                <span class="pref-help" id="note-status">${escapeHtml(savedNote ? t('noteSaved') : t('noteEmpty'))}</span>
              </div>
            </div>

            <!-- Chapter Verse Jump Matrix -->
            <div class="panel-card" style="padding:1.2rem;">
              <div class="pref-row-between" style="margin-bottom:0.75rem;">
                <strong style="font-size:0.95rem;">${escapeHtml(t('chapterLabel'))} ${ch} · ${escapeHtml(t('quickJumpTitle'))}</strong>
                <span class="mono-badge">${totalInChapter} ${escapeHtml(t('versesLabel'))}</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(38px,1fr));gap:0.35rem;max-height:220px;overflow-y:auto;">
                ${Array.from({ length: totalInChapter }, (_, idx) => {
                  const num = idx + 1;
                  const active = num === v;
                  return `<a href="#/slok/${ch}/${num}" class="chip ${active ? 'active' : ''}" style="justify-content:center;padding:0.28rem 0;border-radius:6px;">${num}</a>`;
                }).join('')}
              </div>
            </div>

            <!-- Source Telemetry -->
            <div class="panel-card" style="padding:1.1rem;">
              <div class="pref-label" style="margin-bottom:0.45rem;">${escapeHtml(t('provenanceTitle'))}</div>
              <p class="pref-help">
                ID: <code>BG ${ch}.${v}</code><br>
                ${escapeHtml(t('acharyasLabel'))}: <strong>${verseObj.commentaries.length}</strong><br>
                Meter: <strong>${escapeHtml(prosody.meter || 'Classical')}</strong>
              </p>
            </div>
          </aside>
        </div>
      </div>
    `;

    const stackEl = container.querySelector('#commentary-stack');

    // Async load Word-by-Word Padaccheda panel (batched into 1 translation request)
    getVerseWordMeanings(ch, v).then(async (pairs) => {
      const card = container.querySelector('#padaccheda-card');
      const grid = container.querySelector('#padaccheda-grid');
      if (!card || !grid || !pairs.length) return;
      card.hidden = false;

      const renderChips = (glossList) => {
        grid.innerHTML = pairs
          .map(
            (p, idx) => `
              <span class="pada-chip">
                <span class="pada-term">${escapeHtml(p.term)}</span>
                <span class="pada-gloss">${escapeHtml(glossList[idx] || p.gloss)}</span>
              </span>
            `
          )
          .join('');
      };

      const rawGlosses = pairs.map((p) => p.gloss);
      renderChips(rawGlosses);

      if (autoTrans && activeLang !== 'en') {
        const res = await translateContent(
          rawGlosses.join('\n'),
          'en',
          activeLang,
          `pada-batch-${ch}.${v}`
        ).catch(() => null);
        if (res?.text && grid.isConnected) {
          const translated = res.text.split('\n').map((s) => s.trim());
          if (translated.length >= Math.floor(pairs.length * 0.7)) {
            renderChips(translated);
          }
        }
      }
    });

    function renderVerseHighlightsList() {
      const box = container.querySelector('#verse-highlights-box');
      const list = container.querySelector('#verse-highlights-list');
      if (!box || !list) return;
      box.hidden = currentHighlights.length === 0;
      box.querySelector('strong').textContent = `Saved Highlights (${currentHighlights.length})`;
      list.innerHTML = currentHighlights
        .map(
          (hl) => `
            <div style="display:flex;justify-content:space-between;gap:0.5rem;align-items:flex-start;font-size:0.84rem;">
              <div>
                <mark class="hl-${escapeHtml(hl.color)}">${escapeHtml(hl.text)}</mark>
                ${hl.scholar ? `<div class="pref-help" style="font-size:0.72rem;margin-top:2px;">— ${escapeHtml(hl.scholar)}</div>` : ''}
              </div>
              <button type="button" class="icon-btn sm" data-del-hl="${hl.id}" title="Delete Highlight">
                <i data-lucide="x"></i>
              </button>
            </div>
          `
        )
        .join('');
      ctx.refreshIcons();
    }

    renderVerseHighlightsList();

    container.querySelector('#verse-highlights-list')?.addEventListener('click', async (e) => {
      const delBtn = e.target.closest('[data-del-hl]');
      if (!delBtn) return;
      await deleteHighlight(Number(delBtn.dataset.delHl));
      currentHighlights = await getHighlightsForVerse(ch, v);
      renderVerseHighlightsList();
      ctx.showToast('Highlight removed', 'info');
    });

    // Save Multi-Color Highlight from selected text in commentaries
    container.querySelectorAll('[data-save-hl]').forEach((dotBtn) => {
      dotBtn.addEventListener('click', async () => {
        const color = dotBtn.dataset.saveHl;
        const selection = window.getSelection()?.toString().trim() || '';
        let targetText = selection;
        let scholar = '';

        if (selection) {
          const anchorEl = window.getSelection()?.anchorNode?.parentElement;
          scholar = anchorEl?.closest('.commentary-card')?.querySelector('.commentary-author span')?.textContent || '';
        } else {
          // If nothing selected, highlight the primary translation snippet
          targetText = stackEl.querySelector('.commentary-body')?.textContent?.trim() || '';
          scholar = stackEl.querySelector('.commentary-author span')?.textContent || '';
        }

        if (!targetText) {
          ctx.showToast('Select text inside any commentary first', 'info');
          return;
        }

        await addHighlight(ch, v, scholar, targetText, color);
        triggerHaptic(14);
        currentHighlights = await getHighlightsForVerse(ch, v);
        renderVerseHighlightsList();
        window.getSelection()?.removeAllRanges();
        ctx.showToast(`Saved ${color} highlight to Library`, 'success');
      });
    });

    function renderCommentaries() {
      disconnectObserver();

      const sorted = [...verseObj.commentaries].sort((a, b) => {
        if (a.key === primaryScholar) return -1;
        if (b.key === primaryScholar) return 1;
        const aNative = a.blocks.some((bl) => bl.lang === activeLang) ? 0 : 1;
        const bNative = b.blocks.some((bl) => bl.lang === activeLang) ? 0 : 1;
        if (aNative !== bNative) return aNative - bNative;
        return a.order - b.order;
      });

      const filtered = sorted
        .map((c) => ({
          ...c,
          blocks:
            activeLangFilter === 'all'
              ? c.blocks
              : c.blocks.filter((b) => b.lang === activeLangFilter)
        }))
        .filter((c) => c.blocks.length > 0);

      if (filtered.length === 0) {
        stackEl.innerHTML = `
          <div class="empty-state">
            <h3>${escapeHtml(t('noMatchesTitle'))}</h3>
            <p>${escapeHtml(t('noMatchesSub'))}</p>
          </div>
        `;
        return;
      }

      stackEl.innerHTML = filtered
        .map(
          (c) => `
            <article class="commentary-card">
              <div class="commentary-card-head">
                <div>
                  <div class="commentary-author">
                    <span>${escapeHtml(c.author)}</span>
                    ${c.key === primaryScholar ? `<span class="badge badge-accent">${escapeHtml(t('primaryBadge'))}</span>` : ''}
                    <button type="button" class="wiki-link-btn" data-acharya-bio="${escapeHtml(c.key)}">
                      <i data-lucide="info" style="width:13px;height:13px;"></i>
                      <span>${escapeHtml(t('btnBio'))}</span>
                    </button>
                  </div>
                  <span class="pref-help">${escapeHtml(c.tradition)}</span>
                </div>
                <div class="btn-row" style="gap:0.35rem;">
                  ${c.langs.map((l) => `<span class="badge">${escapeHtml(l)}</span>`).join('')}
                </div>
              </div>
              ${c.blocks
                .map((b) => {
                  const needsTrans = autoTrans && b.lang !== activeLang;
                  const blockLabel = `${b.type === 'translation' ? t('translationBlockLabel') : t('commentaryBlockLabel')} · ${translateSourceLangName(b.lang)}`;
                  return `
                    <div class="commentary-block">
                      <div class="pref-row-between" style="flex-wrap:wrap;gap:0.4rem;margin-bottom:0.35rem;">
                        <div class="commentary-block-label" style="margin:0;">${escapeHtml(blockLabel)}</div>
                      </div>
                      <div class="btn-row" data-trans-status style="margin-bottom:0.4rem;gap:0.45rem;"></div>
                      <p
                        class="commentary-body"
                        ${needsTrans ? `data-auto-translate="1" data-src-lang="${escapeHtml(b.lang)}" data-cache-key="slok-${ch}.${v}-${c.key}-${b.field}" data-orig-text="${escapeHtml(b.text)}"` : ''}
                      >${escapeHtml(b.text)}</p>
                    </div>
                  `;
                })
                .join('')}
            </article>
          `
        )
        .join('');

      disconnectObserver = observeAutoTranslations(container, activeLang, autoTrans);
      ctx.refreshIcons();
    }

    renderCommentaries();

    async function getLocalizedPrimaryText() {
      const firstBody = stackEl.querySelector('.commentary-body');
      if (firstBody && firstBody.textContent.trim()) {
        return firstBody.textContent.trim();
      }
      const trans = getPrimaryTranslation(verseObj, primaryScholar);
      if (autoTrans && trans.lang !== activeLang) {
        try {
          const res = await translateContent(trans.text, trans.lang, activeLang, `vcard-${verseObj.id}-${trans.key}`);
          return res.text;
        } catch {
          return trans.text;
        }
      }
      return trans.text;
    }

    // Giscus Lazy Loader
    container.querySelector('#load-giscus-btn')?.addEventListener('click', (e) => {
      e.currentTarget.disabled = true;
      e.currentTarget.textContent = 'Loaded';
      mountGiscusWidget(container.querySelector('#giscus-mount'), giscusRepo, `${ch}-${v}`, ctx.prefs.theme);
    });
    container.querySelector('#config-giscus-btn')?.addEventListener('click', () => ctx.openSettings());

    container.querySelector('#interactive-sanskrit-box')?.addEventListener('click', (e) => {
      const wordBtn = e.target.closest('[data-word-dev]');
      if (wordBtn) {
        triggerHaptic(8);
        ctx.openWordLookup(wordBtn.dataset.wordDev);
      }
    });

    stackEl.addEventListener('click', (e) => {
      const bioBtn = e.target.closest('[data-acharya-bio]');
      if (bioBtn) ctx.openAcharyaBio(bioBtn.dataset.acharyaBio);
    });

    // Mobile Swipe Left / Right Navigation with Haptic Tap
    const swipeSurface = container.querySelector('#shloka-swipe-surface');
    let touchStartX = 0;
    let touchStartY = 0;
    swipeSurface?.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      },
      { passive: true }
    );
    swipeSurface?.addEventListener(
      'touchend',
      (e) => {
        if (!e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 78 && Math.abs(dy) < 55) {
          if (dx < 0 && next) {
            triggerHaptic(12);
            ctx.navigate(`#/slok/${next.chapter}/${next.verse}`);
          } else if (dx > 0 && prev) {
            triggerHaptic(12);
            ctx.navigate(`#/slok/${prev.chapter}/${prev.verse}`);
          }
        }
      },
      { passive: true }
    );

    container.querySelector('#commentary-lang-tabs')?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-clang]');
      if (!chip) return;
      activeLangFilter = chip.dataset.clang;
      container
        .querySelectorAll('#commentary-lang-tabs .chip')
        .forEach((c) => c.classList.toggle('active', c === chip));
      renderCommentaries();
    });

    const stopBtn = container.querySelector('#audio-stop-btn');
    const loopBtn = container.querySelector('#audio-loop-btn');
    const unsubAudio = audioEngine.subscribe((state) => {
      if (stopBtn) stopBtn.disabled = !state.playing;
      if (loopBtn && typeof state.loop === 'boolean') {
        loopBtn.classList.toggle('active', state.loop);
      }
    });

    container.querySelector('#audio-play-both')?.addEventListener('click', async () => {
      triggerHaptic(10);
      const meaning = await getLocalizedPrimaryText();
      audioEngine.playVerse(verseObj, {
        mode: 'both',
        preferredCommentator: primaryScholar,
        overrideTranslationText: meaning,
        overrideLang: activeLang
      });
    });

    container.querySelector('#audio-play-slok')?.addEventListener('click', () => {
      triggerHaptic(10);
      audioEngine.playVerse(verseObj, {
        mode: verseObj.sheet?.audio_url ? 'sheet' : 'sanskrit',
        preferredCommentator: primaryScholar
      });
    });

    loopBtn?.addEventListener('click', () => {
      audioEngine.setLoop(!audioEngine.loop);
      triggerHaptic(10);
      ctx.showToast(audioEngine.loop ? `${t('btnLoop')}: ON` : `${t('btnLoop')}: OFF`, 'info');
    });

    stopBtn?.addEventListener('click', () => audioEngine.stop());

    container.querySelector('#audio-rate-select')?.addEventListener('change', (e) => {
      audioEngine.setRate(Number(e.target.value));
    });

    container.querySelector('#study-bookmark-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      bookmarked = await toggleBookmark(ch, v, chapterMeta?.name || '');
      triggerHaptic(14);
      btn?.classList.toggle('active', bookmarked);
      const lbl = btn?.querySelector('span');
      if (lbl) lbl.textContent = bookmarked ? t('btnBookmarked') : t('btnBookmark');
      ctx.showToast(bookmarked ? `${t('btnBookmarked')}: BG ${ch}.${v}` : `Removed BG ${ch}.${v}`, 'success');
    });

    container.querySelector('#study-srs-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      await enrollVerseInSrs(ch, v);
      triggerHaptic(14);
      inSrs = true;
      btn?.classList.add('active');
      const lbl = btn?.querySelector('span');
      if (lbl) lbl.textContent = t('btnInFlashcards');
      ctx.showToast(`BG ${ch}.${v} → ${t('tabFlashcards')}`, 'success');
    });

    container.querySelector('#study-zen-btn')?.addEventListener('click', async () => {
      const meaning = await getLocalizedPrimaryText();
      ctx.openZenRoom(verseObj, chDisplayName, meaning);
    });

    container.querySelector('#study-copy-btn')?.addEventListener('click', async () => {
      const trans = getPrimaryTranslation(verseObj, primaryScholar);
      const meaning = await getLocalizedPrimaryText();
      const rendered = transliterateSanskrit(verseObj.slok, ctx.prefs.script);
      const citation = `${t('brandTitle')} ${ch}.${v}\n\n${rendered}\n\n${meaning}\n— ${trans.author}`;
      await navigator.clipboard.writeText(citation);
      triggerHaptic(10);
      ctx.showToast(`Copied BG ${ch}.${v}`, 'success');
    });

    container.querySelector('#study-share-btn')?.addEventListener('click', async () => {
      const shareUrl = window.location.href;
      if (navigator.share) {
        try {
          await navigator.share({ title: `BG ${ch}.${v}`, text: verseObj.slok, url: shareUrl });
          return;
        } catch {
          // Fallback to clipboard
        }
      }
      await navigator.clipboard.writeText(shareUrl);
      ctx.showToast('URL copied', 'success');
    });

    container.querySelector('#study-poster-btn')?.addEventListener('click', async () => {
      const meaning = await getLocalizedPrimaryText();
      ctx.openPosterStudio(verseObj, chDisplayName, meaning);
    });

    container.querySelector('#study-print-btn')?.addEventListener('click', () => window.print());

    const transBtn = container.querySelector('#translate-run-btn');
    const transOut = container.querySelector('#translate-output');
    transBtn?.addEventListener('click', async () => {
      const langCode = container.querySelector('#translate-lang-select').value;
      transBtn.disabled = true;
      transOut.hidden = false;
      transOut.textContent = t('translatingText');
      try {
        const res = await translateVerseOnDemand(verseObj, langCode, primaryScholar);
        transOut.textContent = res.text;
      } catch (err) {
        transOut.textContent = err.message;
      } finally {
        transBtn.disabled = false;
      }
    });

    const askBtn = container.querySelector('#socratic-ask-btn');
    const askInput = container.querySelector('#socratic-question-input');
    const askBox = container.querySelector('#socratic-answer-box');

    async function runSocraticAsk() {
      const apiKey = await getByokApiKey();
      if (!apiKey) {
        ctx.openSettings();
        return;
      }
      const q = askInput.value.trim();
      if (!q) {
        askInput.focus();
        return;
      }
      askBtn.disabled = true;
      askBox.hidden = false;
      askBox.classList.remove('expanded');
      askBox.innerHTML = '<p class="pref-help">Analyzing BG ' + ch + '.' + v + ' commentaries...</p>';
      askBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      try {
        const ans = await askSocraticScholar(verseObj, q, apiKey);
        askBox.innerHTML = `
          <div class="pref-row-between" style="margin-bottom:0.55rem;padding-bottom:0.45rem;border-bottom:1px solid var(--border-subtle);">
            <span class="badge badge-accent">BG ${ch}.${v} Scholar</span>
            <div class="btn-row" style="gap:0.35rem;">
              <button type="button" class="wiki-link-btn" id="ai-expand-btn">Expand</button>
              <button type="button" class="wiki-link-btn" id="ai-copy-btn">Copy</button>
            </div>
          </div>
          <div class="ai-md-body">${renderSafeMarkdown(ans)}</div>
        `;
        askBox.querySelector('#ai-expand-btn')?.addEventListener('click', (ev) => {
          const isExp = askBox.classList.toggle('expanded');
          ev.currentTarget.textContent = isExp ? 'Compact' : 'Expand';
        });
        askBox.querySelector('#ai-copy-btn')?.addEventListener('click', async () => {
          await navigator.clipboard.writeText(ans);
          ctx.showToast('Copied scholar answer', 'success');
        });
        askBox.scrollTop = 0;
      } catch (err) {
        askBox.textContent = err.message;
      } finally {
        askBtn.disabled = false;
      }
    }

    askBtn?.addEventListener('click', runSocraticAsk);
    askInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runSocraticAsk();
      }
    });

    // Notes with Markdown Preview Toggle
    const noteInput = container.querySelector('#study-note-input');
    const notePreview = container.querySelector('#study-note-preview');
    const noteStatus = container.querySelector('#note-status');
    const previewToggleBtn = container.querySelector('#toggle-note-preview');

    previewToggleBtn?.addEventListener('click', () => {
      notePreviewMode = !notePreviewMode;
      if (notePreviewMode) {
        notePreview.innerHTML = renderSafeMarkdown(noteInput.value) || `<span class="pref-help">${escapeHtml(t('noteEmpty'))}</span>`;
        notePreview.hidden = false;
        noteInput.hidden = true;
        previewToggleBtn.textContent = 'Edit Markdown';
      } else {
        notePreview.hidden = true;
        noteInput.hidden = false;
        previewToggleBtn.textContent = 'Markdown Preview';
      }
    });

    container.querySelector('#save-note-btn')?.addEventListener('click', async () => {
      const saved = await saveNote(ch, v, noteInput.value);
      triggerHaptic(10);
      noteStatus.textContent = saved ? t('noteSaved') : t('noteEmpty');
      if (notePreviewMode) {
        notePreview.innerHTML = renderSafeMarkdown(noteInput.value) || `<span class="pref-help">${escapeHtml(t('noteEmpty'))}</span>`;
      }
      ctx.showToast(saved ? t('noteSaved') : t('noteEmpty'), 'success');
    });

    container.querySelector('#clear-note-btn')?.addEventListener('click', async () => {
      noteInput.value = '';
      await saveNote(ch, v, '');
      noteStatus.textContent = t('noteEmpty');
      if (notePreviewMode) notePreview.innerHTML = `<span class="pref-help">${escapeHtml(t('noteEmpty'))}</span>`;
    });

    ctx.setActiveStudyVerse(verseObj, chDisplayName);
    ctx.refreshIcons();

    return () => {
      disconnectObserver();
      disconnectPadaObserver();
      audioEngine.setNavigationHandlers({});
      audioEngine.stop();
      unsubAudio();
      ctx.setActiveStudyVerse(null, '');
    };
  } catch (err) {
    container.innerHTML = `
      <div class="container">
        <div class="empty-state">
          <h3>Could not load BG ${ch}.${v}</h3>
          <p>${escapeHtml(err.message)}</p>
          <a href="#/chapter/${ch}" class="btn btn-primary" style="margin-top:1rem;">${escapeHtml(t('chapterLabel'))} ${ch}</a>
        </div>
      </div>
    `;
  }
}

/* ==========================================================================
   2. Side-by-Side Commentator Comparator with Same-Language Diff (#/compare/:ch/:v)
   ========================================================================== */
export async function renderCompareView(container, chapterNum, verseNum, ctx) {
  const ch = Math.max(1, Math.min(18, Number(chapterNum) || 2));
  const maxV = CHAPTER_VERSE_COUNTS[ch - 1] || 1;
  const v = Math.max(1, Math.min(maxV, Number(verseNum) || 1));
  const activeLang = getActiveLang();
  const autoTrans = ctx.prefs.autoTranslate !== false;

  container.innerHTML = `<div class="container"><div class="skeleton-card" style="height:320px;"></div></div>`;

  try {
    const verseObj = await getVerse(ch, v);
    const list = verseObj.commentaries;
    let leftKey = list.find((c) => c.key === (activeLang === 'hi' ? 'tej' : 'siva'))?.key || list[0]?.key || '';
    let rightKey = list.find((c) => c.key === (activeLang === 'hi' ? 'rams' : 'gambir'))?.key || list[1]?.key || leftKey;
    let showWordDiff = false;
    let disconnectObserver = () => {};

    const renderedSlok = transliterateSanskrit(verseObj.slok, ctx.prefs.script);

    container.innerHTML = `
      <div class="container">
        <div class="section-head">
          <div>
            <h2>${escapeHtml(t('compareHeading'))} · BG ${ch}.${v}</h2>
            <p>${escapeHtml(t('compareSub'))}</p>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-ghost btn-sm" id="cmp-diff-toggle">
              <i data-lucide="git-compare"></i>
              <span>${escapeHtml(t('btnWordDiff'))}</span>
            </button>
            <a href="#/slok/${ch}/${v}" class="btn btn-secondary btn-sm">
              <i data-lucide="book-open"></i>
              <span>${escapeHtml(t('btnStudyStudio'))}</span>
            </a>
          </div>
        </div>

        <section class="panel-card" style="margin-bottom:1.25rem;">
          <div class="compare-controls">
            <div>
              <label class="pref-label">${escapeHtml(t('chapterLabel'))}</label>
              <select id="cmp-chapter" class="select-input" style="margin-top:0.35rem;">
                ${Array.from({ length: 18 }, (_, i) => `<option value="${i + 1}" ${i + 1 === ch ? 'selected' : ''}>${escapeHtml(t('chapterLabel'))} ${i + 1} (${CHAPTER_VERSE_COUNTS[i]})</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="pref-label">${escapeHtml(t('verseLabel'))}</label>
              <select id="cmp-verse" class="select-input" style="margin-top:0.35rem;">
                ${Array.from({ length: maxV }, (_, i) => `<option value="${i + 1}" ${i + 1 === v ? 'selected' : ''}>${escapeHtml(t('verseLabel'))} ${i + 1}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="pref-label">${escapeHtml(t('leftScholar'))}</label>
              <select id="cmp-left" class="select-input" style="margin-top:0.35rem;">
                ${list.map((c) => `<option value="${c.key}" ${c.key === leftKey ? 'selected' : ''}>${escapeHtml(c.author)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="pref-label">${escapeHtml(t('rightScholar'))}</label>
              <select id="cmp-right" class="select-input" style="margin-top:0.35rem;">
                ${list.map((c) => `<option value="${c.key}" ${c.key === rightKey ? 'selected' : ''}>${escapeHtml(c.author)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div style="text-align:center;padding-top:0.75rem;border-top:1px solid var(--border-subtle);">
            <p class="sanskrit-text" style="font-size:1.22rem;">${escapeHtml(renderedSlok)}</p>
            ${verseObj.transliteration ? `<p class="iast-text" style="margin-top:0.4rem;">${escapeHtml(verseObj.transliteration)}</p>` : ''}
          </div>
        </section>

        <div id="cmp-diff-panel" class="panel-card" style="margin-bottom:1.15rem;" hidden></div>
        <div class="compare-columns" id="compare-columns"></div>
      </div>
    `;

    const colsEl = container.querySelector('#compare-columns');
    const diffPanel = container.querySelector('#cmp-diff-panel');

    function renderColumnCard(key) {
      const c = list.find((item) => item.key === key);
      if (!c) {
        return `<div class="empty-state"><h3>Unavailable</h3><p>No entry for BG ${ch}.${v}.</p></div>`;
      }
      return `
        <article class="commentary-card" style="margin:0;">
          <div class="commentary-card-head">
            <div>
              <div class="commentary-author">
                <span>${escapeHtml(c.author)}</span>
                <button type="button" class="wiki-link-btn" data-acharya-bio="${escapeHtml(c.key)}">
                  <i data-lucide="info" style="width:13px;height:13px;"></i>
                  <span>${escapeHtml(t('btnBio'))}</span>
                </button>
              </div>
              <span class="pref-help">${escapeHtml(c.tradition)}</span>
            </div>
            <div class="btn-row" style="gap:0.3rem;">
              ${c.langs.map((l) => `<span class="badge">${escapeHtml(l)}</span>`).join('')}
            </div>
          </div>
          ${c.blocks
            .map((b) => {
              const needsTrans = autoTrans && b.lang !== activeLang;
              const blockLabel = `${b.type === 'translation' ? t('translationBlockLabel') : t('commentaryBlockLabel')} · ${translateSourceLangName(b.lang)}`;
              return `
                <div class="commentary-block">
                  <div class="commentary-block-label">${escapeHtml(blockLabel)}</div>
                  <div class="btn-row" data-trans-status style="margin-bottom:0.4rem;gap:0.45rem;"></div>
                  <p
                    class="commentary-body"
                    ${needsTrans ? `data-auto-translate="1" data-src-lang="${escapeHtml(b.lang)}" data-cache-key="slok-${ch}.${v}-${c.key}-${b.field}" data-orig-text="${escapeHtml(b.text)}"` : ''}
                  >${escapeHtml(b.text)}</p>
                </div>
              `;
            })
            .join('')}
        </article>
      `;
    }

    async function updateColumns() {
      disconnectObserver();
      colsEl.innerHTML = renderColumnCard(leftKey) + renderColumnCard(rightKey);
      disconnectObserver = observeAutoTranslations(colsEl, activeLang, autoTrans);

      if (showWordDiff) {
        const leftObj = list.find((item) => item.key === leftKey);
        const rightObj = list.find((item) => item.key === rightKey);
        const blockA = leftObj?.blocks.find((b) => b.type === 'translation') || leftObj?.blocks[0];
        const blockB = rightObj?.blocks.find((b) => b.type === 'translation') || rightObj?.blocks[0];

        diffPanel.hidden = false;
        diffPanel.innerHTML = `<p class="pref-help">${escapeHtml(t('translatingText'))}</p>`;

        let textA = blockA?.text || '';
        let textB = blockB?.text || '';

        if (autoTrans) {
          const [resA, resB] = await Promise.all([
            blockA && blockA.lang !== activeLang
              ? translateContent(textA, blockA.lang, activeLang, `slok-${ch}.${v}-${leftKey}-${blockA.field}`).catch(() => ({ text: textA }))
              : Promise.resolve({ text: textA }),
            blockB && blockB.lang !== activeLang
              ? translateContent(textB, blockB.lang, activeLang, `slok-${ch}.${v}-${rightKey}-${blockB.field}`).catch(() => ({ text: textB }))
              : Promise.resolve({ text: textB })
          ]);
          textA = resA.text;
          textB = resB.text;
        }

        diffPanel.innerHTML = `
          <div class="pref-row-between" style="margin-bottom:0.65rem;flex-wrap:wrap;">
            <strong>${escapeHtml(t('diffTitle'))} (${escapeHtml(leftObj?.author || '')} → ${escapeHtml(rightObj?.author || '')})</strong>
            <span class="pref-help"><span class="diff-del">${escapeHtml(t('diffRemoved'))}</span> · <span class="diff-add">${escapeHtml(t('diffAdded'))}</span></span>
          </div>
          <p class="commentary-body">${computeWordDiffHtml(textA, textB)}</p>
        `;
      } else {
        diffPanel.hidden = true;
      }

      ctx.refreshIcons();
    }

    updateColumns();

    container.querySelector('#cmp-diff-toggle')?.addEventListener('click', (e) => {
      showWordDiff = !showWordDiff;
      e.currentTarget.classList.toggle('active', showWordDiff);
      updateColumns();
    });

    colsEl.addEventListener('click', (e) => {
      const bioBtn = e.target.closest('[data-acharya-bio]');
      if (bioBtn) ctx.openAcharyaBio(bioBtn.dataset.acharyaBio);
    });

    container.querySelector('#cmp-chapter')?.addEventListener('change', (e) => {
      ctx.navigate(`#/compare/${e.target.value}/1`);
    });

    container.querySelector('#cmp-verse')?.addEventListener('change', (e) => {
      ctx.navigate(`#/compare/${ch}/${e.target.value}`);
    });

    container.querySelector('#cmp-left')?.addEventListener('change', (e) => {
      leftKey = e.target.value;
      updateColumns();
    });

    container.querySelector('#cmp-right')?.addEventListener('change', (e) => {
      rightKey = e.target.value;
      updateColumns();
    });

    ctx.refreshIcons();
    return () => disconnectObserver();
  } catch (err) {
    container.innerHTML = `
      <div class="container">
        <div class="empty-state">
          <h3>Comparator Error</h3>
          <p>${escapeHtml(err.message)}</p>
        </div>
      </div>
    `;
  }
}

/* ==========================================================================
   3. Personal Open Library View (#/library) — Bookmarks, Highlights, Notes & History
   ========================================================================== */
export async function renderLibraryView(container, ctx) {
  const [bookmarks, highlights, notes, history, cachedVerses] = await Promise.all([
    getBookmarks(),
    getAllHighlights(),
    getAllNotes(),
    getReadingHistory(60),
    getAllCachedVerses()
  ]);

  const activeLang = getActiveLang();
  const autoTrans = ctx.prefs.autoTranslate !== false;
  const primaryScholar = resolveCommentator(ctx);
  const verseMap = new Map(cachedVerses.map((v) => [v.id, v]));
  const notesMap = new Map(notes.map((n) => [n.id, n]));
  let activeTab = 'bookmarks';
  let disconnectObserver = () => {};

  container.innerHTML = `
    <div class="container">
      <div class="section-head">
        <div>
          <h2>${escapeHtml(t('libraryHeading'))}</h2>
          <p>${escapeHtml(t('librarySub'))}</p>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary btn-sm" id="lib-share-qr" ${bookmarks.length ? '' : 'disabled'}>
            <i data-lucide="qr-code"></i>
            <span>${escapeHtml(t('btnShareQr'))}</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="lib-open-backup">
            <i data-lucide="hard-drive-download"></i>
            <span>${escapeHtml(t('btnJsonBackup'))}</span>
          </button>
        </div>
      </div>

      <div class="toolbar-bar">
        <div class="chip-group" id="library-tabs">
          <button type="button" class="chip active" data-tab="bookmarks">${escapeHtml(t('tabBookmarks'))} (${bookmarks.length})</button>
          <button type="button" class="chip" data-tab="highlights">Highlights (${highlights.length})</button>
          <button type="button" class="chip" data-tab="notes">${escapeHtml(t('tabNotes'))} (${notes.length})</button>
          <button type="button" class="chip" data-tab="history">${escapeHtml(t('tabHistory'))} (${history.length})</button>
        </div>

        <div class="btn-row">
          <button type="button" class="btn btn-ghost btn-sm" id="lib-export-pdf" ${bookmarks.length ? '' : 'disabled'}>PDF (Unicode)</button>
          <button type="button" class="btn btn-ghost btn-sm" id="lib-export-md" ${bookmarks.length ? '' : 'disabled'}>${escapeHtml(t('btnObsidianZip'))}</button>
          <button type="button" class="btn btn-ghost btn-sm" id="lib-export-anki" ${bookmarks.length ? '' : 'disabled'}>${escapeHtml(t('btnAnkiCsv'))}</button>
          <button type="button" class="btn btn-ghost btn-sm" id="lib-enroll-srs" ${bookmarks.length ? '' : 'disabled'}>+ SRS</button>
        </div>
      </div>

      <div class="verse-list" id="library-content"></div>
    </div>
  `;

  const contentEl = container.querySelector('#library-content');

  async function resolveBookmarkedVerseObjects() {
    const out = [];
    for (const bm of bookmarks) {
      const cached = verseMap.get(bm.id);
      if (cached) out.push(cached);
      else {
        try {
          out.push(await getVerse(bm.chapter, bm.verse));
        } catch {
          // Skip offline uncached verse
        }
      }
    }
    return out;
  }

  function renderTab() {
    disconnectObserver();

    if (activeTab === 'bookmarks') {
      if (bookmarks.length === 0) {
        contentEl.innerHTML = `
          <div class="empty-state" style="grid-column:1/-1;">
            <i data-lucide="bookmark"></i>
            <h3>${escapeHtml(t('tabBookmarks'))} (0)</h3>
            <p>${escapeHtml(t('librarySub'))}</p>
            <a href="#/chapter/2" class="btn btn-primary" style="margin-top:1rem;">${escapeHtml(t('chapterLabel'))} 2</a>
          </div>
        `;
        ctx.refreshIcons();
        return;
      }

      contentEl.innerHTML = bookmarks
        .map((bm) => {
          const v = verseMap.get(bm.id);
          const trans = v ? getPrimaryTranslation(v, primaryScholar) : null;
          const slok = v ? transliterateSanskrit(v.slok, ctx.prefs.script) : '';
          const snippet = trans ? truncateText(trans.text, 200) : '';
          const needsTrans = Boolean(trans && autoTrans && trans.lang !== activeLang);
          return `
            <article class="verse-card">
              <div class="verse-card-head">
                <a href="#/slok/${bm.chapter}/${bm.verse}" class="verse-ref">BG ${bm.chapter}.${bm.verse}</a>
                <button type="button" class="icon-btn sm" data-remove-bm="${bm.chapter}:${bm.verse}" title="Remove">
                  <i data-lucide="trash-2"></i>
                </button>
              </div>
              ${v ? `<p class="sanskrit-text">${escapeHtml(slok)}</p>` : ''}
              ${trans ? `<p class="translation-text" ${needsTrans ? `data-auto-translate="1" data-src-lang="${escapeHtml(trans.lang)}" data-cache-key="vcard-${v.id}-${trans.key}" data-orig-text="${escapeHtml(snippet)}"` : ''}>${escapeHtml(snippet)}</p>` : `<p class="pref-help">${escapeHtml(bm.label || '')}</p>`}
              <div class="verse-card-actions">
                <span class="pref-help">${new Date(bm.createdAt).toLocaleDateString()}</span>
                <a href="#/slok/${bm.chapter}/${bm.verse}" class="btn btn-secondary btn-sm">${escapeHtml(t('btnStudyArrow'))}</a>
              </div>
            </article>
          `;
        })
        .join('');
    } else if (activeTab === 'highlights') {
      if (highlights.length === 0) {
        contentEl.innerHTML = `
          <div class="empty-state" style="grid-column:1/-1;">
            <i data-lucide="highlighter"></i>
            <h3>No Saved Highlights Yet</h3>
            <p>Select any sentence inside a scholar commentary in Study Studio and tap the Gold, Blue, or Green dot to save it here.</p>
          </div>
        `;
        ctx.refreshIcons();
        return;
      }

      contentEl.innerHTML = highlights
        .map(
          (hl) => `
            <article class="verse-card">
              <div class="verse-card-head">
                <a href="#/slok/${hl.chapter}/${hl.verse}" class="verse-ref">BG ${hl.chapter}.${hl.verse}</a>
                <button type="button" class="icon-btn sm" data-remove-hl="${hl.id}" title="Delete Highlight">
                  <i data-lucide="trash-2"></i>
                </button>
              </div>
              <p class="translation-text"><mark class="hl-${escapeHtml(hl.color)}">${escapeHtml(hl.text)}</mark></p>
              <div class="verse-card-actions">
                <span class="pref-help">${escapeHtml(hl.scholar || new Date(hl.createdAt).toLocaleDateString())}</span>
                <a href="#/slok/${hl.chapter}/${hl.verse}" class="btn btn-secondary btn-sm">${escapeHtml(t('btnStudyArrow'))}</a>
              </div>
            </article>
          `
        )
        .join('');
    } else if (activeTab === 'notes') {
      if (notes.length === 0) {
        contentEl.innerHTML = `
          <div class="empty-state" style="grid-column:1/-1;">
            <i data-lucide="notebook-pen"></i>
            <h3>${escapeHtml(t('noteEmpty'))}</h3>
            <p>${escapeHtml(t('notePlaceholder'))}</p>
          </div>
        `;
        ctx.refreshIcons();
        return;
      }

      contentEl.innerHTML = notes
        .map((n) => {
          const v = verseMap.get(n.id);
          const slok = v ? transliterateSanskrit(v.slok, ctx.prefs.script) : '';
          return `
            <article class="verse-card">
              <div class="verse-card-head">
                <a href="#/slok/${n.chapter}/${n.verse}" class="verse-ref">BG ${n.chapter}.${n.verse}</a>
                <span class="pref-help">${new Date(n.updatedAt).toLocaleDateString()}</span>
              </div>
              ${v ? `<p class="sanskrit-text" style="font-size:1rem;">${escapeHtml(truncateText(slok, 110))}</p>` : ''}
              <div class="md-preview">${renderSafeMarkdown(n.content)}</div>
              <div class="verse-card-actions">
                <span class="badge">${escapeHtml(t('notesWidgetTitle'))}</span>
                <a href="#/slok/${n.chapter}/${n.verse}" class="btn btn-secondary btn-sm">${escapeHtml(t('btnStudyArrow'))}</a>
              </div>
            </article>
          `;
        })
        .join('');
    } else {
      if (history.length === 0) {
        contentEl.innerHTML = `
          <div class="empty-state" style="grid-column:1/-1;">
            <i data-lucide="history"></i>
            <h3>${escapeHtml(t('tabHistory'))} (0)</h3>
            <p>${escapeHtml(t('chaptersSub'))}</p>
          </div>
        `;
        ctx.refreshIcons();
        return;
      }

      contentEl.innerHTML = history
        .map((h) => {
          const v = verseMap.get(h.id);
          const trans = v ? getPrimaryTranslation(v, primaryScholar) : null;
          const slok = v ? transliterateSanskrit(v.slok, ctx.prefs.script) : '';
          const snippet = trans ? truncateText(trans.text, 160) : '';
          const needsTrans = Boolean(trans && autoTrans && trans.lang !== activeLang);
          return `
            <article class="verse-card">
              <div class="verse-card-head">
                <a href="#/slok/${h.chapter}/${h.verse}" class="verse-ref">BG ${h.chapter}.${h.verse}</a>
                <span class="mono-badge">${h.readCount || 1}x</span>
              </div>
              ${v ? `<p class="sanskrit-text" style="font-size:1.02rem;">${escapeHtml(slok)}</p>` : ''}
              ${trans ? `<p class="translation-text" ${needsTrans ? `data-auto-translate="1" data-src-lang="${escapeHtml(trans.lang)}" data-cache-key="vcard-${v.id}-${trans.key}" data-orig-text="${escapeHtml(snippet)}"` : ''}>${escapeHtml(snippet)}</p>` : ''}
              <div class="verse-card-actions">
                <span class="pref-help">${new Date(h.readAt).toLocaleString()}</span>
                <a href="#/slok/${h.chapter}/${h.verse}" class="btn btn-secondary btn-sm">${escapeHtml(t('btnStudyArrow'))}</a>
              </div>
            </article>
          `;
        })
        .join('');
    }

    disconnectObserver = observeAutoTranslations(contentEl, activeLang, autoTrans);
    ctx.refreshIcons();
  }

  renderTab();

  container.querySelector('#library-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    activeTab = btn.dataset.tab;
    container
      .querySelectorAll('#library-tabs .chip')
      .forEach((c) => c.classList.toggle('active', c === btn));
    renderTab();
  });

  contentEl.addEventListener('click', async (e) => {
    const rmBm = e.target.closest('[data-remove-bm]');
    if (rmBm) {
      const [ch, v] = rmBm.dataset.removeBm.split(':').map(Number);
      await toggleBookmark(ch, v);
      ctx.showToast(`Removed BG ${ch}.${v}`, 'info');
      renderLibraryView(container, ctx);
      return;
    }

    const rmHl = e.target.closest('[data-remove-hl]');
    if (rmHl) {
      await deleteHighlight(Number(rmHl.dataset.removeHl));
      ctx.showToast('Highlight removed', 'info');
      renderLibraryView(container, ctx);
    }
  });

  container.querySelector('#lib-share-qr')?.addEventListener('click', () => {
    const ids = bookmarks.map((b) => b.id);
    const shareUrl = encodeSharedCollection(t('tabBookmarks'), ids);
    ctx.openQrShare(`${t('btnShareQr')} (${ids.length})`, shareUrl);
  });

  container.querySelector('#lib-export-pdf')?.addEventListener('click', async () => {
    try {
      const objs = await resolveBookmarkedVerseObjects();
      openUnicodePrintBooklet(`${t('brandTitle')} — ${t('tabBookmarks')}`, objs, {
        script: ctx.prefs.script,
        commentator: primaryScholar
      });
    } catch (err) {
      ctx.showToast(err.message, 'error');
    }
  });

  container.querySelector('#lib-export-md')?.addEventListener('click', async () => {
    try {
      const objs = await resolveBookmarkedVerseObjects();
      await exportObsidianMarkdownZip(objs, notesMap, primaryScholar);
      ctx.showToast('Obsidian ZIP exported', 'success');
    } catch (err) {
      ctx.showToast(err.message, 'error');
    }
  });

  container.querySelector('#lib-export-anki')?.addEventListener('click', async () => {
    const objs = await resolveBookmarkedVerseObjects();
    exportAnkiFlashcardsCsv(objs, primaryScholar);
    ctx.showToast('Anki CSV exported', 'success');
  });

  container.querySelector('#lib-enroll-srs')?.addEventListener('click', async () => {
    for (const bm of bookmarks) {
      await enrollVerseInSrs(bm.chapter, bm.verse);
    }
    triggerHaptic(14);
    ctx.showToast(`+${bookmarks.length} → ${t('tabFlashcards')}`, 'success');
  });

  container.querySelector('#lib-open-backup')?.addEventListener('click', () => ctx.openSettings());
  ctx.refreshIcons();

  return () => disconnectObserver();
}

/* ==========================================================================
   4. Scripture Analytics & 365-Day Study Heatmap (#/analytics)
   ========================================================================== */
export async function renderAnalyticsView(container, ctx) {
  const dailyGoal = Number(ctx.prefs.dailyGoal) || 3;
  const [stats, progressMap, chapters, cachedVerses, heatmapMap, todayStats] = await Promise.all([
    getVaultStats(),
    getChapterProgressMap(),
    getChapters().catch(() => []),
    getAllCachedVerses(),
    getStudyHeatmapData(),
    getTodayStudyStats(dailyGoal)
  ]);

  const activeLang = getActiveLang();
  const masteryPct = Math.round((stats.readCount / TOTAL_VERSES) * 100);

  const today = new Date();
  const heatCells = [];
  let activeDays = 0;
  let totalSessions = 0;
  for (let offset = 363; offset >= 0; offset--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const key = getLocalDateKey(d);
    const count = heatmapMap.get(key) || 0;
    if (count > 0) {
      activeDays++;
      totalSessions += count;
    }
    const level =
      count === 0 ? '' :
      count <= 2 ? 'l1' :
      count <= 5 ? 'l2' :
      count <= 10 ? 'l3' : 'l4';
    heatCells.push(`<span class="heat-cell ${level}" title="${key}: ${count}"></span>`);
  }

  container.innerHTML = `
    <div class="container">
      <div class="section-head">
        <div>
          <h2>${escapeHtml(t('analyticsHeading'))}</h2>
          <p>${escapeHtml(t('analyticsSub'))}</p>
        </div>
        ${
          !stats.isComplete
            ? `<button type="button" class="btn btn-primary btn-sm" id="analytics-sync-btn">
                 <i data-lucide="download-cloud"></i>
                 <span>${escapeHtml(t('btnSyncVault'))}</span>
               </button>`
            : `<span class="badge badge-accent">${escapeHtml(t('btnVaultReady'))}</span>`
        }
      </div>

      <div class="kpi-strip" style="margin-top:0;padding:1.25rem;background:var(--bg-surface);border:1px solid var(--border-subtle);border-radius:var(--radius-lg);">
        <div class="kpi-item">
          <span class="kpi-value">${stats.cachedVerses} / ${TOTAL_VERSES}</span>
          <span class="kpi-label">${escapeHtml(t('vaultLabel'))} (${stats.percent}%)</span>
        </div>
        <div class="kpi-item">
          <span class="kpi-value">${stats.readCount} (${masteryPct}%)</span>
          <span class="kpi-label">${escapeHtml(t('kpiStudied'))}</span>
        </div>
        <div class="kpi-item">
          <span class="kpi-value">${todayStats.streakDays}d (${todayStats.todayCount}/${todayStats.dailyGoal})</span>
          <span class="kpi-label">Streak / Today</span>
        </div>
        <div class="kpi-item">
          <span class="kpi-value">${stats.bookmarksCount} / ${stats.highlightsCount}</span>
          <span class="kpi-label">Bookmarks / Highlights</span>
        </div>
      </div>

      <section class="panel-card" style="margin-top:1.2rem;">
        <div class="pref-row-between" style="flex-wrap:wrap;margin-bottom:0.65rem;">
          <div>
            <h3>${escapeHtml(t('heatmapTitle'))}</h3>
            <p class="pref-help">${totalSessions} reads · ${activeDays} active days</p>
          </div>
          <div class="btn-row" style="gap:0.3rem;font-size:0.74rem;color:var(--text-muted);">
            <span class="heat-cell"></span>
            <span class="heat-cell l1"></span>
            <span class="heat-cell l2"></span>
            <span class="heat-cell l3"></span>
            <span class="heat-cell l4"></span>
          </div>
        </div>
        <div class="heatmap-wrap">
          <div class="heatmap-grid">${heatCells.join('')}</div>
        </div>
      </section>

      <div class="analytics-grid">
        <section class="panel-card">
          <h3>${escapeHtml(t('chartDistTitle'))}</h3>
          <div class="chart-box">
            <canvas id="chart-chapter-dist"></canvas>
          </div>
        </section>

        <section class="panel-card">
          <h3>${escapeHtml(t('chartCommTitle'))}</h3>
          <div class="chart-box">
            <canvas id="chart-commentators"></canvas>
          </div>
        </section>
      </div>

      <section class="panel-card" style="margin-top:1.25rem;">
        <div class="pref-row-between">
          <div>
            <h3>${escapeHtml(t('masteryTitle'))}</h3>
          </div>
          <span class="mono-badge">${masteryPct}%</span>
        </div>
        <div class="mastery-grid">
          ${Array.from({ length: 18 }, (_, i) => {
            const ch = i + 1;
            const p = progressMap.get(ch);
            const chMeta = chapters.find((c) => Number(c.chapter_number) === ch);
            const chLabel = activeLang === 'hi'
              ? (chMeta?.name || `${t('chapterLabel')} ${ch}`)
              : (chMeta?.translation || chMeta?.name || `${t('chapterLabel')} ${ch}`);
            return `
              <a href="#/chapter/${ch}" class="mastery-tile">
                <div class="pref-row-between">
                  <strong style="font-size:0.86rem;">${escapeHtml(t('chapterLabel'))} ${ch}</strong>
                  <span class="mono-badge">${p.percent}%</span>
                </div>
                <span class="pref-help" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${escapeHtml(chLabel)}
                </span>
                <div class="mini-progress" style="width:100%;margin-top:0.2rem;">
                  <span style="width:${p.percent}%"></span>
                </div>
                <span class="pref-help">${p.readCount} / ${p.total}</span>
              </a>
            `;
          }).join('')}
        </div>
      </section>
    </div>
  `;

  const charts = [];

  if (window.Chart) {
    const styles = getComputedStyle(document.documentElement);
    const accent = styles.getPropertyValue('--accent').trim() || '#f59e0b';
    const secondary = styles.getPropertyValue('--secondary-accent').trim() || '#38bdf8';
    const textMuted = styles.getPropertyValue('--text-secondary').trim() || '#a1a1b5';
    const gridColor = styles.getPropertyValue('--border-subtle').trim() || '#1f1f29';

    const chLabels = Array.from({ length: 18 }, (_, i) => `${i + 1}`);
    const studiedData = Array.from({ length: 18 }, (_, i) => progressMap.get(i + 1)?.readCount || 0);

    const ctx1 = container.querySelector('#chart-chapter-dist').getContext('2d');
    charts.push(
      new window.Chart(ctx1, {
        type: 'bar',
        data: {
          labels: chLabels,
          datasets: [
            {
              label: t('versesLabel'),
              data: CHAPTER_VERSE_COUNTS,
              backgroundColor: 'rgba(245, 158, 11, 0.25)',
              borderColor: accent,
              borderWidth: 1,
              borderRadius: 5
            },
            {
              label: t('kpiStudied'),
              data: studiedData,
              backgroundColor: secondary,
              borderRadius: 5
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: textMuted } } },
          scales: {
            x: { ticks: { color: textMuted }, grid: { color: gridColor } },
            y: { ticks: { color: textMuted }, grid: { color: gridColor }, beginAtZero: true }
          }
        }
      })
    );

    const counts = new Map();
    if (cachedVerses.length > 0) {
      for (const verse of cachedVerses) {
        for (const c of verse.commentaries || []) {
          counts.set(c.key, (counts.get(c.key) || 0) + 1);
        }
      }
    } else {
      Object.entries(COMMENTATOR_META)
        .slice(0, 10)
        .forEach(([k]) => counts.set(k, 700));
    }

    const topScholars = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);

    const ctx2 = container.querySelector('#chart-commentators').getContext('2d');
    charts.push(
      new window.Chart(ctx2, {
        type: 'bar',
        data: {
          labels: topScholars.map(([k]) => COMMENTATOR_META[k]?.name || k.toUpperCase()),
          datasets: [
            {
              label: t('versesLabel'),
              data: topScholars.map(([, val]) => val),
              backgroundColor: accent,
              borderRadius: 5
            }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: textMuted } } },
          scales: {
            x: { ticks: { color: textMuted }, grid: { color: gridColor }, beginAtZero: true },
            y: { ticks: { color: textMuted, font: { size: 11 } }, grid: { display: false } }
          }
        }
      })
    );
  }

  container.querySelector('#analytics-sync-btn')?.addEventListener('click', async () => {
    await ctx.triggerVaultSync();
    renderAnalyticsView(container, ctx);
  });

  ctx.refreshIcons();

  return () => {
    charts.forEach((c) => c.destroy());
  };
}