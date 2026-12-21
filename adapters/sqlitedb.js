'use strict';

const shared = require('../functions/shared');
const BaseAdapter = require('./BaseAdapter');
const path = require('path');
const fs = require('fs');

function loadSqliteDriver() {
  try {
    const builtin = require('node:sqlite');

    if (builtin && typeof builtin.DatabaseSync === 'function') return builtin.DatabaseSync;
  } catch { } // Fallback to better-sqlite3 on older Node.js runtimes

  try {
    return require('better-sqlite3');
  } catch {
    throw new Error("SQLite adapter requires Node.js 22.5+ (built-in 'node:sqlite') or installing 'better-sqlite3' (npm i better-sqlite3).");
  }
}

class SqliteTtlStore {
  constructor(db) {
    this.db = db;
    this.entries = new Map();
    this._load();
  }

  _load() {
    const rows = this.db.prepare('SELECT key, expires_at FROM mzrdb_ttl').all();

    for (const row of rows) {
      this.entries.set(row.key, row.expires_at);
    }
  }

  set(key, ttlMs) {
    if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) throw new TypeError('[mzrdb] TTL must be a positive number of milliseconds.');

    const expiresAt = Date.now() + ttlMs;
    this.entries.set(key, expiresAt);

    this.db
      .prepare('INSERT INTO mzrdb_ttl (key, expires_at) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET expires_at = excluded.expires_at')
      .run(key, expiresAt);
  }

  clear(key) {
    if (!this.entries.has(key)) return false;

    this.entries.delete(key);
    this.db.prepare('DELETE FROM mzrdb_ttl WHERE key = ?').run(key);

    return true;
  }

  clearPrefix(key, separator = '.') {
    const prefix = `${key}${separator}`;
    const deleteStmt = this.db.prepare('DELETE FROM mzrdb_ttl WHERE key = ?');

    for (const entryKey of [...this.entries.keys()]) {
      if (entryKey === key || entryKey.startsWith(prefix)) {
        this.entries.delete(entryKey);

        deleteStmt.run(entryKey);
      };
    }
  }

  getRemaining(key) {
    if (!this.entries.has(key)) return null;

    const remaining = this.entries.get(key) - Date.now();
    if (remaining <= 0) {
      this.clear(key);

      return 0;
    };

    return remaining;
  }

  prune(deleteCallback, targetKey = null, separator = '.') {
    if (this.entries.size === 0) return 0;

    const now = Date.now();
    const expired = [];

    for (const [entryKey, expiresAt] of this.entries.entries()) {
      if (now < expiresAt) continue;
      if (!targetKey || entryKey === targetKey || entryKey.startsWith(`${targetKey}${separator}`) || targetKey.startsWith(`${entryKey}${separator}`)) expired.push(entryKey);
    }

    if (expired.length === 0) return 0;
    const deleteStmt = this.db.prepare('DELETE FROM mzrdb_ttl WHERE key = ?');

    for (const expiredKey of expired) {
      this.entries.delete(expiredKey);
      deleteStmt.run(expiredKey);
      deleteCallback(expiredKey);
    }

    return expired.length;
  }

  clearAll() {
    this.entries.clear();
    this.db.exec('DELETE FROM mzrdb_ttl');
  }
}

