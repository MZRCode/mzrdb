'use strict';

const shared = require('../functions/shared');

function deepEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;

  return keysA.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
}

/**
 * Shared base class for synchronous/local mzrdb adapters and custom user adapters.
 * Subclasses implement low-level storage primitives (`_readAll`, `_writeKey`, `_readKey`, `_deleteKey`, `_clearAll`)
 * or override `get`/`set`/`delete`/`getAllData`/`deleteAll`.
 */
class BaseAdapter {
  constructor(options = {}) {
    this.dbName = options.dbName || 'mzrdb';
    this.dbFolder = options.dbFolder || 'mzrdb';
    this.noBlankData = Boolean(options.noBlankData);
    this.readable = Boolean(options.readable);
    this.seperator = options.seperator || options.separator || '.';
    this.message = options.message || { errors: {} };
    this.encryptionKey = options.encryptionKey || null;
    this.ttlStore = options.ttlStore || null;
  }

  _err(key, fallback) {
    return (this.message && this.message.errors && this.message.errors[key]) || fallback;
  }

  _pruneTtl(targetKey = null) {
    if (!this.ttlStore || this.ttlStore.entries.size === 0) return 0;

    return this.ttlStore.prune((expiredKey) => this._deleteRaw(expiredKey), targetKey, this.seperator);
  }

  _applyTtlOption(key, options) {
    if (!this.ttlStore) return;

    if (options && typeof options === 'object' && options.ttl !== undefined && options.ttl !== null) this.ttlStore.set(key, options.ttl);
    else if (!options || !options.keepTtl) this.ttlStore.clear(key);
  }

  _deleteRaw(key) {
    return this.delete(key);
  }

  fetch(key) {
    return this.get(key);
  }

  has(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const value = this.get(key);
    return value !== undefined && value !== null;
  }

  check(key) {
    return this.has(key);
  }

  type(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    try {
      const value = this.get(key);
      if (value === null || value === undefined) return 'null';
      if (Array.isArray(value)) return 'array';

      return typeof value;
    } catch {
      return null;
    }
  }

  del(key) {
    return this.delete(key);
  }

  ensure(key, defaultValue) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (defaultValue === undefined) throw new TypeError(this._err('blankData', 'Default value is required.'));

    const existing = this.get(key);
    if (existing !== undefined) return existing;

