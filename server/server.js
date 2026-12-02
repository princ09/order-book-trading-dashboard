// Optional real-time feed server: broadcasts the simulated market over WebSocket.
// Run: npm i && npm start  (then open docs/index.html?ws=ws://localhost:8080)
import { WebSocketServer } from 'ws';
import { MarketSim } from '../docs/engine.js';
const sim = new MarketSim({ seed: 11 });
const wss = new WebSocketServer({ port: process.env.PORT || 8080 });
setInterval(() => {
  const fills = sim.step();
  const msg = JSON.stringify({ type: 'tick', mid: +sim.mid.toFixed(2), fills, depth: sim.book.depth(10) });
  for (const c of wss.clients) if (c.readyState === 1) c.send(msg);
}, 500);
console.log('feed on ws://localhost:' + (process.env.PORT || 8080));
