/**
 * i18n.js
 * Unified Device-Auto & User-Selected Localization Engine:
 *  - Auto-detects device language via navigator.languages
 *  - Complete native UI packs for English (en), Hindi (hi), and Gujarati (gu)
 *  - Dynamic auto-translated & localStorage-cached UI packs for 13+ additional languages
 *  - Dual-provider CORS chunked translator (Google GTX primary + MyMemory fallback)
 *  - IndexedDB permanent cache + IntersectionObserver lazy DOM auto-translator
 *  - Never translates Sanskrit shlokas (slok) or IAST transliteration
 */

import { getCachedTranslation, saveCachedTranslation } from './data-engine.js';

export const APP_LANGUAGES = [
  { code: 'auto', label: 'Auto (Country Default)', native: 'Auto' },
  { code: 'en',   label: 'English',                native: 'English',    speech: 'en-IN' },
  { code: 'hi',   label: 'Hindi (हिन्दी)',          native: 'हिन्दी',     speech: 'hi-IN' },
  { code: 'gu',   label: 'Gujarati (ગુજરાતી)',      native: 'ગુજરાતી',    speech: 'gu-IN' },
  { code: 'mr',   label: 'Marathi (मराठी)',         native: 'मराठी',      speech: 'mr-IN' },
  { code: 'ta',   label: 'Tamil (தமிழ்)',           native: 'தமிழ்',      speech: 'ta-IN' },
  { code: 'te',   label: 'Telugu (తెలుగు)',          native: 'తెలుగు',     speech: 'te-IN' },
  { code: 'kn',   label: 'Kannada (ಕನ್ನಡ)',          native: 'ಕನ್ನಡ',      speech: 'kn-IN' },
  { code: 'ml',   label: 'Malayalam (മലയാളം)',      native: 'മലയാളം',     speech: 'ml-IN' },
  { code: 'bn',   label: 'Bengali (বাংলা)',         native: 'বাংলা',      speech: 'bn-IN' },
  { code: 'pa',   label: 'Punjabi (ਪੰਜਾਬੀ)',        native: 'ਪੰਜਾਬੀ',     speech: 'pa-IN' },
  { code: 'es',   label: 'Spanish (Español)',       native: 'Español',    speech: 'es-ES' },
  { code: 'fr',   label: 'French (Français)',       native: 'Français',   speech: 'fr-FR' },
  { code: 'de',   label: 'German (Deutsch)',        native: 'Deutsch',    speech: 'de-DE' },
  { code: 'ja',   label: 'Japanese (日本語)',        native: '日本語',     speech: 'ja-JP' },
  { code: 'ru',   label: 'Russian (Русский)',       native: 'Русский',    speech: 'ru-RU' },
  { code: 'ar',   label: 'Arabic (العربية)',        native: 'العربية',    speech: 'ar-SA', rtl: true }
];

const SUPPORTED_CODES = new Set(APP_LANGUAGES.map((l) => l.code).filter((c) => c !== 'auto'));
const UI_CACHE_PREFIX = 'gita_ui_pack_v1_';

/* ==========================================================================
   Complete Native UI Dictionaries: English (en), Hindi (hi), Gujarati (gu)
   ========================================================================== */
