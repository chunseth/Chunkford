import {
  bookNames, dailyVerse, dayNumber, findVerses, loadTranslation, planChapters, plans,
  rangeLabel, readData, referenceLabel, studyNotes, testaments, topics, translations,
} from './scripture.mjs';

const icons = {
  book: '<path d="M12 6c-3-2-6-2.5-9-1.5V19c3-1 6-.5 9 1.5 3-2 6-2.5 9-1.5V4.5c-3-1-6-.5-9 1.5v14.5"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2 5.6-5.6 2 2-5.6 5.6-2Z"/>',
  calendar: '<rect x="3.5" y="5.5" width="17" height="15" rx="2"/><path d="M7.5 3v5m9-5v5m-13 2.5h17M8 15h2m4 0h2"/>',
  bookmark: '<path d="M6 4h12v16l-6-4-6 4V4Z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.2 15.2 4.3 4.3"/>',
  settings: '<path d="M4 7h5m4 0h7M4 17h9m4 0h3"/><circle cx="11" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
  'arrow-right': '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  'arrow-left': '<path d="M20 12H5m6-6-6 6 6 6"/>',
  'arrow-up': '<path d="M12 20V5m-6 6 6-6 6 6"/>',
  'arrow-down': '<path d="M12 4v15m-6-6 6 6 6-6"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'chevron-right': '<path d="m9 6 6 6-6 6"/>',
  volume: '<path d="M11 5 6 9H3v6h3l5 4V5Zm4 4a4 4 0 0 1 0 6m2.5-8.5a8 8 0 0 1 0 11"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
  study: '<rect x="4.5" y="3.5" width="15" height="17" rx="2"/><path d="M8.5 8h7m-7 4h7m-7 4h4"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4M7 11H4v9h16v-9h-3"/>',
  install: '<rect x="6" y="2.5" width="12" height="19" rx="2"/><path d="M12 7.5v7m-3.5-3.5h7M11 18h2"/>',
  scroll: '<path d="M12 4v14m-4-4 4 4 4-4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  remove: '<path d="M4 7h16M9 7V4h6v3m3 0-.8 13H6.8L6 7m4 4v5m4-5v5"/>',
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const track = $('#verse-track');
const dialog = $('#dialog');
const dialogContent = $('#dialog-content');
const storageKey = 'chunkford.bible.v1';
const defaultVerse = 'JOH.1.5';
const standaloneMode = matchMedia('(display-mode: standalone)');
const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => standaloneMode.matches || navigator.standalone === true;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

const defaultState = {
  translation: 'web', last: defaultVerse, saved: [], notes: {}, days: [], plans: {},
  theme: 'system', backdrop: 'photo', textScale: '1', rate: '1', autoplay: false,
};

function loadState() {
  try {
    return { ...defaultState, ...JSON.parse(localStorage.getItem(storageKey)) };
  } catch {
    return { ...defaultState };
  }
}

const state = loadState();
let scripture;
let currentVerse;
let translation;
let pendingTranslation = 0;
let view = 'read';
let libraryTab = 'saved';
let topic = Object.keys(topics)[0];
let selectedPlan;
let selectedPlanDay;
let scrollTimer;
let centerFrame;
let centeredHeight;
let noticeTimer;
let references;
let installPrompt;
let offlineReady = false;
let ready = false;
let utterance;
let speaking = false;

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    announce('Device storage is unavailable. Changes will last until you close this page.');
    return false;
  }
}

function announce(message) {
  const notice = dialog.open ? $('#dialog-status') : $('#notice');
  if (!notice) return;
  $('#notice').textContent = '';
  notice.textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.textContent = ''; }, 3600);
}

function verseFromHash() {
  try {
    return decodeURIComponent(location.hash.slice(1)).toUpperCase().match(/^[1-3]?[A-Z]+\.\d+\.\d+$/)?.[0];
  } catch {
    return undefined;
  }
}

function getVerse(id) {
  if (!id) return undefined;
  return scripture.byId.get(id) ?? scripture.byChapter.get(id.split('.').slice(0, 2).join('.'))?.verses[0];
}

function updateUrl() {
  const url = new URL(location.href);
  if (translation === 'web') url.searchParams.delete('t');
  else url.searchParams.set('t', translation);
  url.hash = currentVerse.id;
  if (url.href !== location.href) history.replaceState(null, '', url);
}

