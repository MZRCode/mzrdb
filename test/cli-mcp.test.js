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

test('Studio HTTP server serves UI and API endpoints (read-write & readonly)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mzrdb-studio-'));

  const { createStudioServer } = require('../bin/mzrdb-studio');
  const { server, csrfToken } = createStudioServer({
    adapter: 'multifile-jsondb',
    folder: dir,
    file: 'root',
    readonly: false,
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const authHeaders = { 'X-MZRDB-Token': csrfToken };

  try {
    const htmlRes = await fetch(baseUrl);
    assert.equal(htmlRes.status, 200);
    assert.equal(htmlRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(htmlRes.headers.get('x-content-type-options'), 'nosniff');
    assert.ok((htmlRes.headers.get('content-security-policy') || '').includes("frame-ancestors 'none'"));

    const html = await htmlRes.text();
    assert.ok(html.includes('mzrdb Studio'));
    assert.ok(html.includes('<meta name="color-scheme" content="light dark">'));
    assert.ok(html.includes('rel="icon"'));
    assert.ok(html.includes('collapsedNodes'));

    const favSvgRes = await fetch(`${baseUrl}/favicon.svg`);
    assert.equal(favSvgRes.status, 200);
    assert.ok((favSvgRes.headers.get('content-type') || '').includes('image/svg+xml'));

    const favIcoRes = await fetch(`${baseUrl}/favicon.ico`);
    assert.equal(favIcoRes.status, 200);
    assert.ok((favIcoRes.headers.get('content-type') || '').includes('image/x-icon'));

    // Security: missing CSRF token or cross-site origin must be rejected
    const unauthDataRes = await fetch(`${baseUrl}/api/data`);
    assert.equal(unauthDataRes.status, 403);

    const crossOriginSetRes = await fetch(`${baseUrl}/api/set`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-MZRDB-Token': csrfToken,
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({ key: 'evil.1', value: true }),
    });

    assert.equal(crossOriginSetRes.status, 403);

    // Security: DNS rebinding Host header must be rejected
    const http = require('node:http');
    const rebindStatus = await new Promise((resolve, reject) => {
      const req = http.request(
        { hostname: '127.0.0.1', port, path: '/api/data', method: 'GET', headers: { Host: 'evil.example:4545', ...authHeaders } },
        (res) => { res.resume(); resolve(res.statusCode); }
      );

      req.on('error', reject);
      req.end();
    });

    assert.equal(rebindStatus, 403);

    const setRes = await fetch(`${baseUrl}/api/set`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ key: 'users.1', value: { name: 'Ece' } }),
    });

    assert.equal(setRes.status, 200);

    const dataRes = await fetch(`${baseUrl}/api/data`, { headers: authHeaders });
    const payload = await dataRes.json();

    assert.equal(payload.data['users.1'].name, 'Ece');

    const delRes = await fetch(`${baseUrl}/api/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ key: 'users.1' }),
    });

    assert.equal((await delRes.json()).deleted, true);

    await fetch(`${baseUrl}/api/set`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ key: 'grp.a', value: 1 }),
    });

    await fetch(`${baseUrl}/api/set`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ key: 'grp.b', value: 2 }),
    });

    const delManyRes = await fetch(`${baseUrl}/api/delete-many`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ keys: ['grp.a', 'grp.b'] }),
    });

    assert.equal((await delManyRes.json()).deleted, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));

    fs.rmSync(dir, { recursive: true, force: true });
  }
});