const EN = {
  // Brand & Topbar / Bottom Nav
  brandTitle: 'Shrimad Bhagavad Gita',
  brandSub: 'OPEN SCRIPTURE ARCHIVE',
  navChapters: 'Chapters',
  navExplore: 'Explore',
  navProHub: 'Pro Hub',
  navSearch: 'Search',
  navCompare: 'Compare',
  navLibrary: 'Library',
  navAnalytics: 'Analytics',
  searchPlaceholderShort: 'Search verse or topic...',
  vaultLabel: 'Vault',
  vaultOfflineReady: 'Offline Ready',
  footerTitle: 'Shrimad Bhagavad Gita Open Digital Library',
  footerSub: 'Free & Open Digital Scripture Library · Zero Login · Offline Capable',
  kbdJump: 'Jump',
  kbdPrevNext: 'Prev/Next',
  kbdZen: 'Zen Mode',
  kbdClose: 'Close',

  // Settings Drawer
  settingsTitle: 'Reading Studio & Vault',
  settingsSub: 'Instant local settings · Stored privately in browser',
  prefAppLang: 'App & Content Language',
  prefAppLangHelp: 'Translates all UI, summaries & commentaries into one unified language. Sanskrit shlokas always stay authentic.',
  prefAutoTranslate: 'Auto-Translate All Commentaries',
  prefTheme: 'Appearance Theme',
  themeAmoled: 'AMOLED',
  themeSepia: 'Sepia',
  themeLight: 'Ivory',
  prefScript: 'Sanskrit Shloka Script (12 Scripts Live)',
  prefFontScale: 'Scripture Font Scale',
  prefLayers: 'Visible Reading Layers',
  layerSanskrit: 'Sanskrit Verse (Original Shloka)',
  layerIast: 'IAST Transliteration (Roman)',
  layerMeta: 'Speaker & Poetic Meter Badges',
  layerSheet: 'Custom Sheet Metadata (Topics / Audio)',
  prefPrimaryScholar: 'Primary Translator / Commentator',
  prefTanpura: 'Meditative Tanpura Drone',
  prefTanpuraHelp: 'Calm harmonic Sa–Pa–Sa background drone for focused reading and recitation.',
  btnStart: 'Start',
  btnStop: 'Stop',
  prefVaultTitle: 'Offline Reading Library',
  prefVaultHelp: 'Download all 700 verses to your device for instant offline reading and full search.',
  btnSyncVault: 'Sync All 700 Verses',
  btnAllSynced: 'All 700 Verses Synced',
  prefSheetTitle: 'Optional Google Sheet Enrichment URL',
  prefSheetHelp: 'Paste a public Google Sheet URL with chapter, verse, and extra columns (tags, audio_url, custom_hi, custom_en, notes).',
  btnConnectSheet: 'Connect & Merge Sheet',
  prefByokTitle: 'Optional Socratic Scholar API Key (BYOK)',
  prefByokHelp: '100% optional & stored only in your browser. Paste a free Gemini API key to ask grounded questions inside any Shloka Studio.',
  btnSaveKey: 'Save Key Locally',
  btnClearKey: 'Clear Key',
  prefBackupTitle: 'Personal Library Backup & Analytics',
  btnExportJson: 'Export JSON',
  btnImportJson: 'Import JSON',

  // Command Palette, Poster & Zen Modals
  cmdPlaceholder: 'Type verse (2.47), chapter (12), topic (karma), or view...',
  cmdNav: 'Navigate',
  cmdOpen: 'Open',
  cmdDismiss: 'Dismiss',
  posterTitle: 'Shloka Poster Studio v2',
  posterSub: 'Create shareable shloka quote cards · 1:1, 4:5, 9:16 & 16:9',
  posterTheme: 'Poster Theme',
  posterRatio: 'Aspect Ratio',
  posterIncludeTrans: 'Include Translation',
  posterOutline: 'Sanskrit Text Outline / Glow',
  posterWatermark: 'Custom Brand Footer',
  posterDownload: 'Download High-Res PNG',
  zenTanpura: 'Tanpura',
  zenRecite: 'Recite',
  zenExit: 'Exit Zen',
  zenPrev: 'Prev',
  zenNext: 'Next',
  zenStartTimer: 'Start Focus Timer',
  zenPauseTimer: 'Pause Timer',
  zenResumeTimer: 'Resume Timer',

  // Home & Chapter Views
  heroEyebrow: 'Free & Open Digital Scripture Library',
  heroDesc: 'Complete 18-chapter, 700-verse research platform featuring 20+ classical & modern commentaries, 12 Indian scripts, Sanskrit dictionary, concept knowledge graph, Tanpura drone, and an offline PWA vault.',
  btnStartReading: 'Start Reading',
  btnProHub: 'Pro Study Hub',
  btnSyncOffline: 'Sync Offline Vault',
  btnVaultReady: 'Vault Ready (100%)',
  kpiChapters: 'Chapters',
  kpiShlokas: 'Shlokas',
  kpiScripts: 'Indian Scripts',
  kpiStudied: 'Verses Studied',
  votdBadge: 'Verse of the Day',
  btnStudyShloka: 'Study Shloka',
  btnPoster: 'Poster',
  btnCopy: 'Copy',
  chaptersHeading: 'All 18 Chapters Directory',
  chaptersSub: 'Select any chapter to explore verses, speakers, 20+ commentaries, dictionary lookups, and exports.',
  chapterLabel: 'Chapter',
  verseLabel: 'Verse',
  versesLabel: 'Verses',
  studiedLabel: 'studied',
  btnStudyStudio: 'Study Studio',
  btnCompare: 'Compare',
  btnStudyArrow: 'Study →',
  btnPdfBooklet: 'PDF Booklet',
  btnObsidianZip: 'Obsidian ZIP',
  btnAnkiCsv: 'Anki CSV',
  allSpeakers: 'All Speakers',
  shownLabel: 'shown',
  commentariesCount: 'commentaries',
  acharyasLabel: 'Scholars',
  filterChapterPlaceholder: 'Filter chapter verses (verse #, Sanskrit, translation, tag)...',
  noMatchesTitle: 'No verses match your current filter',
  noMatchesSub: 'Try clearing filters or searching a different keyword.',

  // Study Studio
  homeBreadcrumb: 'Home',
  startOfGita: 'Start of Gita',
  endOfGita: 'End of Gita',
  tapWordHint: 'Tap any Sanskrit word for instant dictionary meaning · Swipe ← / → on mobile',
  chhandaLabel: 'Meter Cadence',
  btnReciteBoth: 'Recite + Meaning',
  btnSanskritAudio: 'Sanskrit',
  btnSheetAudio: 'Sheet Audio',
  btnLoop: 'Loop',
  btnBookmark: 'Bookmark',
  btnBookmarked: 'Bookmarked',
  btnAddFlashcard: '+ Flashcard',
  btnInFlashcards: 'In Flashcards',
  btnZenMode: 'Zen Mode',
  btnMemorize: 'Memorize',
  btnShare: 'Share',
  btnPrint: 'Print',
  sheetInsightsTitle: 'Connected Google Sheet Insights',
  sheetInsightsSub: 'Live custom metadata attached to this verse',
  commentariesHeading: 'Translations & Classical Commentaries',
  commentariesSub: 'All commentaries automatically adapt to your selected App Language. Tap Bio for scholar history.',
  tabAll: 'All',
  tabHindi: 'Hindi Original',
  tabEnglish: 'English Original',
  tabSanskrit: 'Sanskrit Original',
  btnBio: 'Bio',
  primaryBadge: 'Primary',
  translatorWidgetTitle: 'Extra Language Translator',
  translatorWidgetSub: 'Translate this verse into another language on demand (cached locally).',
  btnTranslate: 'Translate',
  scholarWidgetTitle: 'Socratic Shloka Scholar',
  scholarWidgetSub: 'Ask a question grounded strictly in this verse & its classical commentaries.',
  scholarPlaceholder: 'e.g., How does this apply to daily work?',
  scholarAskBtn: 'Ask Grounded Scholar',
  scholarConfigBtn: 'Configure Free Key in Settings',
  notesWidgetTitle: 'Personal Study Note',
  noteSaved: 'Saved locally',
  noteEmpty: 'No note yet',
  notePlaceholder: 'Write reflections, cross-references, or study highlights...',
  btnSaveNote: 'Save Note',
  btnClear: 'Clear',
  quickJumpTitle: 'Quick Jump',
  provenanceTitle: 'Verse Details',
  autoTranslatedFrom: 'Translated from',
  translatingText: 'Translating commentary...',
  showOriginal: 'Show Original',
  showTranslated: 'Show Translated',
  translationBlockLabel: 'Translation',
  commentaryBlockLabel: 'Commentary',

  // Comparator, Search, Library, Analytics & Pro Hub
  compareHeading: 'Parallel Scholar Comparator',
  compareSub: 'Compare any two scholars side-by-side in your App Language with word-level diff highlights.',
  btnWordDiff: 'Highlight Word Diff',
  leftScholar: 'Left Scholar',
  rightScholar: 'Right Scholar',
  diffTitle: 'Word-Level Phrasing Diff',
  diffRemoved: 'Removed',
  diffAdded: 'Added',
  searchHeading: 'Global Scripture Search',
  searchSub: 'Fuzzy search across Sanskrit, IAST, Hindi, English, and tags — or type a direct verse like 2.47.',
  searchPlaceholder: 'Try: karma, dharma, Arjuna, 2.47, yoga, surrender...',
  allScripts: 'All Scripts',
  allChapters: 'All 18 Chapters',
  matchesLabel: 'matches',
  indexedLabel: 'indexed',
  libraryHeading: 'Personal Open Library',
  librarySub: 'Zero login required — export bookmarks to PDF, Obsidian Markdown, Anki CSV, or share via QR link.',
  btnShareQr: 'Share QR Collection',
  btnJsonBackup: 'JSON Backup',
  tabBookmarks: 'Bookmarks',
  tabNotes: 'Study Notes',
  tabHistory: 'Recently Studied',
  analyticsHeading: 'Scripture Telemetry & Study Analytics',
  analyticsSub: 'Corpus distribution, commentator coverage, 365-day study heatmap, and chapter mastery.',
  heatmapTitle: '365-Day Study Activity Heatmap',
  chartDistTitle: 'Verses per Chapter vs. Studied',
  chartCommTitle: 'Commentator Coverage Matrix',
  masteryTitle: '18-Chapter Mastery Grid',
  proHubHeading: 'Pro Study Hub',
  proHubSub: 'Gita Compass, Concept Knowledge Graph, Kanthastha Memorizer, SM-2 Flashcards & Reading Plans.',
  tabCompass: 'Gita Compass',
  tabGraph: 'Knowledge Graph',
  tabMemorizer: 'Memorizer',
  tabFlashcards: 'SRS Flashcards',
  tabPlans: 'Reading Plans',
  tabShared: 'Shared Playlist',

  // Speakers
  speakerKrishna: 'Sri Krishna',
  speakerArjuna: 'Arjuna',
  speakerSanjaya: 'Sanjaya',
  speakerDhritarashtra: 'Dhritarashtra',
  langNameEn: 'English',
  langNameHi: 'Hindi',
  langNameSa: 'Sanskrit'
};

