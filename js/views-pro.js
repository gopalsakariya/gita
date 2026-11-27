/**
 * views-pro.js (v3.0 — Localized Pro Study Hub + Companion Open Scriptures)
 * Enterprise Pro Study Hub (#/explore?tab=...):
 *  - Gita Compass (Life-State Pathways — auto-translated to App Language)
 *  - Interactive Concept Knowledge Graph (Cytoscape.js)
 *  - Kanthastha Progressive Shloka Memorizer (Blur Trainer + Loop Audio)
 *  - SM-2 Spaced Repetition Flashcards (Anki Algorithm + Milestone Confetti)
 *  - Structured Reading Plans (7-Day Core & 18-Day Adhyaya Track + Milestone Confetti)
 *  - Companion Open Vedic & Itihasa Texts (Zero-Bloat jsDelivr CDN Datasets)
 *  - Shared Collection Viewer (LZ-String Stateless Playlists)
 */

import {
  CHAPTER_VERSE_COUNTS,
  getBookmarks,
  getDueSrsCards,
  getPlanProgress,
  getPrimaryTranslation,
  getSrsCards,
  getVerse,
  toggleBookmark,
  togglePlanDay
} from './data-engine.js';

import {
  audioEngine,
  escapeHtml,
  truncateText
} from './features-engine.js';

import {
  GITA_COMPASS_TOPICS,
  READING_PLANS,
  buildKnowledgeGraphElements,
  decodeSharedCollection,
  encodeSharedCollection,
  enrollVerseInSrs,
  reviewSrsCard,
  tanpuraEngine,
  transliterateSanskrit
} from './pro-engines.js';

import {
  getActiveLang,
  getPreferredCommentatorForLang,
  observeAutoTranslations,
  t,
  translateContent
} from './i18n.js';

import {
  COMPANION_SCRIPTURES,
  celebrateMilestone,
  downloadCompletionCertificate,
  fetchCompanionSample,
  triggerHaptic
} from './v3-native.js';

function resolveCommentator(ctx) {
  const pref = ctx.prefs.commentator;
  if (!pref || pref === 'auto') {
    return getPreferredCommentatorForLang(getActiveLang());
  }
  return pref;
}

export async function renderExploreHubView(container, queryParams, ctx) {
  const initialTab = queryParams.get('tab') || (queryParams.get('c') ? 'shared' : 'compass');
  let activeTab = initialTab;
  let activeCleanup = null;

  container.innerHTML = `
    <div class="container">
      <div class="section-head">
        <div>
          <h2>${escapeHtml(t('proHubHeading'))}</h2>
          <p>${escapeHtml(t('proHubSub'))}</p>
        </div>
      </div>

      <div class="toolbar-bar">
        <div class="chip-group" id="pro-hub-tabs">
          <button type="button" class="chip ${activeTab === 'compass' ? 'active' : ''}" data-hub-tab="compass">
            <i data-lucide="compass" style="width:14px;height:14px;"></i>
            <span>${escapeHtml(t('tabCompass'))}</span>
          </button>
          <button type="button" class="chip ${activeTab === 'graph' ? 'active' : ''}" data-hub-tab="graph">
            <i data-lucide="network" style="width:14px;height:14px;"></i>
            <span>${escapeHtml(t('tabGraph'))}</span>
          </button>
          <button type="button" class="chip ${activeTab === 'memorizer' ? 'active' : ''}" data-hub-tab="memorizer">
            <i data-lucide="brain" style="width:14px;height:14px;"></i>
            <span>${escapeHtml(t('tabMemorizer'))}</span>
          </button>
          <button type="button" class="chip ${activeTab === 'flashcards' ? 'active' : ''}" data-hub-tab="flashcards">
            <i data-lucide="layers" style="width:14px;height:14px;"></i>
            <span>${escapeHtml(t('tabFlashcards'))}</span>
          </button>
          <button type="button" class="chip ${activeTab === 'plans' ? 'active' : ''}" data-hub-tab="plans">
            <i data-lucide="calendar-check" style="width:14px;height:14px;"></i>
            <span>${escapeHtml(t('tabPlans'))}</span>
          </button>
          <button type="button" class="chip ${activeTab === 'companion' ? 'active' : ''}" data-hub-tab="companion">
            <i data-lucide="library" style="width:14px;height:14px;"></i>
            <span>${escapeHtml(t('tabCompanion', 'Vedic Texts'))}</span>
          </button>
          ${
            queryParams.get('c')
              ? `<button type="button" class="chip ${activeTab === 'shared' ? 'active' : ''}" data-hub-tab="shared">
                   <i data-lucide="share-2" style="width:14px;height:14px;"></i>
                   <span>${escapeHtml(t('tabShared'))}</span>
                 </button>`
              : ''
          }
        </div>
      </div>

      <div id="pro-hub-outlet"></div>
    </div>
  `;

  const outlet = container.querySelector('#pro-hub-outlet');

  async function mountTab(tabName) {
    if (typeof activeCleanup === 'function') {
      try { activeCleanup(); } catch { /* ignore */ }
      activeCleanup = null;
    }

    activeTab = tabName;
    container.querySelectorAll('#pro-hub-tabs .chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.hubTab === tabName);
    });

    if (tabName === 'compass') {
      activeCleanup = await mountCompassTab(outlet, queryParams.get('topic') || GITA_COMPASS_TOPICS[0].id, ctx);
    } else if (tabName === 'graph') {
      activeCleanup = await mountGraphTab(outlet, ctx);
    } else if (tabName === 'memorizer') {
      activeCleanup = await mountMemorizerTab(outlet, queryParams.get('v') || '2.47', ctx);
    } else if (tabName === 'flashcards') {
      activeCleanup = await mountFlashcardsTab(outlet, ctx);
    } else if (tabName === 'plans') {
      activeCleanup = await mountPlansTab(outlet, ctx);
    } else if (tabName === 'companion') {
      activeCleanup = await mountCompanionTextsTab(outlet, ctx);
    } else if (tabName === 'shared') {
      activeCleanup = await mountSharedTab(outlet, queryParams.get('c') || '', ctx);
    }

    ctx.refreshIcons();
  }

  container.querySelector('#pro-hub-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-hub-tab]');
    if (!btn) return;
    triggerHaptic(8);
    mountTab(btn.dataset.hubTab);
  });

  await mountTab(activeTab);

  return () => {
    if (typeof activeCleanup === 'function') activeCleanup();
    audioEngine.stop();
  };
}

