/* THAI MASTER — хранилище прогресса (IndexedDB, запасной вариант — localStorage) */
window.DB = (function () {
  'use strict';
  const NAME = 'thai-master';
  const VERSION = 1;
  const LS_WORDS = 'tm_words';
  const LS_KV = 'tm_kv';
  let db = null;
  let mode = 'idb';

  function req(r) {
    return new Promise((resolve, reject) => {
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }

  function open() {
    return new Promise((resolve) => {
      if (!('indexedDB' in window)) { mode = 'ls'; return resolve(mode); }
      let r;
      try { r = indexedDB.open(NAME, VERSION); } catch (e) { mode = 'ls'; return resolve(mode); }
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('words')) d.createObjectStore('words', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      };
      r.onsuccess = () => { db = r.result; resolve(mode); };
      r.onerror = () => { mode = 'ls'; resolve(mode); };
      r.onblocked = () => { mode = 'ls'; resolve(mode); };
    }).then((m) => {
      // Просим браузер не удалять данные при нехватке места
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* не критично */ }
      return m;
    });
  }

  function store(name, write) {
    return db.transaction(name, write ? 'readwrite' : 'readonly').objectStore(name);
  }

  function lsRead(key) {
    try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { return {}; }
  }
  function lsWrite(key, obj) {
    try { localStorage.setItem(key, JSON.stringify(obj)); } catch (e) { console.warn('localStorage недоступен', e); }
  }

  async function getAllWords() {
    if (mode === 'ls') return lsRead(LS_WORDS);
    const list = await req(store('words').getAll());
    const map = {};
    list.forEach((s) => { map[s.id] = s; });
    return map;
  }

  async function putWord(state) {
    if (mode === 'ls') { const m = lsRead(LS_WORDS); m[state.id] = state; lsWrite(LS_WORDS, m); return; }
    await req(store('words', true).put(state));
  }

  async function get(key, def) {
    if (mode === 'ls') { const m = lsRead(LS_KV); return key in m ? m[key] : def; }
    const v = await req(store('kv').get(key));
    return v === undefined ? def : v;
  }

  async function set(key, value) {
    if (mode === 'ls') { const m = lsRead(LS_KV); m[key] = value; lsWrite(LS_KV, m); return; }
    await req(store('kv', true).put(value, key));
  }

  async function clearAll() {
    if (mode === 'ls') { localStorage.removeItem(LS_WORDS); localStorage.removeItem(LS_KV); return; }
    await req(store('words', true).clear());
    await req(store('kv', true).clear());
  }

  async function exportAll() {
    const words = await getAllWords();
    const kv = {};
    for (const k of ['settings', 'history', 'days', 'tests', 'blocks', 'dialogs']) kv[k] = await get(k, null);
    return { app: 'THAI MASTER', format: 1, exported: new Date().toISOString(), words: Object.values(words), kv };
  }

  async function importAll(data) {
    if (!data || data.app !== 'THAI MASTER' || !Array.isArray(data.words) || typeof data.kv !== 'object') {
      throw new Error('Это не файл резервной копии THAI MASTER');
    }
    await clearAll();
    if (mode === 'ls') {
      const m = {};
      data.words.forEach((s) => { if (s && s.id) m[s.id] = s; });
      lsWrite(LS_WORDS, m);
    } else {
      const st = store('words', true);
      await Promise.all(data.words.filter((s) => s && s.id).map((s) => req(st.put(s))));
    }
    for (const [k, v] of Object.entries(data.kv)) if (v !== null && v !== undefined) await set(k, v);
  }

  return { open, getAllWords, putWord, get, set, clearAll, exportAll, importAll, mode: () => mode };
})();