const HI = {
  brandTitle: 'श्रीमद्भगवद्गीता',
  brandSub: 'मुक्त शास्त्र पुस्तकालय',
  navChapters: 'अध्याय',
  navExplore: 'अन्वेषण',
  navProHub: 'अन्वेषण',
  navSearch: 'खोज',
  navCompare: 'तुलना',
  navLibrary: 'संग्रह',
  navAnalytics: 'विश्लेषण',
  searchPlaceholderShort: 'श्लोक या विषय खोजें...',
  vaultLabel: 'वॉल्ट',
  vaultOfflineReady: 'ऑफ़लाइन तैयार',
  footerTitle: 'श्रीमद्भगवद्गीता मुक्त डिजिटल पुस्तकालय',
  footerSub: 'निःशुल्क एवं मुक्त डिजिटल शास्त्र पुस्तकालय · कोई लॉगिन नहीं · ऑफ़लाइन उपलब्ध',
  kbdJump: 'त्वरित खोज',
  kbdPrevNext: 'पिछला/अगला',
  kbdZen: 'ध्यान कक्ष',
  kbdClose: 'बंद करें',

  settingsTitle: 'अध्ययन सेटिंग्स एवं वॉल्ट',
  settingsSub: 'तुरंत स्थानीय सेटिंग्स · ब्राउज़र में सुरक्षित',
  prefAppLang: 'ऐप और सामग्री की भाषा',
  prefAppLangHelp: 'पूरे ऐप, अध्याय सार और सभी टीकाओं को एक ही भाषा में बदलता है। मूल संस्कृत श्लोक सदैव सुरक्षित रहते हैं।',
  prefAutoTranslate: 'सभी टीकाओं का स्वतः अनुवाद करें',
  prefTheme: 'रंग थीम',
  themeAmoled: 'AMOLED काला',
  themeSepia: 'पांडुलिपि',
  themeLight: 'श्वेत',
  prefScript: 'संस्कृत श्लोक लिपि (12 लिपियाँ)',
  prefFontScale: 'अक्षर आकार',
  prefLayers: 'दृश्य अध्ययन परतें',
  layerSanskrit: 'मूल संस्कृत श्लोक',
  layerIast: 'IAST लिप्यंतरण (रोमन)',
  layerMeta: 'वक्ता और छन्द बैज',
  layerSheet: 'गूगल शीट अतिरिक्त डेटा (टैग / ऑडियो)',
  prefPrimaryScholar: 'प्रमुख अनुवादक / टीकाकार',
  prefTanpura: 'ध्यान तानपुरा स्वर',
  prefTanpuraHelp: 'एकाग्र पाठ के लिए निर्मित सा–प–सा तानपुरा ध्वनि (0 KB ऑडियो)।',
  btnStart: 'शुरू करें',
  btnStop: 'रोकें',
  prefVaultTitle: 'ऑफ़लाइन अध्ययन पुस्तकालय',
  prefVaultHelp: 'तुरंत ऑफ़लाइन अध्ययन और संपूर्ण खोज के लिए सभी 700 श्लोक अपने डिवाइस में सहेजें।',
  btnSyncVault: 'सभी 700 श्लोक सिंक करें',
  btnAllSynced: 'सभी 700 श्लोक सिंक हैं',
  prefSheetTitle: 'वैकल्पिक Google Sheet लिंक',
  prefSheetHelp: 'chapter, verse और अतिरिक्त कॉलम (tags, audio_url, custom_hi, notes) वाली सार्वजनिक शीट का लिंक जोड़ें।',
  btnConnectSheet: 'शीट जोड़ें और मर्ज करें',
  prefByokTitle: 'वैकल्पिक AI विद्वान कुंजी (BYOK)',
  prefByokHelp: 'पूर्णतः वैकल्पिक · केवल आपके ब्राउज़र में सुरक्षित। श्लोक पर प्रश्न पूछने हेतु निःशुल्क Gemini API कुंजी डालें।',
  btnSaveKey: 'कुंजी सहेजें',
  btnClearKey: 'कुंजी हटाएँ',
  prefBackupTitle: 'व्यक्तिगत संग्रह बैकअप एवं विश्लेषण',
  btnExportJson: 'JSON निर्यात',
  btnImportJson: 'JSON आयात',

  cmdPlaceholder: 'श्लोक (2.47), अध्याय (12), विषय (कर्म) या पेज लिखें...',
  cmdNav: 'चुनें',
  cmdOpen: 'खोलें',
  cmdDismiss: 'बंद करें',
  posterTitle: 'श्लोक पोस्टर स्टूडियो v2',
  posterSub: 'उच्च गुणवत्ता PNG निर्माण · 1:1, 4:5, 9:16 स्टोरी एवं 16:9',
  posterTheme: 'पोस्टर थीम',
  posterRatio: 'आकार अनुपात',
  posterIncludeTrans: 'अनुवाद शामिल करें',
  posterOutline: 'श्लोक आउटलाइन / उभार',
  posterWatermark: 'कस्टम ब्रांड फ़ुटर',
  posterDownload: 'उच्च गुणवत्ता PNG डाउनलोड करें',
  zenTanpura: 'तानपुरा',
  zenRecite: 'पाठ सुनें',
  zenExit: 'बाहर निकलें',
  zenPrev: 'पिछला',
  zenNext: 'अगला',
  zenStartTimer: 'ध्यान टाइमर शुरू करें',
  zenPauseTimer: 'टाइमर रोकें',
  zenResumeTimer: 'टाइमर पुनः चलाएँ',

  heroEyebrow: 'निःशुल्क एवं मुक्त डिजिटल शास्त्र पुस्तकालय',
  heroDesc: '18 अध्याय, 700 श्लोक, 20+ शास्त्रीय व आधुनिक टीकाएँ, 12 भारतीय लिपियाँ, संस्कृत शब्दकोश, ज्ञान ग्राफ़, तानपुरा और पूर्ण ऑफ़लाइन वॉल्ट वाला आधुनिक अध्ययन मंच।',
  btnStartReading: 'अध्ययन प्रारंभ करें',
  btnProHub: 'अन्वेषण केंद्र',
  btnSyncOffline: 'ऑफ़लाइन वॉल्ट सिंक करें',
  btnVaultReady: 'वॉल्ट तैयार (100%)',
  kpiChapters: 'अध्याय',
  kpiShlokas: 'श्लोक',
  kpiScripts: 'भारतीय लिपियाँ',
  kpiStudied: 'पढ़े गए श्लोक',
  votdBadge: 'आज का श्लोक',
  btnStudyShloka: 'श्लोक अध्ययन',
  btnPoster: 'पोस्टर',
  btnCopy: 'कॉपी',
  chaptersHeading: 'अध्याय निर्देशिका · सभी 18 अध्याय',
  chaptersSub: 'श्लोक, वक्ता, 20+ टीकाएँ, शब्दकोश और निर्यात सुविधाओं के लिए कोई भी अध्याय चुनें।',
  chapterLabel: 'अध्याय',
  verseLabel: 'श्लोक',
  versesLabel: 'श्लोक',
  studiedLabel: 'पढ़े गए',
  btnStudyStudio: 'अध्ययन स्टूडियो',
  btnCompare: 'तुलना',
  btnStudyArrow: 'अध्ययन →',
  btnPdfBooklet: 'PDF पुस्तिका',
  btnObsidianZip: 'Obsidian ZIP',
  btnAnkiCsv: 'Anki CSV',
  allSpeakers: 'सभी वक्ता',
  shownLabel: 'दर्शित',
  commentariesCount: 'टीकाएँ',
  acharyasLabel: 'आचार्य',
  filterChapterPlaceholder: 'अध्याय के श्लोक छानें (श्लोक संख्या, संस्कृत, अनुवाद, टैग)...',
  noMatchesTitle: 'कोई मेल खाता श्लोक नहीं मिला',
  noMatchesSub: 'फ़िल्टर हटाएँ या कोई अन्य शब्द खोजें।',

  homeBreadcrumb: 'मुख्य पृष्ठ',
  startOfGita: 'गीता आरंभ',
  endOfGita: 'गीता समाप्त',
  tapWordHint: 'संस्कृत शब्दकोश अर्थ हेतु किसी भी श्लोक शब्द पर क्लिक करें · मोबाइल पर बाएँ/दाएँ स्वाइप करें',
  chhandaLabel: 'छन्द मात्रा',
  btnReciteBoth: 'श्लोक + अर्थ सुनें',
  btnSanskritAudio: 'संस्कृत पाठ',
  btnSheetAudio: 'शीट ऑडियो',
  btnLoop: 'दोहराव',
  btnBookmark: 'बुकमार्क',
  btnBookmarked: 'बुकमार्क सुरक्षित',
  btnAddFlashcard: '+ फ़्लैशकार्ड',
  btnInFlashcards: 'फ़्लैशकार्ड में है',
  btnZenMode: 'ध्यान कक्ष',
  btnMemorize: 'कंठस्थ अभ्यास',
  btnShare: 'साझा करें',
  btnPrint: 'प्रिंट',
  sheetInsightsTitle: 'गूगल शीट विशेष टिप्पणियाँ',
  sheetInsightsSub: 'इस श्लोक से जुड़ा कस्टम डेटा',
  commentariesHeading: 'अनुवाद एवं शास्त्रीय भाष्य',
  commentariesSub: 'सभी टीकाएँ स्वतः आपकी चुनी हुई भाषा में परिवर्तित होती हैं। आचार्य परिचय हेतु "परिचय" दबाएँ।',
  tabAll: 'सभी',
  tabHindi: 'मूल हिन्दी',
  tabEnglish: 'मूल अंग्रेज़ी',
  tabSanskrit: 'मूल संस्कृत',
  btnBio: 'परिचय',
  primaryBadge: 'प्रमुख',
  translatorWidgetTitle: 'अतिरिक्त भाषा अनुवादक',
  translatorWidgetSub: 'इस श्लोक का किसी भी अन्य भाषा में तुरंत अनुवाद करें (स्थानीय रूप से सहेजा जाता है)।',
  btnTranslate: 'अनुवाद करें',
  scholarWidgetTitle: 'गीता प्रश्नोत्तर विद्वान',
  scholarWidgetSub: 'इसी श्लोक और इसकी टीकाओं के आधार पर प्रश्न पूछें।',
  scholarPlaceholder: 'जैसे: इस श्लोक का दैनिक जीवन में क्या उपयोग है?',
  scholarAskBtn: 'प्रश्न पूछें',
  scholarConfigBtn: 'सेटिंग्स में निःशुल्क कुंजी जोड़ें',
  notesWidgetTitle: 'व्यक्तिगत अध्ययन टिप्पणी',
  noteSaved: 'स्थानीय सुरक्षित',
  noteEmpty: 'कोई टिप्पणी नहीं',
  notePlaceholder: 'इस श्लोक पर अपने विचार, संदर्भ या मुख्य बिंदु लिखें...',
  btnSaveNote: 'टिप्पणी सहेजें',
  btnClear: 'साफ़ करें',
  quickJumpTitle: 'त्वरित श्लोक चयन',
  provenanceTitle: 'श्लोक विवरण',
  autoTranslatedFrom: 'अनुवादित स्रोत:',
  translatingText: 'टीका का अनुवाद हो रहा है...',
  showOriginal: 'मूल पाठ देखें',
  showTranslated: 'अनुवाद देखें',
  translationBlockLabel: 'अनुवाद',
  commentaryBlockLabel: 'व्याख्या / टीका',

  compareHeading: 'आचार्य समानांतर तुलना',
  compareSub: 'दो विद्वानों के अनुवादों की एक साथ अपनी भाषा में तुलना करें और शब्द-अंतर देखें।',
  btnWordDiff: 'शब्द-अंतर हाइलाइट करें',
  leftScholar: 'बायाँ विद्वान',
  rightScholar: 'दायाँ विद्वान',
  diffTitle: 'शब्द-स्तर अनुवाद अंतर',
  diffRemoved: 'हटाया गया',
  diffAdded: 'जोड़ा गया',
  searchHeading: 'संपूर्ण गीता खोज',
  searchSub: 'संस्कृत, हिन्दी, अंग्रेज़ी और टैग में खोजें — या सीधे 2.47 लिखें।',
  searchPlaceholder: 'खोजें: कर्म, धर्म, अर्जुन, 2.47, योग, ध्यान...',
  allScripts: 'सभी लिपियाँ',
  allChapters: 'सभी 18 अध्याय',
  matchesLabel: 'परिणाम',
  indexedLabel: 'सूचीबद्ध',
  libraryHeading: 'व्यक्तिगत मुक्त संग्रह',
  librarySub: 'बिना लॉगिन — बुकमार्क को PDF, Obsidian ZIP, Anki CSV या QR लिंक के रूप में साझा करें।',
  btnShareQr: 'QR संग्रह साझा करें',
  btnJsonBackup: 'JSON बैकअप',
  tabBookmarks: 'बुकमार्क',
  tabNotes: 'अध्ययन टिप्पणियाँ',
  tabHistory: 'हाल में पढ़े गए',
  analyticsHeading: 'शास्त्र विश्लेषण एवं अध्ययन प्रगति',
  analyticsSub: 'अध्याय वितरण, टीकाकार कवरेज, 365-दिवसीय हीटमैप और व्यक्तिगत प्रगति।',
  heatmapTitle: '365-दिवसीय अध्ययन गतिविधि हीटमैप',
  chartDistTitle: 'प्रति अध्याय श्लोक बनाम अध्ययन प्रगति',
  chartCommTitle: 'टीकाकार कवरेज तालिका',
  masteryTitle: '18-अध्याय प्रगति तालिका',
  proHubHeading: 'अन्वेषण एवं अभ्यास केंद्र',
  proHubSub: 'गीता दिशासूचक, अवधारणा ज्ञान ग्राफ़, कंठस्थ अभ्यास, SM-2 फ़्लैशकार्ड एवं पठन योजनाएँ।',
  tabCompass: 'गीता दिशासूचक',
  tabGraph: 'ज्ञान ग्राफ़',
  tabMemorizer: 'कंठस्थ अभ्यास',
  tabFlashcards: 'फ़्लैशकार्ड (SRS)',
  tabPlans: 'पठन योजनाएँ',
  tabShared: 'साझा संग्रह',

  speakerKrishna: 'श्रीकृष्ण',
  speakerArjuna: 'अर्जुन',
  speakerSanjaya: 'संजय',
  speakerDhritarashtra: 'धृतराष्ट्र',
  langNameEn: 'अंग्रेज़ी',
  langNameHi: 'हिन्दी',
  langNameSa: 'संस्कृत'
};

