import { MarketSim, candles, Portfolio } from './engine.js';
const $ = (id) => document.getElementById(id);
const sim = new MarketSim({ seed: 11 }); const me = new Portfolio(100000); const mine = new Set();
let paused = false, open = sim.mid, history = [];
const wsUrl = new URLSearchParams(location.search).get('ws');
function fmt(n, d = 2) { return Number(n).toFixed(d); }
function render() {
  const mid = sim.mid, d = sim.book.depth(8), { bid, ask } = sim.book.best();
  $('last').textContent = fmt(sim.last); const ch = sim.last - open; $('chg').textContent = (ch >= 0 ? '+' : '') + fmt(ch) + ' (' + fmt(ch / open * 100) + '%)'; $('chg').className = ch >= 0 ? 'up' : 'dn';
  $('bid').textContent = bid ? fmt(bid) : '-'; $('ask').textContent = ask ? fmt(ask) : '-';
  const max = Math.max(1, ...d.bids.map(x => x.qty), ...d.asks.map(x => x.qty)); const bar = (q, c) => `<div style="height:8px;width:${q / max * 100}%;background:${c};opacity:.5"></div>`;
  $('book').tBodies[0].innerHTML = [...d.asks].reverse().map(x => `<tr class="dn"><td>${fmt(x.price)}</td><td>${x.qty}</td><td>${bar(x.qty, '#ef5b5b')}</td></tr>`).join('') + `<tr><td colspan=3 class="mut" style="text-align:center">spread ${bid && ask ? fmt(ask - bid) : '-'}</td></tr>` + d.bids.map(x => `<tr class="up"><td>${fmt(x.price)}</td><td>${x.qty}</td><td>${bar(x.qty, '#26c281')}</td></tr>`).join('');
  $('tape').tBodies[0].innerHTML = sim.book.trades.slice(-14).reverse().map(t => `<tr class="${t.side === 'buy' ? 'up' : 'dn'}"><td>${fmt(t.price)}</td><td>${t.qty}</td><td>${t.side}</td></tr>`).join('');
  $('cash').textContent = fmt(me.cash); $('pos').textContent = me.qty; $('avg').textContent = fmt(me.avg); $('rpl').textContent = fmt(me.realised); $('upl').textContent = fmt(me.unrealised(sim.last));
  $('mine').tBodies[0].innerHTML = [...sim.book.bids, ...sim.book.asks].filter(o => mine.has(o.id)).map(o => `<tr><td>${o.side} ${o.rem}@${fmt(o.price)}</td><td><button class="sec" data-c="${o.id}">cancel</button></td></tr>`).join('');
  chart();
}
function chart() {
  const cv = $('chart'), g = cv.getContext('2d'), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
  const cs = candles(sim.book.trades, 15).slice(-60); if (cs.length < 2) return;
  const hi = Math.max(...cs.map(c => c.h)), lo = Math.min(...cs.map(c => c.l)), pad = (hi - lo) * .1 || 1, y = (p) => H - 10 - (p - lo + pad) / (hi - lo + 2 * pad) * (H - 20), w = W / cs.length;
  g.strokeStyle = '#222c3f'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, 10 + i * (H - 20) / 4); g.lineTo(W, 10 + i * (H - 20) / 4); g.stroke(); }
  cs.forEach((c, i) => { const x = i * w + w / 2, up = c.c >= c.o; g.strokeStyle = g.fillStyle = up ? '#26c281' : '#ef5b5b'; g.beginPath(); g.moveTo(x, y(c.h)); g.lineTo(x, y(c.l)); g.stroke(); g.fillRect(x - w * .3, Math.min(y(c.o), y(c.c)), w * .6, Math.max(2, Math.abs(y(c.o) - y(c.c)))); });
}
function tick() { if (paused) return; const fills = sim.step(); void fills; for (const t of sim.book.trades.slice(-5)) { /* own fills handled at submit */ } render(); }
$('go').onclick = () => {
  try {
    const side = $('side').value, type = $('type').value, qty = +$('qty').value, price = +$('price').value;
    const r = sim.book.submit({ side, type, price, qty, trader: 'me' });
    r.fills.forEach(f => me.fill(side, f.price, f.qty)); if (r.order.rem > 0 && type === 'limit') mine.add(r.order.id);
    $('msg').textContent = `${r.status}: ${r.fills.reduce((a, f) => a + f.qty, 0)}/${qty} filled` + (r.fills.length ? ` @ avg ${fmt(r.fills.reduce((a, f) => a + f.price * f.qty, 0) / r.fills.reduce((a, f) => a + f.qty, 0))}` : '');
    render();
  } catch (e) { $('msg').textContent = 'error: ' + e.message; }
};
$('mine').onclick = (e) => { const id = e.target.dataset?.c; if (id) { sim.book.cancel(+id); mine.delete(+id); render(); } };
$('pause').onclick = () => { paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; };
for (let i = 0; i < 120; i++) sim.step(); open = sim.last; render();
if (wsUrl) { $('src').textContent = 'ws feed'; const ws = new WebSocket(wsUrl); ws.onmessage = (m) => { const d = JSON.parse(m.data); sim.mid = d.mid; render(); }; } else setInterval(tick, 500);