/* ==========================================================================
   Tab 1: Gita Compass (Curated Life-State Pathways)
   ========================================================================== */
async function mountCompassTab(outlet, initialTopicId, ctx) {
  const activeLang = getActiveLang();
  const autoTrans = ctx.prefs.autoTranslate !== false;
  const primaryScholar = resolveCommentator(ctx);
  let selectedId = GITA_COMPASS_TOPICS.some((topic) => topic.id === initialTopicId)
    ? initialTopicId
    : GITA_COMPASS_TOPICS[0].id;
  let disconnectVerses = () => {};

  outlet.innerHTML = `
    <div class="compass-grid" id="compass-topic-grid" style="margin-bottom:1.35rem;">
      ${GITA_COMPASS_TOPICS.map((topic) => {
        const titleSrc = activeLang === 'hi' ? topic.hindi : topic.title;
        const titleLang = activeLang === 'hi' ? 'hi' : 'en';
        const titleNeedsTrans = autoTrans && titleLang !== activeLang;
        const descNeedsTrans = autoTrans && activeLang !== 'en';
        return `
          <button type="button" class="compass-card ${topic.id === selectedId ? 'active' : ''}" data-topic-id="${topic.id}">
            <div class="pref-row-between">
              <span class="badge badge-accent">${topic.verses.length} ${escapeHtml(t('versesLabel'))}</span>
              <i data-lucide="arrow-up-right" style="width:16px;height:16px;color:var(--text-muted);"></i>
            </div>
            <strong
              style="font-size:1rem;"
              ${titleNeedsTrans ? `data-auto-translate="1" data-src-lang="${titleLang}" data-cache-key="compass-t-${topic.id}" data-orig-text="${escapeHtml(titleSrc)}"` : ''}
            >${escapeHtml(titleSrc)}</strong>
            <p
              class="pref-help"
              ${descNeedsTrans ? `data-auto-translate="1" data-src-lang="en" data-cache-key="compass-d-${topic.id}" data-orig-text="${escapeHtml(topic.desc)}"` : ''}
            >${escapeHtml(topic.desc)}</p>
          </button>
        `;
      }).join('')}
    </div>

    <div class="section-head" id="compass-active-head"></div>
    <div class="verse-list" id="compass-verse-list"></div>
  `;

  const gridObserverStop = observeAutoTranslations(outlet.querySelector('#compass-topic-grid'), activeLang, autoTrans);
  const headEl = outlet.querySelector('#compass-active-head');
  const listEl = outlet.querySelector('#compass-verse-list');

  async function loadTopic(topicId) {
    disconnectVerses();
    selectedId = topicId;
    const topic = GITA_COMPASS_TOPICS.find((item) => item.id === topicId) || GITA_COMPASS_TOPICS[0];

    outlet.querySelectorAll('.compass-card').forEach((card) => {
      card.classList.toggle('active', card.dataset.topicId === topic.id);
    });

    const titleSrc = activeLang === 'hi' ? topic.hindi : topic.title;
    const titleLang = activeLang === 'hi' ? 'hi' : 'en';

    headEl.innerHTML = `
      <div>
        <h2 ${autoTrans && titleLang !== activeLang ? `data-auto-translate="1" data-src-lang="${titleLang}" data-cache-key="compass-t-${topic.id}" data-orig-text="${escapeHtml(titleSrc)}"` : ''}>${escapeHtml(titleSrc)}</h2>
        <p ${autoTrans && activeLang !== 'en' ? `data-auto-translate="1" data-src-lang="en" data-cache-key="compass-d-${topic.id}" data-orig-text="${escapeHtml(topic.desc)}"` : ''}>${escapeHtml(topic.desc)}</p>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="compass-share-btn">
        <i data-lucide="qr-code"></i>
        <span>${escapeHtml(t('btnShareQr'))}</span>
      </button>
    `;

    headEl.querySelector('#compass-share-btn')?.addEventListener('click', () => {
      const url = encodeSharedCollection(titleSrc, topic.verses);
      ctx.openQrShare(titleSrc, url);
    });

    listEl.innerHTML = `<div class="skeleton-card" style="grid-column:1/-1;height:150px;"></div>`;

    const fetched = await Promise.all(
      topic.verses.map(async (ref) => {
        const [ch, v] = ref.split('.').map(Number);
        try {
          return await getVerse(ch, v);
        } catch {
          return null;
        }
      })
    );

    const valid = fetched.filter(Boolean);
    if (!valid.length) {
      listEl.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><h3>${escapeHtml(t('prefVaultTitle'))}</h3><p>${escapeHtml(t('prefVaultHelp'))}</p></div>`;
      return;
    }

    listEl.innerHTML = valid
      .map((v) => {
        const trans = getPrimaryTranslation(v, primaryScholar);
        const slok = transliterateSanskrit(v.slok, ctx.prefs.script);
        const snippet = truncateText(trans.text, 240);
        const needsTrans = autoTrans && trans.lang !== activeLang;
        return `
          <article class="verse-card">
            <div class="verse-card-head">
              <a href="#/slok/${v.chapter}/${v.verse}" class="verse-ref">BG ${v.chapter}.${v.verse}</a>
              <span class="badge">${v.commentaries.length} ${escapeHtml(t('acharyasLabel'))}</span>
            </div>
            <p class="sanskrit-text">${escapeHtml(slok)}</p>
            <p
              class="translation-text"
              ${needsTrans ? `data-auto-translate="1" data-src-lang="${escapeHtml(trans.lang)}" data-cache-key="vcard-${v.id}-${trans.key}" data-orig-text="${escapeHtml(snippet)}"` : ''}
            >${escapeHtml(snippet)}</p>
            <div class="verse-card-actions">
              <span class="pref-help">${escapeHtml(trans.author)}</span>
              <div class="btn-row" style="gap:0.4rem;">
                <a href="#/explore?tab=memorizer&v=${v.chapter}.${v.verse}" class="btn btn-ghost btn-sm">${escapeHtml(t('btnMemorize'))}</a>
                <a href="#/slok/${v.chapter}/${v.verse}" class="btn btn-primary btn-sm">${escapeHtml(t('btnStudyArrow'))}</a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    const stopHead = observeAutoTranslations(headEl, activeLang, autoTrans);
    const stopList = observeAutoTranslations(listEl, activeLang, autoTrans);
    disconnectVerses = () => { stopHead(); stopList(); };
    ctx.refreshIcons();
  }

  outlet.querySelector('#compass-topic-grid')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-topic-id]');
    if (card) {
      triggerHaptic(8);
      loadTopic(card.dataset.topicId);
    }
  });

  await loadTopic(selectedId);
  return () => {
    gridObserverStop();
    disconnectVerses();
  };
}

