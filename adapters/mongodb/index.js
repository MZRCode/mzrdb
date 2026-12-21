'use strict';

const functions = require('../../functions/mongodb');
const shared = require('../../functions/shared');
const Schema = require('./Schema');
const Base = require('./Base');
const fs = require('fs');

class MongoDB extends Base {
  constructor(options = {}) {
    super(options.url, options.connectionOptions || {});

    this.schema = options.schema ? Schema(options.schema) : Schema('mzrdb');
    this.seperator = options.seperator || options.separator || '.';
    this.message = options.message || { errors: {} };
  }

  _err(key, fallback) {
    return (this.message && this.message.errors && this.message.errors[key]) || fallback;
  }

  async set(key, data) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    if (parts.length > 1) {
      const rootKey = parts[0];
      const subPath = parts.slice(1).join(this.seperator);
      const existing = await this.schema.findOne({ key: rootKey });
      const prev = existing && typeof existing.value === 'object' && existing.value !== null
        ? { ...existing.value }
        : {};

      functions.set(subPath, data, prev, this.seperator);

      await this.schema.findOneAndUpdate({ key: rootKey }, { value: prev }, { upsert: true });
      return data;
    };

    await this.schema.findOneAndUpdate({ key }, { value: data }, { upsert: true });
    return data;
  }

  async get(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    if (parts.length > 1) {
      const rootKey = parts[0];
      const content = await this.schema.findOne({ key: rootKey });

      if (!content) return undefined;
      return shared.getNested(content.value, this.seperator, ...parts.slice(1));
    };

    const content = await this.schema.findOne({ key });
    return content ? content.value : undefined;
  }

  async fetch(key) {
    return this.get(key);
  }

  async type(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (typeof key !== 'string') throw new Error(this._err('blankType', 'Key must be a string.'));

    const data = await this.get(key);
    if (data === null || data === undefined) return 'null';
    if (Array.isArray(data)) return 'array';

    return typeof data;
  }

  async has(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const value = await this.get(key);
    return value !== undefined && value !== null;
  }

  async check(key) {
    return this.has(key);
  }

  async ensure(key, defaultValue) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (defaultValue === undefined) throw new TypeError(this._err('blankData', 'Default value is required.'));

    const existing = await this.get(key);
    if (existing !== undefined) return existing;

    return this.set(key, defaultValue);
  }

  async update(key, updater) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (typeof updater !== 'function') throw new TypeError('Updater must be a function.');

    const current = await this.get(key);
    const nextValue = updater(current);

    if (nextValue === undefined) {
      await this.delete(key);

      return undefined;
    };

    return this.set(key, nextValue);
  }

  async setMany(entries) {
    const normalized = Array.isArray(entries) ? entries : Object.entries(entries || {});
    const results = {};

    for (const [key, value] of normalized) {
      results[key] = await this.set(key, value);
    }

    return results;
  }

  async getMany(keys) {
    const result = {};

    for (const key of keys) {
      result[key] = await this.get(key);
    }

    return result;
  }

  async deleteMany(keys) {
    let count = 0;

    for (const key of keys) {
      if (await this.delete(key)) count += 1;
    }

    return count;
  }

  async delete(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    if (parts.length > 1) {
      const rootKey = parts[0];

      const content = await this.get(rootKey);
      if (!content || typeof content !== 'object') return false;

      const newContent = { ...content };

      const removed = functions.remove(newContent, parts.slice(1).join(this.seperator), this.seperator);
      if (!removed) return false;

      if (Object.keys(newContent).length === 0) await this.schema.findOneAndDelete({ key: rootKey });
      else await this.set(rootKey, newContent);

      return true;
    };

    const res = await this.schema.findOneAndDelete({ key });
    return Boolean(res);
  }

  async del(key) {
    return this.delete(key);
  }

  async add(key, value) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (value === undefined || value === null || Number.isNaN(Number(value))) throw new TypeError(this._err('blankNumber', 'Value must be a number.'));

    const num = Number(value);
    const current = await this.get(key);
    const base = typeof current === 'number' && !Number.isNaN(current) ? current : 0;

    return this.set(key, base + num);
  }

  async subtract(key, value) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (value === undefined || value === null) throw new TypeError(this._err('blankData', 'Value is required.'));
    if (Number.isNaN(Number(value))) throw new TypeError(this._err('blankNumber', 'Value must be a number.'));

    const current = await this.get(key);
    if (current === undefined || current === null || Number.isNaN(Number(current))) {
      await this.delete(key);

      return 0;
    };

    const next = Number(current) - Number(value);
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
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

    const current = await this.get(key);
    const arr = Array.isArray(current) ? [...current] : [];

    arr.push(data);
    return this.set(key, arr);
  }

  async unpush(key, data) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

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
    const next = content.filter((_, idx) => idx !== targetIndex);

    return this.set(key, next);
  }

  async setByPriority(key, data, value) {
    if (!key) throw new TypeError(this._err('blankData', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));
    if (value === undefined || Number.isNaN(Number(value))) throw new TypeError(this._err('blankNumber', 'Index must be a number.'));

    const content = await this.get(key);
    if (!Array.isArray(content) || content.length < 1) return false;

    const targetIndex = Number(value) - 1;
    const next = content.map((item, idx) => (idx === targetIndex ? data : item));

    return this.set(key, next);
  }

  async all(mode = 'all') {
    const docs = await this.schema.find({});
    if (!mode || mode === 'all') return docs;

    const map = {};

    for (const doc of docs) {
      map[doc.key] = doc.value;
    }

    const normalized = String(mode).toLowerCase();
    if (normalized === 'object') return Object.entries(map);
    if (normalized === 'keys') return Object.keys(map);
    if (normalized === 'values') return Object.values(map);

    return docs;
  }

  async getAll() {
    return this.all();
  }

  async fetchAll() {
    return this.all();
  }

  async deleteAll() {
    await this.schema.deleteMany({});

    return true;
  }

  async clear() {
    return this.deleteAll();
  }

  async startsWith(prefix) {
    if (!prefix || typeof prefix !== 'string') throw new TypeError('Key must be a non-empty string.');

    const docs = await this.schema.find({});

    return docs
      .filter((d) => d.key.startsWith(prefix))
      .map((d) => ({ key: d.key, data: d.value }));
  }

  async endsWith(suffix) {
    if (!suffix || typeof suffix !== 'string') throw new TypeError('Key must be a non-empty string.');

    const docs = await this.schema.find({});

    return docs
      .filter((d) => d.key.endsWith(suffix))
      .map((d) => ({ key: d.key, data: d.value }));
  }

  async includes(substr) {
    if (!substr || typeof substr !== 'string') throw new TypeError('Key must be a non-empty string.');

    const docs = await this.schema.find({});

    return docs
      .filter((d) => d.key.includes(substr))
      .map((d) => ({ key: d.key, data: d.value }));
  }

  async backup(fileName = 'mongodb-backup') {
    if (fileName.includes('.')) throw new TypeError('Please do not include dots or extensions such as .json.');

    const docs = await this.schema.find({});
    const convertedData = convertData(docs, this.seperator);

    fs.writeFileSync(`${fileName}.json`, convertedData, 'utf8');
    return fileName;
  }

  async loadBackup() {
    throw new Error('LoadBackup feature is not applicable for Mongo database.');
  }

  async setReadable() {
    throw new Error('SetReadable feature is not applicable for Mongo database.');
  }

  async setNoBlankData() {
    throw new Error('setNoBlankData feature is not applicable for Mongo database.');
  }

  async destroy() {
    await this.clear();

    return true;
  }

  async ping() {
    const getStart = Date.now();

    await this.get('mzrdb_ping');
    const readPing = Date.now() - getStart;

    const setStart = Date.now();

    await this.set('mzrdb_ping', 'ping');
    const writePing = Date.now() - setStart;

    await this.delete('mzrdb_ping');
    const average = (readPing + writePing) / 2;

    return { read: `${readPing}ms`, write: `${writePing}ms`, average: `${average}ms` };
  }

  async export(fileName = 'mongodb') {
    if (fileName.includes('.')) throw new TypeError('Please do not include dots or extensions such as .json.');

    const docs = await this.schema.find({});
    const convertedData = convertData(docs, this.seperator);

    fs.writeFileSync(`${fileName}.json`, convertedData, 'utf8');
    return true;
  }

  async exports(fileName = 'mongodb') {
    return this.export(fileName);
  }

  async uptime() {
    if (!this.readyMongo) return 0;

    return Date.now() - this.readyMongo.getTime();
  }

  async connection() {
    return this._state;
  }

  async connecetion() {
    return this.connection();
  }

  async disconnect() {
    return this._destroyDatabase();
  }

  async length() {
    const all = (await this.all()) || [];

    return all.length || 0;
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
}

function convertData(data, separator = '.') {
  const outputData = {};

  data.forEach((item) => {
    shared.setNested(item.key, item.value, outputData, separator);
  });

  return JSON.stringify(outputData);
}

module.exports = MongoDB;