'use strict';

const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const mzrdb = require('../file/index');
const { MZRdb, createDatabase, registerAdapter, BaseAdapter } = mzrdb;

function makeTempDir(prefix = 'mzrdb-unit-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function cleanupDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function hasSqliteDriver() {
  try {
    const builtin = require('node:sqlite');
    if (builtin && typeof builtin.DatabaseSync === 'function') return true;
  } catch { }

  try {
    require('better-sqlite3');

    return true;
  } catch { }

  return false;
}

test('JsonDB: falsy values (0, false, empty string), noBlankData, and fixed return values', () => {
  const dir = makeTempDir();

  try {
    const db = createDatabase({ adapter: 'jsondb', folder: dir, file: 'app' });

    assert.equal(db.set('count', 0), 0);
    assert.equal(db.get('count'), 0);
    assert.equal(db.has('count'), true);
    assert.equal(db.check('count'), true);
    assert.equal(db.type('count'), 'number');

    assert.equal(db.set('enabled', false), false);
    assert.equal(db.get('enabled'), false);
    assert.equal(db.has('enabled'), true);
    assert.equal(db.type('enabled'), 'boolean');

    assert.equal(db.set('bio', ''), '');
    assert.equal(db.get('bio'), '');
    assert.equal(db.has('bio'), true);
    assert.equal(db.type('bio'), 'string');

    assert.equal(db.add('count', 5), 5);
    assert.equal(db.sub('count', 2), 3);
    assert.equal(db.sub('count', 3), 0);
    assert.equal(db.has('count'), false);

    db.set('items', ['a', 'b', 'c']);
    assert.deepEqual(db.setByPriority('items', 'X', 2), ['a', 'X', 'c']);
    assert.deepEqual(db.delByPriority('items', 1), ['X', 'c']);
    assert.deepEqual(db.unpush('items', 'X'), ['c']);

    assert.equal(db.del('enabled'), true);
    assert.equal(db.check('enabled'), false);
    assert.match(db.size, /^\d+(\.\d+)? (Bytes|Kb|Mb|Gb)$/);
    assert.ok(db.length('object') >= 1);
    assert.ok(db.length('all') > 2);

    db.setNoBlankData(true);
    db.set('nested.empty', '');
    assert.equal(db.get('nested.empty'), undefined);
    assert.equal(db.get('bio'), undefined);
    assert.equal(db.set('zero', 0), 0);
    assert.equal(db.get('zero'), 0);

    db.close();
  } finally {
    cleanupDir(dir);
  }
});

test('MultiFileJsonDB: table split, non-Latin normalization, migration, batching, and size', () => {
  const dir = makeTempDir();

  try {
    const legacyFile = path.join(dir, 'legacy.json');

    fs.writeFileSync(
      legacyFile,
      JSON.stringify({
        users: { u1: { name: 'Ada', coins: 50 } },
        günlük: { u1: { claimed: true } },
        simpleKey: 'hello',
      }),
      'utf8'
    );

    const db = createDatabase({
      adapter: 'multifile-jsondb',
      folder: dir,
      file: 'main',
      readable: true,
    });

    db.migrate(legacyFile);
    assert.equal(db.get('users.u1.name'), 'Ada');
    assert.equal(db.get('günlük.u1.claimed'), true);
    assert.equal(db.get('simpleKey'), 'hello');

    const tables = db.tables();
    assert.ok(tables.includes('users'));
    assert.ok(tables.includes('gunluk'));
    assert.ok(tables.includes('main'));

    db.setMany({
      'users.u2.name': 'Turing',
      'users.u2.coins': 120,
      'config.theme': 'dark',
    });

    assert.deepEqual(db.getMany(['users.u2.name', 'config.theme']), {
      'users.u2.name': 'Turing',
      'config.theme': 'dark',
    });

    assert.match(db.size, /^\d+(\.\d+)? (Bytes|Kb|Mb|Gb)$/);

    const backupFolder = path.join(dir, 'backup-folder');
    assert.equal(db.backup(backupFolder), true);

    db.clear();

    assert.equal(db.get('users.u1.name'), undefined);
    assert.equal(db.loadBackup(backupFolder), true);
    assert.equal(db.get('users.u1.name'), 'Ada');

    db.close();
  } finally {
    cleanupDir(dir);
  }
});