    return this.set(key, defaultValue);
  }

  update(key, updater, options) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (typeof updater !== 'function') throw new TypeError('Updater must be a function.');

    const current = this.get(key);
    const nextValue = updater(current);

    if (nextValue === undefined) {
      this.delete(key);

      return undefined;
    };

    return this.set(key, nextValue, options);
  }

  setMany(entries, options) {
    const normalized = Array.isArray(entries) ? entries : Object.entries(entries || {});
    const results = {};

    for (const [key, value] of normalized) {
      results[key] = this.set(key, value, options);
    }

    return results;
  }

  getMany(keys) {
    if (!Array.isArray(keys)) throw new TypeError('Keys must be an array.');

    const result = {};

    for (const key of keys) {
      result[key] = this.get(key);
    }

    return result;
  }

  deleteMany(keys) {
    if (!Array.isArray(keys)) throw new TypeError('Keys must be an array.');

    let count = 0;

    for (const key of keys) {
      if (this.delete(key)) count += 1;
    }

    return count;
  }

  add(key, value) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (value === undefined || value === null) throw new TypeError(this._err('blankData', 'Value is required.'));
    if (typeof value === 'boolean' || Number.isNaN(Number(value))) throw new TypeError(this._err('blankNumber', 'Value must be a number.'));

    const num = Number(value);
    const current = this.get(key);
    const base = typeof current === 'number' && !Number.isNaN(current)
      ? current
      : (current !== undefined && current !== null && !Number.isNaN(Number(current)) && typeof current !== 'boolean' ? Number(current) : 0);

    return this.set(key, base + num);
  }

  subtract(key, value) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (value === undefined || value === null) throw new TypeError(this._err('blankData', 'Value is required.'));
    if (typeof value === 'boolean' || Number.isNaN(Number(value))) throw new TypeError(this._err('blankNumber', 'Value must be a number.'));

    const num = Number(value);
    const current = this.get(key);

    if (current === undefined || current === null || Number.isNaN(Number(current))) {
      this.delete(key);

      return 0;
    };

    const next = Number(current) - num;
    if (next <= 0) {
      this.delete(key);

      return 0;
    };

    return this.set(key, next);
  }

  sub(key, value) {
    return this.subtract(key, value);
  }

  push(key, data) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Value is required.'));

    const current = this.get(key);
    const arr = Array.isArray(current) ? [...current] : [];

    arr.push(data);
    return this.set(key, arr);
  }

  unpush(key, data) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Value is required.'));

    const current = this.get(key);
    const arr = Array.isArray(current) ? current : [];
    const filtered = arr.filter((item) => !deepEqual(item, data));

    return this.set(key, filtered);
  }

  delByPriority(key, value) {
    if (!key) throw new TypeError(this._err('blankData', 'Key is required.'));
    if (value === undefined || value === null || Number.isNaN(Number(value))) throw new TypeError(this._err('blankNumber', 'Priority index must be a number.'));

    const content = this.get(key);
    if (!Array.isArray(content) || content.length < 1) return false;

    const targetIndex = Number(value) - 1;
    const next = content.filter((_, idx) => idx !== targetIndex);

    return this.set(key, next);
  }

  setByPriority(key, data, value) {
    if (!key) throw new TypeError(this._err('blankData', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Value is required.'));
    if (value === undefined || value === null || Number.isNaN(Number(value))) throw new TypeError(this._err('blankNumber', 'Priority index must be a number.'));

    const content = this.get(key);
    if (!Array.isArray(content) || content.length < 1) return false;

    const targetIndex = Number(value) - 1;
    const next = content.map((item, idx) => (idx === targetIndex ? data : item));

    return this.set(key, next);
  }

  all(mode = 'all') {
    const normalized = typeof mode === 'string' ? mode.toLowerCase() : 'all';
    const allData = this.getAllData();

    if (normalized === 'object') return Object.entries(allData);
    if (normalized === 'keys') return Object.keys(allData);
    if (normalized === 'values') return Object.values(allData);

    return allData;
  }

  getAll() {
    return this.getAllData();
  }

  fetchAll() {
    return this.getAllData();
  }

  clear() {
    return this.deleteAll();
  }

  _filterTopLevelKeys(predicate) {
    const allData = this.getAllData();
    const results = [];

    for (const k of Object.keys(allData)) {
      if (predicate(k)) results.push({ key: k, data: allData[k] });
    }

    return results;
  }

  startsWith(prefix) {
    if (!prefix) throw new Error('Key not specified.');
    if (typeof prefix !== 'string') throw new TypeError('Key must be a string.');

    return this._filterTopLevelKeys((k) => k.startsWith(prefix));
  }

  endsWith(suffix) {
    if (!suffix) throw new Error('Key not specified.');
    if (typeof suffix !== 'string') throw new TypeError('Key must be a string.');

    return this._filterTopLevelKeys((k) => k.endsWith(suffix));
  }

  includes(substr) {
    if (!substr) throw new Error('Key not specified.');
    if (typeof substr !== 'string') throw new TypeError('Key must be a string.');

    return this._filterTopLevelKeys((k) => k.includes(substr));
  }

  ttl(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (!this.ttlStore) return null;

    const remaining = this.ttlStore.getRemaining(key);
    if (remaining === 0) this._deleteRaw(key);

    return remaining;
  }

  persist(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (!this.ttlStore) return false;

    return this.ttlStore.clear(key);
  }

  pruneExpired() {
    return this._pruneTtl(null);
  }

  ping() {
    const pingKey = '__mzrdb_ping_test__';
    const getStart = Date.now();

    this.get(pingKey);
    const readPing = Date.now() - getStart;

    const setStart = Date.now();

    this.set(pingKey, 'mzrdb');
    const writePing = Date.now() - setStart;

    this.delete(pingKey);
    const average = (readPing + writePing) / 2;

    return { read: `${readPing}ms`, write: `${writePing}ms`, average: `${average}ms` };
  }

  find(key, query, options) {
    return shared.findDocs(this.get(key), key, query, this.message.errors || {}, options);
  }

  findOne(key, query) {
    return shared.findOneDoc(this.get(key), key, query, this.message.errors || {});
  }

  findAndUpdate(key, query, update) {
    const { updatedDocs, nextList } = shared.computeFindAndUpdate(
      this.get(key),
      key,
      query,
      update,
      this.message.errors || {}
    );

    if (updatedDocs.length > 0) this.set(key, nextList);
    return updatedDocs;
  }

  findAndDelete(key, query) {
    const { deletedDocs, nextList } = shared.computeFindAndDelete(
      this.get(key),
      key,
      query,
      this.message.errors || {}
    );

    this.set(key, nextList);

    return deletedDocs;
  }

  findOneAndUpdate(key, query, update) {
    const { result, nextList } = shared.computeFindOneAndUpdate(
      this.get(key),
      key,
      query,
      update,
      this.message.errors || {}
    );

    this.set(key, nextList);

    return result;
  }

  findOneAndDelete(key, query) {
    const { deletedDoc, nextList } = shared.computeFindOneAndDelete(
      this.get(key),
      key,
      query,
      this.message.errors || {}
    );

    this.set(key, nextList);

    return deletedDoc;
  }

  flush() {
    return true;
  }

  transaction(fn) {
    if (typeof fn !== 'function') throw new TypeError('Transaction callback must be a function.');

    const snapshot = JSON.parse(JSON.stringify(this.getAllData()));
    const ttlSnapshot = this.ttlStore ? new Map(this.ttlStore.entries) : null;

    const rollback = () => {
      this.deleteAll();

      if (Object.keys(snapshot).length > 0) this.setMany(snapshot);
      if (this.ttlStore && ttlSnapshot) {
        this.ttlStore.entries = ttlSnapshot;
        this.ttlStore.save();
      };
    };

    try {
      const result = fn(this);

      if (result && typeof result.then === 'function') {
        return result.catch((err) => {
          rollback();

          throw err;
        });
      };

      return result;
    } catch (err) {
      rollback();

      throw err;
    }
  }

  export(fileName) {
    if (!fileName || typeof fileName !== 'string') throw new TypeError(this._err('blankType', 'File name must be a string.'));

    const fs = require('fs');
    const target = fileName.endsWith('.json') ? fileName : `${fileName}.json`;
    const data = this.getAllData();
    const content = this.readable ? JSON.stringify(data, null, 2) : JSON.stringify(data);

    fs.writeFileSync(target, content, 'utf8');
    return true;
  }

  exports(fileName) {
    return this.export(fileName);
  }

  async uptime() {
    throw new Error('Uptime feature is only applicable for MongoDB adapter.');
  }

  async connection() {
    throw new Error('Connection feature is only applicable for MongoDB adapter.');
  }

  async connecetion() {
    return this.connection();
  }

  async disconnect() {
    throw new Error('Disconnect feature is only applicable for MongoDB adapter.');
  }
}

module.exports = BaseAdapter;