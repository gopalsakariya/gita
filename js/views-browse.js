/**
 * views-browse.js (v3.0)
 * Renders Discovery & Browsing views in unified App Language:
 *  - Executive Home Dashboard (#/) + Continue Reading, Daily Goal Streak Ring, Panchang Pill & Random Shloka
 *  - Chapter Verse Explorer (#/chapter/:ch) + Continuous Parayana Book Mode & Auto-Scroll Teleprompter + Unicode PDF
 *  - Global Multi-Language Fuzzy Search (#/search) + Voice Search Mic & 18-Chapter Concordance Bar Chart
 */

import {
  CHAPTER_VERSE_COUNTS,
  COMMENTATOR_META,
  TOTAL_VERSES,
  getAllNotes,
  getChapter,
  getChapterProgressMap,
  getChapterVerses,
  getChapters,
  getLastReadVerse,
  getPrimaryTranslation,
  getRandomVerseRef,
  getTodayStudyStats,
  getVaultStats,
  isBookmarked,
  toggleBookmark
} from './data-engine.js';

import {
  audioEngine,
  escapeHtml,
  highlightQuery,
  loadVerseOfTheDay,
  searchScripture,
  truncateText
} from './features-engine.js';

import {
  GITA_COMPASS_TOPICS,
  exportAnkiFlashcardsCsv,
  exportObsidianMarkdownZip,
  getSpeakerBadgeClass,
  resolveChapterSpeakers,
  transliterateSanskrit
} from './pro-engines.js';

import {
  getActiveLang,
  getActiveLangMeta,
  getPreferredCommentatorForLang,
  observeAutoTranslations,
  t,
  translateSpeakerName
} from './i18n.js';

import {
  KEY_VERSES_BY_CHAPTER,
  computeDailyPanchang,
  estimateChapterReadMinutes,
  isVoiceSearchSupported,
  openUnicodePrintBooklet,
  startVoiceSearch,
  triggerHaptic
} from './v3-native.js';

function resolveCommentator(ctx) {
  const pref = ctx.prefs.commentator;
  if (!pref || pref === 'auto') {
    return getPreferredCommentatorForLang(getActiveLang());
  }
  return pref;
}

function getChapterSummarySource(ch, activeLang) {
  if (activeLang === 'hi' && ch?.summary?.hi) {
    return { text: ch.summary.hi, srcLang: 'hi' };
  }
  if (ch?.summary?.en) {
    return { text: ch.summary.en, srcLang: 'en' };
  }
  return { text: ch?.summary?.hi || '', srcLang: 'hi' };
}

function getChapterMeaningSource(ch, activeLang) {
  if (activeLang === 'hi' && ch?.meaning?.hi) {
    return { text: ch.meaning.hi, srcLang: 'hi' };
  }
  if (ch?.meaning?.en) {
    return { text: ch.meaning.en, srcLang: 'en' };
  }
  return { text: ch?.translation || ch?.meaning?.hi || '', srcLang: ch?.meaning?.en ? 'en' : 'hi' };
}

/* ==========================================================================
   1. Home Dashboard View (#/)
   ========================================================================== */