test('SQLiteDB: persistence, dot-notation, transactions, TTL, encryption, backup/restore', { skip: !hasSqliteDriver() }, async () => {
  const dir = makeTempDir();

  try {
    const db = createDatabase({
      adapter: 'sqlitedb',
      folder: dir,
      file: 'store',
      encryptionKey: 'super-secret-passphrase',
    });

    db.set('guild.123.prefix', '!');
    db.set('guild.123.modlog', false);
    db.setMany({
      'economy.u1': 500,
      'economy.u2': 0,
    });

    db.set('cooldown.u1', true, { ttl: 60 });

    assert.equal(db.get('guild.123.prefix'), '!');
    assert.equal(db.get('guild.123.modlog'), false);
    assert.equal(db.get('economy.u2'), 0);
    assert.equal(db.get('cooldown.u1'), true);
    assert.ok(db.ttl('cooldown.u1') > 0);
    assert.equal(db.length('object'), 3);
    assert.match(db.size, /^\d+(\.\d+)? (Bytes|Kb|Mb|Gb)$/);

    const sqliteRaw = fs.readFileSync(path.join(dir, 'store.sqlite'), 'utf8');

    assert.equal(sqliteRaw.includes('super-secret-passphrase'), false);
    assert.equal(sqliteRaw.includes('"prefix"'), false);
    assert.equal(fs.existsSync(path.join(dir, 'store.json')), false);

    await new Promise((r) => setTimeout(r, 85));
    assert.equal(db.get('cooldown.u1'), undefined);
    assert.equal(db.has('cooldown.u1'), false);

    const backupBase = path.join(dir, 'sqlite-backup');

    db.backup(backupBase);
    db.close();

    const reopened = createDatabase({
      adapter: 'sqlitedb',
      folder: dir,
      file: 'store',
      encryptionKey: 'super-secret-passphrase',
    });

    assert.equal(reopened.get('guild.123.prefix'), '!');
    assert.equal(reopened.get('cooldown.u1'), undefined);

    reopened.destroy();
  } finally {
    cleanupDir(dir);
  }
});

test('MemoryDB, TTL persist, ensure, update, events, and isolated instances', async () => {
  const dir = makeTempDir();

  try {
    const mem = new MZRdb({ adapter: 'memorydb', showSupportLink: false });
    const events = [];

    mem.on('set', (e) => events.push(['set', e.key]));
    mem.on('delete', (e) => events.push(['delete', e.key]));

    assert.deepEqual(mem.ensure('user.1', { coins: 100 }), { coins: 100 });
    assert.deepEqual(mem.ensure('user.1', { coins: 999 }), { coins: 100 });
    assert.equal(mem.update('user.1.coins', (n) => (n || 0) + 50), 150);

    mem.set('temp', 'abc', { ttl: 40 });
    assert.equal(mem.persist('temp'), true);

    await new Promise((r) => setTimeout(r, 65));
    assert.equal(mem.get('temp'), 'abc');

    mem.set('short', 'bye', { ttl: 30 });

    await new Promise((r) => setTimeout(r, 50));
    assert.equal(mem.get('short'), undefined);

    mem.delete('temp');
    assert.deepEqual(events.slice(0, 2), [
      ['set', 'user.1'],
      ['set', 'user.1.coins'],
    ]);

    assert.equal(events.at(-1)[0], 'delete');

    const dbA = createDatabase({ adapter: 'jsondb', folder: dir, file: 'a' });
    const dbB = createDatabase({ adapter: 'jsondb', folder: dir, file: 'b' });

    dbA.set('k', 'fromA');
    dbB.set('k', 'fromB');

    assert.equal(dbA.get('k'), 'fromA');
    assert.equal(dbB.get('k'), 'fromB');

    dbA.close();
    dbB.close();
  } finally {
    cleanupDir(dir);
  }
});

