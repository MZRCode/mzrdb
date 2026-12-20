'use strict';

const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const mzrdb = require('../file/index');
const { MzrDB, createDatabase, registerAdapter, BaseAdapter } = mzrdb;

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
    const mem = new MzrDB({ adapter: 'memorydb', showSupportLink: false });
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
  assert.equal(typeof mod.MzrDB, 'function');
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