/* ==========================================================================
   Tab 2: Interactive Concept Knowledge Graph (Cytoscape.js)
   ========================================================================== */
async function mountGraphTab(outlet, ctx) {
  outlet.innerHTML = `
    <section class="panel-card">
      <div class="pref-row-between" style="flex-wrap:wrap;gap:0.6rem;margin-bottom:0.85rem;">
        <div>
          <h3>${escapeHtml(t('tabGraph'))}</h3>
          <p class="pref-help">${escapeHtml(t('proHubSub'))}</p>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-secondary btn-sm" id="graph-fit-btn">
            <i data-lucide="maximize"></i>
            <span>Reset</span>
          </button>
        </div>
      </div>

      <div id="cy-graph" class="graph-canvas"></div>
      <div id="graph-inspector" style="margin-top:0.9rem;"></div>
    </section>
  `;

  if (typeof window.cytoscape !== 'function') {
    outlet.querySelector('#cy-graph').innerHTML = `
      <div class="empty-state" style="height:100%;display:grid;place-items:center;">
        <div><h3>Cytoscape.js Offline</h3><p>${escapeHtml(t('prefVaultHelp'))}</p></div>
      </div>
    `;
    return null;
  }

  const styles = getComputedStyle(document.documentElement);
  const accent = styles.getPropertyValue('--accent').trim() || '#f59e0b';
  const secondary = styles.getPropertyValue('--secondary-accent').trim() || '#38bdf8';
  const surface = styles.getPropertyValue('--bg-elevated').trim() || '#121218';
  const textPrimary = styles.getPropertyValue('--text-primary').trim() || '#f5f5f7';
  const borderStrong = styles.getPropertyValue('--border-strong').trim() || '#2e2e3d';

  const cy = window.cytoscape({
    container: outlet.querySelector('#cy-graph'),
    elements: buildKnowledgeGraphElements(),
    style: [
      {
        selector: 'node[kind="concept"]',
        style: {
          'background-color': secondary,
          'color': '#000000',
          'label': 'data(label)',
          'text-wrap': 'wrap',
          'text-valign': 'center',
          'text-halign': 'center',
          'font-size': 11,
          'font-weight': 700,
          'width': 96,
          'height': 54,
          'shape': 'round-rectangle',
          'border-width': 2,
          'border-color': textPrimary
        }
      },
      {
        selector: 'node[kind="verse"]',
        style: {
          'background-color': surface,
          'color': accent,
          'label': 'data(label)',
          'text-valign': 'center',
          'text-halign': 'center',
          'font-size': 10,
          'font-weight': 600,
          'width': 62,
          'height': 32,
          'shape': 'round-rectangle',
          'border-width': 1.5,
          'border-color': accent
        }
      },
      {
        selector: 'edge',
        style: {
          'width': 1.5,
          'line-color': borderStrong,
          'curve-style': 'bezier',
          'opacity': 0.7
        }
      },
      {
        selector: 'edge[kind="concept-edge"]',
        style: {
          'width': 2,
          'line-style': 'dashed',
          'line-color': secondary,
          'opacity': 0.55
        }
      }
    ],
    layout: {
      name: 'cose',
      animate: true,
      padding: 28,
      nodeRepulsion: 9000,
      idealEdgeLength: 90
    }
  });

  const inspector = outlet.querySelector('#graph-inspector');

  cy.on('tap', 'node', (evt) => {
    const data = evt.target.data();
    triggerHaptic(8);
    if (data.kind === 'verse' && data.verseId) {
      const [ch, v] = data.verseId.split('.');
      ctx.navigate(`#/slok/${ch}/${v}`);
    } else if (data.kind === 'concept') {
      const neighbors = evt.target.neighborhood('node[kind="verse"]');
      const chips = neighbors
        .map((n) => {
          const vid = n.data('verseId');
          const [ch, v] = vid.split('.');
          return `<a href="#/slok/${ch}/${v}" class="chip active">BG ${vid}</a>`;
        })
        .join('');
      inspector.innerHTML = `
        <div class="vault-box">
          <strong>${escapeHtml(data.label.replace('\n', ' · '))}</strong>
          <div class="chip-group" style="margin-top:0.6rem;">${chips}</div>
        </div>
      `;
    }
  });

  outlet.querySelector('#graph-fit-btn')?.addEventListener('click', () => cy.fit(undefined, 28));

  return () => cy.destroy();
}

