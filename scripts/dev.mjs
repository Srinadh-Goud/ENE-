import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clearRuntimeStateSync,
  inspectDevEnvironment,
  stopEneDevProcesses,
  terminatePidSync,
  writeRuntimeStateSync,
} from './devLifecycle.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function printStatusReport(info) {
  const backendPids = info.portOwners[info.backendPort] || [];
  const clientPids = info.portOwners[info.clientPort] || [];

  console.log('ENE 2.0 — Development Server Status');
  console.log('===================================');
  console.log(`Workspace: ${info.projectRoot}`);
  console.log(
    `Backend  (127.0.0.1:${info.backendPort}): ${
      info.ports.backendAvailable ? 'FREE' : `OCCUPIED (PIDs: ${backendPids.join(', ') || 'unknown'})`
    }`
  );
  console.log(
    `Frontend (localhost:${info.clientPort}): ${
      info.ports.clientAvailable ? 'FREE' : `OCCUPIED (PIDs: ${clientPids.join(', ') || 'unknown'})`
    }`
  );

  if (info.inspectionError) {
    console.log(
      `Warning: OS process inspection was restricted (${info.inspectionError.split(/\r?\n/)[0]}).`
    );
  }

  if (info.eneProcesses.length === 0) {
    console.log('ENE Processes: None detected.');
  } else {
    console.log(`ENE Processes (${info.eneProcesses.length}):`);
    for (const proc of info.eneProcesses) {
      console.log(`  - [${proc.role}] PID=${proc.pid} PPID=${proc.parentPid ?? '-'} (${proc.name})`);
    }
  }

  if (info.externalConflicts.length > 0) {
    console.log('Non-ENE Port Conflicts (left untouched):');
    for (const c of info.externalConflicts) {
      console.log(`  - Port ${c.port}: PID=${c.pid} (${c.name})`);
    }
  }

  if (!info.ports.clientAvailable || !info.ports.backendAvailable) {
    console.log(`Frontend URL: http://localhost:${info.clientPort}/`);
    console.log(`Backend URL:  http://127.0.0.1:${info.backendPort}/api/health`);
  }
}

async function runStop() {
  const res = await stopEneDevProcesses(ROOT);
  if (res.stopped.length === 0) {
    console.log('[ENE 2.0] No running ENE development processes were found.');
  } else {
    console.log(`[ENE 2.0] Stopped ${res.stopped.length} ENE development process(es):`);
    for (const p of res.stopped) {
      console.log(`  - [${p.role}] PID=${p.pid}`);
    }
  }

  if (res.externalConflicts.length > 0) {
    console.error('[ENE 2.0] Unrelated non-ENE process(es) are still holding required ports (not terminated):');
    for (const c of res.externalConflicts) {
      console.error(`  - Port ${c.port}: PID=${c.pid} (${c.name})`);
    }
    process.exit(1);
  }

  if (!res.ports.backendAvailable || !res.ports.clientAvailable) {
    console.error('[ENE 2.0] Warning: ports remain busy after cleanup.');
    process.exit(1);
  }

  console.log(
    `[ENE 2.0] Ports ${res.ports.backendPort} (backend) and ${res.ports.clientPort} (frontend) are now FREE.`
  );
}

async function startDevServers() {
  const info = await inspectDevEnvironment(ROOT);

  if (!info.ports.backendAvailable || !info.ports.clientAvailable) {
    if (!info.ports.backendAvailable) {
      console.error(
        `[ENE 2.0] Backend port ${info.backendPort} is already in use (PIDs: ${
          (info.portOwners[info.backendPort] || []).join(', ') || 'unknown'
        }).`
      );
    }
    if (!info.ports.clientAvailable) {
      console.error(
        `[ENE 2.0] Frontend port ${info.clientPort} is already in use (PIDs: ${
          (info.portOwners[info.clientPort] || []).join(', ') || 'unknown'
        }).`
      );
    }
    if (info.eneProcesses.length > 0) {
      console.error('Run "npm run dev:stop" or "npm run dev:restart" to manage existing ENE servers.');
    } else {
      console.error('Stop the external process holding the port before starting ENE.');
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

  writeRuntimeStateSync(ROOT, {
    projectRoot: ROOT,
    launcherPid: process.pid,
    backendPid: serverChild.pid ?? null,
    frontendPid: clientChild.pid ?? null,
    backendPort: info.backendPort,
    clientPort: info.clientPort,
    startedAt: new Date().toISOString(),
  });

  let shuttingDown = false;

  const cleanupChildrenSync = () => {
    if (clientChild?.pid && clientChild.exitCode === null) {
      terminatePidSync(clientChild.pid);
    }
    if (serverChild?.pid && serverChild.exitCode === null) {
      terminatePidSync(serverChild.pid);
    }
    clearRuntimeStateSync(ROOT);
  };

  const shutdown = (exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    cleanupChildrenSync();
    process.exit(exitCode);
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
  process.on('SIGBREAK', () => shutdown(0));
  process.on('SIGHUP', () => shutdown(0));
  process.on('exit', cleanupChildrenSync);
  process.on('uncaughtException', (err) => {
    console.error('[ENE 2.0] Dev launcher error:', err instanceof Error ? err.message : String(err));
    shutdown(1);
  });
}

async function main() {
  const command = (process.argv[2] || 'start').toLowerCase();

  if (command === 'status') {
    const info = await inspectDevEnvironment(ROOT);
    printStatusReport(info);
    return;
  }

  if (command === 'stop') {
    await runStop();
    return;
  }

  if (command === 'restart') {
    const res = await stopEneDevProcesses(ROOT);
    if (res.externalConflicts.length > 0) {
      console.error('[ENE 2.0] Cannot restart: unrelated non-ENE process(es) occupy required ports.');
      for (const c of res.externalConflicts) {
        console.error(`  - Port ${c.port}: PID=${c.pid} (${c.name})`);
      }
      process.exit(1);
    }
    if (!res.ports.backendAvailable || !res.ports.clientAvailable) {
      console.error('[ENE 2.0] Cannot restart: ports failed to release cleanly.');
      process.exit(1);
    }
    if (res.stopped.length > 0) {
      console.log(`[ENE 2.0] Stopped ${res.stopped.length} prior ENE process(es). Starting fresh...`);
    }
    await startDevServers();
    return;
  }

  if (command === 'start') {
    await startDevServers();
    return;
  }

  console.error(`Unknown dev command "${command}". Use: start | status | stop | restart`);
  process.exit(1);
}

main().catch((err) => {
  clearRuntimeStateSync(ROOT);
  console.error('[ENE 2.0] Dev launcher failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