class SQLiteDB extends BaseAdapter {
  constructor(options = {}) {
    super(options);
    const DatabaseDriver = loadSqliteDriver();

    this.isMemory = this.dbName === ':memory:';
    this.filePath = this.isMemory ? ':memory:' : shared.resolveSafeFilePath(this.dbFolder, this.dbName, '.sqlite');
    if (!this.isMemory && !fs.existsSync(this.dbFolder)) fs.mkdirSync(this.dbFolder, { recursive: true });

    this.db = new DatabaseDriver(this.filePath);
    if (!this.isMemory) this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS mzrdb_kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS mzrdb_ttl (
        key TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
      );
    `);

    this.ttlStore = options.ttlStore || new SqliteTtlStore(this.db);
    this._txDepth = 0;
  }

  transaction(fn) {
    if (typeof fn !== 'function') throw new TypeError('Transaction callback must be a function.');

    const depth = this._txDepth;
    const savepoint = `mzrdb_sp_${depth}`;

    this._txDepth += 1;
    this.db.exec(depth === 0 ? 'BEGIN' : `SAVEPOINT ${savepoint}`);

    const commit = () => {
      this.db.exec(depth === 0 ? 'COMMIT' : `RELEASE SAVEPOINT ${savepoint}`);
      this._txDepth = depth;
    };

    const rollback = () => {
      try {
        this.db.exec(depth === 0 ? 'ROLLBACK' : `ROLLBACK TO SAVEPOINT ${savepoint}`);
      } finally {
        this._txDepth = depth;
      }
    };

    try {
      const result = fn(this);

      if (result && typeof result.then === 'function') {
        return result.then(
          (resolved) => {
            commit();

            return resolved;
          },
          (err) => {
            rollback();

            throw err;
          }
        );
      };

      commit();

      return result;
    } catch (err) {
      rollback();

      throw err;
    }
  }

  _serialize(value) {
    const json = JSON.stringify(value);

    return this.encryptionKey ? shared.encryptText(json, this.encryptionKey) : json;
  }

  _deserialize(raw) {
    const plain = shared.decryptText(raw, this.encryptionKey);

    return JSON.parse(plain);
  }

  _readRoot(rootKey) {
    const row = this.db.prepare('SELECT value FROM mzrdb_kv WHERE key = ?').get(rootKey);
    if (!row) return undefined;

    return this._deserialize(row.value);
  }

  _writeRoot(rootKey, value) {
    const payload = this.noBlankData && shared.isPlainObject(value)
      ? shared.removeEmptyData(value)
      : value;

    const serialized = this._serialize(payload);

    this.db
      .prepare('INSERT INTO mzrdb_kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(rootKey, serialized);
  }

  _deleteRaw(key) {
    const parts = shared.splitSafeKey(key, this.seperator);
    if (parts.length === 1) {
      const info = this.db.prepare('DELETE FROM mzrdb_kv WHERE key = ?').run(parts[0]);

      return info.changes > 0;
    };

    const rootKey = parts[0];
    const current = this._readRoot(rootKey);
    if (!current || typeof current !== 'object') return false;

    const removed = shared.removeNested(current, parts.slice(1), this.seperator);
    if (!removed) return false;

    if (this.noBlankData) shared.removeEmptyData(current);
    if (shared.isPlainObject(current) && Object.keys(current).length === 0) this.db.prepare('DELETE FROM mzrdb_kv WHERE key = ?').run(rootKey);
    else this._writeRoot(rootKey, current);

    return true;
  }

  set(key, data, options) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    if (parts.length === 1) {
      this._writeRoot(parts[0], data);
    } else {
      const rootKey = parts[0];
      const existing = this._readRoot(rootKey);
      const rootObj = existing && typeof existing === 'object' ? existing : {};

      shared.setNested(parts.slice(1).join(this.seperator), data, rootObj, this.seperator);
      this._writeRoot(rootKey, rootObj);
    };

    this._applyTtlOption(key, options);
    return this.get(key);
  }

  setMany(entries, options) {
    const normalized = Array.isArray(entries) ? entries : Object.entries(entries || {});
    const results = {};
    const rootCache = new Map();
    const dirtyRoots = new Set();

    for (const [key, data] of normalized) {
      if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
      if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

      const parts = shared.splitSafeKey(key, this.seperator);
      const rootKey = parts[0];

      if (parts.length === 1) {
        rootCache.set(rootKey, data);
      } else {
        if (!rootCache.has(rootKey)) {
          const existing = this._readRoot(rootKey);

          rootCache.set(rootKey, existing && typeof existing === 'object' ? existing : {});
        };

        const rootObj = rootCache.get(rootKey);
        const safeObj = rootObj && typeof rootObj === 'object' ? rootObj : {};

        shared.setNested(parts.slice(1).join(this.seperator), data, safeObj, this.seperator);
        rootCache.set(rootKey, safeObj);
      };

      dirtyRoots.add(rootKey);
      results[key] = data;
    }

    this.db.exec('BEGIN');

    try {
      for (const rootKey of dirtyRoots) {
        this._writeRoot(rootKey, rootCache.get(rootKey));
      }

      for (const [key] of normalized) {
        this._applyTtlOption(key, options);
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');

      throw err;
    }

    return results;
  }

  get(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    this._pruneTtl(key);

    const parts = shared.splitSafeKey(key, this.seperator);
    const rootValue = this._readRoot(parts[0]);

    if (parts.length === 1) return rootValue;
    return shared.getNested(rootValue, this.seperator, ...parts.slice(1));
  }

  delete(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (this.ttlStore) this.ttlStore.clearPrefix(key, this.seperator);

    return this._deleteRaw(key);
  }

  getAllData() {
    this._pruneTtl(null);

    const rows = this.db.prepare('SELECT key, value FROM mzrdb_kv').all();
    const out = {};

    for (const row of rows) {
      out[row.key] = this._deserialize(row.value);
    }

    return out;
  }

  deleteAll() {
    this.ttlStore.clearAll();
    this.db.exec('DELETE FROM mzrdb_kv');

    return true;
  }

  backup(file) {
    if (!file) throw new Error('Please provide a name for the backup file.');
    if (file.endsWith('.json') || file.endsWith('.sqlite')) throw new TypeError('File extensions should be omitted from the filename.');

    const data = this.getAllData();
    const serialized = this.readable ? JSON.stringify(data, null, 2) : JSON.stringify(data);
    const output = this.encryptionKey ? shared.encryptText(serialized, this.encryptionKey) : serialized;

    fs.writeFileSync(`${file}.json`, output, 'utf8');
    return true;
  }

  loadBackup(filePath) {
    if (!filePath || !filePath.includes('.json')) throw new TypeError('File in the path you show is not a json file.');
    if (!fs.existsSync(filePath)) throw new Error('Please enter a correct file path.');

    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(shared.decryptText(raw, this.encryptionKey));

    this.deleteAll();
    this.setMany(parsed);

    return true;
  }

  close() {
    if (this.db && typeof this.db.close === 'function') {
      try {
        this.db.close();
      } catch { } // Ignore if already closed
    };

    return true;
  }

  destroy() {
    this.deleteAll();
    this.close();

    if (!this.isMemory) {
      for (const suffix of ['', '-wal', '-shm']) {
        const p = `${this.filePath}${suffix}`;

        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
    };

    return true;
  }

  getByteSize() {
    if (this.isMemory) return Buffer.byteLength(JSON.stringify(this.getAllData()), 'utf8');

    let total = 0;

    for (const suffix of ['', '-wal', '-shm']) {
      const p = `${this.filePath}${suffix}`;

      if (fs.existsSync(p)) total += fs.statSync(p).size;
    }

    return total;
  }

  length(key = 'all') {
    const mode = typeof key === 'string' ? key.toLowerCase() : 'all';
    if (mode.includes('object')) {
      const row = this.db.prepare('SELECT COUNT(*) AS count FROM mzrdb_kv').get();

      return row ? Number(row.count) : 0;
    };

    return JSON.stringify(this.getAllData()).length;
  }
}

module.exports = SQLiteDB;