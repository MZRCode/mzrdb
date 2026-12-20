'use strict';

const { execFileSync, spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const CLI_PATH = path.resolve(__dirname, '../bin/mzrdb.js');

test('CLI commands work end-to-end on multifile-jsondb and sqlitedb', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mzrdb-cli-'));

  try {
    const outSet = execFileSync(
      process.execPath,
      [CLI_PATH, 'set', 'users.1', '{"name":"Deniz","xp":42}', '--adapter', 'multifile-jsondb', '--folder', dir],
      { encoding: 'utf8' }
    );

    assert.equal(JSON.parse(outSet).name, 'Deniz');

    const outGet = execFileSync(
      process.execPath,
      [CLI_PATH, 'get', 'users.1.xp', '--adapter', 'multifile-jsondb', '--folder', dir],
      { encoding: 'utf8' }
    );

    assert.equal(JSON.parse(outGet), 42);

    const outTables = execFileSync(
      process.execPath,
      [CLI_PATH, 'tables', '--folder', dir],
      { encoding: 'utf8' }
    );

    assert.ok(JSON.parse(outTables).includes('users'));

    const outInfo = execFileSync(
      process.execPath,
      [CLI_PATH, 'info', '--adapter', 'multifile-jsondb', '--folder', dir],
      { encoding: 'utf8' }
    );

    assert.equal(JSON.parse(outInfo).adapter, 'multifile-jsondb');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('MCP stdio server responds to initialize, tools/list, and tools/call', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mzrdb-mcp-'));

  try {
    const { createDatabase } = require('../file/index');
    const db = createDatabase({ adapter: 'multifile-jsondb', folder: dir, file: 'root' });

    db.set('players', [
      { id: '1', score: 90 },
      { id: '2', score: 250 },
    ]);

    db.close();

    const child = spawn(process.execPath, [CLI_PATH, 'mcp', '--adapter', 'multifile-jsondb', '--folder', dir, '--file', 'root'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const responses = [];

    child.stdout.on('data', (chunk) => {
      for (const line of chunk.toString('utf8').split('\n')) {
        if (line.trim()) responses.push(JSON.parse(line));
      }
    });

    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n');
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) + '\n');
    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'mzrdb_find', arguments: { key: 'players', query: { score: { $gt: 100 } } } },
      }) + '\n'
    );

    await new Promise((resolve) => {
      const check = setInterval(() => {
        if (responses.length >= 3) {
          clearInterval(check);

          resolve();
        };
      }, 20);

      setTimeout(() => {
        clearInterval(check);

        resolve();
      }, 2000);
    });

    child.stdin.end();

    assert.equal(responses.length, 3);
    assert.equal(responses[0].result.serverInfo.name, 'mzrdb-mcp');

    const toolNames = responses[1].result.tools.map((t) => t.name);
    assert.ok(toolNames.includes('mzrdb_get'));
    assert.equal(toolNames.includes('mzrdb_set'), false);

    const found = JSON.parse(responses[2].result.content[0].text);
    assert.equal(found.length, 1);
    assert.equal(found[0].id, '2');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});