const GU = {
  brandTitle: 'શ્રીમદ્ભગવદ્ગીતા',
  brandSub: 'મુક્ત શાસ્ત્ર પુસ્તકાલય',
  navChapters: 'અધ્યાય',
  navExplore: 'અન્વેષણ',
  navProHub: 'પ્રો હબ',
  navSearch: 'શોધ',
  navCompare: 'તુલના',
  navLibrary: 'સંગ્રહ',
  navAnalytics: 'વિશ્લેષણ',
  searchPlaceholderShort: 'શ્લોક અથવા વિષય શોધો...',
  vaultLabel: 'વોલ્ટ',
  vaultOfflineReady: 'ઓફલાઇન તૈયાર',
  footerTitle: 'શ્રીમદ્ભગવદ્ગીતા મુક્ત ડિજિટલ પુસ્તકાલય',
  footerSub: 'મફત અને મુક્ત ડિજિટલ શાસ્ત્ર પુસ્તકાલય · લોગિન વિના · ઓફલાઇન ઉપલબ્ધ',
  kbdJump: 'ઝડપી શોધ',
  kbdPrevNext: 'પાછલો/આગળનો',
  kbdZen: 'ધ્યાન કક્ષ',
  kbdClose: 'બંધ કરો',

  settingsTitle: 'અભ્યાસ સેટિંગ્સ અને વોલ્ટ',
  settingsSub: 'ત્વરિત સ્થાનિક સેટિંગ્સ · બ્રાઉઝરમાં સુરક્ષિત',
  prefAppLang: 'એપ અને સામગ્રીની ભાષા',
  prefAppLangHelp: 'સમગ્ર સાઇટ, અધ્યાય સાર અને તમામ ટીકાઓને એક જ ભાષામાં બદલે છે. મૂળ સંસ્કૃત શ્લોક યથાવત રહે છે.',
  prefAutoTranslate: 'તમામ ટીકાઓનો આપમેળે અનુવાદ કરો',
  prefTheme: 'રંગ થીમ',
  themeAmoled: 'AMOLED કાળું',
  themeSepia: 'હસ્તપ્રત',
  themeLight: 'શ્વેત',
  prefScript: 'સંસ્કૃત શ્લોક લિપિ (12 લિપિઓ)',
  prefFontScale: 'અક્ષરનું કદ',
  prefLayers: 'દ્રશ્ય અભ્યાસ સ્તરો',
  layerSanskrit: 'મૂળ સંસ્કૃત શ્લોક',
  layerIast: 'IAST લિપ્યંતરણ (રોમન)',
  layerMeta: 'વક્તા અને છંદ બેજ',
  layerSheet: 'ગૂગલ શીટ વધારાનો ડેટા (ટેગ / ઓડિયો)',
  prefPrimaryScholar: 'મુખ્ય અનુવાદક / ટીકાકાર',
  prefTanpura: 'ધ્યાન તાનપુરા સૂર',
  prefTanpuraHelp: 'એકાગ્ર પઠન માટે નિર્મિત સા–પ–સા તાનપુરા ધ્વનિ (0 KB ઓડિયો).',
  btnStart: 'શરૂ કરો',
  btnStop: 'રોકો',
  prefVaultTitle: 'ઓફલાઇન અભ્યાસ પુસ્તકાલય',
  prefVaultHelp: 'તમામ 18 અધ્યાય અને 700 શ્લોકોને સંપૂર્ણ ઓફલાઇન વાંચન માટે સંગ્રહિત કરો.',
  btnSyncVault: 'તમામ 700 શ્લોકો સિંક કરો',
  btnAllSynced: 'તમામ 700 શ્લોકો સિંક છે',
  prefSheetTitle: 'વૈકલ્પિક Google Sheet લિંક',
  prefSheetHelp: 'chapter, verse અને વધારાની કોલમ (tags, audio_url, notes) ધરાવતી સાર્વજનિક શીટ જોડો.',
  btnConnectSheet: 'શીટ જોડો અને મર્જ કરો',
  prefByokTitle: 'વૈકલ્પિક AI વિદ્વાન કી (BYOK)',
  prefByokHelp: 'સંપૂર્ણ વૈકલ્પિક · માત્ર તમારા બ્રાઉઝરમાં સુરક્ષિત. શ્લોક પર પ્રશ્નો પૂછવા મફત Gemini API કી ઉમેરો.',
  btnSaveKey: 'કી સાચવો',
  btnClearKey: 'કી દૂર કરો',
  prefBackupTitle: 'વ્યક્તિગત સંગ્રહ બેકઅપ અને વિશ્લેષણ',
  btnExportJson: 'JSON નિકાસ',
  btnImportJson: 'JSON આયાત',

  cmdPlaceholder: 'શ્લોક (2.47), અધ્યાય (12), વિષય (કર્મ) લખો...',
  cmdNav: 'પસંદ કરો',
  cmdOpen: 'ખોલો',
  cmdDismiss: 'બંધ કરો',
  posterTitle: 'શ્લોક પોસ્ટર સ્ટુડિયો v2',
  posterSub: 'હાઇ-રિઝોલ્યુશન PNG · 1:1, 4:5, 9:16 સ્ટોરી અને 16:9',
  posterTheme: 'પોસ્ટર થીમ',
  posterRatio: 'માપ ગુણોત્તર',
  posterIncludeTrans: 'અનુવાદ સામેલ કરો',
  posterOutline: 'શ્લોક આઉટલાઇન / ચમક',
  posterWatermark: 'કસ્ટમ બ્રાન્ડ ફૂટર',
  posterDownload: 'હાઇ-રેઝ PNG ડાઉનલોડ કરો',
  zenTanpura: 'તાનપુરા',
  zenRecite: 'પઠન સાંભળો',
  zenExit: 'બહાર નીકળો',
  zenPrev: 'પાછલો',
  zenNext: 'આગળનો',
  zenStartTimer: 'ફોકસ ટાઇમર શરૂ કરો',
  zenPauseTimer: 'ટાઇમર થોભાવો',
  zenResumeTimer: 'ફરી શરૂ કરો',

  heroEyebrow: 'મફત અને મુક્ત ડિજિટલ શાસ્ત્ર પુસ્તકાલય',
  heroDesc: '18 અધ્યાય, 700 શ્લોકો, 20+ શાસ્ત્રીય અને આધુનિક ટીકાઓ, 12 ભારતીય લિપિઓ, સંસ્કૃત શબ્દકોશ, જ્ઞાન ગ્રાફ, તાનપુરા અને સંપૂર્ણ ઓફલાઇન વોલ્ટ.',
  btnStartReading: 'વાંચન શરૂ કરો',
  btnProHub: 'પ્રો અભ્યાસ કેન્દ્ર',
  btnSyncOffline: 'ઓફલાઇન વોલ્ટ સિંક કરો',
  btnVaultReady: 'વોલ્ટ તૈયાર (100%)',
  kpiChapters: 'અધ્યાય',
  kpiShlokas: 'શ્લોકો',
  kpiScripts: 'ભારતીય લિપિઓ',
  kpiStudied: 'અભ્યાસ કરેલ શ્લોકો',
  votdBadge: 'આજનો શ્લોક',
  btnStudyShloka: 'શ્લોક અભ્યાસ',
  btnPoster: 'પોસ્ટર',
  btnCopy: 'કોપી',
  chaptersHeading: 'અધ્યાય સૂચિ · તમામ 18 અધ્યાય',
  chaptersSub: 'શ્લોકો, વક્તા, 20+ ટીકાઓ, શબ્દકોશ અને નિકાસ માટે કોઈપણ અધ્યાય પસંદ કરો.',
  chapterLabel: 'અધ્યાય',
  verseLabel: 'શ્લોક',
  versesLabel: 'શ્લોકો',
  studiedLabel: 'વાંચેલા',
  btnStudyStudio: 'અભ્યાસ સ્ટુડિયો',
  btnCompare: 'તુલના',
  btnStudyArrow: 'અભ્યાસ →',
  btnPdfBooklet: 'PDF પુસ્તિકા',
  btnObsidianZip: 'Obsidian ZIP',
  btnAnkiCsv: 'Anki CSV',
  allSpeakers: 'તમામ વક્તા',
  shownLabel: 'દર્શાવેલ',
  commentariesCount: 'ટીકાઓ',
  acharyasLabel: 'આચાર્યો',
  filterChapterPlaceholder: 'અધ્યાયના શ્લોકો શોધો (નંબર, સંસ્કૃત, અનુવાદ, ટેગ)...',
  noMatchesTitle: 'કોઈ મેળ ખાતો શ્લોક મળ્યો નથી',
  noMatchesSub: 'ફિલ્ટર દૂર કરો અથવા બીજો શબ્દ શોધો.',

  homeBreadcrumb: 'મુખ્ય પૃષ્ઠ',
  startOfGita: 'ગીતા આરંભ',
  endOfGita: 'ગીતા સમાપ્ત',
  tapWordHint: 'સંસ્કૃત શબ્દકોશ અર્થ માટે કોઈપણ શબ્દ પર ક્લિક કરો · મોબાઇલ પર ડાબે/જમણે સ્વાઇપ કરો',
  chhandaLabel: 'છંદ માત્રા',
  btnReciteBoth: 'શ્લોક + અર્થ સાંભળો',
  btnSanskritAudio: 'સંસ્કૃત પઠન',
  btnSheetAudio: 'શીટ ઓડિયો',
  btnLoop: 'પુનરાવર્તન',
  btnBookmark: 'બુકમાર્ક',
  btnBookmarked: 'બુકમાર્ક કરેલ',
  btnAddFlashcard: '+ ફ્લેશકાર્ડ',
  btnInFlashcards: 'ફ્લેશકાર્ડમાં છે',
  btnZenMode: 'ધ્યાન કક્ષ',
  btnMemorize: 'કંઠસ્થ અભ્યાસ',
  btnShare: 'શેર કરો',
  btnPrint: 'પ્રિન્ટ',
  sheetInsightsTitle: 'ગૂગલ શીટ વિશેષ નોંધો',
  sheetInsightsSub: 'આ શ્લોક સાથે જોડાયેલ કસ્ટમ ડેટા',
  commentariesHeading: 'અનુવાદ અને શાસ્ત્રીય ભાષ્યો',
  commentariesSub: 'તમામ ટીકાઓ આપમેળે તમારી પસંદ કરેલી ભાષામાં અનુવાદિત થાય છે.',
  tabAll: 'તમામ',
  tabHindi: 'મૂળ હિન્દી',
  tabEnglish: 'મૂળ અંગ્રેજી',
  tabSanskrit: 'મૂળ સંસ્કૃત',
  btnBio: 'પરિચય',
  primaryBadge: 'મુખ્ય',
  translatorWidgetTitle: 'વધારાની ભાષા અનુવાદક',
  translatorWidgetSub: 'આ શ્લોકનો અન્ય કોઈ ભાષામાં ત્વરિત અનુવાદ કરો.',
  btnTranslate: 'અનુવાદ કરો',
  scholarWidgetTitle: 'ગીતા પ્રશ્નોત્તરી વિદ્વાન',
  scholarWidgetSub: 'આ શ્લોક અને તેની ટીકાઓના આધારે પ્રશ્ન પૂછો.',
  scholarPlaceholder: 'દા.ત., દૈનિક જીવનમાં આનો ઉપયોગ કેવી રીતે થાય?',
  scholarAskBtn: 'પ્રશ્ન પૂછો',
  scholarConfigBtn: 'સેટિંગ્સમાં મફત કી ઉમેરો',
  notesWidgetTitle: 'વ્યક્તિગત અભ્યાસ નોંધ',
  noteSaved: 'સ્થાનિક સાચવેલ',
  noteEmpty: 'કોઈ નોંધ નથી',
  notePlaceholder: 'આ શ્લોક અંગે તમારા વિચારો કે નોંધ લખો...',
  btnSaveNote: 'નોંધ સાચવો',
  btnClear: 'સાફ કરો',
  quickJumpTitle: 'ઝડપી શ્લોક પસંદગી',
  provenanceTitle: 'શ્લોક વિગત',
  autoTranslatedFrom: 'અનુવાદિત સ્રોત:',
  translatingText: 'ટીકાનો અનુવાદ થઈ રહ્યો છે...',
  showOriginal: 'મૂળ પાઠ જુઓ',
  showTranslated: 'અનુવાદ જુઓ',
  translationBlockLabel: 'અનુવાદ',
  commentaryBlockLabel: 'વ્યાખ્યા / ટીકા',

  compareHeading: 'આચાર્ય સમાંતર તુલના',
  compareSub: 'બે વિદ્વાનોના અનુવાદોની એકસાથે તમારી ભાષામાં તુલના કરો અને શબ્દ-તફાવત જુઓ.',
  btnWordDiff: 'શબ્દ-તફાવત દર્શાવો',
  leftScholar: 'ડાબો વિદ્વાન',
  rightScholar: 'જમણો વિદ્વાન',
  diffTitle: 'શબ્દ-સ્તર અનુવાદ તફાવત',
  diffRemoved: 'દૂર કરેલ',
  diffAdded: 'ઉમેરેલ',
  searchHeading: 'સંપૂર્ણ ગીતા શોધ',
  searchSub: 'સંસ્કૃત, હિન્દી, અંગ્રેજી અને ટેગમાં શોધો — અથવા સીધું 2.47 લખો.',
  searchPlaceholder: 'શોધો: કર્મ, ધર્મ, અર્જુન, 2.47, યોગ...',
  allScripts: 'તમામ લિપિઓ',
  allChapters: 'તમામ 18 અધ્યાય',
  matchesLabel: 'પરિણામો',
  indexedLabel: 'સૂચિબદ્ધ',
  libraryHeading: 'વ્યક્તિગત મુક્ત સંગ્રહ',
  librarySub: 'લોગિન વિના — બુકમાર્કને PDF, Obsidian ZIP, Anki CSV અથવા QR લિંક તરીકે શેર કરો.',
  btnShareQr: 'QR સંગ્રહ શેર કરો',
  btnJsonBackup: 'JSON બેકઅપ',
  tabBookmarks: 'બુકમાર્ક',
  tabNotes: 'અભ્યાસ નોંધો',
  tabHistory: 'તાજેતરમાં વાંચેલા',
  analyticsHeading: 'શાસ્ત્ર વિશ્લેષણ અને અભ્યાસ પ્રગતિ',
  analyticsSub: 'અધ્યાય વિતરણ, ટીકાકાર કવરેજ, 365-દિવસનો હીટમેપ અને પ્રગતિ.',
  heatmapTitle: '365-દિવસની અભ્યાસ પ્રવૃત્તિ હીટમેપ',
  chartDistTitle: 'અધ્યાય દીઠ શ્લોકો વિરુદ્ધ અભ્યાસ',
  chartCommTitle: 'ટીકાકાર કવરેજ',
  masteryTitle: '18-અધ્યાય પ્રગતિ',
  proHubHeading: 'પ્રો અભ્યાસ કેન્દ્ર',
  proHubSub: 'ગીતા દિશાસૂચક, જ્ઞાન ગ્રાફ, કંઠસ્થ અભ્યાસ, SM-2 ફ્લેશકાર્ડ અને વાંચન યોજનાઓ.',
  tabCompass: 'ગીતા દિશાસૂચક',
  tabGraph: 'જ્ઞાન ગ્રાફ',
  tabMemorizer: 'કંઠસ્થ અભ્યાસ',
  tabFlashcards: 'ફ્લેશકાર્ડ (SRS)',
  tabPlans: 'વાંચન યોજનાઓ',
  tabShared: 'શેર કરેલ સંગ્રહ',

  speakerKrishna: 'શ્રીકૃષ્ણ',
  speakerArjuna: 'અર્જુન',
  speakerSanjaya: 'સંજય',
  speakerDhritarashtra: 'ધૃતરાષ્ટ્ર',
  langNameEn: 'અંગ્રેજી',
  langNameHi: 'હિન્દી',
  langNameSa: 'સંસ્કૃત'
};

