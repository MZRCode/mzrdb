'use strict';

const shared = require('../functions/shared');
const fs = require('fs');

/**
 * Shared base class for asynchronous remote adapters (Redis, PostgreSQL, etc.).
 */
class AsyncBaseAdapter {
  constructor(options = {}) {
    this.seperator = options.seperator || options.separator || '.';
    this.message = options.message || { errors: {} };
    this.encryptionKey = options.encryptionKey || null;
    this.readable = Boolean(options.readable);
    this.noBlankData = Boolean(options.noBlankData);
    this._onExpire = typeof options.onExpire === 'function' ? options.onExpire : null;
  }

  _emitExpire(key) {
    if (this._onExpire) this._onExpire(key);
  }

  _err(key, fallback) {
    return (this.message && this.message.errors && this.message.errors[key]) || fallback;
  }

  _serialize(value) {
    const json = JSON.stringify(value);

    return this.encryptionKey ? shared.encryptText(json, this.encryptionKey) : json;
  }

  _deserialize(raw) {
    if (raw === null || raw === undefined) return undefined;

    const plain = typeof raw === 'string' ? shared.decryptText(raw, this.encryptionKey) : raw;
    return typeof plain === 'string' ? JSON.parse(plain) : plain;
  }

  async fetch(key) {
    return this.get(key);
  }

  async has(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const value = await this.get(key);
    return value !== undefined && value !== null;
  }

  async check(key) {
    return this.has(key);
  }

  async type(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const value = await this.get(key);
    if (value === null || value === undefined) return 'null';
    if (Array.isArray(value)) return 'array';

    return typeof value;
  }

  async del(key) {
    return this.delete(key);
  }

  async ensure(key, defaultValue) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (defaultValue === undefined) throw new TypeError(this._err('blankData', 'Default value is required.'));

    const existing = await this.get(key);
    if (existing !== undefined) return existing;