test('Advanced query operators, callbacks, sorting, pagination, and update functions', () => {
  const db = createDatabase({ adapter: 'memorydb' });

  db.set('users', [
    { name: 'Ali', age: 17, score: 120, roles: ['user'] },
    { name: 'Veli', age: 25, score: 340, roles: ['admin', 'mod'] },
    { name: 'Ayse', age: 22, score: 250, roles: ['mod'] },
    { name: 'Can', age: 30, score: 90, roles: ['user'] },
  ]);

  const adultsTop2 = db.find(
    'users',
    { age: { $gte: 18 }, roles: { $includes: 'mod' } },
    { sort: { score: -1 }, limit: 2 }
  );
  assert.deepEqual(
    adultsTop2.map((u) => u.name),
    ['Veli', 'Ayse']
  );

  const byCallback = db.find('users', (u) => u.name.startsWith('A'), { sort: { age: 1 } });

  assert.deepEqual(
    byCallback.map((u) => u.name),
    ['Ali', 'Ayse']
  );

  const updated = db.findOneAndUpdate(
    'users',
    { name: 'Ali' },
    (doc) => ({ score: doc.score + 30 })
  );

  assert.equal(updated.old.score, 120);
  assert.equal(updated.new.score, 150);

  const deleted = db.findAndDelete('users', { score: { $lt: 100 } });

  assert.equal(deleted.length, 1);
  assert.equal(deleted[0].name, 'Can');
});

test('Custom adapter registration, security guards, i18n, and encryption errors', () => {
  class MapAdapter extends BaseAdapter {
    constructor(opts) {
      super(opts);

      this.map = new Map();
    }

    set(k, v) { this.map.set(k, v); return v; }
    get(k) { return this.map.get(k); }
    delete(k) { return this.map.delete(k); }
    getAllData() { return Object.fromEntries(this.map.entries()); }
    deleteAll() { this.map.clear(); return true; }
  }

  registerAdapter('custom-map', MapAdapter);
  const customDb = createDatabase({ adapter: 'custom-map' });

  customDb.set('x', 10);
  assert.equal(customDb.add('x', 5), 15);
  assert.equal(customDb.ensure('y', 'ok'), 'ok');

  const dir = makeTempDir();

  try {
    const db = createDatabase({
      adapter: 'jsondb',
      folder: dir,
      file: 'sec',
      language: 'tr',
      showSupportLink: false,
    });

    assert.throws(() => db.set('__proto__.polluted', true), TypeError);
    assert.throws(() => db.set('constructor.prototype.x', 1), TypeError);
    assert.throws(() => db.get('__proto__'), TypeError);

    assert.throws(() => db.set('', 'x'), (err) => {
      assert.equal(err instanceof TypeError, true);
      assert.equal(err.message.includes('discord.gg'), false);

      return true;
    });

    const multi = createDatabase({ adapter: 'multifile-jsondb', folder: dir, file: 'root' });
    assert.throws(() => multi.set('../escape.a', 1), TypeError);

    const enc = createDatabase({ adapter: 'jsondb', folder: dir, file: 'enc', encryptionKey: 'k1' });
    enc.set('token', 'secret-value');

    const rawOnDisk = fs.readFileSync(path.join(dir, 'enc.json'), 'utf8');
    assert.equal(rawOnDisk.includes('secret-value'), false);

    const wrongKey = createDatabase({ adapter: 'jsondb', folder: dir, file: 'enc', encryptionKey: 'wrong' });
    assert.throws(() => wrongKey.get('token'));

    db.close();
    multi.close();
    enc.close();
    wrongKey.close();
  } finally {
    cleanupDir(dir);
  }
});