const NATIVE_PACKS = { en: EN, hi: HI, gu: GU };
const dynamicPacks = new Map();

let activeLangCode = 'en';

/* ==========================================================================
   Device Language Detection & Active Language State
   ========================================================================== */
const TIMEZONE_TO_COUNTRY = {
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Kathmandu': 'NP',
  'Asia/Katmandu': 'NP',
  'Asia/Dhaka': 'BD',
  'Asia/Tokyo': 'JP',
  'Europe/London': 'GB',
  'Europe/Dublin': 'IE',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Vienna': 'AT',
  'Europe/Madrid': 'ES',
  'Atlantic/Canary': 'ES',
  'Europe/Moscow': 'RU',
  'Europe/Samara': 'RU',
  'Asia/Yekaterinburg': 'RU',
  'Asia/Novosibirsk': 'RU',
  'Asia/Vladivostok': 'RU',
  'Europe/Minsk': 'BY',
  'Asia/Riyadh': 'SA',
  'Asia/Dubai': 'AE',
  'Asia/Kuwait': 'KW',
  'Asia/Qatar': 'QA',
  'Asia/Bahrain': 'BH',
  'Asia/Muscat': 'OM',
  'Africa/Cairo': 'EG',
  'Asia/Amman': 'JO',
  'Asia/Baghdad': 'IQ',
  'Africa/Casablanca': 'MA',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
  'America/Detroit': 'US',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Edmonton': 'CA',
  'America/Winnipeg': 'CA',
  'America/Halifax': 'CA',
  'America/Mexico_City': 'MX',
  'America/Monterrey': 'MX',
  'America/Cancun': 'MX',
  'America/Tijuana': 'MX',
  'America/Bogota': 'CO',
  'America/Lima': 'PE',
  'America/Santiago': 'CL',
  'America/Caracas': 'VE',
  'America/Guayaquil': 'EC',
  'America/Montevideo': 'UY',
  'America/La_Paz': 'BO',
  'America/Asuncion': 'PY',
  'America/Guatemala': 'GT',
  'America/Costa_Rica': 'CR',
  'America/Panama': 'PA',
  'America/Havana': 'CU',
  'America/Santo_Domingo': 'DO',
  'Asia/Singapore': 'SG',
  'Pacific/Auckland': 'NZ'
};