    return this.set(key, defaultValue);
  }

  async update(key, updater, options) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (typeof updater !== 'function') throw new TypeError('Updater must be a function.');

    const current = await this.get(key);
    const nextValue = await updater(current);

    if (nextValue === undefined) {
      await this.delete(key);

      return undefined;
    };

    return this.set(key, nextValue, options);
  }

  async setMany(entries, options) {
    const normalized = Array.isArray(entries) ? entries : Object.entries(entries || {});
    const results = {};

    for (const [key, value] of normalized) {
      results[key] = await this.set(key, value, options);
    }

    return results;
  }

  async getMany(keys) {
    if (!Array.isArray(keys)) throw new TypeError('Keys must be an array.');

    const results = {};

    for (const key of keys) {
      results[key] = await this.get(key);
    }

    return results;
  }

  async deleteMany(keys) {
    if (!Array.isArray(keys)) throw new TypeError('Keys must be an array.');

    let count = 0;

    for (const key of keys) {
      if (await this.delete(key)) count += 1;
    }

    return count;
  }

  async add(key, value) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (value === undefined || value === null) throw new TypeError(this._err('blankData', 'Value is required.'));
    if (typeof value === 'boolean' || Number.isNaN(Number(value))) throw new TypeError(this._err('blankNumber', 'Value must be a number.'));

    const num = Number(value);
    const current = await this.get(key);
    const base = typeof current === 'number' && !Number.isNaN(current) ? current : 0;

    return this.set(key, base + num);
  }

  async subtract(key, value) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (value === undefined || value === null) throw new TypeError(this._err('blankData', 'Value is required.'));
    if (typeof value === 'boolean' || Number.isNaN(Number(value))) throw new TypeError(this._err('blankNumber', 'Value must be a number.'));

    const num = Number(value);
    const current = await this.get(key);

    if (current === undefined || current === null || Number.isNaN(Number(current))) {
      await this.delete(key);

      return 0;
    };

    const next = Number(current) - num;
    if (next <= 0) {
      await this.delete(key);

      return 0;
    };

    return this.set(key, next);
  }

  async sub(key, value) {
    return this.subtract(key, value);
  }

  async push(key, data) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Value is required.'));

    const current = await this.get(key);
    const arr = Array.isArray(current) ? [...current] : [];

    arr.push(data);
    return this.set(key, arr);
  }

  async unpush(key, data) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Value is required.'));

    const current = await this.get(key);
    const arr = Array.isArray(current) ? current.filter((x) => !shared.deepEqual(x, data)) : [];

    return this.set(key, arr);
  }

  async delByPriority(key, value) {
    if (!key) throw new TypeError(this._err('blankData', 'Key is required.'));
    if (value === undefined || Number.isNaN(Number(value))) throw new TypeError(this._err('blankNumber', 'Index must be a number.'));

    const content = await this.get(key);
    if (!Array.isArray(content) || content.length < 1) return false;

    const targetIndex = Number(value) - 1;
    return this.set(key, content.filter((_, idx) => idx !== targetIndex));
  }

  async setByPriority(key, data, value) {
    if (!key) throw new TypeError(this._err('blankData', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Value is required.'));
    if (value === undefined || Number.isNaN(Number(value))) throw new TypeError(this._err('blankNumber', 'Index must be a number.'));

    const content = await this.get(key);
    if (!Array.isArray(content) || content.length < 1) return false;

    const targetIndex = Number(value) - 1;
    return this.set(key, content.map((item, idx) => (idx === targetIndex ? data : item)));
  }

  async all(mode = 'all') {
    const normalized = typeof mode === 'string' ? mode.toLowerCase() : 'all';
    const allData = await this.getAllData();

    if (normalized === 'object') return Object.entries(allData);
    if (normalized === 'keys') return Object.keys(allData);
    if (normalized === 'values') return Object.values(allData);

    return allData;
  }

  async getAll() {
    return this.getAllData();
  }

  async fetchAll() {
    return this.getAllData();
  }

  async clear() {
    return this.deleteAll();
  }

  async startsWith(prefix) {
    if (!prefix || typeof prefix !== 'string') throw new TypeError('Key must be a string.');

    const data = await this.getAllData();
    return Object.keys(data).filter((k) => k.startsWith(prefix)).map((k) => ({ key: k, data: data[k] }));
  }

  async endsWith(suffix) {
    if (!suffix || typeof suffix !== 'string') throw new TypeError('Key must be a string.');

    const data = await this.getAllData();
    return Object.keys(data).filter((k) => k.endsWith(suffix)).map((k) => ({ key: k, data: data[k] }));
  }

  async includes(substr) {
    if (!substr || typeof substr !== 'string') throw new TypeError('Key must be a string.');

    const data = await this.getAllData();
    return Object.keys(data).filter((k) => k.includes(substr)).map((k) => ({ key: k, data: data[k] }));
  }

  async find(key, query, options) {
    return shared.findDocs(await this.get(key), key, query, this.message.errors || {}, options);
  }

  async findOne(key, query) {
    return shared.findOneDoc(await this.get(key), key, query, this.message.errors || {});
  }

  async findAndUpdate(key, query, update) {
    const { updatedDocs, nextList } = shared.computeFindAndUpdate(
      await this.get(key),
      key,
      query,
      update,
      this.message.errors || {}
    );

    if (updatedDocs.length > 0) await this.set(key, nextList);
    return updatedDocs;
  }

  async findAndDelete(key, query) {
    const { deletedDocs, nextList } = shared.computeFindAndDelete(
      await this.get(key),
      key,
      query,
      this.message.errors || {}
    );

    await this.set(key, nextList);
    return deletedDocs;
  }

  async findOneAndUpdate(key, query, update) {
    const { result, nextList } = shared.computeFindOneAndUpdate(
      await this.get(key),
      key,
      query,
      update,
      this.message.errors || {}
    );

    await this.set(key, nextList);
    return result;
  }

  async findOneAndDelete(key, query) {
    const { deletedDoc, nextList } = shared.computeFindOneAndDelete(
      await this.get(key),
      key,
      query,
      this.message.errors || {}
    );

    await this.set(key, nextList);
    return deletedDoc;
  }

  async ping() {
    const pingKey = '__mzrdb_ping_test__';
    const getStart = Date.now();

    await this.get(pingKey);
    const readPing = Date.now() - getStart;

    const setStart = Date.now();

    await this.set(pingKey, 'mzrdb');
    const writePing = Date.now() - setStart;

    await this.delete(pingKey);
    const average = (readPing + writePing) / 2;

    return { read: `${readPing}ms`, write: `${writePing}ms`, average: `${average}ms` };
  }

  async length(key = 'all') {
    const mode = typeof key === 'string' ? key.toLowerCase() : 'all';
    const data = await this.getAllData();

    if (mode.includes('object')) return Object.keys(data).length;
    return JSON.stringify(data).length;
  }

  async backup(file) {
    if (!file || typeof file !== 'string') throw new TypeError('Please provide a backup filename.');
    if (file.endsWith('.json')) throw new TypeError('File extensions should be omitted from the filename.');

    const data = await this.getAllData();
    const out = this.readable ? JSON.stringify(data, null, 2) : JSON.stringify(data);

    fs.writeFileSync(`${file}.json`, out, 'utf8');
    return true;
  }

  async export(fileName) {
    if (!fileName || typeof fileName !== 'string') throw new TypeError('File name must be a string.');

    const target = fileName.endsWith('.json') ? fileName : `${fileName}.json`;
    const data = await this.getAllData();
    const out = this.readable ? JSON.stringify(data, null, 2) : JSON.stringify(data);

    fs.writeFileSync(target, out, 'utf8');
    return true;
  }

  async exports(fileName) {
    return this.export(fileName);
  }

  async loadBackup(filePath) {
    if (!filePath || !filePath.includes('.json')) throw new TypeError('File in the path you show is not a json file.');
    if (!fs.existsSync(filePath)) throw new Error('Please enter a correct file path.');

    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));

    await this.deleteAll();
    await this.setMany(parsed);

    return true;
  }

  async destroy() {
    return this.deleteAll();
  }
}

module.exports = AsyncBaseAdapter;