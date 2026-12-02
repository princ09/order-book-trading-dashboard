// Price-time priority matching engine. Pure ES module: runs in browser and Node.
export class OrderBook {
  constructor(symbol = 'XYZ') { this.symbol = symbol; this.bids = []; this.asks = []; this.seq = 0; this.trades = []; }
  // orders: {id, side:'buy'|'sell', price, qty, ts}
  _insert(book, o, better) {
    let i = book.length;
    while (i > 0 && better(o, book[i - 1])) i--;   // strictly better price goes ahead; equal price queues behind (time priority)
    book.splice(i, 0, o);
  }
  submit({ side, type = 'limit', price, qty, trader = 'anon' }) {
    if (!(qty > 0)) throw new Error('qty must be > 0');
    if (type === 'limit' && !(price > 0)) throw new Error('limit order needs a positive price');
    const order = { id: ++this.seq, side, type, price, qty, rem: qty, trader, ts: this.seq };
    const fills = [];
    const opp = side === 'buy' ? this.asks : this.bids;
    const crosses = (r) => type === 'market' || (side === 'buy' ? r.price <= price : r.price >= price);
    while (order.rem > 0 && opp.length && crosses(opp[0])) {
      const rest = opp[0];
      const q = Math.min(order.rem, rest.rem);
      const t = { id: ++this.seq, price: rest.price, qty: q, taker: order.id, maker: rest.id, side, ts: this.seq };
      fills.push(t); this.trades.push(t);
      order.rem -= q; rest.rem -= q;
      if (rest.rem === 0) opp.shift();
    }
    let status = order.rem === 0 ? 'filled' : (fills.length ? 'partial' : 'open');
    if (order.rem > 0) {
      if (type === 'market') status = fills.length ? 'partial-cancelled' : 'rejected';
      else this._insert(side === 'buy' ? this.bids : this.asks, order,
        side === 'buy' ? (a, b) => a.price > b.price : (a, b) => a.price < b.price);
    }
    return { order, fills, status };
  }
  cancel(id) {
    for (const book of [this.bids, this.asks]) {
      const i = book.findIndex(o => o.id === id);
      if (i >= 0) return book.splice(i, 1)[0];
    }
    return null;
  }
  depth(levels = 10) {
    const agg = (book) => {
      const m = new Map();
      for (const o of book) m.set(o.price, (m.get(o.price) || 0) + o.rem);
      return [...m.entries()].slice(0, levels).map(([price, qty]) => ({ price, qty }));
    };
    return { bids: agg(this.bids), asks: agg(this.asks) };
  }
  best() { return { bid: this.bids[0]?.price ?? null, ask: this.asks[0]?.price ?? null }; }
}

// Deterministic PRNG so the simulated market is reproducible.
export function rng(seed = 42) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Market simulator: random-walk mid price, market makers quote around it, noise traders cross the spread.
export class MarketSim {
  constructor({ seed = 7, mid = 100, tick = 0.05 } = {}) {
    this.r = rng(seed); this.mid = mid; this.tick = tick; this.book = new OrderBook('DEMO'); this.t = 0; this.last = mid;
    for (let i = 1; i <= 12; i++) { this._quote('buy', mid - i * tick); this._quote('sell', mid + i * tick); }
  }
  _round(p) { return Math.round(p / this.tick) * this.tick; }
  _quote(side, p) { return this.book.submit({ side, price: +this._round(p).toFixed(2), qty: 1 + Math.floor(this.r() * 9) * 10, trader: 'mm' }); }
  step() {
    this.t++;
    this.mid = Math.max(1, this.mid + (this.r() - 0.5) * 0.4);
    // refresh quotes around the new mid
    const { bid, ask } = this.book.best();
    for (let k = 0; k < 4; k++) {
      this._quote('buy', this.mid - this.tick * (1 + Math.floor(this.r() * 10)));
      this._quote('sell', this.mid + this.tick * (1 + Math.floor(this.r() * 10)));
    }
    // trim stale far-away orders
    this.book.bids = this.book.bids.filter(o => o.price > this.mid * 0.97).slice(0, 80);
    this.book.asks = this.book.asks.filter(o => o.price < this.mid * 1.03).slice(0, 80);
    const out = [];
    const n = Math.floor(this.r() * 3);
    for (let k = 0; k < n; k++) {
      const res = this.book.submit({ side: this.r() > 0.5 ? 'buy' : 'sell', type: 'market', qty: 1 + Math.floor(this.r() * 5) * 5, trader: 'noise' });
      out.push(...res.fills);
    }
    if (out.length) this.last = out[out.length - 1].price;
    return out;
  }
}

// Aggregate trades into OHLC candles of `bucket` ticks.
export function candles(trades, bucket = 20) {
  const out = [];
  for (const t of trades) {
    const k = Math.floor(t.ts / bucket);
    let c = out[out.length - 1];
    if (!c || c.k !== k) { c = { k, o: t.price, h: t.price, l: t.price, c: t.price, v: 0 }; out.push(c); }
    c.h = Math.max(c.h, t.price); c.l = Math.min(c.l, t.price); c.c = t.price; c.v += t.qty;
  }
  return out;
}

// Simple portfolio tracking with average-cost position and realised/unrealised P&L.
export class Portfolio {
  constructor(cash = 100000) { this.cash = cash; this.qty = 0; this.avg = 0; this.realised = 0; }
  fill(side, price, q) {
    if (side === 'buy') { const tot = this.qty * this.avg + price * q; this.qty += q; this.avg = this.qty ? tot / this.qty : 0; this.cash -= price * q; }
    else { const sold = Math.min(q, Math.max(this.qty, 0)); this.realised += (price - this.avg) * sold; this.qty -= q; this.cash += price * q; if (this.qty === 0) this.avg = 0; }
  }
  unrealised(mark) { return this.qty * (mark - this.avg); }
}
