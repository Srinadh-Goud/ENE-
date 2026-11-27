import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { PROJECT_ROOT, loadEnvironment, sanitizeErrorMessage } from './provider/liveProbe.mjs';
import { LiveSessionBridge } from './provider/liveSessionBridge.mjs';

const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const MAX_WS_PAYLOAD_BYTES = 256 * 1024;
const MAX_CONCURRENT_SESSIONS = 20;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

async function readSdkVersion() {
  try {
    const raw = await fs.readFile(
      path.join(PROJECT_ROOT, 'node_modules', '@google', 'genai', 'package.json'),
      'utf8'
    );
    return JSON.parse(raw).version || 'unknown';
  } catch {
    return 'unknown';
  }
}

async function tryServeStatic(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath.split('?')[0];
  const resolved = path.normalize(path.join(DIST_DIR, safePath));
  if (!resolved.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  try {
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) return false;
    const ext = path.extname(resolved).toLowerCase();
    const content = await fs.readFile(resolved);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
    return true;
  } catch {
    return false;
  }
}

export async function createAppServer({ host = '127.0.0.1', port = null } = {}) {
  const env = loadEnvironment();
  const listenPort = port ?? env.port;
  const sdkVersion = await readSdkVersion();
  const activeBridges = new Set();

  let actualPort = listenPort;

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (urlPath === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          sdkVersion,
          hasApiKey: env.hasApiKey,
          configuredModel: env.configuredModel,
          activeSessions: activeBridges.size,
          port: actualPort,
        })
      );
      return;
    }

    if (await tryServeStatic(urlPath, res)) {
      return;
    }

    // SPA fallback when production build exists
    if (await tryServeStatic('/index.html', res)) {
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not found. In development, open the Vite dev server URL.' }));
  });

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = (request.url || '').split('?')[0];
    if (reqUrl !== '/ws/live') {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }
    if (activeBridges.size >= MAX_CONCURRENT_SESSIONS) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    const bridge = new LiveSessionBridge({
      ws,
      apiKey: env.apiKey,
      apiVersion: env.apiVersion,
      configuredModel: env.configuredModel,
      sdkVersion,
    });
    activeBridges.add(bridge);

    ws.on('message', (data) => {
      bridge.handleClientMessage(data);
    });

    ws.on('close', () => {
      activeBridges.delete(bridge);
      bridge.close('ws_closed');
    });

    ws.on('error', () => {
      activeBridges.delete(bridge);
      bridge.close('ws_error');
    });
  });

  await new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        actualPort = addr.port;
      }
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(listenPort, host);
  });

  const closeAll = async () => {
    for (const bridge of activeBridges) {
      bridge.close('server_shutdown');
    }
    activeBridges.clear();
    await new Promise((resolve) => wss.close(resolve));
    await new Promise((resolve) => server.close(resolve));
  };

  return { server, wss, port: actualPort, host, closeAll };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  createAppServer()
    .then(({ host, port, closeAll }) => {
      console.log(`[ENE 2.0] Backend server listening on http://${host}:${port} (WS: ws://${host}:${port}/ws/live)`);
      const shutdown = () => {
        void closeAll().finally(() => process.exit(0));
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      if (err && err.code === 'EADDRINUSE') {
        const env = loadEnvironment();
        console.error(`[ENE 2.0] Port ${env.port} is already in use.`);
        console.error(`On Windows, find and stop the conflicting process or set PORT in .env:`);
        console.error(`  netstat -ano | findstr :${env.port}`);
      } else {
        console.error(`[ENE 2.0] Backend failed to start: ${sanitizeErrorMessage(err)}`);
      }
      process.exit(1);
    });
}
