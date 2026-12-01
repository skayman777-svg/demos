// Tiny scripted chat engine for the demos
function Chat(root, script, opt) {
  opt = opt || {};
  const box = root.querySelector('.msgs'), inp = root.querySelector('input'), send = root.querySelector('.inputbar button');
  const state = opt.state || {};
  const now = () => { const d = new Date(); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const esc = s => String(s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  let kbEl = null;
  function add(text, who, img) {
    const m = document.createElement('div');
    m.className = 'm ' + who;
    m.innerHTML = (img ? img : '') + (text ? fmt(text) : '') + '<span class="t">' + now() + (who === 'me' ? ' ✓✓' : '') + '</span>';
    box.appendChild(m); box.scrollTop = box.scrollHeight; return m;
  }
  function fmt(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function clearKb() { if (kbEl) { kbEl.remove(); kbEl = null; } }
  function keyboard(rows) {
    clearKb(); if (!rows || !rows.length) return;
    kbEl = document.createElement('div'); kbEl.className = 'kb';
    rows.forEach(([label, next, full]) => {
      const b = document.createElement('button'); b.textContent = label; if (full) b.className = 'full';
      b.onclick = () => { clearKb(); add(label, 'me'); go(next, label); };
      kbEl.appendChild(b);
    });
    box.appendChild(kbEl); box.scrollTop = box.scrollHeight;
  }
  async function go(id, input) {
    let node = typeof script[id] === 'function' ? script[id](state, input) : script[id];
    if (!node) return;
    if (node.do) node.do(state, input);
    const msgs = typeof node.bot === 'function' ? node.bot(state, input) : node.bot;
    for (const msg of [].concat(msgs || [])) {
      const ty = document.createElement('div'); ty.className = 'typing'; ty.textContent = opt.typing || 'typing…';
      box.appendChild(ty); box.scrollTop = box.scrollHeight;
      await new Promise(r => setTimeout(r, Math.min(1400, 350 + (msg.text || msg).length * 9)));
      ty.remove();
      typeof msg === 'string' ? add(msg, 'bot') : add(msg.text, 'bot', msg.img);
    }
    keyboard(typeof node.kb === 'function' ? node.kb(state) : node.kb);
    if (node.next) go(node.next);
  }
  function onSend() {
    const v = inp.value.trim(); if (!v) return; inp.value = ''; clearKb(); add(v, 'me');
    go(opt.free ? opt.free(v, state) : 'start', v);
  }
  send.onclick = onSend; inp.onkeydown = e => { if (e.key === 'Enter') onSend(); };
  go('start');
  return { go, state };
}
function logTo(el, html) { const d = document.createElement('div'); d.innerHTML = html; el.prepend(d); }
function tile(emoji, c1, c2, label) {
  return '<div style="height:150px;border-radius:10px;margin-bottom:6px;display:grid;place-items:center;font-size:64px;background:linear-gradient(135deg,' + c1 + ',' + c2 + ')">' + emoji + '</div>';
}
