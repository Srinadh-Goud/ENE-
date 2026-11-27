import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkPortAvailability, loadEnvironment } from '../server/provider/liveProbe.mjs';

export const DEFAULT_CLIENT_PORT = 5173;

export function normalizePathForMatch(value) {
  return String(value || '')
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .toLowerCase();
}

export function getRuntimeStatePath(projectRoot) {
  const normalized = normalizePathForMatch(path.resolve(projectRoot));
  const digest = crypto.createHash('sha1').update(normalized).digest('hex').slice(0, 12);
  return path.join(os.tmpdir(), `ene2-dev-${digest}.json`);
}

export async function readRuntimeState(projectRoot) {
  const filePath = getRuntimeStatePath(projectRoot);
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeRuntimeStateSync(projectRoot, state) {
  const filePath = getRuntimeStatePath(projectRoot);
  try {
    fsSync.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Non-fatal if temp dir is read-only
  }
}

export function clearRuntimeStateSync(projectRoot) {
  const filePath = getRuntimeStatePath(projectRoot);
  try {
    fsSync.rmSync(filePath, { force: true });
  } catch {
    // Ignore
  }
}

/**
 * Strictly classify a process command line against THIS ENE workspace root.
 * Never matches unrelated Node.js, Vite, or Antigravity processes.
 */
export function classifyEneCommandLine(commandLine, projectRoot) {
  const cmd = normalizePathForMatch(commandLine);
  const root = normalizePathForMatch(path.resolve(projectRoot));
  if (!cmd || !root) return null;

  // Never classify shells or IDE host processes directly here
  if (cmd.includes('agy.exe') || cmd.includes('code.exe')) {
    return null;
  }

  const backendTarget = `${root}/server/index.mjs`;
  const frontendTarget = `${root}/node_modules/vite/bin/vite.js`;
  const launcherTarget = `${root}/scripts/dev.mjs`;

  if (cmd.includes(backendTarget)) return 'backend';
  if (cmd.includes(frontendTarget)) return 'frontend';
  if (cmd.includes(launcherTarget)) return 'launcher';

  return null;
}

function isWrapperCommand(proc) {
  const name = String(proc.name || '').toLowerCase();
  const cmd = normalizePathForMatch(proc.commandLine);
  if (!cmd) return false;
  if (name === 'cmd.exe' && (cmd.includes('scripts/dev.mjs') || cmd.includes('dev:restart'))) {
    return true;
  }
  if ((name === 'node.exe' || name === 'node') && cmd.includes('npm-cli.js')) {
    return /\brun\s+(dev|dev:restart)\b/.test(cmd);
  }
  return false;
}

/**
 * Pure classification logic separating ENE processes (and their verified parent
 * npm/cmd wrappers) from unrelated processes and external port conflicts.
 */
export function classifyDevProcesses(
  processes,
  { projectRoot, backendPort, clientPort, portOwners = {}, runtimeState = null }
) {
  const byPid = new Map();
  for (const proc of processes) {
    if (proc && Number.isInteger(proc.pid) && proc.pid > 0) {
      byPid.set(proc.pid, proc);
    }
  }

  const eneMap = new Map();
  const addEne = (proc, role, reason) => {
    if (!proc || !proc.pid) return;
    const existing = eneMap.get(proc.pid);
    if (existing) {
      if (role === 'backend' || role === 'frontend') {
        existing.role = role;
      }
      return;
    }
    eneMap.set(proc.pid, {
      pid: proc.pid,
      parentPid: proc.parentPid ?? null,
      name: proc.name || 'node',
      commandLine: proc.commandLine || '',
      role,
      reason,
    });
  };

  // 1. Direct command-line matches scoped strictly to this ENE workspace
  for (const proc of byPid.values()) {
    const role = classifyEneCommandLine(proc.commandLine, projectRoot);
    if (role) {
      addEne(proc, role, 'command_line');
    }
  }

  // 2. Fallback: processes listening on ENE ports whose command line runs scripts/dev.mjs
  //    or whose pid matches saved runtimeState for this exact workspace
  const runtimePids = new Set(
    [runtimeState?.launcherPid, runtimeState?.backendPid, runtimeState?.frontendPid].filter(
      (n) => Number.isInteger(n) && n > 0
    )
  );

  for (const [portStr, pids] of Object.entries(portOwners || {})) {
    const port = Number.parseInt(portStr, 10);
    const expectedRole = port === backendPort ? 'backend' : port === clientPort ? 'frontend' : null;
    if (!expectedRole) continue;

    for (const pid of pids || []) {
      const proc = byPid.get(pid);
      if (!proc) continue;
      const role = classifyEneCommandLine(proc.commandLine, projectRoot);
      if (role) {
        addEne(proc, role, 'port_and_cmdline');
      } else if (
        runtimePids.has(pid) &&
        normalizePathForMatch(runtimeState?.projectRoot || '') ===
          normalizePathForMatch(path.resolve(projectRoot))
      ) {
        const nameLower = String(proc.name || '').toLowerCase();
        if (nameLower === 'node.exe' || nameLower === 'node') {
          addEne(proc, expectedRole, 'runtime_state_and_port');
        }
      }
    }
  }

  // 3. Relative-path launcher match ONLY if it is the parent of a verified ENE child
  const verifiedChildParents = new Set(
    Array.from(eneMap.values())
      .filter((p) => p.role === 'backend' || p.role === 'frontend')
      .map((p) => p.parentPid)
      .filter((pid) => Number.isInteger(pid) && pid > 0)
  );

  for (const parentPid of verifiedChildParents) {
    const parent = byPid.get(parentPid);
    if (!parent || eneMap.has(parent.pid)) continue;
    const cmd = normalizePathForMatch(parent.commandLine);
    if (cmd.includes('scripts/dev.mjs')) {
      addEne(parent, 'launcher', 'parent_of_verified_ene_child');
    }
  }

  // 4. Verified immediate cmd.exe / npm-cli.js wrapper parents owning ENE launcher
  let addedWrapper = true;
  while (addedWrapper) {
    addedWrapper = false;
    for (const item of Array.from(eneMap.values())) {
      if (!item.parentPid) continue;
      const parent = byPid.get(item.parentPid);
      if (!parent || eneMap.has(parent.pid)) continue;
      if (isWrapperCommand(parent)) {
        addEne(parent, 'wrapper', 'parent_of_ene_launcher');
        addedWrapper = true;
      }
    }
  }

  // 5. Identify any external (non-ENE) processes occupying ENE ports
  const externalConflicts = [];
  for (const port of [backendPort, clientPort]) {
    const pids = portOwners[port] || [];
    for (const pid of pids) {
      if (!eneMap.has(pid)) {
        const proc = byPid.get(pid);
        externalConflicts.push({
          port,
          pid,
          name: proc?.name || 'unknown',
          commandLine: proc?.commandLine || '',
        });
      }
    }
  }

  return {
    eneProcesses: Array.from(eneMap.values()),
    externalConflicts,
  };
}

export function getAncestorPids(processes, startPid) {
  const byPid = new Map();
  for (const proc of processes) {
    byPid.set(proc.pid, proc);
  }
  const ancestors = new Set();
  let cur = startPid;
  let guard = 0;
  while (cur && guard < 32) {
    guard += 1;
    ancestors.add(cur);
    const info = byPid.get(cur);
    if (!info || !info.parentPid || ancestors.has(info.parentPid)) break;
    cur = info.parentPid;
  }
  return ancestors;
}

export function querySystemProcessesAndPorts({ backendPort, clientPort }) {
  if (process.platform === 'win32') {
    const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$conns = @(Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in @(${backendPort}, ${clientPort}) } | ForEach-Object {
  [PSCustomObject]@{
    port = [int]$_.LocalPort
    pid = [int]$_.OwningProcess
  }
})
$connPids = @($conns | Select-Object -ExpandProperty pid -Unique)
$procs = @(Get-CimInstance Win32_Process | Where-Object {
  $_.Name -in @('node.exe','cmd.exe') -or ($connPids -contains [int]$_.ProcessId)
} | ForEach-Object {
  [PSCustomObject]@{
    pid = [int]$_.ProcessId
    parentPid = [int]$_.ParentProcessId
    name = [string]$_.Name
    commandLine = [string]$_.CommandLine
  }
})
$livePidSet = @{}
foreach ($p in $procs) { $livePidSet[[int]$p.pid] = $true }
$liveConns = @($conns | Where-Object { $livePidSet.ContainsKey([int]$_.pid) })
[PSCustomObject]@{
  processes = $procs
  listeners = $liveConns
} | ConvertTo-Json -Depth 4 -Compress
`.trim();

    try {
      const raw = execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', psScript],
        { encoding: 'utf8', windowsHide: true }
      ).trim();
      const parsed = raw ? JSON.parse(raw) : {};
      const processes = Array.isArray(parsed.processes)
        ? parsed.processes
        : parsed.processes
          ? [parsed.processes]
          : [];
      const listeners = Array.isArray(parsed.listeners)
        ? parsed.listeners
        : parsed.listeners
          ? [parsed.listeners]
          : [];

      const portOwners = { [backendPort]: [], [clientPort]: [] };
      for (const l of listeners) {
        if (!portOwners[l.port]) portOwners[l.port] = [];
        if (l.pid > 0 && !portOwners[l.port].includes(l.pid)) {
          portOwners[l.port].push(l.pid);
        }
      }
      return { processes, portOwners, inspectionError: null };
    } catch (err) {
      return {
        processes: [],
        portOwners: { [backendPort]: [], [clientPort]: [] },
        inspectionError: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // POSIX fallback
  const processes = [];
  try {
    const out = execFileSync('ps', ['-eo', 'pid=,ppid=,comm=,args='], { encoding: 'utf8' });
    for (const line of out.split(/\r?\n/)) {
      const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/);
      if (!m) continue;
      processes.push({
        pid: Number.parseInt(m[1], 10),
        parentPid: Number.parseInt(m[2], 10),
        name: m[3],
        commandLine: m[4],
      });
    }
  } catch (err) {
    return {
      processes: [],
      portOwners: { [backendPort]: [], [clientPort]: [] },
      inspectionError: err instanceof Error ? err.message : String(err),
    };
  }
  return { processes, portOwners: { [backendPort]: [], [clientPort]: [] }, inspectionError: null };
}

export async function checkAllDevPorts(backendPort, clientPort) {
  const [backendV4, clientV6, clientV4] = await Promise.all([
    checkPortAvailability(backendPort, '127.0.0.1'),
    checkPortAvailability(clientPort, '::1'),
    checkPortAvailability(clientPort, '127.0.0.1'),
  ]);
  const backendAvailable = backendV4.available;
  const clientAvailable = clientV6.available && clientV4.available;
  return {
    backendPort,
    clientPort,
    backendAvailable,
    clientAvailable,
    backendCode: backendV4.code || null,
    clientCode: !clientV6.available ? clientV6.code : !clientV4.available ? clientV4.code : null,
  };
}

export async function inspectDevEnvironment(projectRoot) {
  const env = loadEnvironment(projectRoot);
  const backendPort = env.port;
  const clientPort = Number.parseInt(process.env.CLIENT_PORT || String(DEFAULT_CLIENT_PORT), 10) || DEFAULT_CLIENT_PORT;
  const runtimeState = await readRuntimeState(projectRoot);
  const { processes, portOwners, inspectionError } = querySystemProcessesAndPorts({
    backendPort,
    clientPort,
  });
  const { eneProcesses, externalConflicts } = classifyDevProcesses(processes, {
    projectRoot,
    backendPort,
    clientPort,
    portOwners,
    runtimeState,
  });
  const ports = await checkAllDevPorts(backendPort, clientPort);

  return {
    projectRoot: path.resolve(projectRoot),
    backendPort,
    clientPort,
    ports,
    portOwners,
    eneProcesses,
    externalConflicts,
    processes,
    runtimeState,
    inspectionError,
  };
}

export function terminatePidSync(pid) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false;
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      return true;
    } catch {
      return false;
    }
  }
  try {
    process.kill(pid, 'SIGTERM');
    return true;
  } catch {
    return false;
  }
}

export async function stopEneDevProcesses(projectRoot, { waitMs = 5000 } = {}) {
  const inspection = await inspectDevEnvironment(projectRoot);
  const protectedPids = getAncestorPids(inspection.processes, process.pid);

  // Stop children (frontend/backend) before launcher and wrappers
  const priority = { frontend: 1, backend: 1, launcher: 2, wrapper: 3 };
  const targets = inspection.eneProcesses
    .filter((p) => !protectedPids.has(p.pid))
    .sort((a, b) => (priority[a.role] || 9) - (priority[b.role] || 9));

  const stopped = [];
  for (const target of targets) {
    if (terminatePidSync(target.pid)) {
      stopped.push(target);
    }
  }

  // Wait until ENE ports are released (unless occupied by an unrelated external process)
  const deadline = Date.now() + waitMs;
  let finalPorts = await checkAllDevPorts(inspection.backendPort, inspection.clientPort);
  while (Date.now() < deadline) {
    const backendBlockedExternally = inspection.externalConflicts.some(
      (c) => c.port === inspection.backendPort
    );
    const clientBlockedExternally = inspection.externalConflicts.some(
      (c) => c.port === inspection.clientPort
    );
    const backendOk = finalPorts.backendAvailable || backendBlockedExternally;
    const clientOk = finalPorts.clientAvailable || clientBlockedExternally;
    if (backendOk && clientOk) break;
    await new Promise((r) => setTimeout(r, 120));
    finalPorts = await checkAllDevPorts(inspection.backendPort, inspection.clientPort);
  }

  clearRuntimeStateSync(projectRoot);

  const postCheck = await inspectDevEnvironment(projectRoot);
  return {
    stopped,
    remainingEne: postCheck.eneProcesses.filter((p) => !protectedPids.has(p.pid)),
    externalConflicts: postCheck.externalConflicts,
    ports: postCheck.ports,
  };
}