test('ESM entrypoint imports work cleanly', async () => {
  const esmUrl = pathToFileURL(path.resolve(__dirname, '../file/index.mjs')).href;
  const mod = await import(esmUrl);

  assert.equal(typeof mod.default.set, 'function');
  assert.equal(typeof mod.MZRdb, 'function');
  assert.equal(typeof mod.createDatabase, 'function');

  const esmDb = mod.createDatabase({ adapter: 'memorydb' });
  esmDb.set('esm.ok', true);

  assert.equal(esmDb.get('esm.ok'), true);
});

test('Legacy singleton require("mzrdb") API remains backwards compatible', () => {
  const dir = makeTempDir();

  try {
    mzrdb.setCheckUpdates(false);
    mzrdb.setFolder(dir);
    mzrdb.setFile('legacy-singleton');
    mzrdb.setAdapter('jsondb');
    mzrdb.setReadable(true);
    mzrdb.setSeperator('.');

    mzrdb.set('bot.prefix', '!');
    assert.equal(mzrdb.get('bot.prefix'), '!');
    assert.equal(mzrdb.check('bot.prefix'), true);
    assert.equal(typeof mzrdb.version, 'string');
    assert.match(mzrdb.size, /^\d+(\.\d+)? (Bytes|Kb|Mb|Gb)$/);
    assert.ok(mzrdb.ping.average.endsWith('ms'));
    assert.equal(mzrdb.del('bot.prefix'), true);
    assert.equal(mzrdb.destroy(), true);
  } finally {
    mzrdb.setFolder('mzrdb');
    mzrdb.setFile('mzrdb');
    mzrdb.setReadable(false);

    cleanupDir(dir);
  }
});

test('Transactions commit and rollback cleanly on local and SQLite adapters', () => {
  const dir = makeTempDir();

  try {
    const jsonDb = createDatabase({ adapter: 'jsondb', folder: dir, file: 'txjson' });
    jsonDb.set('alice', 100);
    jsonDb.set('bob', 50);

    jsonDb.transaction((tx) => {
      tx.subtract('alice', 30);
      tx.add('bob', 30);
    });

    assert.equal(jsonDb.get('alice'), 70);
    assert.equal(jsonDb.get('bob'), 80);

    assert.throws(() => {
      jsonDb.transaction((tx) => {
        tx.subtract('alice', 70);

        throw new Error('Abort transfer');
      });
    }, /Abort transfer/);

    assert.equal(jsonDb.get('alice'), 70);
    assert.equal(jsonDb.get('bob'), 80);
    jsonDb.close();

    if (hasSqliteDriver()) {
      const sqDb = createDatabase({ adapter: 'sqlitedb', folder: dir, file: 'txsq' });

      sqDb.set('alice', 200);
      sqDb.transaction((tx) => {
        tx.subtract('alice', 50);
        tx.set('bob', 50);
      });

      assert.equal(sqDb.get('alice'), 150);
      assert.equal(sqDb.get('bob'), 50);

      assert.throws(() => {
        sqDb.transaction((tx) => {
          tx.set('alice', 0);

          throw new Error('Rollback SQLite');
        });
      }, /Rollback SQLite/);

      assert.equal(sqDb.get('alice'), 150);
      sqDb.close();
    };
  } finally {
    cleanupDir(dir);
  }
});

