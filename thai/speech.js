/* THAI MASTER — озвучка (синтез речи устройства) и распознавание произношения */
window.Speech = (function () {
  'use strict';
  const synth = window.speechSynthesis || null;
  let voice = null;
  let rate = 0.8;
  let chainId = 0;

  function pickVoice() {
    if (!synth) return;
    const voices = synth.getVoices() || [];
    voice = voices.find((v) => /^th([-_]|$)/i.test(v.lang) && /kanya|premium|enhanced/i.test(v.name))
      || voices.find((v) => /^th([-_]|$)/i.test(v.lang)) || null;
  }
  if (synth) {
    pickVoice();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', pickVoice);
    else synth.onvoiceschanged = pickVoice;
  }

  function utter(text) {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'th-TH';
    if (voice) u.voice = voice;
    u.rate = rate;
    return u;
  }

  function stop() {
    chainId++;
    if (synth && (synth.speaking || synth.pending)) synth.cancel();
  }

  function speak(text, onEnd) {
    if (!synth || !text) { if (onEnd) onEnd(); return false; }
    stop();
    const u = utter(text);
    if (onEnd) { u.onend = onEnd; u.onerror = onEnd; }
    synth.speak(u);
    return true;
  }

  // Последовательное чтение реплик диалога
  function speakList(list, onLine, onDone) {
    if (!synth) { if (onDone) onDone(); return; }
    stop();
    const my = chainId;
    let i = 0;
    const next = () => {
      if (my !== chainId) return;
      if (i >= list.length) { if (onDone) onDone(); return; }
      if (onLine) onLine(i);
      const u = utter(list[i]);
      u.onend = () => { i++; setTimeout(next, 350); };
      u.onerror = () => { i++; setTimeout(next, 100); };
      synth.speak(u);
    };
    next();
  }

  function hasThaiVoice() { pickVoice(); return !!voice; }

  /* Распознавание речи (в Safari — webkitSpeechRecognition, нужен интернет и разрешение микрофона) */
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  function recSupported() { return !!Rec; }
  function listen(onResult, onError) {
    if (!Rec) { onError && onError('not-supported'); return null; }
    stop();
    const r = new Rec();
    r.lang = 'th-TH';
    r.interimResults = false;
    r.maxAlternatives = 5;
    r.continuous = false;
    let done = false;
    r.onresult = (e) => {
      done = true;
      const alts = [];
      const res = e.results[0];
      for (let i = 0; i < res.length; i++) alts.push(res[i].transcript);
      onResult(alts);
    };
    r.onerror = (e) => { if (!done) { done = true; onError && onError(e.error || 'error'); } };
    r.onend = () => { if (!done) { done = true; onError && onError('no-speech'); } };
    try { r.start(); } catch (e) { onError && onError('start-failed'); return null; }
    return r;
  }

  return {
    speak, speakList, stop, hasThaiVoice, recSupported, listen,
    supported: () => !!synth,
    setRate: (v) => { rate = v; },
    getRate: () => rate
  };
})();