export async function renderHomeView(container, ctx) {
  container.innerHTML = `
    <div class="container">
      <div class="boot-skeleton">
        <div class="skeleton-line lg"></div>
        <div class="skeleton-line md"></div>
        <div class="skeleton-grid">
          <div class="skeleton-card"></div>
          <div class="skeleton-card"></div>
          <div class="skeleton-card"></div>
        </div>
      </div>
    </div>
  `;

  try {
    const activeLang = getActiveLang();
    const primaryScholar = resolveCommentator(ctx);
    const autoTrans = ctx.prefs.autoTranslate !== false;
    const dailyGoal = Number(ctx.prefs.dailyGoal) || 3;

    const [chapters, stats, progressMap, votd, lastRead, todayStats] = await Promise.all([
      getChapters(),
      getVaultStats(),
      getChapterProgressMap(),
      loadVerseOfTheDay().catch(() => null),
      getLastReadVerse().catch(() => null),
      getTodayStudyStats(dailyGoal).catch(() => ({ todayCount: 0, dailyGoal, goalPct: 0, streakDays: 0 }))
    ]);

    const panchangStr = computeDailyPanchang(new Date(), activeLang);
    const votdChapter = votd
      ? chapters.find((c) => Number(c.chapter_number) === votd.chapter)
      : null;
    const votdTrans = votd
      ? getPrimaryTranslation(votd, primaryScholar)
      : null;
    const votdSlokRendered = votd
      ? transliterateSanskrit(votd.slok, ctx.prefs.script)
      : '';
    const votdNeedsTrans = Boolean(votdTrans && autoTrans && votdTrans.lang !== activeLang);

    container.innerHTML = `
      <div class="container">
        <!-- Daily Panchang Pill -->
        <div class="panchang-pill">
          <i data-lucide="calendar" style="width:14px;height:14px;color:var(--accent);"></i>
          <span>${escapeHtml(panchangStr)}</span>
        </div>

        ${
          !localStorage.getItem('gita_onboarded_v4')
            ? `
              <section class="onboarding-card" id="welcome-onboarding-card">
                <div>
                  <strong style="font-size:0.98rem;">Welcome to Shrimad Bhagavad Gita</strong>
                  <p class="pref-help">Read in your device language, switch across 12 Indian scripts, or save all 700 verses for offline study.</p>
                </div>
                <div class="btn-row">
                  <button type="button" class="btn btn-primary btn-sm" id="onboard-sync-btn">Save Offline</button>
                  <button type="button" class="btn btn-secondary btn-sm" id="onboard-prefs-btn">Language &amp; Theme</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="onboard-dismiss-btn">Got it</button>
                </div>
              </section>
            `
            : ''
        }

        <!-- Continue Reading & Daily Study Goal Streak Strip -->
        <section class="resume-strip">
          <div class="resume-card">
            <div>
              <span class="badge badge-accent">${escapeHtml(lastRead ? t('continueReading', 'Continue Reading') : t('btnStartReading'))}</span>
              <h3 style="margin-top:0.35rem;font-size:1.05rem;">
                ${
                  lastRead
                    ? `${escapeHtml(t('chapterLabel'))} ${lastRead.chapter}, ${escapeHtml(t('verseLabel'))} ${lastRead.verse}`
                    : `${escapeHtml(t('chapterLabel'))} 1, ${escapeHtml(t('verseLabel'))} 1`
                }
              </h3>
              <p class="pref-help">
                ${
                  lastRead
                    ? `${new Date(lastRead.readAt).toLocaleString()}`
                    : escapeHtml(t('chaptersSub'))
                }
              </p>
            </div>
            <div class="btn-row">
              <a href="${lastRead ? `#/slok/${lastRead.chapter}/${lastRead.verse}` : '#/slok/1/1'}" class="btn btn-primary btn-sm">
                <i data-lucide="play"></i>
                <span>${escapeHtml(lastRead ? t('btnResume', 'Resume') : t('btnStart'))}</span>
              </a>
              <button type="button" class="btn btn-secondary btn-sm" id="home-random-btn" title="${escapeHtml(t('randomShloka', 'Random Guidance Shloka'))}">
                <i data-lucide="shuffle"></i>
                <span>${escapeHtml(t('randomShloka', 'Random'))}</span>
              </button>
            </div>
          </div>

          <div class="goal-card">
            <div style="display:flex;align-items:center;gap:0.9rem;">
              <div class="goal-ring" style="--goal-pct:${todayStats.goalPct};">
                <span>${todayStats.goalPct}%</span>
              </div>
              <div>
                <strong style="font-size:0.95rem;">${escapeHtml(t('dailyGoalTitle', 'Daily Goal'))}: ${todayStats.todayCount}/${todayStats.dailyGoal}</strong>
                <p class="pref-help">${todayStats.streakDays}d ${escapeHtml(t('streakLabel', 'study streak'))}</p>
              </div>
            </div>
            <a href="#/analytics" class="btn btn-ghost btn-sm">
              <i data-lucide="flame"></i>
              <span>${todayStats.streakDays}d</span>
            </a>
          </div>
        </section>

        <section class="hero-grid">
          <!-- Left: Enterprise Archive Hero -->
          <div class="hero-card">
            <div>
              <div class="hero-eyebrow">
                <i data-lucide="sparkles"></i>
                <span>${escapeHtml(t('heroEyebrow'))}</span>
              </div>
              <h1 class="hero-title">${escapeHtml(t('brandTitle'))}</h1>
              <p class="hero-desc">${escapeHtml(t('heroDesc'))}</p>

              <div class="btn-row">
                <a href="#/chapter/1" class="btn btn-primary">
                  <i data-lucide="book-open"></i>
                  <span>${escapeHtml(t('btnStartReading'))}</span>
                </a>
                <a href="#/explore" class="btn btn-secondary">
                  <i data-lucide="compass"></i>
                  <span>${escapeHtml(t('btnProHub'))}</span>
                </a>
                ${
                  !stats.isComplete
                    ? `<button type="button" class="btn btn-ghost" id="home-sync-btn">
                         <i data-lucide="download-cloud"></i>
                         <span>${escapeHtml(t('btnSyncOffline'))} (${stats.percent}%)</span>
                       </button>`
                    : `<a href="#/analytics" class="btn btn-ghost">
                         <i data-lucide="check-circle-2"></i>
                         <span>${escapeHtml(t('btnVaultReady'))}</span>
                       </a>`
                }
              </div>
            </div>

            <div class="kpi-strip">
              <div class="kpi-item">
                <span class="kpi-value">18</span>
                <span class="kpi-label">${escapeHtml(t('kpiChapters'))}</span>
              </div>
              <div class="kpi-item">
                <span class="kpi-value">${TOTAL_VERSES}</span>
                <span class="kpi-label">${escapeHtml(t('kpiShlokas'))}</span>
              </div>
              <div class="kpi-item">
                <span class="kpi-value">12</span>
                <span class="kpi-label">${escapeHtml(t('kpiScripts'))}</span>
              </div>
              <div class="kpi-item">
                <span class="kpi-value">${stats.readCount}</span>
                <span class="kpi-label">${escapeHtml(t('kpiStudied'))}</span>
              </div>
            </div>
          </div>

          <!-- Right: Deterministic Verse of the Day -->
          <div class="votd-card">
            <div class="pref-row-between">
              <span class="badge badge-accent">
                <i data-lucide="sun"></i>
                <span>${escapeHtml(t('votdBadge'))}</span>
              </span>
              ${
                votd
                  ? `<span class="mono-badge">BG ${votd.chapter}.${votd.verse}</span>`
                  : ''
              }
            </div>

            ${
              votd
                ? `
                  <div>
                    <p class="votd-sanskrit">${escapeHtml(votdSlokRendered)}</p>
                    <div style="margin-top:0.75rem;">
                      <p
                        class="votd-trans"
                        id="votd-trans-text"
                        ${votdNeedsTrans ? `data-auto-translate="1" data-src-lang="${escapeHtml(votdTrans.lang)}" data-cache-key="votd-${votd.id}-${votdTrans.key}" data-orig-text="${escapeHtml(votdTrans.text)}"` : ''}
                      >${escapeHtml(votdTrans.text)}</p>
                    </div>
                    ${
                      votdTrans.author
                        ? `<p class="pref-help" style="margin-top:0.45rem;">— ${escapeHtml(votdTrans.author)}</p>`
                        : ''
                    }
                  </div>
                  <div class="btn-row">
                    <a href="#/slok/${votd.chapter}/${votd.verse}" class="btn btn-primary btn-sm">
                      <i data-lucide="arrow-right"></i>
                      <span>${escapeHtml(t('btnStudyShloka'))}</span>
                    </a>
                    <button type="button" class="btn btn-secondary btn-sm" id="votd-poster-btn">
                      <i data-lucide="image"></i>
                      <span>${escapeHtml(t('btnPoster'))}</span>
                    </button>
                    <button type="button" class="btn btn-ghost btn-sm" id="votd-copy-btn">
                      <i data-lucide="copy"></i>
                      <span>${escapeHtml(t('btnCopy'))}</span>
                    </button>
                  </div>
                `
                : `<p class="pref-help">${escapeHtml(t('prefVaultHelp'))}</p>`
            }
          </div>
        </section>

        <!-- Pro Tools Quick-Access Strip -->
        <section style="margin-bottom:1.75rem;">
          <div class="toolbar-bar" style="margin-bottom:0;">
            <div class="chip-group">
              <a href="#/explore?tab=compass" class="chip active">
                <i data-lucide="compass" style="width:14px;height:14px;"></i>
                <span>${escapeHtml(t('tabCompass'))}</span>
              </a>
              <a href="#/explore?tab=graph" class="chip">
                <i data-lucide="network" style="width:14px;height:14px;"></i>
                <span>${escapeHtml(t('tabGraph'))}</span>
              </a>
              <a href="#/explore?tab=memorizer" class="chip">
                <i data-lucide="brain" style="width:14px;height:14px;"></i>
                <span>${escapeHtml(t('tabMemorizer'))}</span>
              </a>
              <a href="#/explore?tab=flashcards" class="chip">
                <i data-lucide="layers" style="width:14px;height:14px;"></i>
                <span>${escapeHtml(t('tabFlashcards'))} (${stats.srsCount})</span>
              </a>
              <a href="#/explore?tab=plans" class="chip">
                <i data-lucide="calendar-check" style="width:14px;height:14px;"></i>
                <span>${escapeHtml(t('tabPlans'))}</span>
              </a>
              <a href="#/explore?tab=companion" class="chip">
                <i data-lucide="library" style="width:14px;height:14px;"></i>
                <span>${escapeHtml(t('tabCompanion', 'Vedic Texts'))}</span>
              </a>
            </div>
          </div>
        </section>

        <!-- 18-Chapter Bento Directory -->
        <section>
          <div class="section-head">
            <div>
              <h2>${escapeHtml(t('chaptersHeading'))}</h2>
              <p>${escapeHtml(t('chaptersSub'))}</p>
            </div>
          </div>

          <div class="chapter-grid" id="home-chapter-grid"></div>
        </section>
      </div>
    `;

    const gridEl = container.querySelector('#home-chapter-grid');

    gridEl.innerHTML = chapters
      .map((ch) => {
        const num = Number(ch.chapter_number);
        const prog = progressMap.get(num) || { readCount: 0, total: ch.verses_count, percent: 0 };
        const sum = getChapterSummarySource(ch, activeLang);
        const mean = getChapterMeaningSource(ch, activeLang);
        const sumNeedsTrans = autoTrans && sum.srcLang !== activeLang;
        const meanNeedsTrans = autoTrans && mean.srcLang !== activeLang;
        const titleDisplay = activeLang === 'hi'
          ? ch.name
          : (ch.translation || ch.name);

        return `
          <a href="#/chapter/${num}" class="chapter-card">
            <span class="chapter-num-watermark">${String(num).padStart(2, '0')}</span>
            <div class="chapter-card-top">
              <span class="badge badge-accent">${escapeHtml(t('chapterLabel'))} ${num}</span>
              <span class="mono-badge">${ch.verses_count} ${escapeHtml(t('versesLabel'))}</span>
            </div>
            <div>
              <h3>${escapeHtml(titleDisplay)}</h3>
              <p
                class="chapter-meaning"
                ${meanNeedsTrans ? `data-auto-translate="1" data-src-lang="${mean.srcLang}" data-cache-key="ch-mean-${num}" data-orig-text="${escapeHtml(mean.text)}"` : ''}
              >${escapeHtml(mean.text)}</p>
            </div>
            <p
              class="chapter-summary"
              ${sumNeedsTrans ? `data-auto-translate="1" data-src-lang="${sum.srcLang}" data-cache-key="ch-sum-${num}" data-orig-text="${escapeHtml(sum.text)}"` : ''}
            >${escapeHtml(sum.text)}</p>
            <div class="chapter-card-foot">
              <span>${prog.readCount} / ${ch.verses_count} ${escapeHtml(t('studiedLabel'))}</span>
              <div class="mini-progress" title="${prog.percent}%">
                <span style="width:${prog.percent}%"></span>
              </div>
            </div>
          </a>
        `;
      })
      .join('');

    const stopObserving = observeAutoTranslations(container, activeLang, autoTrans);

    const dismissOnboarding = () => {
      localStorage.setItem('gita_onboarded_v4', '1');
      container.querySelector('#welcome-onboarding-card')?.remove();
    };
    container.querySelector('#onboard-dismiss-btn')?.addEventListener('click', dismissOnboarding);
    container.querySelector('#onboard-prefs-btn')?.addEventListener('click', () => {
      dismissOnboarding();
      ctx.openSettings();
    });
    container.querySelector('#onboard-sync-btn')?.addEventListener('click', () => {
      dismissOnboarding();
      ctx.triggerVaultSync();
    });

    container.querySelector('#home-random-btn')?.addEventListener('click', () => {
      triggerHaptic(14);
      const ref = getRandomVerseRef();
      ctx.navigate(`#/slok/${ref.chapter}/${ref.verse}`);
    });

    container.querySelector('#home-sync-btn')?.addEventListener('click', () => {
      triggerHaptic(12);
      ctx.triggerVaultSync();
    });

    if (votd) {
      container.querySelector('#votd-poster-btn')?.addEventListener('click', () => {
        const renderedMeaning = container.querySelector('#votd-trans-text')?.textContent || votdTrans.text;
        ctx.openPosterStudio(votd, votdChapter?.name || '', renderedMeaning);
      });

      container.querySelector('#votd-copy-btn')?.addEventListener('click', async () => {
        const renderedMeaning = container.querySelector('#votd-trans-text')?.textContent || votdTrans.text;
        const text = `${t('brandTitle')} ${votd.chapter}.${votd.verse}\n\n${votdSlokRendered}\n\n${renderedMeaning}\n— ${votdTrans.author}`;
        await navigator.clipboard.writeText(text);
        triggerHaptic(10);
        ctx.showToast(`Copied BG ${votd.chapter}.${votd.verse}`, 'success');
      });
    }

    ctx.refreshIcons();
    return () => stopObserving();
  } catch (err) {
    container.innerHTML = `
      <div class="container">
        <div class="empty-state">
          <i data-lucide="wifi-off"></i>
          <h3>Unable to load Chapters</h3>
          <p>${escapeHtml(err.message || 'Check your internet connection and retry.')}</p>
          <div class="btn-row" style="justify-content:center;margin-top:1rem;">
            <button type="button" class="btn btn-primary" id="retry-home-btn">Retry</button>
          </div>
        </div>
      </div>
    `;
    container.querySelector('#retry-home-btn')?.addEventListener('click', () => renderHomeView(container, ctx));
    ctx.refreshIcons();
  }
}

