# Order Book Trading Dashboard

A limit order book with a price-time priority matching engine, a simulated market feed, candlestick chart, depth view, trade tape and a paper-trading ticket with P&L.

**Live demo:** https://princ09.github.io/order-book-trading-dashboard/

## What is real and what is simulated
- Real: the matching engine (`docs/engine.js`): limit and market orders, partial fills, cancels, price improvement for takers, FIFO at each price level. Covered by tests.
- Simulated: the market. A seeded random-walk with market-maker and noise-trader flow generates prices. No real market data.
- The same engine runs in the browser (live demo) and in Node (`server/server.js` broadcasts ticks over WebSocket).

## Run
```bash
npm test                 # engine tests
npm i && npm start       # ws feed on :8080
# open docs/index.html?ws=ws://localhost:8080 (serve docs/ with any static server)
```

## Design notes
- Each side is a sorted array (best price first). Insert is O(n); a production engine would use price-level queues in a balanced tree or skip list.
- Taker trades execute at the resting (maker) price.
- Not implemented: stop orders, IOC/FOK, self-trade prevention, persistence.

Stack: vanilla JS (ES modules), Canvas, Node `ws`.
