/* THAI MASTER — интерфейс: экраны, навигация, действия пользователя */
(function () {
  'use strict';
  const TM = window.TM, C = window.Core, DB = window.DB, SP = window.Speech;
  const VERSION = '1.0.0';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Иконки ---------- */
  const ICONS = {
    dict: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M8 7h7M8 11h5"/>',
    cards: '<rect x="3" y="7" width="13" height="14" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v12"/>',
    tests: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16.5 9"/>',
    grammar: '<path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2z"/><path d="M22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z"/>',
    dialogs: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    progress: '<path d="M5 20V11M11 20V5M17 20v-6M3 20h18"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a8 8 0 0 1 0 11"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
  };
  const ic = (n, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
  const TABS = [['dict', 'Словарь'], ['cards', 'Карточки'], ['tests', 'Тесты'], ['grammar', 'Грамматика'], ['dialogs', 'Диалоги'], ['progress', 'Прогресс']];

  /* ---------- Состояние приложения ---------- */
  const S = {
    settings: { rate: 0.8, newPerSession: 10, autoSpeak: true, showTr: false, unlockAll: false },
    history: [], days: {}, tests: [], blocks: {}, dialogs: {},
    session: null, quiz: null, lastResult: null,
    dict: { q: '', cat: 'all', limit: 60 },
    testSetup: { mode: 'mix', scope: 'all', count: 20 },
    dialogHide: false, resetArmed: 0, lastRoute: ''
  };

  /* Порядок слов курса: сначала слова блоков 1–9, затем остальные */
  const COURSE_ORDER = (() => {
    const seen = new Set(); const out = [];
    TM.BLOCKS.forEach((b) => C.blockWords(b).forEach((id) => { if (!seen.has(id)) { seen.add(id); out.push(id); } }));
    C.words.forEach((w) => { if (!seen.has(w.id)) { seen.add(w.id); out.push(w.id); } });
    return out;
  })();

  /* ---------- Сохранение ---------- */
  const saveKV = (k) => DB.set(k, S[k]).catch((e) => console.warn('save', k, e));
  const saveWord = (s) => DB.putWord(s).catch((e) => console.warn('save word', e));
  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => dayKey(new Date());
  function touchDay(fn) {
    const k = today();
    if (!S.days[k]) S.days[k] = { cards: 0, known: 0, again: 0, tests: 0, correct: 0, wrong: 0, learned: 0 };
    fn(S.days[k]);
    S.days[k].learned = C.learnedCount();
    saveKV('days');
  }
  function addHistory(type, title, detail) {
    S.history.unshift({ t: Date.now(), type, title, detail });
    if (S.history.length > 300) S.history.length = 300;
    saveKV('history');
  }

  /* ---------- Служебное ---------- */
  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
  }
  function say(text) { if (!SP.speak(text)) toast('Озвучка недоступна в этом браузере'); }
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = () => window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const fmtDate = (t) => { const d = new Date(t); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const bar = (p) => `<div class="bar"><div style="width:${Math.max(0, Math.min(100, p))}%"></div></div>`;
  function ring(p, size) {
    const r = 36, c = 2 * Math.PI * r, off = c * (1 - p / 100);
    return `<div class="ring" style="${size ? `width:${size}px;height:${size}px` : ''}"><svg viewBox="0 0 86 86" width="100%" height="100%"><circle class="bg" cx="43" cy="43" r="${r}" fill="none" stroke="var(--line)" stroke-width="8"/><circle cx="43" cy="43" r="${r}" fill="none" stroke="var(--mint)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg><span>${p}%</span></div>`;
  }
  function wordStatus(id) {
    const s = C.st(id);
    if (C.isHard(s)) return 'hard';
    if (C.isLearned(s)) return 'learned';
    if (s.seen) return 'progress';
    return 'new';
  }
  const STATUS_TEXT = { new: 'новое', progress: 'в процессе', learned: 'выучено', hard: 'сложное' };
  const sayBtn = (w) => `<button class="icon-btn" data-a="say" data-id="${w.id}" aria-label="Слушать">${ic('sound')}</button>`;
  const catName = (id) => { const c = C.catById[id]; return c ? c.icon + ' ' + c.name : ''; };

  /* ---------- Курс ---------- */
  function blockProgress(b) {
    if (b.dialogs) return Math.round((TM.DIALOGS.filter((d) => S.dialogs[d.id]).length / TM.DIALOGS.length) * 100);
    return Math.max(C.idsStats(C.blockWords(b)).percent, S.blocks[b.id] || 0);
  }
  function blockUnlocked(b) {
    if (S.settings.unlockAll || b.id === 1) return true;
    return blockProgress(TM.BLOCKS[b.id - 2]) >= 70;
  }
  function currentBlock() {
    return TM.BLOCKS.find((b) => blockUnlocked(b) && blockProgress(b) < 70) || TM.BLOCKS[TM.BLOCKS.length - 1];
  }

  /* ---------- Маршрутизация ---------- */
  const route = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  function go(path) {
    const target = '#/' + path;
    if (location.hash === target) render(); else location.hash = target;
  }

  function setHeader(title, back) {
    $('#hTitle').textContent = title;
    const L = $('#hLeft');
    const r = route()[0] || 'home';
    if (back) { L.innerHTML = ic('back') + '<span>Назад</span>'; L.dataset.a = 'go'; L.dataset.to = back; L.setAttribute('aria-label', 'Назад'); }
    else if (r !== 'home') { L.innerHTML = ic('home'); L.dataset.a = 'go'; L.dataset.to = 'home'; L.setAttribute('aria-label', 'Курс'); }
    else { L.innerHTML = '<span class="logo">ไทย</span>'; L.dataset.a = ''; L.setAttribute('aria-label', 'THAI MASTER'); }
  }

  function render() {
    const r = route();
    const top = r[0] || 'home';
    const key = r.join('/');
    let out;
    switch (top) {
      case 'block': out = renderBlock(+r[1]); break;
      case 'dict': out = renderDict(); break;
      case 'cards': out = r[1] === 'run' ? renderCardRun() : renderCards(); break;
      case 'tests': out = r[1] === 'run' ? renderTestRun() : r[1] === 'result' ? renderTestResult() : renderTests(); break;
      case 'grammar': out = r[1] ? renderTopic(r[1]) : renderGrammar(); break;
      case 'dialogs': out = r[1] ? renderDialog(r[1]) : renderDialogs(); break;
      case 'progress': out = renderProgress(); break;
      case 'settings': out = renderSettings(); break;
      case 'install': out = renderInstall(); break;
      default: out = renderHome();
    }
    if (out.redirect) { go(out.redirect); return; }
    setHeader(out.title, out.back);
    $('#view').innerHTML = out.html;
    document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.tab === top));
    if (S.lastRoute !== key) { window.scrollTo(0, 0); S.lastRoute = key; }
    if (out.after) out.after();
  }

  /* ================= ЭКРАНЫ ================= */

  /* ---------- Главная: курс ---------- */
  function renderHome() {
    const s = C.stats();
    const cur = currentBlock();
    let html = `<section class="hero">
      <div class="hero-top"><div><div class="muted small">Выучено слов</div><div class="hero-num">${s.learned}<span>из ${s.total}</span></div>
      <div class="muted small">На повторение сейчас: ${s.due}</div></div>${ring(s.percent)}</div>
      <div class="hero-actions">
        <button class="btn mint big" data-a="cardsStart" data-deck="smart">${ic('cards')} Занятие на сегодня</button>
        <a class="btn light" href="#/block/${cur.id}">Продолжить курс: блок ${cur.id}</a>
      </div></section>`;
    if (isIOS && !isStandalone()) {
      html += `<a class="banner" href="#/install"><span style="font-size:26px">📲</span><span><b>Установите на экран «Домой»</b><span class="small muted">Полный экран и работа без интернета</span></span></a>`;
    }
    html += `<div class="section-title">Курс · 10 блоков</div>`;
    TM.BLOCKS.forEach((b) => {
      const p = blockProgress(b);
      const open = blockUnlocked(b);
      const cls = !open ? 'locked' : p >= 70 ? 'done' : '';
      html += `<a class="block-item ${cls}" ${open ? `href="#/block/${b.id}"` : `data-a="locked" data-n="${b.id - 1}"`}>
        <div class="num">${p >= 70 && open ? '✓' : b.id}</div>
        <div class="body"><div class="t">${esc(b.title)}</div><div class="small muted">${esc(b.desc)}</div>${open ? bar(p) : ''}</div>
        <div class="pct">${open ? p + '%' : ic('lock')}</div></a>`;
    });
    return { title: 'THAI MASTER', html };
  }

  /* ---------- Блок курса ---------- */
  function renderBlock(id) {
    const b = TM.BLOCKS.find((x) => x.id === id);
    if (!b) return { redirect: 'home' };
    if (!blockUnlocked(b)) return { redirect: 'home' };
    const p = blockProgress(b);
    const g = TM.GRAMMAR.find((x) => x.id === b.grammar);
    let html = `<div class="card"><span class="badge">Блок ${b.id} из ${TM.BLOCKS.length}</span>
      <h2 style="margin-top:10px">${esc(b.title)}</h2><p class="muted">${esc(b.desc)}</p>${bar(p)}
      <div class="small muted" style="margin-top:6px">Пройдено ${p}%. ${b.id < TM.BLOCKS.length ? 'Следующий блок откроется с 70%.' : ''}</div></div>`;
    if (b.dialogs) {
      html += `<div class="section-title">Диалоги</div>`;
      TM.DIALOGS.forEach((d) => {
        html += `<a class="deck" href="#/dialogs/${d.id}"><span class="ico">${d.icon}</span><span class="body"><span class="t">${esc(d.title)}</span><br><span class="small muted">${esc(d.desc)}</span></span>${S.dialogs[d.id] ? '<span class="badge">✓</span>' : ''}</a>`;
      });
      html += `<a class="deck" href="#/grammar/${g.id}"><span class="ico">📘</span><span class="body"><span class="t">Грамматика: ${esc(g.title)}</span></span></a>`;
      return { title: 'Блок ' + b.id, back: 'home', html };
    }
    const ids = C.blockWords(b);
    const best = S.blocks[b.id];
    const d = TM.DIALOGS.find((x) => x.id === b.dialog);
    html += `<div class="section-title">Шаги блока</div>
      <button class="deck" data-a="cardsStart" data-deck="block:${b.id}"><span class="ico">🃏</span><span class="body"><span class="t">1. Учить слова карточками</span><br><span class="small muted">${ids.length} слов · выучено ${C.idsStats(ids).learned}</span></span></button>
      <a class="deck" href="#/grammar/${g.id}"><span class="ico">📘</span><span class="body"><span class="t">2. Грамматика: ${esc(g.title)}</span><br><span class="small muted">${esc(g.sub)}</span></span></a>
      <a class="deck" href="#/dialogs/${d.id}"><span class="ico">${d.icon}</span><span class="body"><span class="t">3. Диалог: ${esc(d.title)}</span><br><span class="small muted">${esc(d.desc)}</span></span>${S.dialogs[d.id] ? '<span class="badge">✓</span>' : ''}</a>
      <button class="deck" data-a="blockTest" data-b="${b.id}"><span class="ico">✅</span><span class="body"><span class="t">4. Тест блока</span><br><span class="small muted">${best ? 'Лучший результат: ' + best + '%' : '20 вопросов, нужно от 70%'}</span></span></button>
      <div class="section-title">Слова блока</div>`;
    ids.forEach((wid) => { html += wordRow(C.byId[wid]); });
    return { title: 'Блок ' + b.id, back: 'home', html };
  }

  /* ---------- Словарь ---------- */
  const inWant = (id) => S.want.includes(id);
  function wordRow(w) {
    const on = inWant(w.id);
    return `<div class="swipe"><div class="swipe-bg ${on ? 'rm' : ''}">${on ? '✕ Убрать' : '⭐ Хочу выучить'}</div><div class="word-row" data-a="openWord" data-id="${w.id}"><span class="dot ${wordStatus(w.id)}"></span>
      <div class="main"><div class="th">${esc(w.th)}</div><div class="tr">${esc(w.tr)}</div><div class="ru">${esc(w.ru)}</div></div>${on ? '<span class="wstar">⭐</span>' : ''}${sayBtn(w)}</div></div>`;
  }
  function wantIds() { return S.want.filter((id) => C.byId[id]); }
  function toggleWant(id) {
    if (!C.byId[id]) return;
    const i = S.want.indexOf(id);
    if (i >= 0) { S.want.splice(i, 1); toast('Убрано из «Хочу выучить»'); }
    else { S.want.unshift(id); toast('⭐ Добавлено в «Хочу выучить»'); }
    saveKV('want');
    const chip = $('#wantChip'); if (chip) chip.textContent = '⭐ Хочу выучить · ' + wantIds().length;
    if ($('#sheet .sheet')) openWord(id);
    const r = route()[0];
    if (r === 'dict') refreshDictList(); else if (r === 'cards' || r === 'tests' || r === 'block' || r === 'progress') render();
    else document.querySelectorAll(`.word-row[data-id="${id}"]`).forEach((row) => { const w = C.byId[id]; row.parentElement.outerHTML = wordRow(w); });
  }
  function dictFiltered() {
    const q = S.dict.q.trim().toLowerCase().replace(/ё/g, 'е');
    const qn = q.replace(/[-\s]/g, '');
    const want = S.dict.cat === 'want';
    const base = want ? wantIds().map((id) => C.byId[id]) : C.words;
    return base.filter((w) => {
      if (!want && S.dict.cat !== 'all' && w.cat !== S.dict.cat) return false;
      if (!q) return true;
      const tr = w.tr.toLowerCase().replace(/ё/g, 'е');
      return w.th.includes(S.dict.q.trim()) || tr.includes(q) || tr.replace(/[-\s]/g, '').includes(qn) || w.ru.toLowerCase().replace(/ё/g, 'е').includes(q);
    });
  }
  function dictListHtml() {
    const list = dictFiltered();
    const shown = list.slice(0, S.dict.limit);
    const want = S.dict.cat === 'want';
    let head = S.dict.cat === 'all' ? `Найдено: ${list.length}` : want ? `⭐ Хочу выучить · ${list.length} слов` : `${catName(S.dict.cat)} · выучено ${C.catStats(S.dict.cat).learned} из ${list.length}`;
    if (S.dict.q && S.dict.cat !== 'all') head = `Найдено: ${list.length}`;
    let html = `<div class="list-head"><span>${head}</span></div>`;
    if (want && !S.dict.q) {
      if (list.length >= 4) html += `<div class="row2" style="margin-bottom:12px"><button class="btn primary" data-a="catTest" data-cat="want">✅ Тест (${list.length})</button><button class="btn" data-a="cardsStart" data-deck="want">🃏 Карточки</button></div>`;
      else if (list.length) html += `<div class="small muted" style="margin:-2px 2px 10px">Для теста нужно хотя бы 4 слова.</div>`;
      if (!list.length) return html + `<div class="empty">Пока пусто.<br>Открой любой раздел словаря и смахни нужное слово влево — оно появится здесь.</div>`;
      html += `<div class="small muted" style="margin:-2px 2px 10px">Смахни слово влево, чтобы убрать его из списка.</div>`;
    } else if (S.dict.cat !== 'all' && !S.dict.q) html += `<button class="btn primary" style="margin-bottom:12px" data-a="catTest" data-cat="${S.dict.cat}">✅ Тест по разделу (${list.length} слов)</button>`;
    if (!want && !S.want.length && list.length) html += `<div class="small muted" style="margin:-2px 2px 10px">💡 Смахни слово влево — оно попадёт в «Хочу выучить».</div>`;
    if (!list.length) return html + `<div class="empty">Ничего не найдено.<br>Попробуйте другое слово или раздел «Все».</div>`;
    shown.forEach((w) => { html += wordRow(w); });
    if (list.length > shown.length) html += `<button class="btn" data-a="dictMore">Показать ещё (${list.length - shown.length})</button>`;
    return html;
  }
  function renderDict() {
    let chips = `<button class="chip ${S.dict.cat === 'all' ? 'on' : ''}" data-a="dictCat" data-cat="all">Все · 1000</button><button class="chip ${S.dict.cat === 'want' ? 'on' : ''}" id="wantChip" data-a="dictCat" data-cat="want">⭐ Хочу выучить · ${wantIds().length}</button>`;
    TM.CATS.forEach((c) => { chips += `<button class="chip ${S.dict.cat === c.id ? 'on' : ''}" data-a="dictCat" data-cat="${c.id}">${c.icon} ${esc(c.name)}</button>`; });
    const html = `<div class="search">${ic('search')}<input id="q" type="search" inputmode="search" autocomplete="off" autocorrect="off" placeholder="Поиск: тайский, транскрипция, перевод" value="${esc(S.dict.q)}"></div>
      <div class="chips" id="chips">${chips}</div><div id="dictList">${dictListHtml()}</div>`;
    return {
      title: 'Словарь', html,
      after: () => { const on = $('#chips .chip.on'); if (on && on.scrollIntoView) on.scrollIntoView({ inline: 'center', block: 'nearest' }); }
    };
  }
  function refreshDictList() { const el = $('#dictList'); if (el) el.innerHTML = dictListHtml(); }

  /* Карточка слова (нижняя панель) */
  function openWord(id) {
    const w = C.byId[id]; if (!w) return;
    const s = C.st(id); const status = wordStatus(id);
    $('#sheet').innerHTML = `<div class="sheet-bg" data-a="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true">
      <div class="sheet-handle"></div><div class="cat-label">${catName(w.cat)}</div>
      <div class="big-th">${esc(w.th)}</div><div class="big-tr">${esc(w.tr)}</div><div class="big-ru">${esc(w.ru)}</div>
      <div style="margin-top:14px"><button class="btn primary" data-a="say" data-id="${w.id}">${ic('sound')} Слушать</button></div>
      <div class="ex" data-a="sayText" data-t="${esc(w.exTh)}"><div style="flex:1"><div class="label">Пример</div><div class="th">${esc(w.exTh)}</div><div class="tr">${esc(w.exTr)}</div><div class="ru">${esc(w.exRu)}</div></div><span class="say-ic">${ic('sound')}</span></div>
      ${w.note ? `<div class="note">💡 ${esc(w.note)}</div>` : ''}
      <div class="stats-line"><span>Статус: <b>${STATUS_TEXT[status]}</b></span><span>✓ ${s.ok}</span><span>✗ ${s.bad}</span></div>
      <div class="row2"><button class="btn" data-a="markLearned" data-id="${w.id}">✓ Я это знаю</button><button class="btn" data-a="resetWord" data-id="${w.id}">↺ Сбросить</button></div>
      <button class="btn ${inWant(w.id) ? '' : 'primary'}" style="margin-top:10px" data-a="toggleWant" data-id="${w.id}">${inWant(w.id) ? '✕ Убрать из «Хочу выучить»' : '⭐ В «Хочу выучить»'}</button>
      <button class="btn" style="margin-top:10px" data-a="closeSheet">Закрыть</button></div>`;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() { $('#sheet').innerHTML = ''; document.body.style.overflow = ''; }

  /* ---------- Карточки ---------- */
  function deckIds(deck) {
    if (deck === 'smart') return { ids: COURSE_ORDER, title: 'Занятие на сегодня', opts: {} };
    if (deck === 'due') return { ids: C.words.map((w) => w.id), title: 'Повторение', opts: { onlyDue: true } };
    if (deck === 'want') return { ids: wantIds(), title: '⭐ Хочу выучить', opts: { all: true, reviewLimit: 500 } };
    if (deck === 'hard') return { ids: C.hardWords().map((w) => w.id), title: 'Сложные слова', opts: { all: true } };
    if (deck.startsWith('cat:')) { const c = deck.slice(4); return { ids: C.words.filter((w) => w.cat === c).map((w) => w.id), title: C.catById[c].name, opts: {} }; }
    if (deck.startsWith('block:')) { const b = TM.BLOCKS.find((x) => x.id === +deck.slice(6)); return { ids: C.blockWords(b), title: 'Блок ' + b.id + ': ' + b.title, opts: {} }; }
    if (deck.startsWith('list:')) return { ids: deck.slice(5).split(',').filter((id) => C.byId[id]), title: 'Ошибки теста', opts: { all: true } };
    return { ids: [], title: '', opts: {} };
  }
  function cardsStart(deck) {
    const d = deckIds(deck);
    const queue = C.buildSession(d.ids, Object.assign({ newLimit: S.settings.newPerSession, reviewLimit: 30 }, d.opts));
    if (!queue.length) { toast(deck === 'due' ? 'Сейчас нечего повторять 🎉' : 'В этом наборе нет слов'); return; }
    S.session = { deck, title: d.title, queue, total: queue.length, done: 0, known: 0, again: 0, failed: {}, showTr: S.settings.showTr, showRu: false, finished: false, started: Date.now() };
    closeSheet();
    go('cards/run');
    if (S.settings.autoSpeak) SP.speak(C.byId[queue[0]].th);
  }
  function renderCards() {
    const s = C.stats();
    const cur = currentBlock();
    const hard = C.hardWords().length;
    let html = `<div class="card"><h2>Карточки</h2><p class="muted">Слова, на которых вы нажали «Повторить», возвращаются чаще. Выученные появляются всё реже — через 1, 3, 7, 16 и 35 дней.</p>
      <div class="row2" style="margin-bottom:12px"><div class="kpi" style="box-shadow:none;background:var(--surface-2)"><div class="v">${s.due}</div><div class="l">на повторение</div></div>
      <div class="kpi" style="box-shadow:none;background:var(--surface-2)"><div class="v">${s.total - s.seen}</div><div class="l">новых слов</div></div></div>
      <button class="btn primary big" data-a="cardsStart" data-deck="smart">${ic('play')} Занятие на сегодня</button>
      <div class="small muted" style="margin-top:8px;text-align:center">Сначала повторение, затем ${S.settings.newPerSession} новых слов по курсу</div></div>
      <div class="section-title">Наборы</div>
      <button class="deck" data-a="cardsStart" data-deck="due" ${s.due ? '' : 'disabled'}><span class="ico">🔁</span><span class="body"><span class="t">На повторение</span><br><span class="small muted">${s.due} слов ждут повторения</span></span></button>
      <button class="deck" data-a="cardsStart" data-deck="hard" ${hard ? '' : 'disabled'}><span class="ico">🔥</span><span class="body"><span class="t">Сложные слова</span><br><span class="small muted">${hard ? hard + ' слов с частыми ошибками' : 'Пока нет'}</span></span></button>
      <button class="deck" data-a="cardsStart" data-deck="want" ${wantIds().length ? '' : 'disabled'}><span class="ico">⭐</span><span class="body"><span class="t">Хочу выучить</span><br><span class="small muted">${wantIds().length ? wantIds().length + ' слов' : 'Пока пусто — смахни слово в словаре влево'}</span></span></button>
      ${cur.dialogs ? '' : `<button class="deck" data-a="cardsStart" data-deck="block:${cur.id}"><span class="ico">🎓</span><span class="body"><span class="t">Курс: блок ${cur.id}</span><br><span class="small muted">${esc(cur.title)}</span></span></button>`}
      <div class="section-title">Разделы словаря</div>`;
    TM.CATS.forEach((c) => {
      const cs = C.catStats(c.id);
      html += `<button class="deck" data-a="cardsStart" data-deck="cat:${c.id}"><span class="ico">${c.icon}</span><span class="body"><span class="t">${esc(c.name)}</span><br><span class="small muted">выучено ${cs.learned} из ${cs.total}</span>${bar(cs.percent)}</span></button>`;
    });
    return { title: 'Карточки', html };
  }
  function renderCardRun() {
    const ss = S.session;
    if (!ss) return { redirect: 'cards' };
    if (ss.finished || !ss.queue.length) return renderCardSummary();
    const w = C.byId[ss.queue[0]];
    const pct = Math.round((ss.done / (ss.done + ss.queue.length)) * 100);
    const html = `<div class="run-top"><button class="link" data-a="cardsEnd">✕ Закончить</button><span class="small muted">Осталось ${ss.queue.length} · ✓ ${ss.known} · ↻ ${ss.again}</span></div>
      ${bar(pct)}
      <div class="flash ${ss.failed[w.id] ? 'failed' : ''}">
        <div class="cat-label">${catName(w.cat)}${ss.failed[w.id] ? ' · <span class="badge warn">повтор</span>' : ''}</div>
        <div class="big-th">${esc(w.th)}</div>
        <div class="big-tr ${ss.showTr ? '' : 'hidden'}">${esc(w.tr)}</div>
        <div class="reveal ${ss.showRu ? '' : 'hidden'}"><div class="big-ru">${esc(w.ru)}</div>
          <div class="ex" data-a="sayText" data-t="${esc(w.exTh)}"><div style="flex:1"><div class="th">${esc(w.exTh)}</div><div class="tr">${esc(w.exTr)}</div><div class="ru">${esc(w.exRu)}</div></div><span class="say-ic">${ic('sound')}</span></div>
          ${w.note ? `<div class="note" style="text-align:left">💡 ${esc(w.note)}</div>` : ''}</div>
      </div>
      <div class="row3"><button class="btn" data-a="say" data-id="${w.id}">${ic('sound')} Слушать</button>
        <button class="btn ${ss.showTr ? 'primary' : ''}" data-a="cardTr">Транскрипция</button>
        <button class="btn ${ss.showRu ? 'primary' : ''}" data-a="cardRu">Перевод</button></div>
      <div class="row2"><button class="btn again big" data-a="cardAgain">↻ Повторить</button><button class="btn know big" data-a="cardKnow">✓ Знаю</button></div>`;
    return { title: ss.title, html };
  }
  function cardAnswer(known) {
    const ss = S.session; if (!ss || !ss.queue.length) return;
    const id = ss.queue.shift();
    saveWord(C.answerCard(id, known, !!ss.failed[id]));
    if (known) { ss.known++; ss.done++; } else { ss.again++; ss.failed[id] = true; ss.queue.splice(Math.min(3, ss.queue.length), 0, id); }
    touchDay((d) => { d.cards++; if (known) d.known++; else d.again++; });
    ss.showRu = false; ss.showTr = S.settings.showTr;
    if (!ss.queue.length) finishCards();
    render();
    if (ss.queue.length && S.settings.autoSpeak) SP.speak(C.byId[ss.queue[0]].th);
  }
  function finishCards() {
    const ss = S.session; if (!ss || ss.finished) return;
    ss.finished = true;
    if (ss.done || ss.again) addHistory('cards', 'Карточки: ' + ss.title, `пройдено ${ss.done}, с первого раза ${firstTryCount(ss)}, повторов ${ss.again}`);
  }
  const firstTryCount = (ss) => ss.done - Object.keys(ss.failed).filter((id) => !ss.queue.includes(id)).length;
  function renderCardSummary() {
    const ss = S.session;
    const s = C.stats();
    const firstTry = firstTryCount(ss);
    const html = `<div class="card" style="text-align:center"><div style="font-size:54px">🎉</div><h2>Занятие окончено</h2>
      <p class="muted">${esc(ss.title)}</p>
      <div class="kpis" style="margin-top:14px"><div class="kpi"><div class="v">${ss.done}</div><div class="l">карточек пройдено</div></div>
      <div class="kpi"><div class="v">${Math.max(0, firstTry)}</div><div class="l">знал с первого раза</div></div>
      <div class="kpi"><div class="v">${ss.again}</div><div class="l">нажатий «Повторить»</div></div>
      <div class="kpi"><div class="v">${s.learned}</div><div class="l">всего выучено</div></div></div>
      <div class="stack"><button class="btn primary big" data-a="cardsStart" data-deck="${esc(ss.deck)}">Ещё занятие</button>
      <button class="btn" data-a="testFromSession">Проверить себя тестом</button>
      <a class="btn" href="#/home">На главную</a></div></div>`;
    return { title: 'Итоги', html };
  }

  /* ---------- Тесты ---------- */
  const MODES = [['mix', 'Смешанный'], ['th2ru', 'Тайский → русский'], ['ru2th', 'Русский → тайский'], ['audio', 'На слух'], ['pron', 'Произношение']];
  function scopeIds(scope) {
    if (scope === 'all') return C.words.map((w) => w.id);
    if (scope === 'learned') return C.words.filter((w) => C.isLearned(C.st(w.id))).map((w) => w.id);
    if (scope === 'seen') return C.words.filter((w) => C.st(w.id).seen).map((w) => w.id);
    if (scope.startsWith('cat:')) return C.words.filter((w) => w.cat === scope.slice(4)).map((w) => w.id);
    if (scope.startsWith('block:')) return C.blockWords(TM.BLOCKS.find((b) => b.id === +scope.slice(6)));
    if (scope.startsWith('list:')) return scope.slice(5).split(',').filter((id) => C.byId[id]);
    return [];
  }
  function scopeTitle(scope) {
    if (scope === 'all') return 'Все слова';
    if (scope === 'learned') return 'Выученные слова';
    if (scope === 'seen') return 'Изученные слова';
    if (scope.startsWith('cat:')) return C.catById[scope.slice(4)].name;
    if (scope.startsWith('block:')) return 'Блок ' + scope.slice(6);
    return 'Слова';
  }
  function renderTests() {
    const ts = S.testSetup;
    const rec = SP.recSupported();
    let modes = '';
    MODES.forEach(([m, name]) => {
      const dis = m === 'pron' && !rec;
      modes += `<button class="chip ${ts.mode === m ? 'on' : ''}" data-a="testMode" data-m="${m}" ${dis ? 'disabled' : ''}>${name}</button>`;
    });
    let opts = `<option value="all">Все слова (1000)</option>`;
    const learned = C.stats().learned, seen = C.stats().seen;
    if (seen >= 4) opts += `<option value="seen">Изученные слова (${seen})</option>`;
    if (learned >= 4) opts += `<option value="learned">Выученные слова (${learned})</option>`;
    opts += `<optgroup label="Блоки курса">`;
    TM.BLOCKS.filter((b) => !b.dialogs).forEach((b) => { opts += `<option value="block:${b.id}">Блок ${b.id}: ${esc(b.title)}</option>`; });
    opts += `</optgroup><optgroup label="Разделы словаря">`;
    TM.CATS.forEach((c) => { opts += `<option value="cat:${c.id}">${c.icon} ${esc(c.name)}</option>`; });
    opts += `</optgroup>`;
    let counts = '';
    [10, 20, 50].forEach((n) => { counts += `<button class="chip ${ts.count === n ? 'on' : ''}" data-a="testCount" data-n="${n}">${n} вопросов</button>`; });
    let html = `<div class="card"><h2>Тесты</h2>
      <div class="field-label">Тип заданий</div><div class="seg">${modes}</div>
      ${rec ? '' : '<div class="small muted" style="margin:-6px 0 12px">Проверка произношения недоступна в этом браузере.</div>'}
      ${ts.mode === 'pron' ? '<div class="small muted" style="margin:-6px 0 12px">Нужен интернет и доступ к микрофону. Распознавание речи работает не во всех режимах iPhone — если не получится, откройте приложение в Safari.</div>' : ''}
      <div class="field-label">Что проверять</div><select class="inp" id="scope">${opts}</select>
      <div class="field-label">Количество</div><div class="seg">${counts}</div>
      <button class="btn primary big" data-a="testStart">${ic('play')} Начать тест</button></div>
      <div class="section-title">Тест по разделам</div>
      <div class="small muted" style="margin:-4px 2px 10px">Тайское слово с транскрипцией — выбираешь перевод. Все слова раздела.</div>
      ${catTestList()}
      <div class="card accent"><h3>🏆 Итоговый тест</h3><p class="muted">50 вопросов по всему словарю: перевод в обе стороны и на слух.</p>
      <button class="btn mint" data-a="finalTest">Пройти итоговый тест</button></div>`;
    if (S.tests.length) {
      html += `<div class="section-title">Последние результаты</div><div class="card">`;
      S.tests.slice(0, 6).forEach((t) => { html += `<div class="hist"><span class="when">${fmtDate(t.t)}</span><span style="flex:1">${esc(t.title)}</span><b>${t.percent}%</b></div>`; });
      html += `</div>`;
    }
    return { title: 'Тесты', html, after: () => { const sel = $('#scope'); if (sel) sel.value = ts.scope; if (sel && sel.value !== ts.scope) { ts.scope = 'all'; sel.value = 'all'; } } };
  }
  function catTestList() {
    const wn = wantIds().length, wr = S.catTests.want;
    const winfo = wn < 4 ? (wn ? `${wn} слов · для теста нужно от 4` : 'Пока пусто — смахни слово в словаре влево') : wr && wr.total === wn ? `знаешь ${wr.best} из ${wr.total} · последний раз ${wr.last}` : `${wn} слов`;
    let h = `<button class="deck" data-a="catTest" data-cat="want" ${wn < 4 ? 'disabled' : ''}><span class="ico">⭐</span><span class="body"><span class="t">Хочу выучить</span><br><span class="small muted">${winfo}</span>${wr && wr.total === wn && wn >= 4 ? bar(Math.round(wr.best / wr.total * 100)) : ''}</span></button>`;
    TM.CATS.forEach((c) => {
      const r = S.catTests[c.id];
      const n = C.words.filter((w) => w.cat === c.id).length;
      const info = r ? `знаешь ${r.best} из ${r.total} · последний раз ${r.last}` : `${n} слов · ещё не проходил`;
      h += `<button class="deck" data-a="catTest" data-cat="${c.id}"><span class="ico">${c.icon}</span><span class="body"><span class="t">${esc(c.name)}</span><br><span class="small muted">${info}</span>${r ? bar(Math.round(r.best / r.total * 100)) : ''}</span></button>`;
    });
    return h;
  }
  function catTest(cat) {
    const c = cat === 'want' ? { icon: '⭐', name: 'Хочу выучить' } : C.catById[cat]; if (!c) return;
    const ids = cat === 'want' ? wantIds() : C.words.filter((w) => w.cat === cat).map((w) => w.id);
    closeSheet();
    startQuiz(ids, ids.length, 'th2ru', c.icon + ' ' + c.name, { catId: cat, trFirst: true });
  }
  function startQuiz(ids, count, mode, title, extra) {
    if (ids.length < 4) { toast('Нужно хотя бы 4 слова. Выберите другой набор.'); return; }
    S.quiz = Object.assign({ title, mode, items: C.makeQuiz(ids, count, mode), pos: 0, correct: 0, wrong: 0, skipped: 0, answered: false, chosen: -1, mistakes: [], pron: null, listening: false, started: Date.now(), ids, count }, extra || {});
    go('tests/run');
    const it = S.quiz.items[0];
    if (it.type === 'audio') SP.speak(C.byId[it.id].th);
  }
  function renderTestRun() {
    const q = S.quiz;
    if (!q) return { redirect: 'tests' };
    const it = q.items[q.pos];
    const w = C.byId[it.id];
    const n = q.items.length;
    let prompt = '';
    if (it.type === 'th2ru') prompt = `<div class="q-label">Выберите перевод</div><div class="q-big">${esc(w.th)}</div>${q.answered || q.trFirst ? `<div class="big-tr">${esc(w.tr)}</div>` : ''}<div style="margin-top:8px">${sayBtn(w)}</div>`;
    if (it.type === 'ru2th') prompt = `<div class="q-label">Выберите тайское слово</div><div class="q-ru">${esc(w.ru)}</div>`;
    if (it.type === 'audio') prompt = `<div class="q-label">Послушайте и выберите перевод</div><button class="big-say" data-a="say" data-id="${w.id}" aria-label="Слушать">${ic('sound')}</button>${q.answered ? `<div class="q-big" style="font-size:34px;margin-top:10px">${esc(w.th)}</div><div class="big-tr">${esc(w.tr)}</div>` : ''}`;
    if (it.type === 'pron') {
      prompt = `<div class="q-label">Произнесите слово вслух</div><div class="q-big">${esc(w.th)}</div><div class="big-tr">${esc(w.tr)}</div><div class="big-ru">${esc(w.ru)}</div>
        <div style="display:flex;gap:18px;justify-content:center;margin-top:16px"><button class="big-say" data-a="say" data-id="${w.id}" aria-label="Эталон">${ic('sound')}</button>
        <button class="big-say mic ${q.listening ? 'listening' : ''}" data-a="pronStart" aria-label="Сказать">${ic('mic')}</button></div>
        <div class="small muted" style="margin-top:8px">${q.listening ? 'Слушаю… говорите' : '🔊 — эталон, 🎤 — сказать самому'}</div>`;
    }
    let body = '';
    if (it.type !== 'pron') {
      body = '<div class="opts">';
      it.options.forEach((oid, i) => {
        const o = C.byId[oid];
        let cls = '';
        if (q.answered) { if (i === it.correct) cls = 'right'; else if (i === q.chosen) cls = 'wrong'; }
        if (it.type === 'ru2th') body += `<button class="opt thai ${cls}" data-a="answer" data-i="${i}" ${q.answered ? 'disabled' : ''}>${esc(o.th)}${q.answered ? `<span class="sub">${esc(o.tr)} — ${esc(o.ru)}</span>` : ''}</button>`;
        else body += `<button class="opt ${cls}" data-a="answer" data-i="${i}" ${q.answered ? 'disabled' : ''}>${esc(o.ru)}</button>`;
      });
      body += '</div>';
    }
    if (q.answered) {
      const ok = it.type === 'pron' ? q.pron && q.pron.ok : q.chosen === it.correct;
      let fb = '';
      if (it.type === 'pron') {
        fb = q.pron && q.pron.ok ? `<b>✓ Отлично, похоже!</b>` : `<b>✗ Пока не похоже.</b> Послушайте эталон и попробуйте ещё.`;
        fb += q.pron && q.pron.heard ? `<div class="small" style="margin-top:6px">Распознано: <span class="th">${esc(q.pron.heard)}</span> (совпадение ${Math.round(q.pron.score * 100)}%)</div>` : '';
      } else {
        fb = ok ? '<b>✓ Правильно!</b>' : '<b>✗ Неверно.</b> Правильный ответ:';
        fb += `<div class="th" style="margin-top:6px">${esc(w.th)}</div><div class="small"><b>${esc(w.tr)}</b> — ${esc(w.ru)}</div>`;
      }
      body += `<div class="feedback ${ok ? 'ok' : 'bad'}">${fb}</div>
        <div class="${it.type === 'pron' ? 'row2' : ''}" style="margin-top:12px">${it.type === 'pron' ? '<button class="btn" data-a="pronStart">🎤 Ещё раз</button>' : ''}<button class="btn primary big" data-a="testNext">${q.pos + 1 < n ? 'Дальше →' : 'Результат'}</button></div>`;
    } else if (it.type === 'pron') {
      if (q.pron && q.pron.error) body += `<div class="feedback bad">${esc(q.pron.error)}</div>`;
      body += `<button class="btn" style="margin-top:14px" data-a="pronSkip">Пропустить</button>`;
    }
    const pct = Math.round((q.pos / n) * 100);
    const html = `<div class="run-top"><button class="link" data-a="testQuit">✕ Выйти</button><span class="small muted">Вопрос ${q.pos + 1} из ${n} · ✓ ${q.correct} · ✗ ${q.wrong}</span></div>
      ${bar(pct)}<div class="card" style="margin-top:12px"><div class="q-prompt">${prompt}</div>${body}</div>`;
    return { title: q.title, html };
  }
  function answer(i) {
    const q = S.quiz; if (!q || q.answered) return;
    const it = q.items[q.pos];
    const ok = i === it.correct;
    q.answered = true; q.chosen = i;
    if (ok) q.correct++; else { q.wrong++; q.mistakes.push(it.id); }
    saveWord(C.answerTest(it.id, ok));
    touchDay((d) => { if (ok) d.correct++; else d.wrong++; });
    render();
    SP.speak(C.byId[it.id].th);
  }
  const PRON_ERR = {
    'not-allowed': 'Нет доступа к микрофону или распознаванию речи. Разрешите их в настройках Safari (Настройки → Приложения → Safari → Микрофон) и включите Siri.',
    'service-not-allowed': 'Распознавание речи запрещено. На iPhone включите Siri и Диктовку в настройках.',
    'no-speech': 'Ничего не услышал. Нажмите 🎤 и скажите слово громче.',
    'network': 'Для распознавания речи нужен интернет.',
    'audio-capture': 'Микрофон недоступен.',
    'not-supported': 'Распознавание речи не поддерживается в этом браузере.'
  };
  function pronStart() {
    const q = S.quiz; if (!q || q.listening) return;
    const it = q.items[q.pos];
    const w = C.byId[it.id];
    q.listening = true; render();
    SP.listen((alts) => {
      q.listening = false;
      const res = C.pronScore(w.th, alts);
      const first = !q.answered;
      q.pron = res;
      if (first) {
        q.answered = true;
        if (res.ok) q.correct++; else { q.wrong++; q.mistakes.push(it.id); }
        saveWord(C.answerTest(it.id, res.ok));
        touchDay((d) => { if (res.ok) d.correct++; else d.wrong++; });
      }
      render();
    }, (err) => {
      q.listening = false;
      if (!q.answered) q.pron = { error: PRON_ERR[err] || 'Не удалось распознать речь (' + err + ').' };
      render();
    });
  }
  function testNext() {
    const q = S.quiz; if (!q) return;
    q.pos++; q.answered = false; q.chosen = -1; q.pron = null; q.listening = false;
    if (q.pos >= q.items.length) { finishQuiz(); return; }
    render();
    const it = q.items[q.pos];
    if (it.type === 'audio') SP.speak(C.byId[it.id].th);
  }
  function finishQuiz() {
    const q = S.quiz; if (!q) return;
    const answered = q.correct + q.wrong;
    const percent = answered ? Math.round((q.correct / answered) * 100) : 0;
    const rec = { t: Date.now(), title: q.title, mode: q.mode, n: q.items.length, correct: q.correct, wrong: q.wrong, skipped: q.skipped, percent };
    if (answered) {
      S.tests.unshift(rec); if (S.tests.length > 200) S.tests.length = 200; saveKV('tests');
      if (q.blockId) { S.blocks[q.blockId] = Math.max(S.blocks[q.blockId] || 0, percent); saveKV('blocks'); }
      if (q.catId && q.pos >= q.items.length) {
        const prev = S.catTests[q.catId];
        const r = { last: q.correct, total: q.items.length, best: prev && prev.total === q.items.length ? Math.max(prev.best, q.correct) : q.correct, t: Date.now() };
        S.catTests[q.catId] = r; saveKV('catTests');
      }
      touchDay((d) => { d.tests++; });
      addHistory('test', 'Тест: ' + q.title, `${q.correct} из ${answered} (${percent}%)`);
    }
    S.lastResult = Object.assign({}, q, { percent });
    S.quiz = null;
    go('tests/result');
  }
  function renderTestResult() {
    const r = S.lastResult;
    if (!r) return { redirect: 'tests' };
    const msg = r.percent >= 90 ? 'Превосходно! 🏆' : r.percent >= 70 ? 'Хороший результат! 👍' : r.percent >= 50 ? 'Неплохо, но стоит повторить 💪' : 'Повторите слова карточками и попробуйте снова 📚';
    let html = `<div class="card"><div class="result-big"><div class="pct">${r.percent}%</div><h2>${msg}</h2>
      <p class="muted">${esc(r.title)} · правильно ${r.correct} из ${r.correct + r.wrong}${r.skipped ? ' · пропущено ' + r.skipped : ''}</p></div>
      ${r.catId && S.catTests[r.catId] && r.pos >= r.items.length ? `<div class="note">Знаешь ${r.correct} из ${r.items.length} слов${r.catId === 'want' ? '' : ' раздела'}. Лучший результат: ${S.catTests[r.catId].best} из ${S.catTests[r.catId].total}.</div>` : ''}
      ${r.blockId ? `<div class="note">${r.percent >= 70 ? '✅ Блок ' + r.blockId + ' пройден! Следующий блок открыт.' : 'Для прохождения блока нужно 70% или больше.'}</div>` : ''}
      <div class="stack" style="margin-top:14px">
      ${r.mistakes.length ? `<button class="btn primary" data-a="cardsStart" data-deck="list:${[...new Set(r.mistakes)].join(',')}">Учить ошибки карточками (${new Set(r.mistakes).size})</button>` : ''}
      <button class="btn" data-a="testRepeat">Пройти ещё раз</button>
      <a class="btn" href="#/${r.blockId ? 'block/' + r.blockId : 'tests'}">${r.blockId ? 'К блоку' : 'К тестам'}</a></div></div>`;
    if (r.mistakes.length) {
      html += `<div class="section-title">Ошибки</div>`;
      [...new Set(r.mistakes)].forEach((id) => { html += wordRow(C.byId[id]); });
    }
    return { title: 'Результат', back: 'tests', html };
  }

  /* ---------- Грамматика ---------- */
  function renderGrammar() {
    let html = `<div class="card"><h2>Учебник грамматики</h2><p class="muted">Простыми словами, с примерами и аудио. Нажимайте на любой пример, чтобы услышать его.</p></div>`;
    TM.GRAMMAR.forEach((g, i) => {
      html += `<a class="topic" href="#/grammar/${g.id}"><span class="ico">${esc(g.icon)}</span><span style="flex:1"><span class="t">${i + 1}. ${esc(g.title)}</span><br><span class="small muted">${esc(g.sub)}</span></span></a>`;
    });
    return { title: 'Грамматика', html };
  }
  const exRow = (e) => `<div class="ex-row" data-a="sayText" data-t="${esc(e[0])}"><div class="body"><div class="th">${esc(e[0])}</div><div class="tr">${esc(e[1])}</div><div class="ru">${esc(e[2])}</div></div><span class="say-ic">${ic('sound')}</span></div>`;
  function renderTopic(id) {
    const idx = TM.GRAMMAR.findIndex((g) => g.id === id);
    if (idx < 0) return { redirect: 'grammar' };
    const g = TM.GRAMMAR[idx];
    let html = `<div class="card"><span class="badge">Тема ${idx + 1} из ${TM.GRAMMAR.length}</span><h2 style="margin-top:10px">${esc(g.title)}</h2><p class="muted" style="margin:0">${esc(g.sub)}</p></div>`;
    g.sections.forEach((s) => {
      html += `<section class="card gram"><h3>${esc(s.h)}</h3>`;
      (s.p || []).forEach((p) => { html += `<p>${p}</p>`; });
      if (s.table === 'consonants') {
        html += `<div class="legend"><span><i style="background:#3fb67f"></i>средний класс</span><span><i style="background:#d4544c"></i>высокий</span><span><i style="background:#4a7fd4"></i>низкий</span></div><div class="cons-grid">`;
        TM.CONSONANTS.forEach((c) => {
          html += `<div class="cons ${c[4]}" data-a="sayText" data-t="${esc(c[1])}"><div class="L">${c[0]}</div><div class="n">${esc(c[2])}</div><div class="m2">${esc(c[3])}</div><div class="m2">${esc(c[5])} / ${esc(c[6])}</div></div>`;
        });
        html += `</div><p class="small muted" style="margin-top:10px">Под буквой: название, значение слова-подсказки, звук в начале / в конце слога.</p>`;
      }
      if (s.table === 'vowels') {
        html += `<div class="tbl-wrap"><table class="tbl"><tr><th>Знак</th><th>Звук</th><th>Пример</th></tr>`;
        TM.VOWELS.forEach((v) => {
          html += `<tr><td class="thv">${v[0]}</td><td><b>${esc(v[1])}</b><div class="small muted">${esc(v[2])}</div></td><td class="say" data-a="sayText" data-t="${esc(v[3])}">${esc(v[3])} 🔊<div class="small muted" style="font-family:var(--font)">${esc(v[4])} — ${esc(v[5])}</div></td></tr>`;
        });
        html += `</table></div>`;
      }
      if (s.rows) {
        html += `<div class="tbl-wrap"><table class="tbl"><tr>${s.rows.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>`;
        s.rows.rows.forEach((row) => {
          html += '<tr>' + row.map((cell, ci) => ci === s.sayCol ? `<td class="say" data-a="sayText" data-t="${esc(cell)}">${esc(cell)} 🔊</td>` : `<td>${esc(cell)}</td>`).join('') + '</tr>';
        });
        html += `</table></div>`;
      }
      if (s.ex) html += `<div style="margin-top:6px">${s.ex.map(exRow).join('')}</div>`;
      html += `</section>`;
    });
    const prev = TM.GRAMMAR[idx - 1], next = TM.GRAMMAR[idx + 1];
    html += `<div class="pager">${prev ? `<a class="btn" href="#/grammar/${prev.id}">← ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a class="btn primary" href="#/grammar/${next.id}">${esc(next.title)} →</a>` : '<a class="btn" href="#/grammar">К списку тем</a>'}</div>`;
    return { title: g.title, back: 'grammar', html };
  }

  /* ---------- Диалоги ---------- */
  function renderDialogs() {
    const done = TM.DIALOGS.filter((d) => S.dialogs[d.id]).length;
    let html = `<div class="card"><h2>Живые диалоги</h2><p class="muted">Реальные ситуации в Таиланде. Вы — мужчина, поэтому в ваших репликах ครับ. Пройдено: ${done} из ${TM.DIALOGS.length}.</p>${bar(Math.round((done / TM.DIALOGS.length) * 100))}</div>`;
    TM.DIALOGS.forEach((d) => {
      html += `<a class="deck" href="#/dialogs/${d.id}"><span class="ico">${d.icon}</span><span class="body"><span class="t">${esc(d.title)}</span><br><span class="small muted">${esc(d.desc)} · ${d.lines.length} реплик</span></span>${S.dialogs[d.id] ? '<span class="badge">✓</span>' : ''}</a>`;
    });
    return { title: 'Диалоги', html };
  }
  function renderDialog(id) {
    const d = TM.DIALOGS.find((x) => x.id === id);
    if (!d) return { redirect: 'dialogs' };
    const hide = S.dialogHide;
    let html = `<div class="card"><h2>${d.icon} ${esc(d.title)}</h2><p class="muted">${esc(d.desc)}. Нажмите на реплику, чтобы услышать её.</p>
      <div class="row2"><button class="btn primary" data-a="dlgPlay" data-d="${d.id}">${ic('play')} Слушать всё</button>
      <button class="btn" data-a="dlgHide">${hide ? 'Показать перевод' : 'Скрыть перевод'}</button></div></div><div class="chat">`;
    d.lines.forEach((l, i) => {
      html += `<div class="bubble ${l[0] === 'A' ? 'me' : ''}" data-a="dlgLine" data-d="${d.id}" data-i="${i}" id="bl${i}"><div class="who"><span>${esc(d.roles[l[0]])}</span><span class="say-ic">${ic('sound')}</span></div>
        <div class="th">${esc(l[1])}</div><div class="tr">${esc(l[2])}</div><div class="ru ${hide ? 'blur' : ''}" ${hide ? 'data-a="reveal"' : ''}>${esc(l[3])}</div></div>`;
    });
    html += `</div><button class="btn ${S.dialogs[d.id] ? '' : 'mint'} big" data-a="dlgDone" data-d="${d.id}">${S.dialogs[d.id] ? '✓ Диалог пройден' : 'Отметить как пройденный'}</button>`;
    const idx = TM.DIALOGS.indexOf(d), next = TM.DIALOGS[idx + 1];
    if (next) html += `<a class="btn" style="margin-top:10px" href="#/dialogs/${next.id}">Следующий: ${esc(next.title)} →</a>`;
    return { title: d.title, back: 'dialogs', html };
  }

  /* ---------- Прогресс ---------- */
  function lastDays(n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); out.push(dayKey(d)); }
    return out;
  }
  function streak() {
    let n = 0; const d = new Date();
    const active = (k) => S.days[k] && (S.days[k].cards || S.days[k].correct || S.days[k].wrong);
    if (!active(dayKey(d))) d.setDate(d.getDate() - 1);
    while (active(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function renderProgress() {
    const s = C.stats();
    const activeDays = Object.values(S.days).filter((d) => d.cards || d.correct || d.wrong).length;
    let html = `<div class="card" style="display:flex;align-items:center;gap:16px">${ring(s.percent, 96)}<div><h2 style="margin:0">Освоено ${s.percent}%</h2><div class="muted small">Выучено ${s.learned} из ${s.total} слов. Слово считается выученным, когда вы уверенно его знаете (уровень 2 из 5).</div></div></div>
      <div class="kpis">
        <div class="kpi"><div class="v">${s.total}</div><div class="l">всего слов в базе</div></div>
        <div class="kpi"><div class="v">${s.learned}</div><div class="l">выучено</div></div>
        <div class="kpi"><div class="v">${s.due}</div><div class="l">на повторение сейчас</div></div>
        <div class="kpi"><div class="v">${s.progress}</div><div class="l">в процессе</div></div>
        <div class="kpi"><div class="v">${s.mastered}</div><div class="l">освоено прочно</div></div>
        <div class="kpi"><div class="v">${s.hard}</div><div class="l">сложных слов</div></div>
        <div class="kpi"><div class="v">${activeDays}</div><div class="l">дней занятий</div></div>
        <div class="kpi"><div class="v">${streak()}</div><div class="l">дней подряд</div></div>
      </div>`;
    const days = lastDays(14);
    const act = days.map((k) => { const d = S.days[k] || {}; return (d.cards || 0) + (d.correct || 0) + (d.wrong || 0); });
    const maxA = Math.max(1, ...act);
    html += `<div class="card"><h3>Активность за 14 дней</h3><div class="small muted">Карточки и ответы в тестах</div><div class="chart">`;
    days.forEach((k, i) => { html += `<div class="col" title="${act[i]}"><div class="b" style="height:${(act[i] / maxA) * 100}%"></div><div class="x">${k.slice(8)}</div></div>`; });
    html += `</div></div>`;
    let carry = 0;
    const firstKnown = Object.keys(S.days).sort()[0];
    const learnedSeries = days.map((k) => { if (S.days[k]) carry = S.days[k].learned; else if (!firstKnown || k < firstKnown) carry = 0; return carry; });
    const maxL = Math.max(1, ...learnedSeries);
    html += `<div class="card"><h3>Динамика: выучено слов</h3><div class="small muted">Сколько слов было выучено к концу каждого дня</div><div class="chart">`;
    days.forEach((k, i) => { html += `<div class="col" title="${learnedSeries[i]}"><div class="b alt" style="height:${(learnedSeries[i] / maxL) * 100}%"></div><div class="x">${k.slice(8)}</div></div>`; });
    html += `</div></div>`;
    html += `<div class="card"><h3>Разделы словаря</h3>`;
    TM.CATS.forEach((c) => { const cs = C.catStats(c.id); html += `<div class="cat-row"><div class="name">${c.icon} ${esc(c.name)}${bar(cs.percent)}</div><div class="n">${cs.learned}/${cs.total}</div></div>`; });
    html += `</div>`;
    html += `<div class="card"><h3>Результаты тестов</h3>`;
    if (!S.tests.length) html += `<div class="muted small">Пока нет. Пройдите первый тест в разделе «Тесты».</div>`;
    S.tests.slice(0, 15).forEach((t) => { html += `<div class="hist"><span class="when">${fmtDate(t.t)}</span><span style="flex:1">${esc(t.title)}<div class="small muted">${t.correct} из ${t.correct + t.wrong}</div></span><b>${t.percent}%</b></div>`; });
    html += `</div>`;
    html += `<div class="card"><h3>История занятий</h3>`;
    if (!S.history.length) html += `<div class="muted small">Здесь появятся ваши занятия.</div>`;
    S.history.slice(0, 25).forEach((h) => { html += `<div class="hist"><span class="when">${fmtDate(h.t)}</span><span style="flex:1">${esc(h.title)}<div class="small muted">${esc(h.detail || '')}</div></span></div>`; });
    html += `</div>`;
    const hard = C.hardWords();
    html += `<div class="card"><h3>Сложные слова</h3>`;
    if (!hard.length) html += `<div class="muted small">Слова, в которых вы часто ошибаетесь, появятся здесь.</div>`;
    else html += `<button class="btn primary" data-a="cardsStart" data-deck="hard" style="margin:6px 0 12px">Учить сложные слова (${hard.length})</button>`;
    html += `</div>`;
    hard.slice(0, 30).forEach((w) => { html += wordRow(w); });
    html += `<div class="card"><h3>Резервная копия</h3><p class="muted small">Прогресс хранится на этом устройстве. Сохраняйте копию — её можно перенести на другой телефон или восстановить после переустановки.</p>
      <div class="row2"><button class="btn" data-a="exportData">⬇︎ Экспорт</button><button class="btn" data-a="importData">⬆︎ Импорт</button></div></div>`;
    return { title: 'Прогресс', html };
  }

  /* ---------- Настройки ---------- */
  function renderSettings() {
    const st = S.settings;
    const voice = SP.supported() ? (SP.hasThaiVoice() ? '✓ Тайский голос найден' : 'Тайский голос не найден в списке устройства') : 'Озвучка не поддерживается';
    const sw = (key, label, sub) => `<div class="set-row"><div><div>${label}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div><label class="switch"><input type="checkbox" data-set="${key}" ${st[key] ? 'checked' : ''}><span></span></label></div>`;
    let newOpts = '';
    [5, 10, 15, 20, 30].forEach((n) => { newOpts += `<option value="${n}" ${st.newPerSession === n ? 'selected' : ''}>${n}</option>`; });
    const html = `<div class="card"><h3>Озвучка</h3>
      <div class="small muted">${voice}</div>
      <div class="set-row"><div style="flex:1"><div>Скорость речи: <b id="rateVal">${st.rate.toFixed(2)}</b></div><input type="range" id="rate" min="0.5" max="1.1" step="0.05" value="${st.rate}"></div></div>
      <button class="btn" data-a="sayText" data-t="สวัสดีครับ ยินดีต้อนรับ">${ic('sound')} Проверить голос</button>
      <p class="small muted" style="margin-top:10px">Используется встроенный голос iPhone (работает без интернета). Если звука нет: выключите беззвучный режим и проверьте, что тайский голос есть в Настройки → Универсальный доступ → Устный контент → Голоса → Тайский.</p></div>
      <div class="card"><h3>Карточки</h3>
      <div class="set-row"><div>Новых слов за занятие</div><select id="newPer" class="inp" style="width:90px;margin:0">${newOpts}</select></div>
      ${sw('autoSpeak', 'Автоозвучка карточек', 'Слово произносится при показе')}
      ${sw('showTr', 'Сразу показывать транскрипцию', 'Иначе — по кнопке')}</div>
      <div class="card"><h3>Курс</h3>${sw('unlockAll', 'Открыть все блоки', 'Без последовательного прохождения')}</div>
      <div class="card"><h3>Данные</h3><p class="small muted">Хранилище: ${DB.mode() === 'idb' ? 'IndexedDB' : 'localStorage'}. Всё сохраняется только на этом устройстве.</p>
      <div class="row2"><button class="btn" data-a="exportData">⬇︎ Экспорт</button><button class="btn" data-a="importData">⬆︎ Импорт</button></div>
      <button class="btn danger" style="margin-top:10px" data-a="resetAll">${S.resetArmed > Date.now() ? 'Нажмите ещё раз — всё будет удалено' : 'Сбросить весь прогресс'}</button></div>
      <div class="card"><h3>Установка на iPhone</h3><a class="btn primary" href="#/install">📲 Как установить на экран «Домой»</a></div>
      <div class="card"><h3>Выход</h3><p class="small muted">Приложение можно закрыть в любой момент — прогресс сохраняется сразу. На iPhone смахните вверх от нижнего края экрана.</p>
      <div class="row2"><a class="btn" href="https://claude.ai" target="_blank" rel="noopener">Открыть Claude</a><a class="btn" href="https://chatgpt.com" target="_blank" rel="noopener">Открыть ChatGPT</a></div></div>
      <p class="small muted" style="text-align:center">THAI MASTER ${VERSION} · ${C.words.length} слов · ${TM.GRAMMAR.length} тем · ${TM.DIALOGS.length} диалогов</p>`;
    return { title: 'Настройки', back: 'home', html };
  }

  /* ---------- Инструкция по установке ---------- */
  function renderInstall() {
    const status = isStandalone() ? '<div class="note">✅ Приложение уже запущено с экрана «Домой».</div>' : '';
    const html = `<div class="card"><h2>📲 Установка на iPhone</h2><p class="muted">Приложение ставится прямо из Safari, без App Store.</p>${status}
      <ol class="steps" style="margin-top:14px">
        <li>Откройте адрес приложения в <b>Safari</b> (в других браузерах на iPhone такой установки может не быть).</li>
        <li>Нажмите кнопку <b>«Поделиться»</b> — квадрат со стрелкой вверх. В новых версиях iOS она может прятаться в меню <b>«•••»</b> рядом с адресной строкой.</li>
        <li>Пролистайте список и выберите <b>«На экран "Домой"»</b>.</li>
        <li>Если есть переключатель <b>«Открыть как веб-приложение»</b> — оставьте его включённым.</li>
        <li>Нажмите <b>«Добавить»</b>. На экране появится иконка THAI MASTER.</li>
      </ol></div>
      <div class="card"><h3>Что это даёт</h3><p>• Полноэкранный режим без панелей Safari.</p><p>• Работа без интернета: словарь, карточки, тесты, грамматика, диалоги и прогресс.</p><p>• iOS не удаляет данные установленного приложения так, как данные обычных сайтов.</p><p class="small muted">Без интернета не работает только проверка произношения — распознавание речи идёт через сервис Apple.</p></div>
      <div class="card"><h3>Как выйти</h3><p>Смахните вверх от нижнего края экрана — приложение закроется, прогресс уже сохранён.</p></div>`;
    return { title: 'Установка', back: 'settings', html };
  }

  /* ---------- Резервная копия ---------- */
  function exportPayload() {
    return { app: 'THAI MASTER', format: 1, exported: new Date().toISOString(), words: Object.values(C.allStates()),
      kv: { settings: S.settings, history: S.history, days: S.days, tests: S.tests, blocks: S.blocks, dialogs: S.dialogs, catTests: S.catTests, want: S.want } };
  }
  async function exportData() {
    if (window.self !== window.top) { toast('Экспорт работает в версии на своём хостинге или на экране «Домой»'); return; }
    const name = 'thai-master-backup-' + today() + '.json';
    const json = JSON.stringify(exportPayload());
    const blob = new Blob([json], { type: 'application/json' });
    try {
      const file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'THAI MASTER — резервная копия' });
        toast('Копия сохранена');
        return;
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    toast('Файл копии сохранён');
  }
  async function importFile(file) {
    try {
      const data = JSON.parse(await file.text());
      await DB.importAll(data);
      await loadState();
      toast('Прогресс восстановлен');
      render();
    } catch (e) { toast('Ошибка импорта: ' + (e.message || e)); }
  }

  /* ================= ДЕЙСТВИЯ ================= */
  const actions = {
    go: (el) => go(el.dataset.to),
    say: (el) => { const w = C.byId[el.dataset.id]; if (w) say(w.th); },
    sayText: (el) => say(el.dataset.t),
    locked: (el) => toast(`Сначала пройдите блок ${el.dataset.n} хотя бы на 70%`),
    openWord: (el) => openWord(el.dataset.id),
    closeSheet,
    markLearned: (el) => { saveWord(C.markLearned(el.dataset.id)); touchDay(() => {}); openWord(el.dataset.id); toast('Отмечено как выученное'); refreshAfterWordChange(); },
    resetWord: (el) => { saveWord(C.resetWord(el.dataset.id)); touchDay(() => {}); openWord(el.dataset.id); toast('Прогресс слова сброшен'); refreshAfterWordChange(); },
    dictCat: (el) => { S.dict.cat = el.dataset.cat; S.dict.limit = 60; document.querySelectorAll('#chips .chip').forEach((c) => c.classList.toggle('on', c === el)); refreshDictList(); window.scrollTo(0, 0); },
    dictMore: () => { S.dict.limit += 100; refreshDictList(); },
    cardsStart: (el) => cardsStart(el.dataset.deck),
    cardTr: () => { S.session.showTr = !S.session.showTr; render(); },
    cardRu: () => { S.session.showRu = !S.session.showRu; render(); },
    cardKnow: () => cardAnswer(true),
    cardAgain: () => cardAnswer(false),
    cardsEnd: () => {
      const ss = S.session;
      if (ss && !ss.done && !ss.again) { S.session = null; go('cards'); return; }
      finishCards(); render();
    },
    testFromSession: () => { const ss = S.session; const d = deckIds(ss.deck); const ids = ss.deck === 'smart' || ss.deck === 'due' ? C.words.filter((w) => C.st(w.id).seen).map((w) => w.id) : d.ids; startQuiz(ids.length >= 4 ? ids : C.words.map((w) => w.id), 10, 'mix', 'Проверка: ' + ss.title); },
    testMode: (el) => { S.testSetup.mode = el.dataset.m; render(); },
    testCount: (el) => { S.testSetup.count = +el.dataset.n; render(); },
    testStart: () => { const ts = S.testSetup; startQuiz(scopeIds(ts.scope), ts.count, ts.mode, scopeTitle(ts.scope) + ' · ' + MODES.find((m) => m[0] === ts.mode)[1].toLowerCase(), { scope: ts.scope }); },
    catTest: (el) => catTest(el.dataset.cat),
    toggleWant: (el) => toggleWant(el.dataset.id),
    finalTest: () => startQuiz(C.words.map((w) => w.id), 50, 'mix', 'Итоговый тест', { final: true }),
    blockTest: (el) => { const b = TM.BLOCKS.find((x) => x.id === +el.dataset.b); startQuiz(C.blockWords(b), 20, 'mix', 'Тест блока ' + b.id, { blockId: b.id }); },
    answer: (el) => answer(+el.dataset.i),
    testNext,
    testQuit: () => { if (S.quiz && (S.quiz.correct + S.quiz.wrong) > 0) finishQuiz(); else { S.quiz = null; go('tests'); } },
    testRepeat: () => { const r = S.lastResult; if (r) startQuiz(r.ids, r.count, r.mode, r.title, { blockId: r.blockId, scope: r.scope, final: r.final, catId: r.catId, trFirst: r.trFirst }); },
    pronStart,
    pronSkip: () => { if (S.quiz) { S.quiz.skipped++; testNext(); } },
    dlgLine: (el) => { const d = TM.DIALOGS.find((x) => x.id === el.dataset.d); say(d.lines[+el.dataset.i][1]); },
    dlgPlay: (el) => {
      const d = TM.DIALOGS.find((x) => x.id === el.dataset.d);
      const mark = (i) => { document.querySelectorAll('.bubble.playing').forEach((b) => b.classList.remove('playing')); const b = $('#bl' + i); if (b) { b.classList.add('playing'); b.scrollIntoView({ block: 'center', behavior: 'smooth' }); } };
      SP.speakList(d.lines.map((l) => l[1]), mark, () => document.querySelectorAll('.bubble.playing').forEach((b) => b.classList.remove('playing')));
    },
    dlgHide: () => { S.dialogHide = !S.dialogHide; render(); },
    reveal: (el) => el.classList.toggle('blur'),
    dlgDone: (el) => {
      const id = el.dataset.d;
      S.dialogs[id] = !S.dialogs[id]; saveKV('dialogs');
      if (S.dialogs[id]) { addHistory('dialog', 'Диалог: ' + TM.DIALOGS.find((x) => x.id === id).title, 'пройден'); toast('Диалог отмечен как пройденный'); }
      render();
    },
    exportData,
    importData: () => { const f = $('#importFile'); f.value = ''; f.click(); },
    resetAll: async () => {
      if (S.resetArmed < Date.now()) { S.resetArmed = Date.now() + 4000; render(); setTimeout(() => { if (route()[0] === 'settings') render(); }, 4100); return; }
      S.resetArmed = 0;
      await DB.clearAll();
      await loadState();
      toast('Прогресс сброшен');
      go('home');
    }
  };
  function refreshAfterWordChange() {
    const r = route()[0];
    if (r === 'dict') refreshDictList(); else if (r === 'block' || r === 'progress' || r === 'tests') render();
  }

  /* Смахивание слова влево → «Хочу выучить» */
  let sw = null, swBlock = 0;
  const SW_TH = 70;
  document.addEventListener('touchstart', (e) => {
    const row = e.target.closest('.swipe > .word-row');
    if (!row || e.touches.length > 1) { sw = null; return; }
    const t = e.touches[0];
    sw = { row, wrap: row.parentElement, x: t.clientX, y: t.clientY, dx: 0, mode: null };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!sw) return;
    const t = e.touches[0];
    const dx = t.clientX - sw.x, dy = t.clientY - sw.y;
    if (!sw.mode) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      sw.mode = dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.2 ? 'h' : 'v';
      if (sw.mode === 'h') sw.wrap.classList.add('dragging');
    }
    if (sw.mode !== 'h') return;
    e.preventDefault();
    sw.dx = Math.max(Math.min(0, dx), -sw.wrap.clientWidth * 0.8);
    sw.row.style.transform = `translateX(${sw.dx}px)`;
    sw.wrap.classList.toggle('armed', sw.dx < -SW_TH);
  }, { passive: false });
  function swipeEnd() {
    if (!sw) return;
    const s = sw; sw = null;
    if (s.mode !== 'h') return;
    swBlock = Date.now() + 450;
    s.wrap.classList.remove('dragging', 'armed');
    s.row.style.transform = '';
    if (s.dx < -SW_TH) { if (navigator.vibrate) navigator.vibrate(10); setTimeout(() => toggleWant(s.row.dataset.id), 160); }
  }
  document.addEventListener('touchend', swipeEnd);
  document.addEventListener('touchcancel', swipeEnd);

  document.addEventListener('click', (e) => {
    if (Date.now() < swBlock) { e.preventDefault(); e.stopPropagation(); return; }
    const el = e.target.closest('[data-a]');
    if (!el || !el.dataset.a) return;
    const fn = actions[el.dataset.a];
    if (!fn) return;
    if (el.tagName === 'A' && el.getAttribute('href')) return;
    e.preventDefault();
    try { fn(el, e); } catch (err) { console.error(err); toast('Ошибка: ' + err.message); }
  });
  let qTimer = 0;
  document.addEventListener('input', (e) => {
    if (e.target.id === 'q') { clearTimeout(qTimer); const v = e.target.value; qTimer = setTimeout(() => { S.dict.q = v; S.dict.limit = 60; refreshDictList(); }, 120); }
    if (e.target.id === 'rate') { S.settings.rate = +e.target.value; SP.setRate(S.settings.rate); const rv = $('#rateVal'); if (rv) rv.textContent = S.settings.rate.toFixed(2); saveKV('settings'); }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'scope') S.testSetup.scope = t.value;
    if (t.id === 'newPer') { S.settings.newPerSession = +t.value; saveKV('settings'); }
    if (t.dataset && t.dataset.set) { S.settings[t.dataset.set] = t.checked; saveKV('settings'); }
    if (t.id === 'importFile' && t.files && t.files[0]) importFile(t.files[0]);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
  window.addEventListener('hashchange', () => { SP.stop(); closeSheet(); render(); });

  /* ---------- Запуск ---------- */
  async function loadState() {
    C.init(await DB.getAllWords());
    S.settings = Object.assign({ rate: 0.8, newPerSession: 10, autoSpeak: true, showTr: false, unlockAll: false }, await DB.get('settings', {}));
    S.history = await DB.get('history', []);
    S.days = await DB.get('days', {});
    S.tests = await DB.get('tests', []);
    S.blocks = await DB.get('blocks', {});
    S.dialogs = await DB.get('dialogs', {});
    S.catTests = await DB.get('catTests', {});
    S.want = await DB.get('want', []);
    S.session = null; S.quiz = null;
    SP.setRate(S.settings.rate);
  }

  function initChrome() {
    $('#hRight').innerHTML = ic('gear');
    document.querySelectorAll('#nav a').forEach((a) => {
      const t = TABS.find((x) => x[0] === a.dataset.tab);
      a.innerHTML = ic(t[0]) + '<span>' + t[1] + '</span>';
    });
  }

  async function boot() {
    initChrome();
    try {
      await DB.open();
      await loadState();
    } catch (e) {
      console.error(e);
      toast('Хранилище недоступно — прогресс не будет сохраняться');
    }
    render();
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
    }
  }
  window.addEventListener('error', (e) => console.error('Ошибка:', e.message));
  window.TMApp = { S, render, go };
  boot();
})();