/* ==========================================================================
   Tab 3: Kanthastha Progressive Shloka Memorizer
   ========================================================================== */
async function mountMemorizerTab(outlet, initialVerseRef, ctx) {
  const activeLang = getActiveLang();
  const autoTrans = ctx.prefs.autoTranslate !== false;
  const primaryScholar = resolveCommentator(ctx);

  const [initCh, initV] = String(initialVerseRef || '2.47').split('.').map(Number);
  let ch = Math.max(1, Math.min(18, initCh || 2));
  let v = Math.max(1, Math.min(CHAPTER_VERSE_COUNTS[ch - 1] || 72, initV || 47));
  let maskLevel = 25;
  let currentVerseObj = null;
  let localizedMeaning = '';

  outlet.innerHTML = `
    <section class="panel-card">
      <div class="compare-controls" style="margin-bottom:1rem;">
        <div>
          <label class="pref-label">${escapeHtml(t('chapterLabel'))}</label>
          <select id="memo-ch" class="select-input" style="margin-top:0.35rem;">
            ${Array.from({ length: 18 }, (_, i) => `<option value="${i + 1}" ${i + 1 === ch ? 'selected' : ''}>${escapeHtml(t('chapterLabel'))} ${i + 1}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="pref-label">${escapeHtml(t('verseLabel'))}</label>
          <select id="memo-v" class="select-input" style="margin-top:0.35rem;"></select>
        </div>
        <div>
          <label class="pref-label">${escapeHtml(t('tabMemorizer'))} %</label>
          <div class="chip-group" id="memo-level-chips" style="margin-top:0.35rem;">
            ${[0, 25, 50, 75, 100]
              .map((lvl) => `<button type="button" class="chip ${lvl === maskLevel ? 'active' : ''}" data-lvl="${lvl}">${lvl}%</button>`)
              .join('')}
          </div>
        </div>
      </div>

      <div class="memo-stage" id="memo-stage">Loading...</div>

      <div class="btn-row" style="justify-content:center;margin-top:1.1rem;">
        <button type="button" class="btn btn-primary btn-sm" id="memo-loop-play">
          <i data-lucide="repeat"></i>
          <span>${escapeHtml(t('btnLoop'))}</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" id="memo-audio-stop">
          <i data-lucide="square"></i>
          <span>${escapeHtml(t('btnStop'))}</span>
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="memo-reveal-all">
          <i data-lucide="eye"></i>
          <span>Reveal All</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" id="memo-tanpura">
          <i data-lucide="music"></i>
          <span>${escapeHtml(t('zenTanpura'))}</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" id="memo-add-srs">
          <i data-lucide="layers"></i>
          <span>${escapeHtml(t('btnAddFlashcard'))}</span>
        </button>
      </div>
    </section>
  `;

  const chSelect = outlet.querySelector('#memo-ch');
  const vSelect = outlet.querySelector('#memo-v');
  const stageEl = outlet.querySelector('#memo-stage');

  function populateVerseSelect() {
    const maxV = CHAPTER_VERSE_COUNTS[ch - 1] || 1;
    if (v > maxV) v = 1;
    vSelect.innerHTML = Array.from(
      { length: maxV },
      (_, i) => `<option value="${i + 1}" ${i + 1 === v ? 'selected' : ''}>${escapeHtml(t('verseLabel'))} ${i + 1}</option>`
    ).join('');
  }

  function renderMaskedStage() {
    if (!currentVerseObj) return;
    const displaySlok = transliterateSanskrit(currentVerseObj.slok, ctx.prefs.script);

    let wordIdx = 0;
    const maskedHtml = displaySlok
      .split('\n')
      .map((line) =>
        line
          .split(/\s+/)
          .filter(Boolean)
          .map((tok) => {
            if (/^[|।॥\d०-९.\-()]+$/.test(tok)) return `<span class="memo-word">${escapeHtml(tok)}</span>`;
            wordIdx++;
            const hash = (wordIdx * 37 + ch * 13 + v * 7) % 100;
            const shouldMask = maskLevel === 100 || (maskLevel > 0 && hash < maskLevel);
            return `<span class="memo-word ${shouldMask ? 'masked' : ''}" data-memo-word>${escapeHtml(tok)}</span>`;
          })
          .join(' ')
      )
      .join('<br>');

    stageEl.innerHTML = `
      <span class="mono-badge" style="margin-bottom:0.85rem;display:inline-block;">BG ${ch}.${v}</span>
      <div class="sanskrit-text" style="font-size:clamp(1.25rem,3.6vw,1.65rem);line-height:2;">${maskedHtml}</div>
      <p class="pref-help" style="margin-top:1.15rem;max-width:60ch;margin-inline:auto;">${escapeHtml(localizedMeaning)}</p>
    `;
  }

  async function loadVerseForMemo() {
    stageEl.textContent = `BG ${ch}.${v}...`;
    try {
      currentVerseObj = await getVerse(ch, v);
      const trans = getPrimaryTranslation(currentVerseObj, primaryScholar);
      localizedMeaning = trans.text;
      renderMaskedStage();

      if (autoTrans && trans.lang !== activeLang) {
        const res = await translateContent(trans.text, trans.lang, activeLang, `vcard-${currentVerseObj.id}-${trans.key}`).catch(() => null);
        if (res?.text && currentVerseObj.chapter === ch && currentVerseObj.verse === v) {
          localizedMeaning = res.text;
          renderMaskedStage();
        }
      }
    } catch (err) {
      stageEl.innerHTML = `<p class="pref-help">${escapeHtml(err.message)}</p>`;
    }
  }

  populateVerseSelect();
  await loadVerseForMemo();

  stageEl.addEventListener('click', (e) => {
    const span = e.target.closest('.memo-word.masked');
    if (span) {
      triggerHaptic(8);
      span.classList.toggle('revealed');
    }
  });

  chSelect.addEventListener('change', () => {
    ch = Number(chSelect.value);
    v = 1;
    populateVerseSelect();
    loadVerseForMemo();
  });

  vSelect.addEventListener('change', () => {
    v = Number(vSelect.value);
    loadVerseForMemo();
  });

  outlet.querySelector('#memo-level-chips')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lvl]');
    if (!btn) return;
    triggerHaptic(8);
    maskLevel = Number(btn.dataset.lvl);
    outlet.querySelectorAll('#memo-level-chips .chip').forEach((c) => c.classList.toggle('active', c === btn));
    renderMaskedStage();
  });

  outlet.querySelector('#memo-loop-play')?.addEventListener('click', () => {
    if (!currentVerseObj) return;
    audioEngine.playVerse(currentVerseObj, { mode: 'sanskrit', loop: true, preferredCommentator: primaryScholar });
    ctx.showToast(`${t('btnLoop')}: BG ${ch}.${v}`, 'info');
  });

  outlet.querySelector('#memo-audio-stop')?.addEventListener('click', () => audioEngine.stop());
  outlet.querySelector('#memo-reveal-all')?.addEventListener('click', () => {
    stageEl.querySelectorAll('.memo-word.masked').forEach((el) => el.classList.add('revealed'));
  });
  outlet.querySelector('#memo-tanpura')?.addEventListener('click', () => tanpuraEngine.toggle());
  outlet.querySelector('#memo-add-srs')?.addEventListener('click', async () => {
    await enrollVerseInSrs(ch, v);
    triggerHaptic(14);
    ctx.showToast(`BG ${ch}.${v} → ${t('tabFlashcards')}`, 'success');
  });

  return () => audioEngine.stop();
}

/* ==========================================================================
   Tab 4: SM-2 Spaced Repetition Flashcards (Anki Algorithm + Confetti)
   ========================================================================== */
async function mountFlashcardsTab(outlet, ctx) {
  const activeLang = getActiveLang();
  const autoTrans = ctx.prefs.autoTranslate !== false;
  const primaryScholar = resolveCommentator(ctx);
  let reviewedInSession = 0;

  async function renderDeck() {
    const [allCards, dueCards, bookmarks] = await Promise.all([
      getSrsCards(),
      getDueSrsCards(),
      getBookmarks()
    ]);

    if (allCards.length === 0) {
      outlet.innerHTML = `
        <div class="empty-state">
          <i data-lucide="layers"></i>
          <h3>${escapeHtml(t('tabFlashcards'))} (0)</h3>
          <p>${escapeHtml(t('proHubSub'))}</p>
          <div class="btn-row" style="justify-content:center;margin-top:1.15rem;">
            <button type="button" class="btn btn-primary" id="srs-seed-starter">
              <i data-lucide="sparkles"></i>
              <span>+10 Core Shlokas</span>
            </button>
            ${
              bookmarks.length > 0
                ? `<button type="button" class="btn btn-secondary" id="srs-import-bms">
                     <i data-lucide="bookmark"></i>
                     <span>+ ${bookmarks.length} ${escapeHtml(t('tabBookmarks'))}</span>
                   </button>`
                : ''
            }
          </div>
        </div>
      `;

      outlet.querySelector('#srs-seed-starter')?.addEventListener('click', async () => {
        const starters = [[2, 47], [2, 20], [2, 22], [2, 48], [3, 19], [4, 7], [4, 8], [6, 5], [12, 13], [18, 66]];
        for (const [c, v] of starters) await enrollVerseInSrs(c, v);
        ctx.showToast('+10 SRS Cards', 'success');
        renderDeck();
      });

      outlet.querySelector('#srs-import-bms')?.addEventListener('click', async () => {
        for (const bm of bookmarks) await enrollVerseInSrs(bm.chapter, bm.verse);
        ctx.showToast(`+${bookmarks.length} SRS Cards`, 'success');
        renderDeck();
      });

      ctx.refreshIcons();
      return;
    }

    if (dueCards.length === 0) {
      if (reviewedInSession > 0) {
        celebrateMilestone();
      }
      const nextDue = [...allCards].sort((a, b) => a.dueAt - b.dueAt)[0];
      outlet.innerHTML = `
        <div class="empty-state">
          <i data-lucide="check-circle-2" style="color:var(--success);"></i>
          <h3>All Due Cards Cleared! (${allCards.length} Active)</h3>
          <p>Next review: ${new Date(nextDue.dueAt).toLocaleString()}</p>
          <div class="btn-row" style="justify-content:center;margin-top:1rem;">
            <a href="#/chapter/2" class="btn btn-secondary">${escapeHtml(t('chapterLabel'))} 2</a>
          </div>
        </div>
      `;
      ctx.refreshIcons();
      return;
    }

    const activeCard = dueCards[0];
    let verseObj = null;
    try {
      verseObj = await getVerse(activeCard.chapter, activeCard.verse);
    } catch {
      outlet.innerHTML = `<div class="empty-state"><h3>Offline</h3><p>${escapeHtml(t('prefVaultHelp'))}</p></div>`;
      return;
    }

    const trans = getPrimaryTranslation(verseObj, primaryScholar);
    let meaning = trans.text;
    if (autoTrans && trans.lang !== activeLang) {
      const res = await translateContent(trans.text, trans.lang, activeLang, `vcard-${verseObj.id}-${trans.key}`).catch(() => null);
      if (res?.text) meaning = res.text;
    }

    const displaySlok = transliterateSanskrit(verseObj.slok, ctx.prefs.script);

    outlet.innerHTML = `
      <div class="srs-card">
        <div class="pref-row-between" style="margin-bottom:1.1rem;">
          <span class="badge badge-accent">BG ${activeCard.chapter}.${activeCard.verse}</span>
          <span class="mono-badge">${dueCards.length} / ${allCards.length}</span>
        </div>

        <p class="sanskrit-text" style="font-size:clamp(1.2rem,3.8vw,1.6rem);">${escapeHtml(displaySlok)}</p>
        ${verseObj.transliteration ? `<p class="iast-text" style="margin-top:0.6rem;">${escapeHtml(verseObj.transliteration)}</p>` : ''}

        <div id="srs-reveal-wrap" style="margin-top:1.35rem;">
          <button type="button" class="btn btn-primary" id="srs-show-answer">
            <i data-lucide="eye"></i>
            <span>${escapeHtml(t('showTranslated'))}</span>
          </button>
        </div>

        <div id="srs-answer-wrap" class="srs-answer" hidden>
          <div class="commentary-block-label">${escapeHtml(trans.author)}</div>
          <p class="translation-text">${escapeHtml(meaning)}</p>
          <div class="srs-rating-grid">
            <button type="button" class="btn btn-danger btn-sm" data-srs-q="1">Again (1d)</button>
            <button type="button" class="btn btn-secondary btn-sm" data-srs-q="3">Hard</button>
            <button type="button" class="btn btn-primary btn-sm" data-srs-q="4">Good</button>
            <button type="button" class="btn btn-success btn-sm" data-srs-q="5">Easy</button>
          </div>
        </div>
      </div>
    `;

    outlet.querySelector('#srs-show-answer')?.addEventListener('click', () => {
      triggerHaptic(8);
      outlet.querySelector('#srs-reveal-wrap').hidden = true;
      outlet.querySelector('#srs-answer-wrap').hidden = false;
    });

    outlet.querySelectorAll('[data-srs-q]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const q = Number(btn.dataset.srsQ);
        triggerHaptic(14);
        const updated = await reviewSrsCard(activeCard.chapter, activeCard.verse, q);
        reviewedInSession++;
        ctx.showToast(`BG ${activeCard.id} → ${updated.intervalDays}d`, 'success');
        renderDeck();
      });
    });

    ctx.refreshIcons();
  }

  await renderDeck();
  return null;
}

/* ==========================================================================
   Tab 5: Structured Reading Plans (Zero-Login Local Progress + Confetti)
   ========================================================================== */
async function mountPlansTab(outlet, ctx) {
  const activeLang = getActiveLang();
  const autoTrans = ctx.prefs.autoTranslate !== false;
  let selectedPlanId = READING_PLANS[0].id;
  let disconnectObserver = () => {};

  async function renderPlans() {
    disconnectObserver();
    const plan = READING_PLANS.find((p) => p.id === selectedPlanId) || READING_PLANS[0];
    const completedDays = await getPlanProgress(plan.id);
    const doneSet = new Set(completedDays);
    const pct = Math.round((doneSet.size / plan.days.length) * 100);

    outlet.innerHTML = `
      <div class="compass-grid" style="margin-bottom:1.25rem;">
        ${READING_PLANS.map(
          (p) => `
            <button type="button" class="compass-card ${p.id === plan.id ? 'active' : ''}" data-plan-select="${p.id}">
              <span class="badge badge-accent">${p.days.length}d</span>
              <strong ${autoTrans && activeLang !== 'en' ? `data-auto-translate="1" data-src-lang="en" data-cache-key="plan-t-${p.id}" data-orig-text="${escapeHtml(p.title)}"` : ''}>${escapeHtml(p.title)}</strong>
              <p class="pref-help" ${autoTrans && activeLang !== 'en' ? `data-auto-translate="1" data-src-lang="en" data-cache-key="plan-d-${p.id}" data-orig-text="${escapeHtml(p.desc)}"` : ''}>${escapeHtml(p.desc)}</p>
            </button>
          `
        ).join('')}
      </div>

      <section class="panel-card">
        <div class="pref-row-between" style="flex-wrap:wrap;margin-bottom:0.75rem;">
          <div>
            <h3 ${autoTrans && activeLang !== 'en' ? `data-auto-translate="1" data-src-lang="en" data-cache-key="plan-t-${plan.id}" data-orig-text="${escapeHtml(plan.title)}"` : ''}>${escapeHtml(plan.title)}</h3>
            <p class="pref-help">${doneSet.size} / ${plan.days.length} (${pct}%)</p>
          </div>
          <div class="btn-row">
            <span class="mono-badge">${pct}%</span>
            ${pct === 100 ? '<button type="button" class="btn btn-primary btn-sm" id="plan-cert-btn"><i data-lucide="award"></i><span>Certificate PNG</span></button>' : ''}
          </div>
        </div>

        <div class="progress-track" style="margin-bottom:1.15rem;">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:0.55rem;">
          ${plan.days
            .map((d) => {
              const checked = doneSet.has(d.day);
              const targetHref = d.chapter ? `#/chapter/${d.chapter}` : `#/slok/${d.verses[0].replace('.', '/')}`;
              return `
                <div class="plan-day-row">
                  <label style="display:flex;align-items:center;gap:0.7rem;cursor:pointer;flex:1;">
                    <input type="checkbox" data-plan-day="${d.day}" ${checked ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--accent);">
                    <div>
                      <strong
                        style="font-size:0.9rem;${checked ? 'text-decoration:line-through;opacity:0.65;' : ''}"
                        ${autoTrans && activeLang !== 'en' ? `data-auto-translate="1" data-src-lang="en" data-cache-key="plan-day-${plan.id}-${d.day}" data-orig-text="${escapeHtml(`Day ${d.day}: ${d.title}`)}"` : ''}
                      >Day ${d.day}: ${escapeHtml(d.title)}</strong>
                      <div class="pref-help">${d.chapter ? `${escapeHtml(t('chapterLabel'))} ${d.chapter}` : d.verses.map((id) => `BG ${id}`).join(', ')}</div>
                    </div>
                  </label>
                  <a href="${targetHref}" class="btn btn-secondary btn-sm">${escapeHtml(t('btnStudyArrow'))}</a>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
    `;

    disconnectObserver = observeAutoTranslations(outlet, activeLang, autoTrans);

    outlet.querySelector('#plan-cert-btn')?.addEventListener('click', () => {
      downloadCompletionCertificate(plan.title);
      ctx.showToast('Completion Certificate PNG downloaded!', 'success');
    });

    outlet.querySelectorAll('[data-plan-select]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedPlanId = btn.dataset.planSelect;
        renderPlans();
      });
    });

    outlet.querySelectorAll('[data-plan-day]').forEach((chk) => {
      chk.addEventListener('change', async () => {
        triggerHaptic(12);
        const updated = await togglePlanDay(plan.id, Number(chk.dataset.planDay));
        if (updated.length === plan.days.length) {
          celebrateMilestone();
          ctx.showToast(`Completed ${plan.title}!`, 'success');
        }
        renderPlans();
      });
    });
  }

  await renderPlans();
  return () => disconnectObserver();
}