const COUNTRY_TO_LANG = {
  IN: 'hi',
  NP: 'hi',
  BD: 'bn',
  US: 'en',
  GB: 'en',
  CA: 'en',
  AU: 'en',
  NZ: 'en',
  IE: 'en',
  SG: 'en',
  ES: 'es',
  MX: 'es',
  AR: 'es',
  CO: 'es',
  PE: 'es',
  CL: 'es',
  VE: 'es',
  EC: 'es',
  UY: 'es',
  BO: 'es',
  PY: 'es',
  GT: 'es',
  CR: 'es',
  PA: 'es',
  CU: 'es',
  DO: 'es',
  FR: 'fr',
  DE: 'de',
  AT: 'de',
  JP: 'ja',
  RU: 'ru',
  BY: 'ru',
  SA: 'ar',
  AE: 'ar',
  KW: 'ar',
  QA: 'ar',
  BH: 'ar',
  OM: 'ar',
  EG: 'ar',
  JO: 'ar',
  IQ: 'ar',
  MA: 'ar'
};

export function detectUserCountry() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (TIMEZONE_TO_COUNTRY[tz]) return TIMEZONE_TO_COUNTRY[tz];
    if (tz.startsWith('America/Argentina/')) return 'AR';
    if (tz.startsWith('America/Indiana/') || tz.startsWith('America/Kentucky/')) return 'US';
    if (tz.startsWith('Australia/')) return 'AU';
  } catch {
    // Fallback to browser locale region
  }

  const candidates = Array.isArray(navigator.languages) && navigator.languages.length
    ? navigator.languages
    : [navigator.language || ''];

  for (const raw of candidates) {
    const parts = String(raw || '').split(/[-_]/);
    if (parts.length >= 2) {
      const region = parts[parts.length - 1].toUpperCase();
      if (COUNTRY_TO_LANG[region]) return region;
    }
  }
  return '';
}

