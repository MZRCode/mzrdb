'use strict';

const functions = require('../functions/jsondb.js');
const shared = require('../functions/shared.js');
const TtlStore = require('../functions/ttl.js');
const BaseAdapter = require('./BaseAdapter');
const path = require('path');
const fs = require('fs');

class JsonDB extends BaseAdapter {
  constructor(options = {}) {
    super(options);

    this.filePath = functions.fetchFiles(this.dbFolder, this.dbName);
    this.ttlStore = options.ttlStore || new TtlStore(path.join(this.dbFolder, `.${this.dbName}.json.ttl`), this.encryptionKey);
  }

  _readContent() {
    this.filePath = functions.fetchFiles(this.dbFolder, this.dbName);

    const raw = fs.readFileSync(this.filePath, 'utf8');
    const decrypted = shared.decryptText(raw, this.encryptionKey);

    return JSON.parse(decrypted || '{}');
  }

  _writeContent(content) {
    const payload = this.noBlankData ? shared.removeEmptyData(content) : content;
    const serialized = this.readable ? JSON.stringify(payload, null, 2) : JSON.stringify(payload);
    const output = this.encryptionKey ? shared.encryptText(serialized, this.encryptionKey) : serialized;

    shared.atomicWriteFile(this.filePath, output);
  }

  _deleteRaw(key) {
    const content = this._readContent();

    const removed = functions.remove(content, key, this.seperator);
    if (!removed) return false;

    this._writeContent(content);
    return true;
  }

  set(key, data, options) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

    const content = this._readContent();

    functions.set(key, data, content, this.seperator);
    this._applyTtlOption(key, options);
    this._writeContent(content);

    return this.get(key);
  }

  get(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    this._pruneTtl(key);

    const content = this._readContent();

    try {
      const parts = shared.splitSafeKey(key, this.seperator);

      return functions.get(content, this.seperator, ...parts);
    } catch (err) {
      if (err instanceof TypeError) throw err;

      return undefined;
    }
  }

  delete(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const content = this._readContent();
    if (this.ttlStore) this.ttlStore.clearPrefix(key, this.seperator);

    const removed = functions.remove(content, key, this.seperator);
    if (!removed) return false;

    this._writeContent(content);
    return true;
  }

  setMany(entries, options) {
    const normalized = Array.isArray(entries) ? entries : Object.entries(entries || {});
    const content = this._readContent();
    const results = {};

    for (const [key, value] of normalized) {
      if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
      if (value === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

      functions.set(key, value, content, this.seperator);
      this._applyTtlOption(key, options);
      results[key] = value;
    }

    this._writeContent(content);
    return results;
  }

  getAllData() {
    this._pruneTtl(null);

    return this._readContent();
  }

  deleteAll() {
    if (this.ttlStore) this.ttlStore.clearAll();

    this._writeContent({});
    return true;
  }

  backup(file) {
    if (!file) throw new Error('Please provide a name for the backup file.');
    if (file.endsWith('.json')) throw new TypeError('File extensions should be omitted from the filename.');
    if (file === this.dbName) throw new Error('Backup database name cannot be identical to the original database name.');

    const content = this.getAllData();
    const serialized = this.readable ? JSON.stringify(content, null, 2) : JSON.stringify(content);
    const output = this.encryptionKey ? shared.encryptText(serialized, this.encryptionKey) : serialized;

    fs.writeFileSync(`${file}.json`, output, 'utf8');

    return true;
  }

  loadBackup(filePath) {
    if (!filePath || !filePath.includes('.json')) throw new TypeError('File in the path you show is not a json file.');
    if (!fs.existsSync(filePath)) throw new Error('Please enter a correct file path.');

    const raw = fs.readFileSync(filePath, 'utf8');
    const decrypted = shared.decryptText(raw, this.encryptionKey);
    const parsed = JSON.parse(decrypted);

    this.filePath = functions.fetchFiles(this.dbFolder, this.dbName);
    this._writeContent(parsed);

    if (this.ttlStore) this.ttlStore.clearAll();

    return true;
  }

  destroy() {
    if (this.ttlStore) this.ttlStore.clearAll();

    this.filePath = shared.resolveSafeFilePath(this.dbFolder, this.dbName, '.json');

    if (fs.existsSync(this.filePath)) fs.unlinkSync(this.filePath);
    return true;
  }

  getByteSize() {
    this.filePath = functions.fetchFiles(this.dbFolder, this.dbName);

    return fs.statSync(this.filePath).size;
  }

  length(key = 'all') {
    const mode = typeof key === 'string' ? key.toLowerCase() : 'all';
    const data = this.getAllData();

    if (mode.includes('object')) return Object.entries(data).length;
    return JSON.stringify(data).length;
  }
}

module.exports = JsonDB;