/* ==========================================================================
   Tab 6: Companion Open Vedic & Itihasa Datasets (jsDelivr Zero-Bloat CDN)
   ========================================================================== */
async function mountCompanionTextsTab(outlet, ctx) {
  let selectedId = COMPANION_SCRIPTURES[0].id;

  outlet.innerHTML = `
    <div class="compass-grid" id="companion-selector-grid" style="margin-bottom:1.25rem;">
      ${COMPANION_SCRIPTURES.map(
        (s) => `
          <button type="button" class="compass-card ${s.id === selectedId ? 'active' : ''}" data-comp-id="${s.id}">
            <div class="pref-row-between">
              <span class="badge badge-accent">Sacred Library</span>
              <i data-lucide="external-link" style="width:15px;height:15px;color:var(--text-muted);"></i>
            </div>
            <strong>${escapeHtml(s.title)}</strong>
            <p class="pref-help">${escapeHtml(s.desc)}</p>
          </button>
        `
      ).join('')}
    </div>

    <section class="panel-card" id="companion-viewer">
      <div class="skeleton-line md"></div>
      <div class="skeleton-card" style="height:140px;"></div>
    </section>
  `;

  const viewerEl = outlet.querySelector('#companion-viewer');

  async function loadCompanion(id) {
    selectedId = id;
    outlet.querySelectorAll('[data-comp-id]').forEach((c) => {
      c.classList.toggle('active', c.dataset.compId === id);
    });
    viewerEl.innerHTML = `<div class="skeleton-line md"></div><div class="skeleton-card" style="height:140px;"></div>`;

    try {
      const data = await fetchCompanionSample(id);
      viewerEl.innerHTML = `
        <div class="pref-row-between" style="flex-wrap:wrap;gap:0.75rem;margin-bottom:1rem;">
          <div>
            <h3>${escapeHtml(data.title)}</h3>
            <p class="pref-help">${data.totalRecords.toLocaleString()} passages available in this open digital archive.</p>
          </div>
          <a href="${escapeHtml(data.repoUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">
            <i data-lucide="github"></i>
            <span>View Source</span>
          </a>
        </div>
        <div class="verse-list">
          ${data.items
            .map((item) => {
              const rendered = transliterateSanskrit(item.text, ctx.prefs.script);
              return `
                <article class="verse-card">
                  <div class="verse-card-head">
                    <span class="verse-ref">${escapeHtml(item.ref)}</span>
                    <span class="badge">Open Archive</span>
                  </div>
                  <p class="sanskrit-text" style="font-size:1.05rem;">${escapeHtml(truncateText(rendered, 240))}</p>
                  ${item.meaning ? `<p class="translation-text">${escapeHtml(truncateText(item.meaning, 220))}</p>` : ''}
                </article>
              `;
            })
            .join('')}
        </div>
      `;
      ctx.refreshIcons();
    } catch (err) {
      viewerEl.innerHTML = `
        <div class="empty-state">
          <h3>Companion Dataset Offline</h3>
          <p>${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }

  outlet.querySelector('#companion-selector-grid')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-comp-id]');
    if (card) loadCompanion(card.dataset.compId);
  });

  await loadCompanion(selectedId);
  return null;
}

/* ==========================================================================
   Tab 7: Stateless Shared Collection Viewer (LZ-String URL Playlist)
   ========================================================================== */
async function mountSharedTab(outlet, encodedPayload, ctx) {
  const activeLang = getActiveLang();
  const autoTrans = ctx.prefs.autoTranslate !== false;
  const primaryScholar = resolveCommentator(ctx);

  const decoded = decodeSharedCollection(encodedPayload);
  if (!decoded || decoded.verses.length === 0) {
    outlet.innerHTML = `
      <div class="empty-state">
        <h3>${escapeHtml(t('tabShared'))}</h3>
        <p>${escapeHtml(t('librarySub'))}</p>
      </div>
    `;
    return null;
  }

  outlet.innerHTML = `
    <div class="section-head">
      <div>
        <h2>${escapeHtml(decoded.title)}</h2>
        <p>${decoded.verses.length} ${escapeHtml(t('versesLabel'))}</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" id="shared-save-all">
        <i data-lucide="bookmark-plus"></i>
        <span>+ ${escapeHtml(t('tabBookmarks'))}</span>
      </button>
    </div>
    <div class="verse-list" id="shared-verse-list">
      <div class="skeleton-card" style="grid-column:1/-1;height:140px;"></div>
    </div>
  `;

  const listEl = outlet.querySelector('#shared-verse-list');
  const loaded = (
    await Promise.all(
      decoded.verses.map(async (id) => {
        const [ch, v] = id.split('.').map(Number);
        try {
          return await getVerse(ch, v);
        } catch {
          return null;
        }
      })
    )
  ).filter(Boolean);

  listEl.innerHTML = loaded
    .map((v) => {
      const trans = getPrimaryTranslation(v, primaryScholar);
      const slok = transliterateSanskrit(v.slok, ctx.prefs.script);
      const snippet = truncateText(trans.text, 220);
      const needsTrans = autoTrans && trans.lang !== activeLang;
      return `
        <article class="verse-card">
          <div class="verse-card-head">
            <a href="#/slok/${v.chapter}/${v.verse}" class="verse-ref">BG ${v.chapter}.${v.verse}</a>
          </div>
          <p class="sanskrit-text">${escapeHtml(slok)}</p>
          <p
            class="translation-text"
            ${needsTrans ? `data-auto-translate="1" data-src-lang="${escapeHtml(trans.lang)}" data-cache-key="vcard-${v.id}-${trans.key}" data-orig-text="${escapeHtml(snippet)}"` : ''}
          >${escapeHtml(snippet)}</p>
          <div class="verse-card-actions">
            <span class="pref-help">${escapeHtml(trans.author)}</span>
            <a href="#/slok/${v.chapter}/${v.verse}" class="btn btn-primary btn-sm">${escapeHtml(t('btnStudyArrow'))}</a>
          </div>
        </article>
      `;
    })
    .join('');

  const stopObs = observeAutoTranslations(listEl, activeLang, autoTrans);

  outlet.querySelector('#shared-save-all')?.addEventListener('click', async () => {
    let added = 0;
    for (const v of loaded) {
      const saved = await toggleBookmark(v.chapter, v.verse, decoded.title);
      if (saved) added++;
    }
    triggerHaptic(14);
    ctx.showToast(`+${added} ${t('tabBookmarks')}`, 'success');
  });

  ctx.refreshIcons();
  return () => stopObs();
}