test('RedisDB adapter works end-to-end with mock Redis client', async () => {
  const store = new Map();
  const ttls = new Map();

  const mockRedis = {
    async set(k, v, mode, px) {
      store.set(k, v);

      if (mode === 'PX' && typeof px === 'number') ttls.set(k, px);
      else ttls.delete(k);

      return 'OK';
    },
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async del(...keys) {
      let n = 0;

      for (const k of keys) {
        if (store.delete(k)) n += 1;

        ttls.delete(k);
      }

      return n;
    },
    async keys(pattern) {
      const prefix = pattern.replace(/\*$/, '');

      return [...store.keys()].filter((k) => k.startsWith(prefix));
    },
    async pttl(k) { return ttls.has(k) ? ttls.get(k) : -1; },
    async persist(k) { return ttls.delete(k) ? 1 : 0; },
    async ping() { return 'PONG'; },
  };

  const db = createDatabase({ adapter: 'redisdb', client: mockRedis, prefix: 'app:' });
  await db.set('user.1.name', 'Kaan');
  await db.add('user.1.coins', 100);
  await db.set('cooldown.1', true, { ttl: 5000 });
  await db.set('user.2.name', 'Ada');
  await db.set('ttlgroup.a', 1, { ttl: 3000 });
  await db.set('ttlgroup.b', 2);

  assert.equal(await db.ttl('ttlgroup'), 3000);

  assert.equal(await db.get('user.1.name'), 'Kaan');
  assert.equal(await db.get('user.1.coins'), 100);
  assert.equal(await db.ttl('cooldown.1'), 5000);
  assert.equal(await db.persist('cooldown.1'), true);
  assert.equal(await db.ttl('cooldown.1'), null);
  assert.equal((await db.startsWith('user')).length, 1);
  assert.equal(await db.delete('user.1.name'), true);
  assert.equal(await db.get('user.1.name'), undefined);
});

test('PostgresDB adapter works end-to-end with mock Pool and SQL transactions', async () => {
  const table = new Map();
  let snapshot = null;

  const runner = {
    async query(sql, params = []) {
      const norm = sql.trim().replace(/\s+/g, ' ');

      if (norm.startsWith('CREATE TABLE') || norm === 'SELECT 1') return { rows: [], rowCount: 0 };
      if (norm === 'BEGIN') { snapshot = new Map(table); return { rows: [], rowCount: 0 }; }
      if (norm === 'COMMIT') { snapshot = null; return { rows: [], rowCount: 0 }; }
      if (norm === 'ROLLBACK') { if (snapshot) { table.clear(); for (const [k, v] of snapshot) table.set(k, v); } snapshot = null; return { rows: [], rowCount: 0 }; }
      if (norm.startsWith('INSERT INTO')) {
        table.set(params[0], { key: params[0], value: params[1], expires_at: params[2] });

        return { rows: [], rowCount: 1 };
      };

      if (norm.startsWith('SELECT value, expires_at')) {
        const row = table.get(params[0]);

        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      };

      if (norm.startsWith('SELECT expires_at')) {
        const row = table.get(params[0]);

        return { rows: row ? [{ expires_at: row.expires_at }] : [], rowCount: row ? 1 : 0 };
      };

      if (norm.startsWith('SELECT key, value')) return { rows: [...table.values()], rowCount: table.size };
      if (norm.startsWith('UPDATE')) {
        const row = table.get(params[0]);
        if (row && row.expires_at !== null) {
          row.expires_at = null;

          return { rows: [], rowCount: 1 };
        };

        return { rows: [], rowCount: 0 };
      };

      if (norm.startsWith('DELETE FROM') && norm.includes('WHERE key = $1')) {
        const deleted = table.delete(params[0]);

        return { rows: [], rowCount: deleted ? 1 : 0 };
      };

      if (norm.startsWith('DELETE FROM') && norm.includes('expires_at <=')) {
        let count = 0;

        for (const [k, v] of table.entries()) {
          if (v.expires_at !== null && v.expires_at <= params[0]) {
            table.delete(k);

            count += 1;
          };
        }

        return { rows: [], rowCount: count };
      };

      if (norm.startsWith('DELETE FROM')) {
        const n = table.size;

        table.clear();
        return { rows: [], rowCount: n };
      };

      throw new Error(`Unexpected mock SQL: ${norm}`);
    },
    release() { },
  };

  const mockPool = {
    query: runner.query,
    async connect() { return runner; },
  };

  const db = createDatabase({ adapter: 'postgresdb', pool: mockPool, tableName: 'kv_test' });
  await db.set('guild.1.prefix', '!');
  await db.set('temp', 'val', { ttl: 2000 });
  await db.set('ttlpg.a', 1, { ttl: 5000 });
  await db.set('ttlpg.b', 2);

  assert.ok((await db.ttl('ttlpg')) > 0);

  assert.equal(await db.get('guild.1.prefix'), '!');
  assert.ok((await db.ttl('temp')) > 0);
  assert.equal(await db.persist('temp'), true);

  await assert.rejects(async () => {
    await db.transaction(async (tx) => {
      await tx.set('guild.1.prefix', '?');

      throw new Error('PG rollback');
    });
  }, /PG rollback/);

  assert.equal(await db.get('guild.1.prefix'), '!');
});

