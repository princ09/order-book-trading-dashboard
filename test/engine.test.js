import test from 'node:test';
import assert from 'node:assert/strict';
import { OrderBook, MarketSim, candles, Portfolio } from '../docs/engine.js';

test('limit orders rest, price-time priority', () => {
  const b = new OrderBook();
  b.submit({ side: 'sell', price: 101, qty: 5 });
  b.submit({ side: 'sell', price: 100, qty: 5 });
  b.submit({ side: 'sell', price: 100, qty: 5 });
  assert.deepEqual(b.best(), { bid: null, ask: 100 });
  const r = b.submit({ side: 'buy', price: 100, qty: 7 });
  assert.equal(r.status, 'filled');
  assert.equal(r.fills.length, 2);
  assert.equal(r.fills[0].qty, 5); assert.equal(r.fills[1].qty, 2); // first resting order filled first
  assert.equal(b.asks[0].rem, 3);
});
test('buy fills at maker price (price improvement)', () => {
  const b = new OrderBook();
  b.submit({ side: 'sell', price: 99, qty: 1 });
  const r = b.submit({ side: 'buy', price: 105, qty: 1 });
  assert.equal(r.fills[0].price, 99);
});
test('partial fill rests remainder', () => {
  const b = new OrderBook();
  b.submit({ side: 'buy', price: 50, qty: 4 });
  const r = b.submit({ side: 'sell', price: 50, qty: 10 });
  assert.equal(r.status, 'partial');
  assert.equal(b.asks[0].rem, 6);
});
test('market order on empty book is rejected; cancel works', () => {
  const b = new OrderBook();
  assert.equal(b.submit({ side: 'buy', type: 'market', qty: 1 }).status, 'rejected');
  const { order } = b.submit({ side: 'buy', price: 10, qty: 1 });
  assert.ok(b.cancel(order.id)); assert.equal(b.cancel(order.id), null);
});
test('invalid input throws', () => {
  assert.throws(() => new OrderBook().submit({ side: 'buy', price: 1, qty: 0 }));
  assert.throws(() => new OrderBook().submit({ side: 'buy', price: -1, qty: 1 }));
});
test('book never crossed after simulation, and sim is deterministic', () => {
  const a = new MarketSim({ seed: 3 }), c = new MarketSim({ seed: 3 });
  for (let i = 0; i < 300; i++) { a.step(); c.step(); const { bid, ask } = a.book.best(); if (bid && ask) assert.ok(bid < ask); }
  assert.equal(a.last, c.last);
  assert.ok(a.book.trades.length > 0);
});
test('candles and portfolio', () => {
  const cs = candles([{ ts: 1, price: 10, qty: 1 }, { ts: 2, price: 12, qty: 2 }, { ts: 3, price: 9, qty: 1 }], 100);
  assert.equal(cs.length, 1); assert.equal(cs[0].h, 12); assert.equal(cs[0].l, 9); assert.equal(cs[0].v, 4);
  const p = new Portfolio(1000); p.fill('buy', 10, 10); p.fill('sell', 12, 5);
  assert.equal(p.realised, 10); assert.equal(p.qty, 5); assert.equal(p.unrealised(13), 15);
});
