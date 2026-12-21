'use strict';

const { createDatabase } = require('mzrdb');
const http = require('node:http');

// Uses Node 22.5+ built-in node:sqlite in WAL mode + AES-256-GCM encryption
const db = createDatabase({
  adapter: 'sqlitedb',
  folder: './api-data',
  file: 'store',
  encryptionKey: process.env.DB_SECRET || 'demo-local-secret-key',
  showSupportLink: false,
});

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, size: db.size, objects: db.length('object') }));

    return;
  };

  if (req.method === 'POST' && req.url === '/session') {
    const token = `sess_${Date.now()}`;

    db.set(`sessions.${token}`, { role: 'member', active: true }, { ttl: 15 * 60 * 1000 });
    res.writeHead(201, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ token, ttlMs: db.ttl(`sessions.${token}`) }));

    return;
  };

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

if (require.main === module) {
  server.listen(3000, '127.0.0.1', () => {
    console.log('API listening on http://127.0.0.1:3000');
  });
};

module.exports = { server, db };