/* ==========================================================================
   2. Chapter Explorer View (#/chapter/:ch) + Parayana Continuous Book Mode
   ========================================================================== */
export async function renderChapterView(container, chapterNum, ctx) {
  const ch = Math.max(1, Math.min(18, Number(chapterNum) || 1));
  const activeLang = getActiveLang();
  const autoTrans = ctx.prefs.autoTranslate !== false;

  container.innerHTML = `
    <div class="container">
      <div class="breadcrumb">
        <a href="#/">${escapeHtml(t('homeBreadcrumb'))}</a>
        <span>/</span>
        <span>${escapeHtml(t('chapterLabel'))} ${ch}</span>
      </div>
      <div class="panel-card" style="text-align:center;padding:2.25rem;">
        <p class="mono-badge" style="display:inline-block;margin-bottom:0.75rem;">${escapeHtml(t('chapterLabel').toUpperCase())} ${ch}</p>
        <h2>Loading...</h2>
        <div class="progress-track" style="max-width:420px;margin:1rem auto 0.5rem;">
          <div class="progress-fill" id="chapter-load-bar" style="width:10%"></div>
        </div>
        <p class="pref-help" id="chapter-load-sub">Initializing local cache...</p>
      </div>
    </div>
  `;

  try {
    const chapterMeta = await getChapter(ch);
    const loadBar = container.querySelector('#chapter-load-bar');
    const loadSub = container.querySelector('#chapter-load-sub');

    const verses = await getChapterVerses(ch, (done, total) => {
      if (loadBar && loadSub) {
        const pct = total ? Math.round((done / total) * 100) : 100;
        loadBar.style.width = `${pct}%`;
        loadSub.textContent = `${done} / ${total} ${t('versesLabel')}`;
      }
    });

    const speakerMap = resolveChapterSpeakers(ch, verses);
    const uniqueSpeakers = [...new Set(speakerMap.values())];

    const bookmarkSet = new Set();
    await Promise.all(
      verses.map(async (v) => {
        if (await isBookmarked(v.chapter, v.verse)) bookmarkSet.add(v.id);
      })
    );

    let activeCommentator = resolveCommentator(ctx);
    let activeSpeaker = 'all';
    let filterQuery = '';
    let viewMode = 'cards'; // 'cards' | 'parayana'
    let autoScrollActive = false;
    let autoScrollSpeed = 0.65;
    let autoScrollRaf = null;
    let disconnectObserver = () => {};

    const prevCh = ch > 1 ? ch - 1 : null;
    const nextCh = ch < 18 ? ch + 1 : null;

    const sum = getChapterSummarySource(chapterMeta, activeLang);
    const mean = getChapterMeaningSource(chapterMeta, activeLang);
    const chDisplayName = activeLang === 'hi'
      ? (chapterMeta?.name || `${t('chapterLabel')} ${ch}`)
      : (chapterMeta?.translation || chapterMeta?.name || `${t('chapterLabel')} ${ch}`);

    function stopAutoScroll() {
      autoScrollActive = false;
      if (autoScrollRaf) {
        cancelAnimationFrame(autoScrollRaf);
        autoScrollRaf = null;
      }
    }

    function runAutoScrollLoop() {
      if (!autoScrollActive) return;
      window.scrollBy(0, autoScrollSpeed);
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 6) {
        stopAutoScroll();
        const btn = container.querySelector('#teleprompter-toggle');
        if (btn) btn.querySelector('span').textContent = t('btnStart');
        return;
      }
      autoScrollRaf = requestAnimationFrame(runAutoScrollLoop);
    }

    container.innerHTML = `
      <div class="container">
        <div class="breadcrumb">
          <a href="#/">${escapeHtml(t('navChapters'))}</a>
          <span>/</span>
          <span>${escapeHtml(t('chapterLabel'))} ${ch}: ${escapeHtml(chDisplayName)}</span>
        </div>

        <section class="chapter-banner">
          <div class="pref-row-between" style="flex-wrap:wrap;gap:0.75rem;">
            <div class="btn-row">
              <span class="badge badge-accent">${escapeHtml(t('chapterLabel'))} ${ch}</span>
              <span class="mono-badge">${verses.length} / ${chapterMeta?.verses_count || CHAPTER_VERSE_COUNTS[ch - 1]} ${escapeHtml(t('versesLabel'))}</span>
              <span class="badge">~${estimateChapterReadMinutes(chapterMeta?.verses_count || verses.length)} min read</span>
            </div>
            <div class="btn-row">
              ${prevCh ? `<a href="#/chapter/${prevCh}" class="btn btn-ghost btn-sm"><i data-lucide="chevron-left"></i> ${escapeHtml(t('chapterLabel'))} ${prevCh}</a>` : ''}
              ${nextCh ? `<a href="#/chapter/${nextCh}" class="btn btn-ghost btn-sm">${escapeHtml(t('chapterLabel'))} ${nextCh} <i data-lucide="chevron-right"></i></a>` : ''}
            </div>
          </div>

          <h1>${escapeHtml(chDisplayName)}</h1>
          <p
            class="chapter-meaning"
            ${autoTrans && mean.srcLang !== activeLang ? `data-auto-translate="1" data-src-lang="${mean.srcLang}" data-cache-key="ch-mean-${ch}" data-orig-text="${escapeHtml(mean.text)}"` : ''}
          >${escapeHtml(mean.text)}</p>

          <p
            class="chapter-summary-full"
            id="ch-summary-body"
            ${autoTrans && sum.srcLang !== activeLang ? `data-auto-translate="1" data-src-lang="${sum.srcLang}" data-cache-key="ch-sum-${ch}" data-orig-text="${escapeHtml(sum.text)}"` : ''}
          >${escapeHtml(sum.text)}</p>

          <div class="btn-row" style="margin-top:1rem;">
            <a href="#/slok/${ch}/1" class="btn btn-primary btn-sm">
              <i data-lucide="book-open-check"></i>
              <span>${escapeHtml(t('btnStudyStudio'))} (${ch}.1)</span>
            </a>
            <button type="button" class="btn btn-secondary btn-sm" id="toggle-parayana-mode">
              <i data-lucide="scroll-text"></i>
              <span>${escapeHtml(t('parayanaMode', 'Parayana Book Mode'))}</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm" id="ch-export-pdf">
              <i data-lucide="file-text"></i>
              <span>${escapeHtml(t('btnPdfBooklet'))} (Unicode)</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm" id="ch-export-md">
              <i data-lucide="folder-archive"></i>
              <span>${escapeHtml(t('btnObsidianZip'))}</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm" id="ch-export-anki">
              <i data-lucide="layers"></i>
              <span>${escapeHtml(t('btnAnkiCsv'))}</span>
            </button>
          </div>

          ${
            (KEY_VERSES_BY_CHAPTER[ch] || []).length
              ? `
                <div class="key-verses-strip">
                  <span class="pref-label" style="margin-right:0.25rem;">Key Verses:</span>
                  ${(KEY_VERSES_BY_CHAPTER[ch] || [])
                    .map((ref) => `<a href="#/slok/${ref.replace('.', '/')}" class="chip active">BG ${ref}</a>`)
                    .join('')}
                </div>
              `
              : ''
          }
        </section>

        <!-- Filter, Speaker Dialogue & Translator Toolbar -->
        <div class="toolbar-bar">
          <div style="flex:1;min-width:210px;">
            <input
              type="search"
              id="chapter-verse-filter"
              class="text-input"
              placeholder="${escapeHtml(t('filterChapterPlaceholder'))}"
            >
          </div>

          <div class="chip-group" id="chapter-speaker-chips">
            <button type="button" class="chip active" data-speaker="all">${escapeHtml(t('allSpeakers'))}</button>
            ${uniqueSpeakers
              .map((sp) => `<button type="button" class="chip" data-speaker="${escapeHtml(sp)}">${escapeHtml(translateSpeakerName(sp))}</button>`)
              .join('')}
          </div>

          <div class="btn-row">
            <select id="chapter-commentator-select" class="select-input" style="width:auto;min-width:190px;">
              ${Object.entries(COMMENTATOR_META)
                .slice(0, 12)
                .map(
                  ([key, meta]) =>
                    `<option value="${key}" ${key === activeCommentator ? 'selected' : ''}>${escapeHtml(meta.name)}</option>`
                )
                .join('')}
            </select>
            <span class="mono-badge" id="chapter-visible-count">${verses.length} ${escapeHtml(t('shownLabel'))}</span>
          </div>
        </div>

        <div id="chapter-verses-stage"></div>
      </div>
    `;

    const stageEl = container.querySelector('#chapter-verses-stage');
    const countEl = container.querySelector('#chapter-visible-count');
    const bannerObserverStop = observeAutoTranslations(container.querySelector('.chapter-banner'), activeLang, autoTrans);

    function getFilteredVerses() {
      const q = filterQuery.trim().toLowerCase();
      return verses.filter((v) => {
        const speaker = speakerMap.get(v.id);
        if (activeSpeaker !== 'all' && speaker !== activeSpeaker) return false;
        if (!q) return true;
        const trans = getPrimaryTranslation(v, activeCommentator).text;
        const tags = (v.sheet?.tags || []).join(' ');
        const renderedSlok = transliterateSanskrit(v.slok, ctx.prefs.script);
        return (
          String(v.verse) === q ||
          v.id.includes(q) ||
          v.slok.toLowerCase().includes(q) ||
          renderedSlok.toLowerCase().includes(q) ||
          v.transliteration.toLowerCase().includes(q) ||
          trans.toLowerCase().includes(q) ||
          tags.toLowerCase().includes(q)
        );
      });
    }

    function renderVerseStage() {
      disconnectObserver();
      stopAutoScroll();

      const filtered = getFilteredVerses();
      countEl.textContent = `${filtered.length} ${t('shownLabel')}`;

      if (filtered.length === 0) {
        stageEl.innerHTML = `
          <div class="empty-state">
            <h3>${escapeHtml(t('noMatchesTitle'))}</h3>
            <p>${escapeHtml(t('noMatchesSub'))}</p>
          </div>
        `;
        return;
      }

      if (viewMode === 'parayana') {
        stageEl.innerHTML = `
          <div class="parayana-shell">
            ${filtered
              .map((v) => {
                const trans = getPrimaryTranslation(v, activeCommentator);
                const displaySlok = transliterateSanskrit(v.slok, ctx.prefs.script);
                const needsTrans = autoTrans && trans.lang !== activeLang;
                return `
                  <article class="parayana-verse">
                    <div class="btn-row" style="justify-content:center;margin-bottom:0.65rem;">
                      <a href="#/slok/${v.chapter}/${v.verse}" class="verse-ref">BG ${v.chapter}.${v.verse}</a>
                    </div>
                    ${ctx.prefs.showSanskrit ? `<p class="sanskrit-text" style="font-size:calc(var(--reader-font-size) * 1.25);">${escapeHtml(displaySlok)}</p>` : ''}
                    ${ctx.prefs.showIast && v.transliteration ? `<p class="iast-text" style="margin-top:0.5rem;">${escapeHtml(v.transliteration)}</p>` : ''}
                    <p
                      class="translation-text"
                      style="margin-top:0.75rem;color:var(--text-secondary);"
                      ${needsTrans ? `data-auto-translate="1" data-src-lang="${escapeHtml(trans.lang)}" data-cache-key="vcard-${v.id}-${trans.key}" data-orig-text="${escapeHtml(trans.text)}"` : ''}
                    >${escapeHtml(trans.text)}</p>
                  </article>
                `;
              })
              .join('')}
          </div>

          <div class="teleprompter-dock">
            <button type="button" class="btn btn-primary btn-sm" id="teleprompter-toggle">
              <i data-lucide="play"></i>
              <span>${escapeHtml(t('autoScroll', 'Auto-Scroll'))}</span>
            </button>
            <div class="chip-group" id="teleprompter-speeds">
              <button type="button" class="chip" data-speed="0.35">Slow</button>
              <button type="button" class="chip active" data-speed="0.65">Medium</button>
              <button type="button" class="chip" data-speed="1.2">Fast</button>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="teleprompter-top">Top ↑</button>
          </div>
        `;

        stageEl.querySelector('#teleprompter-toggle')?.addEventListener('click', (e) => {
          triggerHaptic(10);
          if (autoScrollActive) {
            stopAutoScroll();
            e.currentTarget.querySelector('span').textContent = t('autoScroll', 'Auto-Scroll');
          } else {
            autoScrollActive = true;
            e.currentTarget.querySelector('span').textContent = t('btnStop');
            runAutoScrollLoop();
          }
        });

        stageEl.querySelector('#teleprompter-speeds')?.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-speed]');
          if (!btn) return;
          autoScrollSpeed = Number(btn.dataset.speed) || 0.65;
          stageEl.querySelectorAll('#teleprompter-speeds .chip').forEach((c) => c.classList.toggle('active', c === btn));
        });

        stageEl.querySelector('#teleprompter-top')?.addEventListener('click', () => {
          stopAutoScroll();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      } else {
        stageEl.innerHTML = `
          <div class="verse-list" id="chapter-verse-list">
            ${filtered
              .map((v) => {
                const trans = getPrimaryTranslation(v, activeCommentator);
                const bookmarked = bookmarkSet.has(v.id);
                const speaker = speakerMap.get(v.id);
                const displaySlok = transliterateSanskrit(v.slok, ctx.prefs.script);
                const snippet = truncateText(trans.text, 280);
                const needsTrans = autoTrans && trans.lang !== activeLang && !filterQuery.trim();

                const tagsHtml =
                  ctx.prefs.showSheet && Array.isArray(v.sheet?.tags) && v.sheet.tags.length
                    ? `<div class="chip-group">${v.sheet.tags
                        .map((tag) => `<span class="badge">${escapeHtml(tag)}</span>`)
                        .join('')}</div>`
                    : '';

                return `
                  <article class="verse-card" data-verse-id="${v.id}">
                    <div class="verse-card-head">
                      <div class="btn-row" style="gap:0.4rem;">
                        <a href="#/slok/${v.chapter}/${v.verse}" class="verse-ref">BG ${v.chapter}.${v.verse}</a>
                        ${
                          ctx.prefs.showMeta && speaker
                            ? `<span class="badge ${getSpeakerBadgeClass(speaker)}">${escapeHtml(translateSpeakerName(speaker))}</span>`
                            : ''
                        }
                      </div>
                      <div class="btn-row" style="gap:0.3rem;">
                        <button type="button" class="icon-btn sm" data-action="audio" data-verse="${v.verse}" title="${escapeHtml(t('btnReciteBoth'))}">
                          <i data-lucide="volume-2"></i>
                        </button>
                        <button type="button" class="icon-btn sm" data-action="copy" data-verse="${v.verse}" title="${escapeHtml(t('btnCopy'))}">
                          <i data-lucide="copy"></i>
                        </button>
                        <button type="button" class="icon-btn sm ${bookmarked ? 'active' : ''}" data-action="bookmark" data-verse="${v.verse}" title="${escapeHtml(bookmarked ? t('btnBookmarked') : t('btnBookmark'))}">
                          <i data-lucide="bookmark"></i>
                        </button>
                      </div>
                    </div>

                    ${ctx.prefs.showSanskrit ? `<p class="sanskrit-text">${highlightQuery(displaySlok, filterQuery)}</p>` : ''}
                    ${ctx.prefs.showIast && v.transliteration ? `<p class="iast-text">${highlightQuery(v.transliteration, filterQuery)}</p>` : ''}
                    <div>
                      <p
                        class="translation-text"
                        data-card-trans="${v.verse}"
                        ${needsTrans ? `data-auto-translate="1" data-src-lang="${escapeHtml(trans.lang)}" data-cache-key="vcard-${v.id}-${trans.key}" data-orig-text="${escapeHtml(snippet)}"` : ''}
                      >${highlightQuery(snippet, filterQuery)}</p>
                    </div>
                    ${tagsHtml}

                    <div class="verse-card-actions">
                      <span class="pref-help">${v.commentaries.length} ${escapeHtml(t('commentariesCount'))}</span>
                      <div class="btn-row" style="gap:0.4rem;">
                        <a href="#/compare/${v.chapter}/${v.verse}" class="btn btn-ghost btn-sm">${escapeHtml(t('btnCompare'))}</a>
                        <a href="#/slok/${v.chapter}/${v.verse}" class="btn btn-secondary btn-sm">${escapeHtml(t('btnStudyArrow'))}</a>
                      </div>
                    </div>
                  </article>
                `;
              })
              .join('')}
          </div>
        `;
      }

      disconnectObserver = observeAutoTranslations(stageEl, activeLang, autoTrans);
      ctx.refreshIcons();
    }

    renderVerseStage();
    ctx.updateVaultBadge();

    container.querySelector('#toggle-parayana-mode')?.addEventListener('click', (e) => {
      triggerHaptic(12);
      viewMode = viewMode === 'cards' ? 'parayana' : 'cards';
      e.currentTarget.classList.toggle('btn-primary', viewMode === 'parayana');
      e.currentTarget.classList.toggle('btn-secondary', viewMode !== 'parayana');
      e.currentTarget.querySelector('span').textContent =
        viewMode === 'parayana' ? t('cardGridMode', 'Card Grid View') : t('parayanaMode', 'Parayana Book Mode');
      renderVerseStage();
    });

    container.querySelector('#chapter-verse-filter')?.addEventListener('input', (e) => {
      filterQuery = e.target.value;
      renderVerseStage();
    });

    container.querySelector('#chapter-speaker-chips')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-speaker]');
      if (!btn) return;
      activeSpeaker = btn.dataset.speaker;
      container
        .querySelectorAll('#chapter-speaker-chips .chip')
        .forEach((c) => c.classList.toggle('active', c === btn));
      renderVerseStage();
    });

    container.querySelector('#chapter-commentator-select')?.addEventListener('change', (e) => {
      activeCommentator = e.target.value;
      renderVerseStage();
    });

    // Unicode Print-to-PDF Booklet (supports full Devanagari, Gujarati, Hindi & 12 scripts)
    container.querySelector('#ch-export-pdf')?.addEventListener('click', () => {
      try {
        openUnicodePrintBooklet(
          `${t('brandTitle')} — ${t('chapterLabel')} ${ch}: ${chDisplayName}`,
          verses,
          { script: ctx.prefs.script, commentator: activeCommentator }
        );
      } catch (err) {
        ctx.showToast(err.message, 'error');
      }
    });

    container.querySelector('#ch-export-md')?.addEventListener('click', async () => {
      try {
        const allNotes = await getAllNotes();
        const notesMap = new Map(allNotes.map((n) => [n.id, n]));
        await exportObsidianMarkdownZip(verses, notesMap, activeCommentator);
        ctx.showToast(`Exported Chapter ${ch} Obsidian ZIP`, 'success');
      } catch (err) {
        ctx.showToast(err.message, 'error');
      }
    });

    container.querySelector('#ch-export-anki')?.addEventListener('click', () => {
      exportAnkiFlashcardsCsv(verses, activeCommentator);
      ctx.showToast(`Exported Chapter ${ch} Anki CSV`, 'success');
    });

    stageEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const vNum = Number(btn.dataset.verse);
      const vObj = verses.find((item) => item.verse === vNum);
      if (!vObj) return;

      const renderedMeaning = stageEl.querySelector(`[data-card-trans="${vNum}"]`)?.textContent || '';
      const action = btn.dataset.action;

      if (action === 'copy') {
        const trans = getPrimaryTranslation(vObj, activeCommentator);
        const rendered = transliterateSanskrit(vObj.slok, ctx.prefs.script);
        await navigator.clipboard.writeText(
          `BG ${vObj.chapter}.${vObj.verse}\n${rendered}\n\n${renderedMeaning || trans.text} — ${trans.author}`
        );
        triggerHaptic(10);
        ctx.showToast(`Copied BG ${vObj.chapter}.${vObj.verse}`, 'success');
      } else if (action === 'bookmark') {
        const nowSaved = await toggleBookmark(vObj.chapter, vObj.verse, chapterMeta?.name || '');
        if (nowSaved) bookmarkSet.add(vObj.id);
        else bookmarkSet.delete(vObj.id);
        triggerHaptic(14);
        renderVerseStage();
        ctx.showToast(
          nowSaved ? `${t('btnBookmarked')}: BG ${vObj.chapter}.${vObj.verse}` : `Removed BG ${vObj.chapter}.${vObj.verse}`,
          'success'
        );
      } else if (action === 'audio') {
        triggerHaptic(10);
        audioEngine.playVerse(vObj, {
          mode: 'both',
          preferredCommentator: activeCommentator,
          overrideTranslationText: renderedMeaning,
          overrideLang: activeLang
        });
      }
    });

    ctx.refreshIcons();
    return () => {
      stopAutoScroll();
      bannerObserverStop();
      disconnectObserver();
      audioEngine.stop();
    };
  } catch (err) {
    container.innerHTML = `
      <div class="container">
        <div class="empty-state">
          <h3>Failed to load ${escapeHtml(t('chapterLabel'))} ${ch}</h3>
          <p>${escapeHtml(err.message)}</p>
          <a href="#/" class="btn btn-primary" style="margin-top:1rem;">${escapeHtml(t('homeBreadcrumb'))}</a>
        </div>
      </div>
    `;
  }
}

