import { createServer } from 'node:http';
import handler from './api/index.js';

const port = Number(process.env.PORT || 8787);
const server = createServer((req, res) => {
  handler(req, res).catch((err) => {
    if (res.headersSent) return res.destroy(err);
    res.writeHead(500, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(JSON.stringify({ error: String(err?.message || err) }));
  });
});

server.requestTimeout = 15_000;
server.headersTimeout = 10_000;
server.keepAliveTimeout = 5_000;
server.listen(port, '0.0.0.0', () => {
  console.log(`FrikiMusic Hi-Res API listening on 0.0.0.0:${port}`);
});
