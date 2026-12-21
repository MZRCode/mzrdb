'use strict';

const functions = require('../functions/bsondb.js');
const shared = require('../functions/shared.js');
const TtlStore = require('../functions/ttl.js');
const BaseAdapter = require('./BaseAdapter');
const path = require('path');
const fs = require('fs');

let bson;

class BsonDB extends BaseAdapter {
  constructor(options = {}) {
    super(options);

    try {
      bson = require('bson');
    } catch {
      throw new TypeError("You must install 'bson' module for use this adapter. (npm i bson)");
    }

    this.filePath = functions.fetchFiles(this.dbFolder, this.dbName);
    this.ttlStore = options.ttlStore || new TtlStore(path.join(this.dbFolder, `.${this.dbName}.bson.ttl`), this.encryptionKey);
    this.content = this.readBSONFile();
  }

  readBSONFile() {
    this.filePath = functions.fetchFiles(this.dbFolder, this.dbName);
    const buffer = fs.readFileSync(this.filePath);
    const decoded = bson.deserialize(buffer);

    if (decoded && typeof decoded.__mzrdb_encrypted_payload === 'string') {
      const plaintext = shared.decryptText(decoded.__mzrdb_encrypted_payload, this.encryptionKey);

      return bson.deserialize(Buffer.from(plaintext, 'base64'));
    };

    return decoded;
  }

  writeBSONFile() {
    this.filePath = functions.fetchFiles(this.dbFolder, this.dbName);
    const payload = this.noBlankData ? shared.removeEmptyData(this.content) : this.content;
    const rawBuffer = bson.serialize(payload);

    if (this.encryptionKey) {
      const encrypted = shared.encryptText(rawBuffer.toString('base64'), this.encryptionKey);

      fs.writeFileSync(this.filePath, bson.serialize({ __mzrdb_encrypted_payload: encrypted }));
      return;
    };

    fs.writeFileSync(this.filePath, rawBuffer);
  }

  _deleteRaw(key) {
    const removed = functions.remove(this.content, key, this.seperator);
    if (!removed) return false;

    this.writeBSONFile();
    return true;
  }

  set(key, data, options) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

    functions.set(key, shared.cloneValue(data), this.content, this.seperator);

    this._applyTtlOption(key, options);
    this.writeBSONFile();

    return this.get(key);
  }

  setMany(entries, options) {
    const normalized = Array.isArray(entries) ? entries : Object.entries(entries || {});
    const results = {};

    for (const [key, value] of normalized) {
      if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
      if (value === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

      const cloned = shared.cloneValue(value);
      functions.set(key, cloned, this.content, this.seperator);

      this._applyTtlOption(key, options);

      results[key] = shared.cloneValue(cloned);
    }

    this.writeBSONFile();
    return results;
  }

  get(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    this._pruneTtl(key);

    try {
      const parts = shared.splitSafeKey(key, this.seperator);

      return shared.cloneValue(functions.get(this.content, this.seperator, ...parts));
    } catch (err) {
      if (err instanceof TypeError) throw err;

      return undefined;
    }
  }

  delete(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (this.ttlStore) this.ttlStore.clearPrefix(key, this.seperator);

    return this._deleteRaw(key);
  }

  getAllData() {
    this._pruneTtl(null);

    return shared.cloneValue(this.content);
  }

  deleteAll() {
    if (this.ttlStore) this.ttlStore.clearAll();

    this.content = {};
    this.writeBSONFile();

    return true;
  }

  backup(file) {
    if (!file) throw new Error('Please provide a name for the backup file.');
    if (file.endsWith('.bson')) throw new Error('File extensions should be omitted from the filename.');
    if (file === this.dbName) throw new Error('Backup database name cannot be identical to the original database name.');

    const rawBuffer = bson.serialize(this.getAllData());

    if (this.encryptionKey) {
      const encrypted = shared.encryptText(rawBuffer.toString('base64'), this.encryptionKey);

      fs.writeFileSync(`${file}.bson`, bson.serialize({ __mzrdb_encrypted_payload: encrypted }));
      return true;
    };

    fs.writeFileSync(`${file}.bson`, rawBuffer);
    return true;
  }

  loadBackup(filePath) {
    if (!filePath || !filePath.includes('.bson')) throw new TypeError('File in the path you show is not a bson file.');
    if (!fs.existsSync(filePath)) throw new Error('Please enter a correct file path.');

    const buffer = fs.readFileSync(filePath);
    const decoded = bson.deserialize(buffer);

    if (decoded && typeof decoded.__mzrdb_encrypted_payload === 'string') {
      const plaintext = shared.decryptText(decoded.__mzrdb_encrypted_payload, this.encryptionKey);

      this.content = bson.deserialize(Buffer.from(plaintext, 'base64'));
    } else {
      this.content = decoded;
    };

    if (this.ttlStore) this.ttlStore.clearAll();

    this.writeBSONFile();
    return true;
  }

  destroy() {
    if (this.ttlStore) this.ttlStore.clearAll();

    this.content = {};
    this.filePath = shared.resolveSafeFilePath(this.dbFolder, this.dbName, '.bson');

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

  moveToMongo() {
    throw new Error('Move to Mongo feature is not applicable for Bson database.');
  }
}

module.exports = BsonDB;