test('MySQLDB adapter works end-to-end with mock Pool, TTL, Date TTL, and SQL transactions', async () => {
  const table = new Map();
  let snapshot = null;
  const expiredEvents = [];

  const conn = {
    async query(sql, params = []) {
      const norm = sql.trim().replace(/\s+/g, ' ');
      if (norm.startsWith('CREATE TABLE') || norm === 'SELECT 1') return [[], []];

      if (norm.startsWith('INSERT INTO')) {
        table.set(params[0], { key: params[0], value: params[1], expires_at: params[2] });

        return [{ affectedRows: 1 }, []];
      };

      if (norm.startsWith('SELECT `value`, `expires_at`')) {
        const row = table.get(params[0]);

        return [row ? [row] : [], []];
      };

      if (norm.startsWith('SELECT `expires_at`')) {
        const row = table.get(params[0]);

        return [row ? [{ expires_at: row.expires_at }] : [], []];
      };

      if (norm.startsWith('SELECT `key`, `value`')) return [[...table.values()], []];

      if (norm.startsWith('SELECT `key` FROM') && norm.includes('expires_at <=')) {
        const rows = [];

        for (const [k, v] of table.entries()) {
          if (v.expires_at !== null && v.expires_at <= params[0]) rows.push({ key: k });
        }

        return [rows, []];
      };

      if (norm.startsWith('UPDATE')) {
        const row = table.get(params[0]);
        if (row && row.expires_at !== null) {
          row.expires_at = null;

          return [{ affectedRows: 1 }, []];
        };

        return [{ affectedRows: 0 }, []];
      };

      if (norm.startsWith('DELETE FROM') && norm.includes('WHERE `key` = ?')) {
        const deleted = table.delete(params[0]);

        return [{ affectedRows: deleted ? 1 : 0 }, []];
      };

      if (norm.startsWith('DELETE FROM') && norm.includes('expires_at <=')) {
        let count = 0;

        for (const [k, v] of table.entries()) {
          if (v.expires_at !== null && v.expires_at <= params[0]) {
            table.delete(k);

            count += 1;
          };
        }

        return [{ affectedRows: count }, []];
      };

      if (norm.startsWith('DELETE FROM')) {
        const n = table.size;

        table.clear();

        return [{ affectedRows: n }, []];
      };

      throw new Error(`Unexpected mock MySQL: ${norm}`);
    },
    async beginTransaction() {
      snapshot = new Map([...table.entries()].map(([k, v]) => [k, { ...v }]));
    },
    async commit() {
      snapshot = null;
    },
    async rollback() {
      if (snapshot) {
        table.clear();

        for (const [k, v] of snapshot.entries()) table.set(k, v);
      };

      snapshot = null;
    },
    release() { },
  };

  const mockPool = {
    query: conn.query,
    async getConnection() { return conn; },
  };

  const db = createDatabase({ adapter: 'mysqldb', pool: mockPool, table: 'kv_mysql', encryptionKey: 'mysql-secret' });

  db.on('expire', (ev) => expiredEvents.push(ev.key));

  await db.set('users.1', { name: 'Ada' }, { ttl: 4000 });
  await db.set('users.2', { name: 'Grace' });
  assert.ok((await db.ttl('users')) > 0);
  assert.equal((await db.get('users.1')).name, 'Ada');
  assert.equal((await db.get('users.2')).name, 'Grace');

  await db.set('past', 'gone', { ttl: new Date(Date.now() - 50) });
  assert.equal(await db.get('past'), undefined);
  assert.ok(expiredEvents.includes('past'));

  await db.set('items', [{ id: 1 }, { id: 2 }]);
  assert.deepEqual(await db.unpush('items', { id: 1 }), [{ id: 2 }]);

  await assert.rejects(async () => {
    await db.transaction(async (tx) => {
      await tx.set('users.1.name', 'Changed');

      throw new Error('MySQL rollback');
    });
  }, /MySQL rollback/);

  assert.equal(await db.get('users.1.name'), 'Ada');
});

