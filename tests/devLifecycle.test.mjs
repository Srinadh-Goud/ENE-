import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {
  classifyDevProcesses,
  classifyEneCommandLine,
  getAncestorPids,
  getRuntimeStatePath,
} from '../scripts/devLifecycle.mjs';

const WORKSPACE = path.resolve('C:\\Users\\Tester\\Projects\\ene-2');

test('classifyEneCommandLine strictly scopes matches to the ENE workspace', () => {
  assert.equal(
    classifyEneCommandLine(
      '"C:\\Program Files\\nodejs\\node.exe" "C:\\Users\\Tester\\Projects\\ene-2\\server\\index.mjs"',
      WORKSPACE
    ),
    'backend'
  );
  assert.equal(
    classifyEneCommandLine(
      '"C:\\Program Files\\nodejs\\node.exe" "C:\\Users\\Tester\\Projects\\ene-2\\node_modules\\vite\\bin\\vite.js"',
      WORKSPACE
    ),
    'frontend'
  );
  assert.equal(
    classifyEneCommandLine('node "C:\\Users\\Tester\\Projects\\ene-2\\scripts\\dev.mjs"', WORKSPACE),
    'launcher'
  );

  // Unrelated projects and IDE/agent host processes must never match
  assert.equal(
    classifyEneCommandLine(
      '"C:\\Program Files\\nodejs\\node.exe" "C:\\OtherProject\\server\\index.mjs"',
      WORKSPACE
    ),
    null
  );
  assert.equal(
    classifyEneCommandLine(
      'C:\\Users\\Srinadh\\.gemini\\bin\\agy.exe "--add-dir=C:\\Users\\Tester\\Projects\\ene-2"',
      WORKSPACE
    ),
    null
  );
  assert.equal(classifyEneCommandLine('node unrelated-worker.js', WORKSPACE), null);
});

test('classifyDevProcesses isolates ENE trees and preserves unrelated Node.js processes', () => {
  const processes = [
    { pid: 100, parentPid: 50, name: 'node.exe', commandLine: '"C:\\Program Files\\nodejs\\node.exe" "C:\\Program Files\\nodejs/node_modules/npm/bin/npm-cli.js" run dev' },
    { pid: 200, parentPid: 100, name: 'cmd.exe', commandLine: 'C:\\Windows\\system32\\cmd.exe /d /s /c node scripts/dev.mjs' },
    { pid: 300, parentPid: 200, name: 'node.exe', commandLine: 'node  scripts/dev.mjs' },
    {
      pid: 301,
      parentPid: 300,
      name: 'node.exe',
      commandLine: '"C:\\Program Files\\nodejs\\node.exe" "C:\\Users\\Tester\\Projects\\ene-2\\server\\index.mjs"',
    },
    {
      pid: 302,
      parentPid: 300,
      name: 'node.exe',
      commandLine: '"C:\\Program Files\\nodejs\\node.exe" "C:\\Users\\Tester\\Projects\\ene-2\\node_modules\\vite\\bin\\vite.js"',
    },
    // Unrelated Node app running on another workspace & unrelated npm dev
    {
      pid: 901,
      parentPid: 900,
      name: 'node.exe',
      commandLine: 'node "C:\\OtherApp\\server.js"',
    },
    {
      pid: 900,
      parentPid: 1,
      name: 'node.exe',
      commandLine: 'node npm-cli.js run dev',
    },
    // External non-ENE app occupying port 5173
    {
      pid: 950,
      parentPid: 1,
      name: 'node.exe',
      commandLine: 'node "C:\\AnotherViteApp\\node_modules\\vite\\bin\\vite.js"',
    },
  ];

  const result = classifyDevProcesses(processes, {
    projectRoot: WORKSPACE,
    backendPort: 3001,
    clientPort: 5173,
    portOwners: { 3001: [301], 5173: [302, 950] },
    runtimeState: null,
  });

  const enePids = result.eneProcesses.map((p) => p.pid).sort((a, b) => a - b);
  assert.deepEqual(enePids, [100, 200, 300, 301, 302]);

  // Unrelated processes 900, 901, and 950 are never targeted as ENE processes
  assert.equal(enePids.includes(900), false);
  assert.equal(enePids.includes(901), false);
  assert.equal(enePids.includes(950), false);

  // Port 5173 external conflict is accurately reported without marking PID 950 as ENE
  assert.equal(result.externalConflicts.length, 1);
  assert.equal(result.externalConflicts[0].pid, 950);
  assert.equal(result.externalConflicts[0].port, 5173);
});

test('getAncestorPids protects caller ancestor chain and getRuntimeStatePath hashes per workspace', () => {
  const processes = [
    { pid: 10, parentPid: 1 },
    { pid: 20, parentPid: 10 },
    { pid: 30, parentPid: 20 },
  ];
  const protectedSet = getAncestorPids(processes, 30);
  assert.deepEqual([...protectedSet].sort((a, b) => a - b), [1, 10, 20, 30]);

  const pathA = getRuntimeStatePath('C:\\Users\\Srinadh\\Downloads\\New folder (3)');
  const pathB = getRuntimeStatePath('c:/Users/Srinadh/Downloads/New folder (3)');
  const pathC = getRuntimeStatePath('C:\\Users\\Srinadh\\OtherWorkspace');
  assert.equal(pathA, pathB);
  assert.notEqual(pathA, pathC);
});
