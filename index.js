(() => {
  const MAX_DIGITS = 15;
  const exprEl = document.getElementById('expr');
  const previewEl = document.getElementById('preview');
  const clearKey = document.getElementById('clearKey');
  const historyEl = document.getElementById('history');
  const histList = document.getElementById('histList');

  // State: a list of tokens, each {t:'num', v:'12.5'} or {t:'op', v:'+'}
  let tokens = [{ t: 'num', v: '128' }, { t: 'op', v: '×' }, { t: 'num', v: '4' }, { t: 'op', v: '+' }, { t: 'num', v: '36' }];
  let justEvaluated = false;
  let history = [];

  try { history = JSON.parse(localStorage.getItem('calc-history') || '[]'); } catch (e) { history = []; }
  const saveHistory = () => { try { localStorage.setItem('calc-history', JSON.stringify(history.slice(0, 30))); } catch (e) {} };

  const last = () => tokens[tokens.length - 1];

  // ---------- math (no eval) ----------
  function evaluate(list) {
    const toks = list.slice();
    if (toks.length && toks[toks.length - 1].t === 'op') toks.pop();
    if (!toks.length) return 0;
    // pass 1: × and ÷
    const stack = [Number(toks[0].v)];
    for (let i = 1; i < toks.length; i += 2) {
      const op = toks[i].v, n = Number(toks[i + 1].v);
      if (op === '×') stack.push(stack.pop() * n);
      else if (op === '÷') {
        if (n === 0) throw new Error("Can't divide by zero");
        stack.push(stack.pop() / n);
      } else stack.push(op, n);
    }
    // pass 2: + and −
    let result = stack[0];
    for (let i = 1; i < stack.length; i += 2) result = stack[i] === '+' ? result + stack[i + 1] : result - stack[i + 1];
    if (!isFinite(result)) throw new Error('Number too large');
    return result;
  }

  function clean(n) {
    if (Object.is(n, -0)) return 0;
    return parseFloat(n.toPrecision(12));
  }

  function toRaw(n) {
    n = clean(n);
    const abs = Math.abs(n);
    if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) return n.toExponential(6).replace(/\.?0+e/, 'e');
    return String(n);
  }

  function pretty(raw) {
    if (raw === '' || raw === '-') return raw;
    if (/e/i.test(raw)) return raw.replace('e+', 'e');
    const neg = raw.startsWith('-');
    const body = neg ? raw.slice(1) : raw;
    const [int, dec] = body.split('.');
    const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '−' : '') + grouped + (dec !== undefined ? '.' + dec : '');
  }

  const exprText = list => list.map(tk => tk.t === 'op' ? tk.v : pretty(tk.v)).join(' ');

  // ---------- input ----------
  function startFresh() { if (justEvaluated) { tokens = []; justEvaluated = false; } }

  function inputDigit(d) {
    startFresh();
    const l = last();
    if (l && l.t === 'num') {
      if (/e/.test(l.v)) { l.v = d; return; }
      const digits = l.v.replace(/[-.]/g, '').length;
      if (l.v === '0') l.v = d;
      else if (l.v === '-0') l.v = '-' + d;
      else if (digits < MAX_DIGITS) l.v += d;
    } else tokens.push({ t: 'num', v: d });
  }

  function inputDot() {
    startFresh();
    const l = last();
    if (l && l.t === 'num') {
      if (/e/.test(l.v)) { l.v = '0.'; return; }
      if (!l.v.includes('.')) l.v += (l.v === '' || l.v === '-') ? '0.' : '.';
    } else tokens.push({ t: 'num', v: '0.' });
  }

  function inputOp(op) {
    justEvaluated = false;
    const l = last();
    if (!l) { tokens.push({ t: 'num', v: '0' }, { t: 'op', v: op }); return; }
    if (l.t === 'op') { l.v = op; return; }
    if (l.v === '-' ) { tokens.pop(); if (last()) last().v = op; return; }
    if (l.v.endsWith('.')) l.v = l.v.slice(0, -1);
    tokens.push({ t: 'op', v: op });
  }

  function negate() {
    const l = last();
    if (!l) { tokens.push({ t: 'num', v: '-' }); return; }
    if (l.t === 'op') { tokens.push({ t: 'num', v: '-' }); justEvaluated = false; return; }
    l.v = l.v.startsWith('-') ? l.v.slice(1) : '-' + l.v;
    if (l.v === '') tokens.pop();
  }

  function percent() {
    const l = last();
    if (!l || l.t !== 'num' || l.v === '-') return;
    const n = Number(l.v);
    const prevOp = tokens[tokens.length - 2];
    let value = n / 100;
    // "200 + 10%" means 10% of 200, like a phone calculator
    if (prevOp && (prevOp.v === '+' || prevOp.v === '−')) {
      try { value = evaluate(tokens.slice(0, -2)) * n / 100; } catch (e) {}
    }
    l.v = toRaw(value);
    justEvaluated = false;
  }

  function backspace() {
    if (justEvaluated) { justEvaluated = false; }
    const l = last();
    if (!l) return;
    if (l.t === 'op') { tokens.pop(); return; }
    if (/e/.test(l.v)) { tokens.pop(); return; }
    l.v = l.v.slice(0, -1);
    if (l.v === '' || l.v === '-') tokens.pop();
  }

  function clearAll() {
    if (tokens.length && !justEvaluated && clearKey.textContent === 'C') {
      // C clears the current entry, AC clears everything
      const l = last();
      if (l.t === 'num') tokens.pop();
      else tokens = [];
    } else tokens = [];
    justEvaluated = false;
  }

  function equals() {
    if (!tokens.length || justEvaluated) return;
    if (last().t === 'op') tokens.pop();
    if (last() && last().v === '-') tokens.pop();
    if (tokens.length < 2) { justEvaluated = true; return; }
    const shown = exprText(tokens);
    try {
      const raw = toRaw(evaluate(tokens));
      history.unshift({ expr: shown, result: raw });
      saveHistory();
      tokens = [{ t: 'num', v: raw }];
      justEvaluated = true;
      renderHistory();
    } catch (e) {
      previewEl.textContent = e.message;
      previewEl.classList.add('error');
      return 'error';
    }
  }

  // ---------- render ----------
  function render(skipPreview) {
    if (!tokens.length) exprEl.innerHTML = '0';
    else exprEl.innerHTML = tokens.map(tk => tk.t === 'op'
      ? `<span class="op">${tk.v}</span>`
      : pretty(tk.v)).join('');

    const len = exprEl.textContent.length;
    exprEl.style.fontSize = len <= 8 ? '56px' : len <= 11 ? '44px' : len <= 15 ? '34px' : len <= 22 ? '27px' : '22px';
    exprEl.classList.toggle('done', justEvaluated);

    if (!skipPreview) {
      previewEl.classList.remove('error');
      const hasOp = tokens.some(tk => tk.t === 'op') && !justEvaluated;
      if (hasOp) {
        try { previewEl.textContent = '= ' + pretty(toRaw(evaluate(tokens.filter(tk => tk.v !== '-')))); }
        catch (e) { previewEl.textContent = ''; }
      } else previewEl.textContent = '';
    }

    clearKey.textContent = tokens.length && !justEvaluated ? 'C' : 'AC';
    clearKey.setAttribute('aria-label', clearKey.textContent === 'C' ? 'Clear entry' : 'All clear');

    const l = last();
    document.querySelectorAll('.key.op').forEach(k => k.classList.toggle('active', !!(l && l.t === 'op' && l.v === k.dataset.op)));
  }

  function renderHistory() {
    histList.innerHTML = '';
    if (!history.length) {
      histList.innerHTML = '<li class="hist-empty">No calculations yet. Results appear here after you press =.</li>';
      return;
    }
    history.forEach(h => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.className = 'hist-item';
      b.innerHTML = `<small></small><b></b>`;
      b.querySelector('small').textContent = h.expr + ' =';
      b.querySelector('b').textContent = pretty(h.result);
      b.addEventListener('click', () => {
        tokens = [{ t: 'num', v: h.result }];
        justEvaluated = true;
        toggleHistory(false);
        render();
      });
      li.appendChild(b);
      histList.appendChild(li);
    });
  }

  function toggleHistory(open) {
    historyEl.classList.toggle('open', open);
    historyEl.setAttribute('aria-hidden', String(!open));
  }

  // ---------- dispatch ----------
  function handle(kind, value) {
    let skip = false;
    switch (kind) {
      case 'digit': inputDigit(value); break;
      case 'op': inputOp(value); break;
      case 'dot': inputDot(); break;
      case 'negate': negate(); break;
      case 'percent': percent(); break;
      case 'back': backspace(); break;
      case 'clear': clearAll(); break;
      case 'equals': skip = equals() === 'error'; break;
    }
    render(skip);
  }

  document.getElementById('keypad').addEventListener('click', e => {
    const k = e.target.closest('.key');
    if (!k) return;
    if (k.dataset.digit) handle('digit', k.dataset.digit);
    else if (k.dataset.op) handle('op', k.dataset.op);
    else handle(k.dataset.action);
  });

  const keyMap = { '+': ['op', '+'], '-': ['op', '−'], '*': ['op', '×'], 'x': ['op', '×'], '/': ['op', '÷'],
    '.': ['dot'], ',': ['dot'], '%': ['percent'], 'Enter': ['equals'], '=': ['equals'],
    'Backspace': ['back'], 'Escape': ['clear'], 'Delete': ['clear'] };

  function flash(sel) {
    const el = document.querySelector(sel);
    if (!el) return;
    el.classList.add('pressed');
    setTimeout(() => el.classList.remove('pressed'), 110);
  }

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (historyEl.classList.contains('open')) { if (e.key === 'Escape') toggleHistory(false); return; }
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); handle('digit', e.key); flash(`[data-digit="${e.key}"]`); return; }
    const m = keyMap[e.key];
    if (!m) return;
    e.preventDefault();
    handle(m[0], m[1]);
    if (m[0] === 'op') flash(`[data-op="${m[1]}"]`);
    else flash(`[data-action="${m[0]}"]`);
  });

  document.getElementById('histBtn').addEventListener('click', () => toggleHistory(true));
  document.getElementById('histClose').addEventListener('click', () => toggleHistory(false));
  document.getElementById('histClear').addEventListener('click', () => { history = []; saveHistory(); renderHistory(); });

  function tick() {
    const d = new Date();
    document.getElementById('clock').textContent = d.getHours() % 12 || 12 ? `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}` : '';
  }
  tick(); setInterval(tick, 15000);

  renderHistory();
  render();
})();