test('FirebaseDB adapter works end-to-end with mock RTDB, dotted keys, TTL, and encryption', async () => {
  const store = new Map();
  const expiredEvents = [];

  function setAtPath(fullPath, val) {
    const parts = fullPath.split('/');
    const base = parts[0];
    if (!store.has(base)) store.set(base, {});

    if (parts.length === 1) {
      store.set(base, structuredClone(val));

      return;
    };

    const root = store.get(base);

    root[parts.slice(1).join('/')] = structuredClone(val);
  }

  function getAtPath(fullPath) {
    const parts = fullPath.split('/');
    const base = parts[0];
    if (!store.has(base)) return null;

    const root = store.get(base);
    if (parts.length === 1) return Object.keys(root).length > 0 ? structuredClone(root) : null;

    const key = parts.slice(1).join('/');

    return Object.prototype.hasOwnProperty.call(root, key) ? structuredClone(root[key]) : null;
  }

  function removeAtPath(fullPath) {
    const parts = fullPath.split('/');
    const base = parts[0];
    if (!store.has(base)) return;

    if (parts.length === 1) {
      store.delete(base);

      return;
    };

    delete store.get(base)[parts.slice(1).join('/')];
  }

  const mockDatabase = {
    ref(pathStr) {
      return {
        async once() {
          const val = getAtPath(pathStr);

          return {
            exists: () => val !== null && val !== undefined,
            val: () => val,
          };
        },
        async set(val) {
          setAtPath(pathStr, val);
        },
        async remove() {
          removeAtPath(pathStr);
        },
      };
    },
  };

  const db = createDatabase({
    adapter: 'firebasedb',
    database: mockDatabase,
    path: 'app_data',
    encryptionKey: 'fb-secret',
  });

  db.on('expire', (ev) => expiredEvents.push(ev.key));

  await db.set('users.1.name', 'Ada');
  await db.set('session.token', 'xyz', { ttl: new Date(Date.now() - 25) });

  assert.equal(await db.get('users.1.name'), 'Ada');
  assert.equal(await db.get('session.token'), undefined);
  assert.ok(expiredEvents.includes('session.token'));

  await db.set('keepme', 123, { ttl: 5000 });
  assert.ok((await db.ttl('keepme')) > 0);
  assert.equal(await db.persist('keepme'), true);
  assert.equal(await db.ttl('keepme'), null);

  // Emulator host mode should initialize without requiring applicationDefault()
  const prevEmu = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  process.env.FIREBASE_DATABASE_EMULATOR_HOST = '127.0.0.1:9000';
  let capturedAppConfig = null;
  let adcCalled = false;

  try {
    const emuDb = createDatabase({
      adapter: 'firebasedb',
      admin: {
        apps: [],
        credential: {
          applicationDefault() {
            adcCalled = true;
            return {};
          },
        },
        initializeApp(cfg) {
          capturedAppConfig = cfg;
          return { database: () => mockDatabase };
        },
      },
      path: 'emu_test',
    });

    await emuDb.set('ping', 'pong');

    assert.equal(adcCalled, false);
    assert.equal(capturedAppConfig.databaseURL, 'http://127.0.0.1:9000/?ns=mzrdb-default');
    assert.equal(capturedAppConfig.credential, undefined);
  } finally {
    if (prevEmu === undefined) delete process.env.FIREBASE_DATABASE_EMULATOR_HOST;
    else process.env.FIREBASE_DATABASE_EMULATOR_HOST = prevEmu;
  }
});