export function detectDeviceLanguage() {
  // 1. Country-wise default (India -> Hindi, US/UK/AU -> English, Spain/LatAm -> Spanish, etc.)
  const country = detectUserCountry();
  if (country && COUNTRY_TO_LANG[country] && SUPPORTED_CODES.has(COUNTRY_TO_LANG[country])) {
    return COUNTRY_TO_LANG[country];
  }

  // 2. Fallback to browser language preference
  const candidates = Array.isArray(navigator.languages) && navigator.languages.length
    ? navigator.languages
    : [navigator.language || 'en'];

  for (const raw of candidates) {
    const base = String(raw || '').toLowerCase().split(/[-_]/)[0];
    if (SUPPORTED_CODES.has(base)) return base;
  }
  return 'en';
}

export function resolveAppLanguage(prefValue = 'auto') {
  if (!prefValue || prefValue === 'auto') {
    return detectDeviceLanguage();
  }
  return SUPPORTED_CODES.has(prefValue) ? prefValue : 'en';
}

export function getActiveLang() {
  return activeLangCode;
}

export function getActiveLangMeta() {
  return APP_LANGUAGES.find((l) => l.code === activeLangCode) || APP_LANGUAGES[1];
}

export function getPreferredCommentatorForLang(langCode) {
  if (langCode === 'hi') return 'tej';
  return 'siva'; // Best clean English base for English & other translated languages
}

export function t(key, fallback = '') {
  const native = NATIVE_PACKS[activeLangCode];
  if (native && native[key]) return native[key];

  const dyn = dynamicPacks.get(activeLangCode);
  if (dyn && dyn[key]) return dyn[key];

  return EN[key] || fallback || key;
}

export function translateSpeakerName(canonicalName) {
  if (canonicalName === 'Sri Krishna') return t('speakerKrishna');
  if (canonicalName === 'Arjuna') return t('speakerArjuna');
  if (canonicalName === 'Sanjaya') return t('speakerSanjaya');
  if (canonicalName === 'Dhritarashtra') return t('speakerDhritarashtra');
  return canonicalName;
}

export function translateSourceLangName(code) {
  if (code === 'hi') return t('langNameHi');
  if (code === 'sa') return t('langNameSa');
  return t('langNameEn');
}

/* ==========================================================================
   Dual-Provider Chunked CORS Translation Pipeline (Google GTX + MyMemory)
   ========================================================================== */
const memTransCache = new Map();
const inFlightTrans = new Map();
const browserTranslators = new Map();

// Concurrency queue (max 2 simultaneous calls with gentle pacing to avoid 429 blocks)
const transQueue = [];
let activeWorkers = 0;
const MAX_TRANS_CONCURRENCY = 2;

// Session circuit-breakers (prevent console CORS spam if a provider blocks or rate-limits)
let gtxBlockedUntil = 0;
let myMemoryBlockedUntil = 0;

function enqueueTranslationTask(fn) {
  return new Promise((resolve, reject) => {
    transQueue.push({ fn, resolve, reject });
    drainQueue();
  });
}

function drainQueue() {
  while (activeWorkers < MAX_TRANS_CONCURRENCY && transQueue.length > 0) {
    const job = transQueue.shift();
    activeWorkers++;
    Promise.resolve()
      .then(job.fn)
      .then(job.resolve, job.reject)
      .finally(() => {
        setTimeout(() => {
          activeWorkers--;
          drainQueue();
        }, 120);
      });
  }
}

function splitTextIntoChunks(text, maxChars = 420) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const chunks = [];
  const paragraphs = clean.split(/\n+/);
  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      chunks.push(para);
      continue;
    }
    const sentences = para.split(/(?<=[।.!?])\s+/);
    let buf = '';
    for (const sent of sentences) {
      if ((buf + ' ' + sent).trim().length <= maxChars) {
        buf = (buf ? `${buf} ${sent}` : sent).trim();
      } else {
        if (buf) chunks.push(buf);
        if (sent.length <= maxChars) {
          buf = sent;
        } else {
          const words = sent.split(/\s+/);
          let wBuf = '';
          for (const w of words) {
            if ((wBuf + ' ' + w).trim().length <= maxChars) {
              wBuf = wBuf ? `${wBuf} ${w}` : w;
            } else {
              if (wBuf) chunks.push(wBuf);
              wBuf = w;
            }
          }
          buf = wBuf;
        }
      }
    }
    if (buf) chunks.push(buf);
  }
  return chunks;
}

function isValidTranslationOutput(text) {
  const tOut = String(text || '').trim();
  if (!tOut) return false;
  if (/MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID LANGUAGE PAIR|PLEASE SELECT TWO DISTINCT/i.test(tOut)) {
    return false;
  }
  return true;
}

// Tier 1: Built-in Chrome/Edge On-Device Translator API (0 network, 0 CORS)
async function tryBrowserTranslator(chunk, sourceLang, targetLang) {
  const api = typeof self !== 'undefined' ? self.Translator : null;
  if (!api || typeof api.create !== 'function') return null;
  const sl = sourceLang === 'sa' || sourceLang === 'auto' ? 'en' : sourceLang;
  if (sl === targetLang) return chunk;
  const pairKey = `${sl}->${targetLang}`;
  try {
    let inst = browserTranslators.get(pairKey);
    if (inst === false) return null;
    if (!inst) {
      if (typeof api.availability === 'function') {
        const avail = await api.availability({ sourceLanguage: sl, targetLanguage: targetLang });
        if (avail === 'unavailable') {
          browserTranslators.set(pairKey, false);
          return null;
        }
      }
      inst = await api.create({ sourceLanguage: sl, targetLanguage: targetLang });
      browserTranslators.set(pairKey, inst);
    }
    const out = await inst.translate(chunk);
    return isValidTranslationOutput(out) ? out.trim() : null;
  } catch {
    browserTranslators.set(pairKey, false);
    return null;
  }
}

// Tier 2: MyMemory CORS API (Guaranteed Access-Control-Allow-Origin: *, 50k chars/day)
async function fetchMyMemory(chunk, sourceLang, targetLang) {
  if (Date.now() < myMemoryBlockedUntil) throw new Error('MyMemory paused');
  const sl = sourceLang === 'sa' ? 'hi' : (sourceLang === 'auto' || !sourceLang ? 'en' : sourceLang);
  if (sl === targetLang) return chunk;

  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=${encodeURIComponent(sl)}|${encodeURIComponent(targetLang)}&de=archive@thegopal.com`;
  const res = await fetch(url);
  if (res.status === 429) {
    myMemoryBlockedUntil = Date.now() + 10 * 60 * 1000;
    throw new Error('MyMemory 429');
  }
  if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
  const data = await res.json();
  const out = data?.responseData?.translatedText;
  if (!isValidTranslationOutput(out)) {
    if (/MYMEMORY WARNING/i.test(String(out || ''))) {
      myMemoryBlockedUntil = Date.now() + 30 * 60 * 1000;
    }
    throw new Error('Invalid MyMemory output');
  }
  return out.trim();
}

// Tier 3: Google GTX fallback with strict 1-strike 15-min circuit breaker (zero CORS spam)
async function fetchGoogleGtx(chunk, sourceLang, targetLang) {
  if (Date.now() < gtxBlockedUntil) throw new Error('GTX circuit open');
  const sl = sourceLang === 'sa' ? 'auto' : (sourceLang || 'auto');
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(chunk)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      if (res.status === 429 || res.status === 403) gtxBlockedUntil = Date.now() + 15 * 60 * 1000;
      throw new Error(`GTX HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!Array.isArray(data?.[0])) throw new Error('Invalid GTX response');
    return data[0].map((seg) => seg?.[0] || '').join('').trim();
  } catch (err) {
    // CORS or network block -> open circuit immediately so console stays clean
    gtxBlockedUntil = Date.now() + 15 * 60 * 1000;
    throw err;
  }
}

