/* THAI MASTER — логика обучения: база слов, интервальное повторение, тесты, статистика */
window.Core = (function () {
  'use strict';
  const TM = window.TM;
  const DAY = 86400000;
  // Интервалы повторения по «коробкам» (0 — новое слово)
  const INTERVALS = [0, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY];
  const LEARNED_BOX = 2;

  /* ---------- База слов ---------- */
  const words = [];
  const byId = {};
  const byTh = {};
  TM.CATS.forEach((cat) => {
    const raw = (TM.RAW && TM.RAW[cat.id]) || '';
    raw.split('\n').map((s) => s.trim()).filter(Boolean).forEach((line, i) => {
      const p = line.split('|').map((s) => (s || '').trim());
      const w = { id: cat.id + '-' + (i + 1), cat: cat.id, th: p[0], tr: p[1], ru: p[2], exTh: p[3], exTr: p[4], exRu: p[5], note: p[6] || '' };
      words.push(w);
      byId[w.id] = w;
      byTh[w.th] = w;
    });
  });
  const catById = {};
  TM.CATS.forEach((c) => { catById[c.id] = c; });

  /* ---------- Состояние слов ---------- */
  let states = {};
  function init(saved) { states = saved || {}; }
  function st(id) {
    return states[id] || { id, box: 0, seen: 0, ok: 0, bad: 0, due: 0, last: 0 };
  }
  function save(s) { states[s.id] = s; return s; }
  const isLearned = (s) => s.box >= LEARNED_BOX;
  const isDue = (s, now) => s.seen > 0 && s.due <= (now || Date.now());
  const isHard = (s) => s.bad >= 2 && s.bad * 2 > s.ok;

  /* Карточка: «Знаю» / «Повторить» */
  function answerCard(id, known, failedInSession) {
    const s = Object.assign({}, st(id));
    const now = Date.now();
    s.seen += 1; s.last = now;
    if (known) {
      s.ok += 1;
      if (failedInSession) s.box = 1;
      else if (s.box === 0) s.box = LEARNED_BOX; // сразу знал новое слово
      else s.box = Math.min(s.box + 1, INTERVALS.length - 1);
      s.due = now + INTERVALS[s.box];
    } else {
      s.bad += 1;
      s.box = 1;
      s.due = now; // слово остаётся в повторении
    }
    return save(s);
  }

  /* Ответ в тесте тоже влияет на повторение */
  function answerTest(id, correct) {
    const s = Object.assign({}, st(id));
    const now = Date.now();
    s.seen += 1; s.last = now;
    if (correct) {
      s.ok += 1;
      if (s.box === 0) { s.box = 1; s.due = now + INTERVALS[1]; }
    } else {
      s.bad += 1;
      s.box = 1;
      s.due = now;
    }
    return save(s);
  }

  function markLearned(id) {
    const s = Object.assign({}, st(id));
    s.seen = Math.max(1, s.seen); s.box = Math.max(s.box, LEARNED_BOX); s.due = Date.now() + INTERVALS[s.box]; s.last = Date.now();
    return save(s);
  }
  function resetWord(id) { return save({ id, box: 0, seen: 0, ok: 0, bad: 0, due: 0, last: 0 }); }

  /* Очередь карточек: сначала слова на повторение, затем новые */
  function buildSession(ids, opts) {
    const o = Object.assign({ newLimit: 10, reviewLimit: 30, onlyDue: false, all: false }, opts || {});
    const now = Date.now();
    if (o.all) return shuffle(ids.slice()).slice(0, o.reviewLimit + o.newLimit);
    const due = ids.filter((id) => isDue(st(id), now))
      .sort((a, b) => st(a).box - st(b).box || st(a).due - st(b).due)
      .slice(0, o.reviewLimit);
    if (o.onlyDue) return due;
    const fresh = ids.filter((id) => st(id).seen === 0).slice(0, o.newLimit);
    let queue = shuffle(due.concat(fresh));
    if (!queue.length) {
      // Всё выучено и не пора повторять — берём слова, которые давно не встречались
      queue = ids.slice().sort((a, b) => st(a).last - st(b).last).slice(0, o.newLimit);
    }
    return queue;
  }

  /* ---------- Тесты ---------- */
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function distractors(w, n) {
    const ok = (x) => x.id !== w.id && x.ru !== w.ru && x.th !== w.th && x.tr !== w.tr;
    const same = shuffle(words.filter((x) => x.cat === w.cat && ok(x)));
    const out = [];
    const used = new Set([w.ru]);
    for (const x of same) { if (out.length >= n) break; if (!used.has(x.ru)) { out.push(x); used.add(x.ru); } }
    if (out.length < n) {
      for (const x of shuffle(words.filter(ok))) { if (out.length >= n) break; if (!used.has(x.ru)) { out.push(x); used.add(x.ru); } }
    }
    return out;
  }

  // mode: th2ru | ru2th | audio | pron | mix
  function makeQuiz(ids, count, mode) {
    const pick = shuffle(ids.slice()).slice(0, Math.min(count, ids.length));
    return pick.map((id) => {
      const w = byId[id];
      let type = mode;
      if (mode === 'mix') type = ['th2ru', 'ru2th', 'audio'][Math.floor(Math.random() * 3)];
      if (type === 'pron') return { type, id, options: [], correct: -1 };
      const opts = shuffle([w].concat(distractors(w, 3)));
      return { type, id, options: opts.map((x) => x.id), correct: opts.findIndex((x) => x.id === w.id) };
    });
  }

  /* Сравнение произношения (распознанная речь против эталона) */
  function normThai(s) { return (s || '').replace(/[\sๆ.,!?ๆฯ]/g, '').replace(/(ครับ|ค่ะ|คะ|คับ)$/, ''); }
  function similarity(a, b) {
    a = normThai(a); b = normThai(b);
    if (!a || !b) return 0;
    if (a === b) return 1;
    const m = a.length, n = b.length;
    const d = Array.from({ length: m + 1 }, (_, i) => [i].concat(new Array(n).fill(0)));
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return 1 - d[m][n] / Math.max(m, n);
  }
  function pronScore(target, alternatives) {
    let best = 0, heard = '';
    (alternatives || []).forEach((alt) => {
      const sc = normThai(alt).includes(normThai(target)) ? 1 : similarity(target, alt);
      if (sc > best) { best = sc; heard = alt; }
    });
    return { score: best, heard, ok: best >= 0.75 };
  }

  /* ---------- Курс ---------- */
  function blockWords(b) {
    let ids = [];
    (b.cats || []).forEach((c) => { ids = ids.concat(words.filter((w) => w.cat === c).map((w) => w.id)); });
    (b.words || []).forEach((th) => { const w = byTh[th]; if (w && !ids.includes(w.id)) ids.push(w.id); });
    return ids;
  }

  /* ---------- Статистика ---------- */
  function stats() {
    const now = Date.now();
    let learned = 0, due = 0, progress = 0, seen = 0, hard = 0, mastered = 0;
    words.forEach((w) => {
      const s = st(w.id);
      if (s.seen) seen++;
      if (isLearned(s)) learned++; else if (s.seen) progress++;
      if (s.box >= 4) mastered++;
      if (isDue(s, now)) due++;
      if (isHard(s)) hard++;
    });
    return { total: words.length, learned, due, progress, seen, hard, mastered, percent: Math.round((learned / words.length) * 100) };
  }
  function catStats(catId) {
    const list = words.filter((w) => w.cat === catId);
    const learned = list.filter((w) => isLearned(st(w.id))).length;
    return { total: list.length, learned, percent: Math.round((learned / list.length) * 100) };
  }
  function idsStats(ids) {
    const learned = ids.filter((id) => isLearned(st(id))).length;
    return { total: ids.length, learned, percent: ids.length ? Math.round((learned / ids.length) * 100) : 0 };
  }
  function hardWords() {
    return words.filter((w) => isHard(st(w.id))).sort((a, b) => st(b.id).bad - st(a.id).bad);
  }
  function learnedCount() { return words.filter((w) => isLearned(st(w.id))).length; }

  return {
    words, byId, byTh, catById, init, st, isLearned, isDue, isHard, answerCard, answerTest, markLearned, resetWord,
    buildSession, makeQuiz, shuffle, pronScore, blockWords, stats, catStats, idsStats, hardWords, learnedCount, allStates: () => states
  };
})();