test('Scoped path(), *Async, Date TTL, expire event, deep clone, event consistency, migrations, and moveFromMongo', async () => {
  const dir = makeTempDir();

  try {
    const mem = createDatabase({ adapter: 'memorydb' });
    const events = [];

    mem.on('set', (e) => events.push(['set', e.key]));
    mem.on('delete', (e) => events.push(['delete', e.key]));
    mem.on('expire', (e) => events.push(['expire', e.key]));

    // Deep clone isolation
    const original = { nested: { coins: 10 } };

    mem.set('player', original);
    original.nested.coins = 9999;
    assert.equal(mem.get('player.nested.coins'), 10);

    const fetched = mem.get('player');

    fetched.nested.coins = 8888;
    assert.equal(mem.get('player.nested.coins'), 10);

    // MultiFileJsonDB deep clone isolation
    const multi = createDatabase({ adapter: 'multifile-jsondb', folder: dir, file: 'clone' });

    multi.set('users.u1', { xp: 42 });
    const u1 = multi.get('users.u1');

    u1.xp = 0;
    assert.equal(multi.get('users.u1.xp'), 42);
    assert.deepEqual(multi.all('users'), { u1: { xp: 42 } });
    multi.close();

    // Scoped path() + *Async + db.all(key)
    const users = mem.path('users');
    const admins = users.path('admins');

    await admins.setAsync('1.name', 'Ada');
    assert.equal(await mem.getAsync('users.admins.1.name'), 'Ada');
    assert.deepEqual(users.all('keys'), ['admins']);
    assert.deepEqual(mem.all('users'), { admins: { 1: { name: 'Ada' } } });
    assert.deepEqual(await mem.allAsync('users.admins'), { 1: { name: 'Ada' } });
    assert.deepEqual(users.getMany(['admins.1.name']), { 'admins.1.name': 'Ada' });

    // add / subtract / push / unpush events
    mem.set('score', 5);
    mem.add('score', 5);
    mem.subtract('score', 10); // deletes key when <= 0
    mem.push('arr', { id: 1 });
    mem.unpush('arr', { id: 1 });

    assert.ok(events.some(([t, k]) => t === 'set' && k === 'score'));
    assert.ok(events.some(([t, k]) => t === 'delete' && k === 'score'));
    assert.ok(events.some(([t, k]) => t === 'set' && k === 'arr'));

    // Date TTL + expire event
    mem.set('ephemeral', 'bye', { ttl: new Date(Date.now() - 10) });
    assert.equal(mem.get('ephemeral'), undefined);
    assert.ok(events.some(([t, k]) => t === 'expire' && k === 'ephemeral'));

    // Migrations + moveFromMongo
    mem.registerMigration('v1-rename', async (database) => {
      const val = await database.getAsync('users.admins.1.name');

      await database.setAsync('migratedName', val);
    });

    await mem.migrate();
    assert.equal(mem.get('migratedName'), 'Ada');

    await mem.moveFromMongo([
      { key: 'fromMongoA', value: 1 },
      { key: 'fromMongoB', value: { ok: true } },
    ]);

    assert.equal(mem.get('fromMongoA'), 1);
    assert.deepEqual(mem.get('fromMongoB'), { ok: true });

    // ESM new named exports
    const esmUrl = pathToFileURL(path.resolve(__dirname, '../file/index.mjs')).href;
    const mod = await import(esmUrl);

    assert.equal(typeof mod.setWebPanel, 'function');
    assert.equal(typeof mod.path, 'function');
    assert.equal(typeof mod.getAsync, 'function');
    assert.equal(typeof mod.registerMigration, 'function');
    assert.equal(typeof mod.moveFromMongo, 'function');
  } finally {
    cleanupDir(dir);
  }
});