async function translateChunk(chunk, sourceLang, targetLang) {
  const nativeHit = await tryBrowserTranslator(chunk, sourceLang, targetLang);
  if (nativeHit) return nativeHit;

  try {
    return await fetchMyMemory(chunk, sourceLang, targetLang);
  } catch {
    return await fetchGoogleGtx(chunk, sourceLang, targetLang);
  }
}

/**
 * Translates any text (commentary, summary, label) with permanent IndexedDB caching.
 * Skips network calls when sourceLang === targetLang.
 */
export async function translateContent(text, sourceLang, targetLang, cacheKey = '') {
  const clean = String(text || '').trim();
  if (!clean) return { text: '', translated: false, fromCache: true };
  if (!targetLang || sourceLang === targetLang) {
    return { text: clean, translated: false, fromCache: true };
  }

  const fullMemKey = `${cacheKey || clean.slice(0, 80)}::${targetLang}`;
  if (memTransCache.has(fullMemKey)) {
    return { text: memTransCache.get(fullMemKey), translated: true, fromCache: true };
  }

  if (cacheKey) {
    const dbHit = await getCachedTranslation(cacheKey, targetLang).catch(() => null);
    if (dbHit?.text && isValidTranslationOutput(dbHit.text)) {
      memTransCache.set(fullMemKey, dbHit.text);
      return { text: dbHit.text, translated: true, fromCache: true };
    }
  }

  if (inFlightTrans.has(fullMemKey)) {
    return inFlightTrans.get(fullMemKey);
  }

  const promise = enqueueTranslationTask(async () => {
    const chunks = splitTextIntoChunks(clean, 420);
    const translatedParts = [];
    for (const chunk of chunks) {
      const part = await translateChunk(chunk, sourceLang, targetLang);
      translatedParts.push(part);
    }
    const finalOutput = translatedParts.join('\n');
    if (!isValidTranslationOutput(finalOutput)) {
      throw new Error('Translation temporarily unavailable');
    }
    memTransCache.set(fullMemKey, finalOutput);
    if (cacheKey && finalOutput) {
      await saveCachedTranslation(cacheKey, targetLang, finalOutput).catch(() => {});
    }
    return { text: finalOutput, translated: true, fromCache: false };
  });

  inFlightTrans.set(fullMemKey, promise);
  try {
    return await promise;
  } finally {
    inFlightTrans.delete(fullMemKey);
  }
}

/* ==========================================================================
   Dynamic UI Pack Loader (For Languages Beyond Native EN/HI/GU)
   ========================================================================== */
export async function setActiveLanguage(prefValue = 'auto') {
  const resolved = resolveAppLanguage(prefValue);
  activeLangCode = resolved;

  const meta = getActiveLangMeta();
  document.documentElement.lang = resolved;
  document.documentElement.dir = meta?.rtl ? 'rtl' : 'ltr';

  if (NATIVE_PACKS[resolved]) {
    applyStaticI18n();
    return resolved;
  }

  // Check localStorage cached UI pack first
  const lsKey = `${UI_CACHE_PREFIX}${resolved}`;
  try {
    const cachedJson = localStorage.getItem(lsKey);
    if (cachedJson) {
      const parsed = JSON.parse(cachedJson);
      if (parsed && Object.keys(parsed).length >= Object.keys(EN).length - 5) {
        dynamicPacks.set(resolved, parsed);
        applyStaticI18n();
        return resolved;
      }
    }
  } catch {
    // Proceed to translate UI pack
  }

  // Translate UI strings cleanly in compact newline batches (~4 requests total, cached permanently)
  const keys = Object.keys(EN);
  const pack = {};
  const BATCH_SIZE = 28;

  for (let i = 0; i < keys.length; i += BATCH_SIZE) {
    const sliceKeys = keys.slice(i, i + BATCH_SIZE);
    const joined = sliceKeys.map((k) => EN[k].replace(/\n/g, ' ')).join('\n');
    try {
      const translatedBlock = await translateChunk(joined, 'en', resolved);
      const lines = translatedBlock.split('\n');
      sliceKeys.forEach((k, idx) => {
        pack[k] = (lines[idx] || EN[k]).trim();
      });
    } catch {
      sliceKeys.forEach((k) => {
        pack[k] = EN[k];
      });
    }
  }

  dynamicPacks.set(resolved, pack);
  try {
    localStorage.setItem(lsKey, JSON.stringify(pack));
  } catch {
    // Ignore quota limits
  }

  applyStaticI18n();
  return resolved;
}

/* ==========================================================================
   Apply i18n to Static App Shell (index.html data-i18n attributes)
   ========================================================================== */
export function applyStaticI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key, el.textContent);
  });

  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key, el.getAttribute('placeholder') || ''));
  });
}

/* ==========================================================================
   Lazy Viewport Auto-Translator (IntersectionObserver + Show Original Toggle)
   ========================================================================== */
export function observeAutoTranslations(rootContainer, targetLang, enabled = true) {
  if (!rootContainer || !enabled || !targetLang) return () => {};

  const targets = [...rootContainer.querySelectorAll('[data-auto-translate]')];
  if (targets.length === 0) return () => {};

  const processed = new WeakSet();

  async function processElement(el) {
    if (processed.has(el)) return;
    processed.add(el);

    const srcLang = el.dataset.srcLang || 'en';
    const cacheKey = el.dataset.cacheKey || '';
    const originalText = el.dataset.origText || el.textContent || '';

    if (!originalText.trim() || srcLang === targetLang) return;

    const statusSlot = el.parentElement?.querySelector('[data-trans-status]');
    if (statusSlot) {
      statusSlot.innerHTML = `<span class="pref-help" style="font-size:0.74rem;">${t('translatingText')}</span>`;
    }

    try {
      const res = await translateContent(originalText, srcLang, targetLang, cacheKey);
      if (!el.isConnected) return;

      el.textContent = res.text;
      el.dataset.translatedText = res.text;
      el.dataset.showingOriginal = '0';

      if (statusSlot) {
        statusSlot.innerHTML = `
          <span class="badge" style="font-size:0.68rem;">${t('autoTranslatedFrom')} ${translateSourceLangName(srcLang)}</span>
          <button type="button" class="wiki-link-btn" data-toggle-orig-btn style="font-size:0.72rem;">${t('showOriginal')}</button>
        `;
        const toggleBtn = statusSlot.querySelector('[data-toggle-orig-btn]');
        toggleBtn?.addEventListener('click', () => {
          const isOrig = el.dataset.showingOriginal === '1';
          if (isOrig) {
            el.textContent = el.dataset.translatedText;
            el.dataset.showingOriginal = '0';
            toggleBtn.textContent = t('showOriginal');
          } else {
            el.textContent = originalText;
            el.dataset.showingOriginal = '1';
            toggleBtn.textContent = t('showTranslated');
          }
        });
      }
    } catch {
      if (statusSlot) statusSlot.innerHTML = '';
    }
  }

  if (typeof IntersectionObserver === 'undefined') {
    targets.forEach((el) => processElement(el));
    return () => {};
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          observer.unobserve(entry.target);
          processElement(entry.target);
        }
      }
    },
    { rootMargin: '220px 0px' }
  );

  targets.forEach((el) => observer.observe(el));
  return () => observer.disconnect();
}