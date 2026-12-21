'use strict';

const shared = require('../functions/shared');
const BaseAdapter = require('./BaseAdapter');
const TtlStore = require('../functions/ttl');
const fs = require('fs');

class MemoryDB extends BaseAdapter {
  constructor(options = {}) {
    super(options);

    this.store = {};
    this.ttlStore = options.ttlStore || new TtlStore(null, null);
  }

  _deleteRaw(key) {
    return shared.removeNested(this.store, key, this.seperator);
  }

  set(key, data, options) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

    shared.setNested(key, shared.cloneValue(data), this.store, this.seperator);

    if (this.noBlankData) shared.removeEmptyData(this.store);
    this._applyTtlOption(key, options);

    return this.get(key);
  }

  get(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    this._pruneTtl(key);

    const parts = shared.splitSafeKey(key, this.seperator);
    return shared.cloneValue(shared.getNested(this.store, this.seperator, ...parts));
  }

  delete(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (this.ttlStore) this.ttlStore.clearPrefix(key, this.seperator);

    return this._deleteRaw(key);
  }

  getAllData() {
    this._pruneTtl(null);

    return shared.cloneValue(this.store);
  }

  deleteAll() {
    if (this.ttlStore) this.ttlStore.clearAll();

    this.store = {};
    return true;
  }

  backup(file) {
    if (!file) throw new Error('Please provide a name for the backup file.');
    if (file.endsWith('.json')) throw new TypeError('File extensions should be omitted from the filename.');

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
    const decrypted = shared.decryptText(raw, this.encryptionKey);

    this.store = JSON.parse(decrypted);

    if (this.ttlStore) this.ttlStore.clearAll();
    return true;
  }

  destroy() {
    return this.deleteAll();
  }

  getByteSize() {
    return Buffer.byteLength(JSON.stringify(this.getAllData()), 'utf8');
  }

  length(key = 'all') {
    const mode = typeof key === 'string' ? key.toLowerCase() : 'all';

    const data = this.getAllData();
    if (mode.includes('object')) return Object.entries(data).length;

    return JSON.stringify(data).length;
  }
}

module.exports = MemoryDB;