/* ==========================================================================
   3. Global Multi-Language Fuzzy Search (#/search) + Voice Mic & 18-Ch Concordance
   ========================================================================== */
export async function renderSearchView(container, queryParams, ctx) {
  const initialQuery = queryParams.get('q') || '';
  const stats = await getVaultStats();
  const activeLang = getActiveLang();
  const autoTrans = ctx.prefs.autoTranslate !== false;
  const primaryScholar = resolveCommentator(ctx);
  const voiceSupported = isVoiceSearchSupported();

  let currentQuery = initialQuery;
  let currentChapter = 'all';
  let currentLang = 'all';
  let debounceTimer = null;
  let disconnectObserver = () => {};

  container.innerHTML = `
    <div class="container">
      <section class="search-hero">
        <div class="pref-row-between" style="flex-wrap:wrap;gap:0.75rem;margin-bottom:1rem;">
          <div>
            <h1 style="font-size:1.45rem;">${escapeHtml(t('searchHeading'))}</h1>
            <p class="pref-help">${escapeHtml(t('searchSub'))}</p>
          </div>
          <span class="mono-badge" id="search-index-badge">${stats.cachedVerses} / ${TOTAL_VERSES} ${escapeHtml(t('indexedLabel'))}</span>
        </div>

        ${
          !stats.isComplete
            ? `
              <div class="vault-box" style="margin-bottom:1rem;display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;">
                <div>
                  <strong>${stats.cachedVerses} / ${TOTAL_VERSES} ${escapeHtml(t('versesLabel'))}</strong>
                  <p class="pref-help">${escapeHtml(t('prefVaultHelp'))}</p>
                </div>
                <button type="button" class="btn btn-primary btn-sm" id="search-sync-vault">
                  <i data-lucide="download-cloud"></i>
                  <span>${escapeHtml(t('btnSyncVault'))}</span>
                </button>
              </div>
            `
            : ''
        }

        <div class="btn-row" style="flex-wrap:nowrap;">
          <div class="search-input-lg-wrap" style="flex:1;">
            <i data-lucide="search"></i>
            <input
              type="search"
              id="global-search-input"
              class="search-input-lg"
              value="${escapeHtml(initialQuery)}"
              placeholder="${escapeHtml(t('searchPlaceholder'))}"
              autocomplete="off"
            >
          </div>
          ${
            voiceSupported
              ? `<button type="button" class="icon-btn" id="search-voice-btn" style="height:48px;width:48px;" title="Voice Search (Speak verse or keyword)">
                   <i data-lucide="mic"></i>
                 </button>`
              : ''
          }
        </div>

        <!-- 18-Chapter Word Concordance Frequency Mini-Chart -->
        <div id="search-concordance-box" style="margin-top:0.9rem;" hidden>
          <div class="pref-row-between">
            <span class="pref-label">${escapeHtml(t('concordanceTitle', 'Chapter Frequency Concordance (Tap bar to filter)'))}</span>
            <span class="pref-help" id="concordance-total"></span>
          </div>
          <div class="concordance-strip" id="search-concordance-strip"></div>
        </div>

        <!-- Quick Philosophical Topic Shortcuts -->
        <div class="chip-group" style="margin-top:0.85rem;">
          ${GITA_COMPASS_TOPICS.map(
            (topic) => `<a href="#/explore?tab=compass&topic=${topic.id}" class="chip"><i data-lucide="compass" style="width:13px;height:13px;"></i> <span ${autoTrans && activeLang !== 'en' ? `data-auto-translate="1" data-src-lang="en" data-cache-key="topic-chip-${topic.id}" data-orig-text="${escapeHtml(topic.title.split(',')[0])}"` : ''}>${escapeHtml(topic.title.split(',')[0])}</span></a>`
          ).join('')}
        </div>

        <div class="toolbar-bar" style="margin:0.9rem 0 0;padding:0.7rem 0.9rem;">
          <div class="chip-group" id="search-lang-chips">
            <button type="button" class="chip active" data-lang="all">${escapeHtml(t('allScripts'))}</button>
            <button type="button" class="chip" data-lang="sa">${escapeHtml(t('langNameSa'))} / IAST</button>
            <button type="button" class="chip" data-lang="hi">${escapeHtml(t('langNameHi'))}</button>
            <button type="button" class="chip" data-lang="en">${escapeHtml(t('langNameEn'))}</button>
          </div>

          <div class="btn-row">
            <select id="search-chapter-select" class="select-input" style="width:auto;min-width:165px;">
              <option value="all">${escapeHtml(t('allChapters'))}</option>
              ${Array.from({ length: 18 }, (_, i) => `<option value="${i + 1}">${escapeHtml(t('chapterLabel'))} ${i + 1}</option>`).join('')}
            </select>
            <span class="mono-badge" id="search-result-count">0 ${escapeHtml(t('matchesLabel'))}</span>
          </div>
        </div>
      </section>

      <div class="verse-list" id="search-results-grid"></div>
    </div>
  `;

  const inputEl = container.querySelector('#global-search-input');
  const resultsEl = container.querySelector('#search-results-grid');
  const countEl = container.querySelector('#search-result-count');
  const indexBadge = container.querySelector('#search-index-badge');
  const chapterSelect = container.querySelector('#search-chapter-select');
  const concordanceBox = container.querySelector('#search-concordance-box');
  const concordanceStrip = container.querySelector('#search-concordance-strip');
  const concordanceTotal = container.querySelector('#concordance-total');
  const heroObserverStop = observeAutoTranslations(container.querySelector('.search-hero'), activeLang, autoTrans);

  async function executeSearch() {
    disconnectObserver();

    const { results, totalIndexed, totalMatched, chapterCounts } = await searchScripture(currentQuery, {
      chapter: currentChapter,
      lang: currentLang,
      limit: 60
    });

    indexBadge.textContent = `${totalIndexed} / ${TOTAL_VERSES} ${t('indexedLabel')}`;
    countEl.textContent = `${totalMatched} ${t('matchesLabel')}`;

    // Render 18-chapter frequency concordance when a query is active
    const maxHits = Math.max(1, ...(chapterCounts || [0]));
    const sumHits = (chapterCounts || []).reduce((a, b) => a + b, 0);
    if (currentQuery.trim().length >= 2 && sumHits > 0) {
      concordanceBox.hidden = false;
      concordanceTotal.textContent = `${sumHits} hits across 18 chapters`;
      concordanceStrip.innerHTML = chapterCounts
        .map((hits, idx) => {
          const chNum = idx + 1;
          const pct = hits > 0 ? Math.max(14, Math.round((hits / maxHits) * 100)) : 6;
          const isSelected = String(currentChapter) === String(chNum);
          return `
            <div class="concordance-col" data-conc-ch="${chNum}" title="${t('chapterLabel')} ${chNum}: ${hits} matches">
              <div class="concordance-bar" style="height:${pct}%;opacity:${hits ? (isSelected ? 1 : 0.78) : 0.15};background:${isSelected ? 'var(--secondary-accent)' : 'var(--accent)'};"></div>
              <span class="concordance-lbl">${chNum}</span>
            </div>
          `;
        })
        .join('');
    } else {
      concordanceBox.hidden = true;
    }

    if (totalIndexed === 0 && !currentQuery) {
      resultsEl.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <i data-lucide="database"></i>
          <h3>${escapeHtml(t('prefVaultTitle'))}</h3>
          <p>${escapeHtml(t('prefVaultHelp'))}</p>
        </div>
      `;
      ctx.refreshIcons();
      return;
    }

    if (results.length === 0) {
      resultsEl.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <i data-lucide="search-x"></i>
          <h3>${escapeHtml(t('noMatchesTitle'))}</h3>
          <p>${escapeHtml(t('noMatchesSub'))}</p>
        </div>
      `;
      ctx.refreshIcons();
      return;
    }

    resultsEl.innerHTML = results
      .map(({ item: v, direct }) => {
        const trans = getPrimaryTranslation(v, primaryScholar);
        const displaySlok = transliterateSanskrit(v.slok, ctx.prefs.script);
        const snippet = truncateText(trans.text, 240);
        const needsTrans = autoTrans && trans.lang !== activeLang && !currentQuery;
        return `
          <article class="verse-card">
            <div class="verse-card-head">
              <a href="#/slok/${v.chapter}/${v.verse}" class="verse-ref">BG ${v.chapter}.${v.verse}</a>
              ${direct ? `<span class="badge badge-accent">BG ${v.chapter}.${v.verse}</span>` : `<span class="badge">${v.commentaries.length} ${escapeHtml(t('acharyasLabel'))}</span>`}
            </div>
            <p class="sanskrit-text">${highlightQuery(displaySlok, currentQuery)}</p>
            ${v.transliteration ? `<p class="iast-text">${highlightQuery(truncateText(v.transliteration, 140), currentQuery)}</p>` : ''}
            <div>
              <p
                class="translation-text"
                ${needsTrans ? `data-auto-translate="1" data-src-lang="${escapeHtml(trans.lang)}" data-cache-key="vcard-${v.id}-${trans.key}" data-orig-text="${escapeHtml(snippet)}"` : ''}
              >${highlightQuery(snippet, currentQuery)}</p>
            </div>
            <div class="verse-card-actions">
              <span class="pref-help">${escapeHtml(trans.author)}</span>
              <div class="btn-row" style="gap:0.4rem;">
                <a href="#/compare/${v.chapter}/${v.verse}" class="btn btn-ghost btn-sm">${escapeHtml(t('btnCompare'))}</a>
                <a href="#/slok/${v.chapter}/${v.verse}" class="btn btn-primary btn-sm">${escapeHtml(t('btnStudyArrow'))}</a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    disconnectObserver = observeAutoTranslations(resultsEl, activeLang, autoTrans);
    ctx.refreshIcons();
  }

  inputEl.addEventListener('input', (e) => {
    currentQuery = e.target.value;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(executeSearch, 180);
  });

  concordanceStrip?.addEventListener('click', (e) => {
    const col = e.target.closest('[data-conc-ch]');
    if (!col) return;
    const picked = col.dataset.concCh;
    currentChapter = currentChapter === picked ? 'all' : picked;
    chapterSelect.value = currentChapter;
    triggerHaptic(10);
    executeSearch();
  });

  const voiceBtn = container.querySelector('#search-voice-btn');
  voiceBtn?.addEventListener('click', () => {
    const locale = getActiveLangMeta()?.speech || 'en-IN';
    startVoiceSearch(locale, {
      onStart: () => {
        voiceBtn.classList.add('mic-listening');
        ctx.showToast('Listening... speak a verse or keyword', 'info');
      },
      onResult: (transcript) => {
        inputEl.value = transcript;
        currentQuery = transcript;
        executeSearch();
      },
      onError: (err) => ctx.showToast(String(err), 'error'),
      onEnd: () => voiceBtn.classList.remove('mic-listening')
    });
  });

  container.querySelector('#search-lang-chips')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-lang]');
    if (!chip) return;
    currentLang = chip.dataset.lang;
    container
      .querySelectorAll('#search-lang-chips .chip')
      .forEach((c) => c.classList.toggle('active', c === chip));
    executeSearch();
  });

  chapterSelect?.addEventListener('change', (e) => {
    currentChapter = e.target.value;
    executeSearch();
  });

  container.querySelector('#search-sync-vault')?.addEventListener('click', async () => {
    await ctx.triggerVaultSync();
    executeSearch();
  });

  inputEl.focus();
  await executeSearch();
  ctx.refreshIcons();

  return () => {
    clearTimeout(debounceTimer);
    heroObserverStop();
    disconnectObserver();
  };
}