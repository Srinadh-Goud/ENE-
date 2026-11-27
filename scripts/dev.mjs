import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPortAvailability, loadEnvironment } from '../server/provider/liveProbe.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function main() {
  const env = loadEnvironment(ROOT);
  const backendPort = env.port;
  const clientPort = Number.parseInt(process.env.CLIENT_PORT || '5173', 10) || 5173;

  const [backendCheck, clientCheck] = await Promise.all([
    checkPortAvailability(backendPort, '127.0.0.1'),
    checkPortAvailability(clientPort, '::1'),
  ]);

  if (!backendCheck.available || !clientCheck.available) {
    if (!backendCheck.available) {
      console.error(`[ENE 2.0] Backend port ${backendPort} is already in use (${backendCheck.code}).`);
      console.error(`Inspect on Windows PowerShell: netstat -ano | findstr :${backendPort}`);
    }
    if (!clientCheck.available) {
      console.error(`[ENE 2.0] Frontend port ${clientPort} is already in use (${clientCheck.code}).`);
      console.error(`Inspect on Windows PowerShell: netstat -ano | findstr :${clientPort}`);
    }
    process.exit(1);
  }

  const serverChild = spawn(process.execPath, [path.join(ROOT, 'server', 'index.mjs')], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const clientChild = spawn(process.execPath, [viteBin], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  let shuttingDown = false;

  const terminateChild = (child) => {
    if (!child || child.killed || child.exitCode !== null) return;
    if (process.platform === 'win32' && child.pid) {
      try {
        spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
        return;
      } catch {
        // Fallback to standard kill
      }
    }
    try {
      child.kill('SIGTERM');
    } catch {
      // Ignore
    }
  };

  const shutdown = (exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    terminateChild(serverChild);
    terminateChild(clientChild);
    setTimeout(() => process.exit(exitCode), 200);
  };

  serverChild.on('exit', (code) => {
    if (!shuttingDown) {
      shutdown(code ?? 1);
    }
  });

  clientChild.on('exit', (code) => {
    if (!shuttingDown) {
      shutdown(code ?? 1);
    }
  });

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));
}

main().catch((err) => {
  console.error('[ENE 2.0] Dev launcher failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