function applySettings() {
  const dark = state.theme === 'dark' || (state.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.backdrop = state.backdrop;
  document.documentElement.style.setProperty('--text-scale', state.textScale);
  $('meta[name="theme-color"]').content = dark ? '#172421' : '#f4f3ee';
}

function markReadingDay() {
  const today = dayNumber(new Date());
  if (state.days.includes(today)) return;
  state.days = [...state.days, today].filter(day => day >= today - 730);
  renderWeek();
}

function renderWeek() {
  const now = new Date();
  const today = dayNumber(now);
  let current = state.days.includes(today) ? today : today - 1;
  let streak = 0;
  while (state.days.includes(current)) {
    streak += 1;
    current -= 1;
  }
  const streakLabel = streak ? `${streak} day${streak === 1 ? '' : 's'} in a row` : 'No reading yet';
  $$('.streak').forEach(element => { element.textContent = streakLabel; });
  const monday = today - (now.getDay() + 6) % 7;
  const fullDay = new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' });
  const week = [...'MTWTFSS'].map((label, offset) => {
    const number = monday + offset;
    const done = state.days.includes(number);
    const day = fullDay.format(new Date(number * 86400000));
    return `<span class="week-day${done ? ' done' : ''}${number === today ? ' today' : ''}" title="${day}${done ? ' · Read' : ''}"><span aria-label="${day}${done ? ', read' : ''}">${label}</span><i aria-hidden="true">${done ? icon('check') : ''}</i></span>`;
  }).join('');
  $$('.week-days').forEach(element => { element.innerHTML = week; });
}

function verseSize(text) {
  if (text.length > 300) return 'extra-long';
  if (text.length > 190) return 'very-long';
  if (text.length > 98) return 'long';
  return 'short';
}

function slide(verse, active) {
  return `<article class="verse-slide${active ? ' current' : ''}" data-index="${verse.index}"${active ? '' : ' aria-hidden="true"'}><p class="verse-reference">${referenceLabel(verse.id)}</p><blockquote class="verse-text" data-length="${verseSize(verse.text)}">${escapeHtml(verse.text)}</blockquote></article>`;
}

function centerSlide() {
  if (!track.clientHeight) return;
  const selected = $('.current', track);
  clearTimeout(scrollTimer);
  cancelAnimationFrame(centerFrame);
  centeredHeight = track.clientHeight;
  track.classList.add('centering');
  track.scrollTop = selected.offsetTop;
  centerFrame = requestAnimationFrame(() => {
    track.scrollTop = selected.offsetTop;
    track.classList.remove('centering');
    centerFrame = undefined;
  });
}

function fitSlides() {
  if (!track.clientHeight) return;
  for (const slide of track.children) {
    const text = $('.verse-text', slide);
    const label = $('.verse-reference', slide);
    text.style.removeProperty('font-size');
    const slideStyle = getComputedStyle(slide);
    const space = slide.clientHeight - parseFloat(slideStyle.paddingTop) - parseFloat(slideStyle.paddingBottom) - label.offsetHeight;
    const style = getComputedStyle(text);
    const available = space - parseFloat(style.marginTop);
    let size = parseFloat(style.fontSize);
    while (text.offsetHeight > available && size > 12) {
      size = Math.max(12, size * .94);
      text.style.fontSize = `${size}px`;
    }
  }
}

function renderReader() {
  clearTimeout(scrollTimer);
  const verse = currentVerse;
  const chapter = scripture.byChapter.get(`${verse.book}.${verse.chapter}`);
  const before = scripture.verses[verse.index - 1];
  const after = scripture.verses[verse.index + 1];
  track.innerHTML = [before, verse, after].filter(Boolean).map(item => slide(item, item === verse)).join('');
  fitSlides();
  centerSlide();
  $('#reader-book').textContent = bookNames[verse.book];
  $('#passage-button').textContent = referenceLabel(chapter.id);
  $('#chapter-label').textContent = referenceLabel(chapter.id);
  $('#verse-count').textContent = verse.number === verse.offset + 1
    ? `Verse ${verse.number} of ${chapter.verses.at(-1).number}`
    : `Verse ${verse.number} · ${verse.offset + 1} of ${chapter.verses.length}`;
  $('#chapter-progress').max = chapter.verses.length;
  $('#chapter-progress').value = verse.offset + 1;
  $('#translation-short').textContent = translation.toUpperCase();
  $('#edition-notice').hidden = translation !== 'nlt';
  const tlbLink = $('#tlb-link');
  if (tlbLink) tlbLink.href = tlbPassageUrl(verse.id);
  $('[data-action="previous"]').disabled = !before;
  $('[data-action="next"]').disabled = !after;
  updateSavedButton();
}

function activateVerse(verse, { count = true, continueAudio = false, update = true, speakLive = true } = {}) {
  stopSpeech();
  currentVerse = verse;
  state.last = verse.id;
  if (count) markReadingDay();
  persist();
  renderReader();
  if (update) updateUrl();
  if (speakLive) $('#verse-announcement').textContent = `${referenceLabel(verse.id)}. ${verse.text}`;
  if (continueAudio) startSpeech();
}

function navigate(id) {
  const verse = getVerse(id);
  if (!verse) return;
  if (dialog.open) dialog.close();
  setView('read', false);
  activateVerse(verse);
  $('#reader-title').focus({ preventScroll: true });
  if (matchMedia('(max-width: 730px)').matches) $('.reader').scrollIntoView({ block: 'nearest' });
}

function moveVerse(delta) {
  const next = scripture?.verses[currentVerse.index + delta];
  if (next) activateVerse(next, { continueAudio: speaking && state.autoplay });
}

function finishScroll() {
  if (!ready || view !== 'read' || !track.clientHeight) return;
  if (track.clientHeight !== centeredHeight) {
    centerSlide();
    return;
  }
  if (centerFrame) return;
  const index = Math.round(track.scrollTop / track.clientHeight);
  const destination = track.children[index]?.dataset.index;
  if (destination !== undefined && Number(destination) !== currentVerse.index) {
    activateVerse(scripture.verses[Number(destination)], { continueAudio: speaking && state.autoplay });
  }
}

function updateSavedButton() {
  const saved = state.saved.includes(currentVerse.id);
  const button = $('[data-action="save"]');
  button.setAttribute('aria-pressed', String(saved));
  button.lastElementChild.textContent = saved ? 'Saved' : 'Save';
}

function toggleSaved() {
  const id = currentVerse.id;
  const wasSaved = state.saved.includes(id);
  state.saved = wasSaved ? state.saved.filter(saved => saved !== id) : [id, ...state.saved];
  updateSavedButton();
  if (persist()) announce(wasSaved ? 'Verse removed from your library.' : 'Verse saved to your library.');
}

function row(verse, description = verse.text, title = referenceLabel(verse.id)) {
  return `<button class="result-row" type="button" data-jump="${verse.id}"><span><strong>${escapeHtml(title)}</strong><small>${escapeHtml(description)}</small></span>${icon('chevron-right')}</button>`;
}

function getDaily() {
  return getVerse(dailyVerse(new Date()));
}

function renderDaily() {
  const daily = getDaily();
  $('#daily-quote').textContent = daily.text;
  $('#daily-reference').textContent = referenceLabel(daily.id);
  $('#daily-link').dataset.jump = daily.id;
}

function renderDiscover() {
  const daily = getDaily();
  $('#discover-daily').innerHTML = `<h2>Verse of the day</h2><blockquote>${escapeHtml(daily.text)}</blockquote><button class="button" data-jump="${daily.id}">${referenceLabel(daily.id)} ${icon('arrow-right')}</button>`;
  $('#topics').innerHTML = Object.keys(topics).map(name => `<button class="button" data-topic="${name}" aria-pressed="${String(name === topic)}">${name}</button>`).join('');
  $('#topic-results').innerHTML = topics[topic].map(getVerse).filter(Boolean).map(verse => row(verse)).join('');
}

function renderLibrary() {
  $$('[data-library]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.library === libraryTab)));
  const content = $('#library-content');
  if (libraryTab === 'saved') {
    content.innerHTML = state.saved.map(id => {
      const verse = scripture.byId.get(id);
      return `<div class="library-row">${verse ? row(verse) : unavailableVerse(id, 'Saved verse')}${removeButton(id, 'saved', 'Remove saved verse')}</div>`;
    }).join('') || '<p class="empty">Saved verses will appear here. Tap Save while reading to add one.</p>';
  } else {
    content.innerHTML = Object.entries(state.notes).reverse().map(([id, note]) => {
      const verse = scripture.byId.get(id);
      return `<div class="library-row">${verse ? row(verse, note) : unavailableVerse(id, note)}<button class="button icon-button" data-edit-note="${escapeHtml(id)}" aria-label="Edit note for ${escapeHtml(referenceLabel(id) || id)}">${icon('study')}</button></div>`;
    }).join('') || '<p class="empty">Your notes will appear here. Open Study on a verse to write one.</p>';
  }
}

function unavailableVerse(id, description) {
  return `<div class="result-row"><span><strong>${escapeHtml(referenceLabel(id) || id)}</strong><small>${escapeHtml(description)} · Verse absent in this translation</small></span></div>`;
}

function removeButton(id, type, label) {
  return `<button type="button" class="button icon-button" data-remove-${type}="${escapeHtml(id)}" aria-label="${label} for ${escapeHtml(referenceLabel(id) || id)}">${icon('remove')}</button>`;
}

function renderPlans() {
  const content = $('#plans-content');
  const plan = plans.find(item => item.id === selectedPlan);
  if (!plan) {
    const list = plans.map(item => {
      const days = state.plans[item.id]?.length ?? 0;
      const detail = days ? `${days} of ${item.days} days complete` : `${item.days} days`;
      return `<button class="result-row" data-plan="${item.id}"><span><strong>${item.name}</strong><small>${item.text}</small><small>${detail}</small></span>${icon('chevron-right')}</button>`;
    });
    content.innerHTML = `<div class="plan-list">${list.join('')}</div>`;
    return;
  }
  const complete = state.plans[plan.id] ?? [];
  const day = selectedPlanDay ?? Array.from({ length: plan.days }, (_, index) => index).find(index => !complete.includes(index)) ?? plan.days - 1;
  const chapters = planChapters(plan, scripture.chapters, day);
  const finished = complete.includes(day);
  const dayStatus = complete.length === plan.days ? 'Plan complete' : `${complete.length} of ${plan.days} days complete`;
  content.innerHTML = `
    <button type="button" class="button" data-plan="">${icon('arrow-left')} All plans</button>
    <section class="plan-detail">
      <h2 class="section-title" tabindex="-1" id="plan-name">${plan.name}</h2>
      <p class="muted">${dayStatus}</p>
      <progress value="${complete.length}" max="${plan.days}" aria-label="Plan progress"></progress>
      <div class="setting"><label for="plan-day">Reading day</label><select id="plan-day">${Array.from({ length: plan.days }, (_, index) => `<option value="${index}"${day === index ? ' selected' : ''}>Day ${index + 1}${complete.includes(index) ? ' · Complete' : ''}</option>`).join('')}</select></div>
      <div class="plan-chapters">${chapters.map(chapter => `<button class="button" data-jump="${chapter.verses[0].id}">${referenceLabel(chapter.id)}</button>`).join('')}</div>
      <div class="plan-actions">
        <button class="button primary" data-jump="${chapters[0].verses[0].id}">Read day ${day + 1}</button>
        <button class="button" data-plan-complete="${day}" aria-pressed="${finished}">${finished ? 'Mark incomplete' : 'Mark complete'}</button>
      </div>
    </section>`;
}

function setView(next, moveFocus = true) {
  view = next;
  ['read', 'discover', 'plans', 'library'].forEach(name => {
    $(`#${name}-view`).hidden = name !== view;
    const link = $(`[data-view="${name}"]`);
    if (name === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (view === 'read') {
    fitSlides();
    centerSlide();
  }
  if (view === 'discover') renderDiscover();
  if (view === 'plans') renderPlans();
  if (view === 'library') renderLibrary();
  if (moveFocus) {
    $(`#${view}-view h1`).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function displayDialog(title, content, name, focus = true) {
  $('#dialog-title').textContent = title;
  dialogContent.innerHTML = content + '<p id="dialog-status" class="muted inline-status" role="status"></p>';
  dialog.dataset.screen = name;
  if (!dialog.open) dialog.showModal();
  if (focus) ($('[data-dialog-focus]', dialogContent) ?? $('.dialog-heading button', dialog)).focus({ preventScroll: true });
  dialog.scrollTop = 0;
}

function showFind() {
  displayDialog('Find a passage', `
    <form class="search-form" id="search-form">
      <input type="search" name="query" aria-label="Passage or words to search" placeholder="John 3:16 or light" autocomplete="off" data-dialog-focus maxlength="120" required>
      <button class="button primary">Search</button>
    </form>
    <button class="button" data-dialog="browse">${icon('book')} Browse books and chapters</button>
    <div id="search-results" class="result-list" aria-label="Search results"></div>`, 'find');
}

function browse(book = currentVerse.book, chapter = currentVerse.chapter, stage = 'chapters') {
  const oldNew = ['Old Testament', 'New Testament'];
  let content;
  if (stage === 'books') {
    content = testaments.map((section, index) => `<h3>${oldNew[index]}</h3><div class="book-grid">${section.map(([code, name]) => `<button class="button" data-book="${code}"${code === book ? ' aria-pressed="true"' : ''}>${name}</button>`).join('')}</div>`).join('');
  } else if (stage === 'verses') {
    const chapterId = `${book}.${chapter}`;
    content = `<div class="browse-head"><button class="button" data-book="${book}">${icon('arrow-left')} Chapters</button><button class="button" data-full-chapter="${chapterId}">Read chapter</button></div>
      <h3>Choose a verse</h3>
      <div class="reference-grid">${scripture.byChapter.get(chapterId).verses.map(verse => `<button class="button" data-jump="${verse.id}"${verse.id === currentVerse.id ? ' aria-pressed="true"' : ''}>${verse.number}</button>`).join('')}</div>`;
  } else {
    content = `<div class="browse-head"><button class="button" data-action="books">${icon('arrow-left')} All books</button><button class="button" data-dialog="find">${icon('search')} Search</button></div>
      <h3>Choose a chapter</h3>
      <div class="reference-grid">${Object.keys(scripture.data[book]).map(number => `<button class="button" data-chapter="${book}.${number}"${currentVerse.book === book && currentVerse.chapter === Number(number) ? ' aria-pressed="true"' : ''}>${number}</button>`).join('')}</div>`;
  }
  const title = stage === 'books' ? 'Books of the Bible' : referenceLabel(stage === 'verses' ? `${book}.${chapter}` : book);
  displayDialog(title, content, 'browse');
}

function showChapter(id, highlight) {
  const chapter = scripture.byChapter.get(id);
  const content = chapter.verses.map(verse => `<li value="${verse.number}"${verse.id === highlight ? ' class="study-selected"' : ''}><button data-jump="${verse.id}"${verse.id === highlight ? ' aria-current="true" data-dialog-focus' : ''}>${escapeHtml(verse.text)}</button></li>`).join('');
  displayDialog(referenceLabel(id), `<ol class="chapter-list">${content}</ol>`, 'chapter');
  $('.study-selected', dialogContent)?.scrollIntoView({ block: 'center' });
}

function showStudy(verse) {
  const summary = studyNotes[verse.id];
  const reflections = 'What do the surrounding verses add to this one? What words or images would you like to come back to?';
  displayDialog(`Study ${referenceLabel(verse.id)}`, `
    <blockquote class="study-quote">${escapeHtml(verse.text)}</blockquote>
    <section class="study-section">
      <h3>In context</h3>
      ${summary ? `<p class="muted">${escapeHtml(summary)}</p>` : ''}
      <button class="button" data-full-chapter="${verse.book}.${verse.chapter}" data-highlight="${verse.id}">Read the full chapter ${icon('arrow-right')}</button>
    </section>
    <section class="study-section">
      <h3>Related verses</h3>
      <div id="cross-references" class="result-list"><p class="empty">Loading related verses…</p></div>
    </section>
    <section class="study-section">
      <h3>Reflect</h3>
      <p class="muted">${reflections}</p>
      <button class="button" data-edit-note="${verse.id}">${icon('study')} ${state.notes[verse.id] ? 'Edit your note' : 'Write a note'}</button>
    </section>`, 'study');
  const container = $('#cross-references');
  references ??= readData('references').catch(error => { references = undefined; throw error; });
  references.then(data => {
    const related = (data[verse.id] ?? []).flatMap(range => {
      const [from, to] = range.split('-');
      const first = scripture.byId.get(from);
      if (!first) return [];
      const last = to && scripture.byId.get(to);
      const preview = last ? scripture.verses.slice(first.index, Math.min(first.index + 3, last.index + 1)).map(item => item.text).join(' ') : first.text;
      return [row(first, preview, last ? rangeLabel(range) : referenceLabel(from))];
    });
    container.innerHTML = related.join('') || '<p class="empty">No cross-references are available for this verse.</p>';
  }).catch(() => {
    container.innerHTML = '<p class="empty">Related verses couldn’t load. Reopen Study to try again.</p>';
  });
}

function editNote(id) {
  displayDialog(`Note on ${referenceLabel(id)}`, `
    <form id="note-form" class="study-section" data-verse-id="${escapeHtml(id)}">
      <label class="field">Your note<textarea name="note" rows="5" maxlength="5000" data-dialog-focus>${escapeHtml(state.notes[id] ?? '')}</textarea></label>
      <p class="muted">Notes are stored on this device.</p>
      <div class="dialog-actions"><button class="button primary">Save note</button>
      ${state.notes[id] ? `<button type="button" class="button" data-delete-note="${escapeHtml(id)}">Delete note</button>` : ''}</div>
    </form>`, 'note');
}

function showNltAccess(id) {
  displayDialog('Unlock New Living Translation', `
    <form class="study-section" id="nlt-access-form" method="post" data-verse-id="${escapeHtml(id)}">
      <label class="field">Four-digit access code<input type="password" name="code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" data-dialog-focus required></label>
      <p class="muted">NLT is available online with an access code.</p>
      <button class="button primary">Unlock NLT</button>
    </form>`, 'nlt-access');
}

function tlbPassageUrl(id) {
  const params = new URLSearchParams({ search: referenceLabel(id), version: 'TLB' });
  return `https://www.biblegateway.com/passage/?${params}`;
}

function showSettings(focus = true) {
  const options = (items, selected) => Object.entries(items).map(([value, label]) => `<option value="${value}"${value === selected ? ' selected' : ''}>${label}</option>`).join('');
  const selectSetting = (id, label, items, selection, key = '') => `<div class="setting"><label for="${id}">${label}</label><select id="${id}"${key ? ` data-setting="${key}"` : ''}>${options(items, selection)}</select></div>`;
  const install = isStandalone()
    ? '<p class="muted">Bible is installed.</p>'
    : installPrompt
      ? '<button class="button" data-action="install">Install Bible</button>'
      : appleMobile
        ? '<button class="button" data-action="install">Add to Home Screen</button>'
        : '<p class="muted">Use your browser’s Install or Add to Home Screen option.</p>';
  displayDialog('Reading settings', `
    <section class="settings-section">
      ${selectSetting('translation', 'Translation', Object.fromEntries(Object.entries(translations).map(([code, name]) => [code, `${code.toUpperCase()} · ${name}${code === 'nlt' ? ' (access code)' : ''}`])), translation ?? state.translation)}
      <a id="tlb-link" class="muted" href="${escapeHtml(tlbPassageUrl(currentVerse?.id ?? defaultVerse))}" target="_blank" rel="noopener noreferrer">Read this verse in The Living Bible on Bible Gateway</a>
      ${selectSetting('appearance', 'Appearance', { system: 'Follow device', light: 'Light', dark: 'Dark' }, state.theme, 'theme')}
      ${selectSetting('backdrop', 'Verse backdrop', { photo: 'Mountain photograph', plain: 'Plain' }, state.backdrop, 'backdrop')}
      ${selectSetting('text-size', 'Verse text size', { '.87': 'Small', '1': 'Standard', '1.18': 'Large' }, state.textScale, 'textScale')}
    </section>
    <section class="settings-section">
      <h3>Listening</h3>
      ${selectSetting('speech-rate', 'Speed', { '.7': '0.7×', '.85': '0.85×', '1': '1×', '1.25': '1.25×', '1.5': '1.5×' }, state.rate, 'rate')}
      <label class="setting">Play the next verse automatically <input type="checkbox" data-setting="autoplay"${state.autoplay ? ' checked' : ''}></label>
      <p class="muted">Narration uses your device’s text-to-speech voices.</p>
    </section>
    <section class="settings-section">
      <h3>Use offline</h3>
      <p id="offline-state" class="muted">${offlineReady ? 'The four offline translations and study references are ready.' : 'Open Bible while online once to download the files for offline reading.'}</p>
      ${install}
    </section>
    <section class="settings-section">
      <h3>About</h3>
      <p class="muted">Scripture texts are provided by <a href="https://ebible.org/Scriptures/">eBible.org</a>. Cross-references are adapted from <a href="https://www.openbible.info/labs/cross-references/">OpenBible.info</a> under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
      <a class="muted" href="/">Chunkford home</a>
    </section>`, 'settings', focus);
}

async function switchTranslation(code, id, initializing = false) {
  if (!Object.hasOwn(translations, code)) return;
  const request = ++pendingTranslation;
  const select = $('#translation');
  if (select) select.disabled = true;
  if (!initializing && dialog.open) announce(`Loading ${translations[code]}…`);
  const previousVerse = id ?? currentVerse?.id ?? state.last;
  try {
    const edition = await loadTranslation(code);
    if (request !== pendingTranslation) return;
    const verse = edition.byId.get(previousVerse)
      ?? edition.byChapter.get(previousVerse?.split('.').slice(0, 2).join('.'))?.verses.find(item => item.number >= Number(previousVerse.split('.').at(-1)))
      ?? edition.byId.get(defaultVerse)
      ?? edition.verses[0];
    const missingVerse = previousVerse && verse.id !== previousVerse;
    translation = code;
    scripture = edition;
    state.translation = code;
    ready = true;
    activateVerse(verse, { update: !initializing || Boolean(location.hash || location.search), speakLive: !initializing });
    renderDaily();
    setView(view, false);
    if (missingVerse && !initializing) announce(`This translation has no ${referenceLabel(previousVerse)}. Opened ${referenceLabel(verse.id)}.`);
    else if (!initializing) announce(`${translations[code]} is ready.`);
    return true;
  } catch (error) {
    if (request !== pendingTranslation) return;
    if (select && translation) select.value = translation;
    if (initializing && code !== 'web') {
      await switchTranslation('web', previousVerse, true);
    }
    if (code === 'nlt') {
      if (error.status === 401) {
        if (dialog.open && dialog.dataset.screen === 'nlt-access') announce('The NLT session couldn’t open. Try unlocking again.');
        else if (initializing || (dialog.open && dialog.dataset.screen === 'settings')) showNltAccess(previousVerse);
      } else {
        announce('NLT is unavailable. Check your connection and try again.');
      }
    } else if (initializing) {
      if (code === 'web') announce('The Bible text couldn’t load. Reconnect and reload this page to try again.');
    } else {
      announce('This translation couldn’t load. Check your connection and try again.');
    }
  } finally {
    if (select && request === pendingTranslation) select.disabled = false;
  }
}

async function unlockNlt(form) {
  const input = form.elements.code;
  const button = $('button', form);
  button.disabled = true;
  try {
    const response = await fetch('/api/bible-nlt', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: input.value }),
      cache: 'no-store',
    });
    if (!form.isConnected || !dialog.open) return;
    if (response.ok) {
      const changed = await switchTranslation('nlt', form.dataset.verseId);
      if (changed && form.isConnected && dialog.open) {
        dialog.close();
        $(`#${view}-view h1`).focus({ preventScroll: true });
      }
    } else if (response.status === 403) {
      announce('That access code is incorrect.');
    } else if (response.status === 429) {
      announce('Too many attempts. Try again in a few minutes.');
    } else {
      announce('NLT access is unavailable. Try again later.');
    }
  } catch {
    if (form.isConnected && dialog.open) announce('Connect to the internet to unlock NLT.');
  } finally {
    button.disabled = false;
    input.value = '';
    if (form.isConnected && dialog.open) input.focus();
  }
}

function updateAudioButton() {
  const button = $('[data-action="listen"]');
  button.setAttribute('aria-pressed', String(speaking));
  button.firstElementChild.innerHTML = icon(speaking ? 'stop' : 'volume');
  button.lastElementChild.textContent = speaking ? 'Stop' : 'Listen';
}

function stopSpeech() {
  if (!speaking && !utterance) return;
  utterance = undefined;
  speaking = false;
  window.speechSynthesis?.cancel();
  updateAudioButton();
}

function startSpeech() {
  if (!('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window)) {
    announce('This browser doesn’t support verse narration.');
    return;
  }
  const speech = new SpeechSynthesisUtterance(currentVerse.text);
  speech.lang = 'en-US';
  const localVoice = window.speechSynthesis.getVoices().find(voice => voice.localService && voice.lang.toLowerCase() === 'en-us');
  if (localVoice) speech.voice = localVoice;
  speech.rate = Number(state.rate);
  speech.onend = () => {
    if (utterance !== speech) return;
    const next = scripture.verses[currentVerse.index + 1];
    if (state.autoplay && next && view === 'read') activateVerse(next, { continueAudio: true });
    else stopSpeech();
  };
  speech.onerror = () => {
    if (utterance !== speech) return;
    stopSpeech();
    announce('Narration couldn’t start. Check the voices available on your device.');
  };
  utterance = speech;
  speaking = true;
  updateAudioButton();
  window.speechSynthesis.speak(speech);
}

function shareInfo() {
  const url = new URL(location.href);
  url.hash = currentVerse.id;
  url.search = translation === 'web' ? '' : `?t=${translation}`;
  return { url: url.href, label: referenceLabel(currentVerse.id), text: currentVerse.text, translation: translation.toUpperCase() };
}

function showShare() {
  const data = shareInfo();
  displayDialog(`Share ${data.label}`, `
    <blockquote class="study-quote">${escapeHtml(data.text)}</blockquote>
    <label class="field">Verse link <input type="url" id="share-link" value="${escapeHtml(data.url)}" readonly></label>
    <div class="dialog-actions">
      ${typeof navigator.share === 'function' ? '<button class="button primary" data-action="native-share">Share link</button>' : ''}
      <button class="button" data-action="copy-link">Copy link</button>
      ${translation === 'nlt' ? '' : '<button class="button" data-action="verse-card">Download verse card</button>'}
    </div>`, 'share');
}

async function shareLink() {
  const { url, label, text } = shareInfo();
  try {
    await navigator.share(translation === 'nlt' ? { title: label, url } : { title: label, text, url });
  } catch (error) {
    if (error.name !== 'AbortError') announce('Sharing is unavailable. Use Copy link instead.');
  }
}

async function copyLink() {
  const field = $('#share-link');
  try {
    await navigator.clipboard.writeText(field.value);
    announce('Link copied.');
  } catch {
    field.focus();
    field.select();
    const copied = document.execCommand('copy');
    announce(copied ? 'Link copied.' : 'Link selected. Use your device’s Copy command.');
  }
}

function wrapText(context, text, width) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const joined = line ? `${line} ${word}` : word;
    if (line && context.measureText(joined).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = joined;
    }
  }
  return [...lines, line];
}

async function downloadCard() {
  if (translation === 'nlt') return;
  const data = shareInfo();
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const context = canvas.getContext('2d');
  context.fillStyle = '#203836';
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (state.backdrop === 'photo') {
    const image = new Image();
    image.src = new URL('./assets/fjord.webp', import.meta.url);
    try {
      await image.decode();
      const width = image.height * canvas.width / canvas.height;
      context.drawImage(image, (image.width - width) / 2, 0, width, image.height, 0, 0, canvas.width, canvas.height);
      context.fillStyle = '#101a2db0';
      context.fillRect(0, 0, canvas.width, canvas.height);
    } catch {
      // The plain backdrop also works if the photo isn't available.
    }
  }
  await document.fonts.ready;
  let size = 76;
  let lines;
  do {
    context.font = `${size}px Spectral, Georgia, serif`;
    lines = wrapText(context, data.text, 870);
    if (size * 1.16 * lines.length < 780) break;
    size -= 3;
  } while (size >= 30);
  const spacing = size * 1.16;
  const y = (canvas.height - spacing * (lines.length - 1)) / 2;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#fffdf3';
  lines.forEach((line, index) => context.fillText(line, 540, y + spacing * index, 870));
  context.fillStyle = '#ffe2a0';
  context.font = 'bold 28px sans-serif';
  context.fillText(`${data.label.toUpperCase()} · ${data.translation}`, 540, y - spacing * .8 - 38);
  context.fillStyle = '#fffdf3';
  context.font = '25px sans-serif';
  context.fillText('Bible by Chunkford', 540, 1255);
  canvas.toBlob(blob => {
    if (!blob) { announce('The verse card couldn’t be created.'); return; }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${data.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${data.translation.toLowerCase()}.png`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }, 'image/png');
}

async function registerOffline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    await navigator.serviceWorker.ready;
    offlineReady = true;
    const label = $('#offline-state');
    if (label) label.textContent = 'The four offline translations and study references are ready.';
  } catch {
    const label = $('#offline-state');
    if (label) label.textContent = 'Offline reading couldn’t be set up. Reload over HTTPS while online to try again.';
  }
}

function updateInstallButton() {
  $('#install-button').hidden = isStandalone() || !(appleMobile || installPrompt);
}

async function installBible() {
  if (appleMobile) {
    displayDialog('Add Bible to Home Screen', `
      <p>With Bible open in Safari:</p>
      <ol class="install-steps">
        <li>Tap Safari’s <strong>Share</strong> button.</li>
        <li>Choose <strong>Add to Home Screen</strong>.</li>
        <li>Turn on <strong>Open as Web App</strong> if it appears, then tap <strong>Add</strong>.</li>
      </ol>
      <p class="muted">Open Bible from its new icon. Keep it online on the first launch so it can download Scripture for offline reading.</p>
      <a class="muted" href="https://support.apple.com/en-ie/guide/iphone/iph42ab2f3a7/27/ios/27" target="_blank" rel="noopener">See Apple’s instructions</a>`, 'install');
    return;
  }
  const prompt = installPrompt;
  if (!prompt) return;
  installPrompt = undefined;
  try {
    await prompt.prompt();
  } catch {
    announce('Use your browser’s menu to install Bible.');
  }
  updateInstallButton();
  if (dialog.open) showSettings(false);
}

function openDialog(name) {
  if (name === 'find') showFind();
  if (name === 'browse') browse();
  if (name === 'settings') showSettings();
  if (name === 'study') showStudy(currentVerse);
}

const actions = {
  previous: () => moveVerse(-1),
  next: () => moveVerse(1),
  save: toggleSaved,
  study: () => showStudy(currentVerse),
  share: showShare,
  listen: () => {
    if (speaking) stopSpeech();
    else {
      markReadingDay();
      persist();
      startSpeech();
    }
  },
  close: () => dialog.close(),
  books: () => browse(currentVerse.book, currentVerse.chapter, 'books'),
  'native-share': shareLink,
  'copy-link': copyLink,
  'verse-card': downloadCard,
  install: installBible,
};

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.action === 'close' || data.action === 'install' || data.dialog === 'settings') {
    if (data.action) actions[data.action]();
    else openDialog('settings');
    return;
  }
  if (!ready) { announce('Bible text is still loading.'); return; }
  if (data.view) setView(data.view);
  if (data.dialog) openDialog(data.dialog);
  if (data.action) actions[data.action]?.();
  if (data.jump) navigate(data.jump);
  if (data.book) browse(data.book);
  if (data.chapter) {
    const [book, chapter] = data.chapter.split('.');
    browse(book, chapter, 'verses');
  }
  if (data.fullChapter) showChapter(data.fullChapter, data.highlight);
  if (data.topic) {
    topic = data.topic;
    renderDiscover();
    $(`[data-topic="${topic}"]`).focus({ preventScroll: true });
  }
  if (data.library) {
    libraryTab = data.library;
    renderLibrary();
  }
  if (data.removeSaved) {
    state.saved = state.saved.filter(id => id !== data.removeSaved);
    const rowIndex = $$('.library-row', $('#library-content')).indexOf(button.closest('.library-row'));
    renderLibrary();
    const remaining = $$('.library-row [data-remove-saved]', $('#library-content'));
    (remaining[Math.min(rowIndex, remaining.length - 1)] ?? $('[data-library="saved"]')).focus();
    if (persist()) announce('Verse removed from your library.');
  }
  if (data.editNote) editNote(data.editNote);
  if (data.deleteNote) {
    delete state.notes[data.deleteNote];
    dialog.close();
    if (view === 'library') {
      renderLibrary();
      $('[data-library="notes"]').focus();
    }
    if (persist()) announce('Note deleted.');
  }
  if (data.plan !== undefined) {
    selectedPlan = data.plan;
    selectedPlanDay = undefined;
    renderPlans();
    ($('#plan-name') ?? $('#plans-content button'))?.focus();
  }
  if (data.planComplete !== undefined) {
    const day = Number(data.planComplete);
    const dates = state.plans[selectedPlan] ?? [];
    const complete = dates.includes(day);
    state.plans[selectedPlan] = complete ? dates.filter(item => item !== day) : [...dates, day];
    selectedPlanDay = day;
    if (!complete) markReadingDay();
    renderPlans();
    $('[data-plan-complete]').focus({ preventScroll: true });
    if (persist()) announce(complete ? 'Day marked incomplete.' : 'Reading day complete.');
  }
});

document.addEventListener('change', event => {
  const field = event.target;
  const setting = field.dataset.setting;
  if (field.id === 'translation') switchTranslation(field.value, undefined, !ready);
  if (field.id === 'plan-day') {
    selectedPlanDay = Number(field.value);
    renderPlans();
    $('#plan-day').focus({ preventScroll: true });
  }
  if (setting) {
    state[setting] = field.type === 'checkbox' ? field.checked : field.value;
    persist();
    applySettings();
    if (setting === 'textScale') fitSlides();
    if (setting === 'rate' && speaking) {
      stopSpeech();
      startSpeech();
    }
  }
});

document.addEventListener('submit', event => {
  const form = event.target;
  if (form.id === 'nlt-access-form') {
    event.preventDefault();
    unlockNlt(form);
  }
  if (form.id === 'search-form') {
    event.preventDefault();
    const query = form.elements.query.value.trim();
    const results = findVerses(query, scripture);
    const list = $('#search-results');
    list.innerHTML = results.length ? results.map(verse => row(verse)).join('') : '<p class="empty">No verses found. Check the reference or try different words.</p>';
    announce(results.length ? `Showing ${results.length} result${results.length === 1 ? '' : 's'}.` : 'No verses found.');
  }
  if (form.id === 'note-form') {
    event.preventDefault();
    const id = form.dataset.verseId;
    const note = form.elements.note.value.trim();
    if (note) state.notes[id] = note;
    else delete state.notes[id];
    dialog.close();
    if (view === 'library') {
      renderLibrary();
      ($$('[data-edit-note]').find(button => button.dataset.editNote === id) ?? $('[data-library="notes"]')).focus();
    }
    if (persist()) announce(note ? 'Note saved.' : 'Note cleared.');
  }
});

document.addEventListener('keydown', event => {
  if (!ready || dialog.open || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === '/') {
    event.preventDefault();
    showFind();
  }
  if (view !== 'read' || !['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(event.key)) return;
  if (!$('#read-view').contains(event.target) && event.target !== document.body) return;
  event.preventDefault();
  moveVerse(['ArrowDown', 'PageDown'].includes(event.key) ? 1 : -1);
});

track.addEventListener('scroll', () => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(finishScroll, 135);
}, { passive: true });
track.addEventListener('scrollend', finishScroll);
new ResizeObserver(() => {
  fitSlides();
  centerSlide();
}).observe(track);
document.fonts.ready.then(fitSlides);
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
});
window.addEventListener('hashchange', () => {
  const id = verseFromHash();
  if (id && ready && id !== currentVerse.id) navigate(id);
});
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  updateInstallButton();
  if (dialog.open && dialog.dataset.screen === 'settings') showSettings(false);
});
window.addEventListener('appinstalled', () => { installPrompt = undefined; updateInstallButton(); });
standaloneMode.addEventListener('change', updateInstallButton);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applySettings);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ready) {
    renderDaily();
    renderWeek();
  }
});

$$('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon); });
applySettings();
updateInstallButton();
renderWeek();
registerOffline();
const requestedTranslation = new URLSearchParams(location.search).get('t') ?? state.translation;
switchTranslation(Object.hasOwn(translations, requestedTranslation) ? requestedTranslation : 'web', verseFromHash(), true);
