import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { makeRuntime } from '../lib/runtime.mjs';
import { createHandler } from '../lib/http.mjs';
import { worker } from './worker.mjs';

if (!process.env.TMS_API_KEY || !process.env.OPS_PASSWORD) {
  throw new Error('Set TMS_API_KEY and OPS_PASSWORD in .env to run the local operations console');
}
const runtime = await makeRuntime();
const handle = createHandler(runtime);
const port = Number(process.env.PORT ?? 3000);
const staticAssets = {
  '/app.css': ['app.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'application/javascript; charset=utf-8']
};
const abort = new AbortController();
const background = worker(runtime, { interval: 1000, signal: abort.signal });
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    let response;
    if (url.pathname === '/') {
      response = new Response(null, { status: 302, headers: { Location: '/ops' } });
    } else if (url.pathname.startsWith('/api/')) {
      const options = { method: req.method, headers: req.headers };
      if (!['GET', 'HEAD'].includes(req.method)) {
        options.body = Readable.toWeb(req);
        options.duplex = 'half';
      }
      response = await handle(new Request(url, options));
    } else {
      const asset = staticAssets[url.pathname] ?? (url.pathname === '/ops' || url.pathname === '/setup' || url.pathname.startsWith('/chat/')
        ? ['index.html', 'text/html; charset=utf-8'] : undefined);
      response = asset
        ? new Response(await readFile(new URL(`../public/${asset[0]}`, import.meta.url)), { headers: { 'Content-Type': asset[1] } })
        : new Response('Not found', { status: 404 });
    }
    res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(503).end('Service unavailable');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Dellivery operations at http://127.0.0.1:${port}/ops`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    abort.abort();
    server.close(async () => {
      await background;
      await runtime.store.close();
    });
  });
}
