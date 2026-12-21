'use strict';

const functions = require('../functions/multifile-jsondb.js');
const shared = require('../functions/shared.js');
const TtlStore = require('../functions/ttl.js');
const BaseAdapter = require('./BaseAdapter');
const path = require('path');
const fs = require('fs');

class MultiFileJsonDB extends BaseAdapter {
  constructor(options = {}) {
    super(options);

    this.dbFolder = path.normalize(options.dbFolder || './mzrdb');
    this.defaultTable = this.dbName;
    this.autoFlush = options.autoFlush !== undefined ? Boolean(options.autoFlush) : true;
    this.writeDelay = typeof options.writeDelay === 'number' && options.writeDelay >= 0 ? options.writeDelay : 100;

    this.tableCache = new Map();
    this.writeQueue = new Map();

    functions.ensureFolder(this.dbFolder);
    this.ensureRootTableFile();
    this.ttlStore = options.ttlStore || new TtlStore(path.join(this.dbFolder, `.${this.dbName}.multifile.ttl`), this.encryptionKey);
  }

  ensureRootTableFile() {
    const rootFilePath = functions.getTableFilePath(this.dbFolder, this.dbName);
    if (fs.existsSync(rootFilePath)) return;

    const serialized = this.readable ? JSON.stringify({}, null, 2) : JSON.stringify({});
    const content = this.encryptionKey ? shared.encryptText(serialized, this.encryptionKey) : serialized;

    fs.writeFileSync(rootFilePath, content, 'utf8');
  }

  isEmptyObjectFile(filePath) {
    if (!fs.existsSync(filePath)) return false;

    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const content = JSON.parse(shared.decryptText(raw, this.encryptionKey));

      return shared.isPlainObject(content) && Object.keys(content).length === 0;
    } catch {
      return false;
    }
  }

  getTableName(key) {
    if (!key || typeof key !== 'string') return this.defaultTable;

    const parts = key.split(this.seperator);
    if (parts.length === 1) return this.defaultTable;

    const tableName = parts[0];
    if (!tableName || tableName.includes('..') || /[\\/]/.test(tableName)) throw new TypeError(`Unsafe table name "${tableName}" is not allowed.`);

    return tableName;
  }

  getTableKey(key) {
    if (!key || typeof key !== 'string') return key;

    const parts = key.split(this.seperator);
    return parts.length === 1 ? key : parts.slice(1).join(this.seperator);
  }

  loadTable(tableName) {
    const cacheTableName = functions.normalizeTableName(tableName);
    if (this.tableCache.has(cacheTableName) && this.tableCache.get(cacheTableName).loaded) return this.tableCache.get(cacheTableName).data;

    const filePath = functions.ensureNormalizedTableFilePath(this.dbFolder, tableName);
    let data = {};

    if (fs.existsSync(filePath)) {
      try {
        const raw = fs.readFileSync(filePath, 'utf8');

        data = JSON.parse(shared.decryptText(raw, this.encryptionKey));
      } catch (err) {
        if (err && err.message && err.message.includes('encrypted')) throw err;

        data = {};
      }
    };

    this.tableCache.set(cacheTableName, { data, dirty: false, loaded: true });
    return data;
  }

  getTableData(tableName) {
    return this.loadTable(tableName);
  }

  markDirty(tableName) {
    const cacheTableName = functions.normalizeTableName(tableName);
    if (!this.tableCache.has(cacheTableName)) return;

    const cache = this.tableCache.get(cacheTableName);
    cache.dirty = true;

    if (this.writeQueue.has(cacheTableName)) clearTimeout(this.writeQueue.get(cacheTableName));

    const timeoutId = setTimeout(() => {
      this.flushTable(cacheTableName);
    }, this.writeDelay);

    if (typeof timeoutId.unref === 'function') timeoutId.unref();

    this.writeQueue.set(cacheTableName, timeoutId);
  }

  flushTable(tableName) {
    const cacheTableName = functions.normalizeTableName(tableName);
    if (!this.tableCache.has(cacheTableName)) return;

    const cache = this.tableCache.get(cacheTableName);
    if (!cache.dirty) return;

    if (this.writeQueue.has(cacheTableName)) {
      clearTimeout(this.writeQueue.get(cacheTableName));

      this.writeQueue.delete(cacheTableName);
    };

    let dataToWrite = cache.data;
    if (this.noBlankData) dataToWrite = functions.removeEmptyData({ ...cache.data });

    functions.atomicWrite(
      this.dbFolder,
      cacheTableName,
      dataToWrite,
      this.readable,
      this.encryptionKey
    );

    cache.dirty = false;
  }

  flushAll() {
    for (const tableName of this.tableCache.keys()) {
      this.flushTable(tableName);
    }

    return true;
  }

  flush() {
    return this.flushAll();
  }

  syncFlush(tableName) {
    const cacheTableName = functions.normalizeTableName(tableName);
    if (this.writeQueue.has(cacheTableName)) {
      clearTimeout(this.writeQueue.get(cacheTableName));

      this.writeQueue.delete(cacheTableName);
    };

    this.flushTable(cacheTableName);
  }

  _deleteRaw(key) {
    const parts = shared.splitSafeKey(key, this.seperator);
    const hasSeparator = parts.length > 1;

    if (!hasSeparator) {
      const normalizedTable = functions.normalizeTableName(key);
      const tableFilePath = functions.getTableFilePath(this.dbFolder, normalizedTable);

      if (fs.existsSync(tableFilePath) && normalizedTable !== this.defaultTable) {
        fs.unlinkSync(tableFilePath);

        this.tableCache.delete(normalizedTable);

        return true;
      };
    };

    const tableName = this.getTableName(key);
    const tableKey = this.getTableKey(key);
    const tableData = this.getTableData(tableName);

    const removed = functions.remove(tableData, tableKey, this.seperator);
    if (!removed) return false;
    if (this.noBlankData) functions.removeEmptyData(tableData);

    this.markDirty(tableName);

    if (this.autoFlush) this.syncFlush(tableName);
    return true;
  }

  set(key, data, options) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

    shared.splitSafeKey(key, this.seperator);

    const tableName = this.getTableName(key);
    const tableKey = this.getTableKey(key);
    const tableData = this.getTableData(tableName);

    functions.set(tableKey, shared.cloneValue(data), tableData, this.seperator);

    this._applyTtlOption(key, options);
    this.markDirty(tableName);

    if (this.autoFlush) this.syncFlush(tableName);
    return this.get(key);
  }

  setMany(entries, options) {
    const normalized = Array.isArray(entries) ? entries : Object.entries(entries || {});
    const touchedTables = new Set();
    const results = {};

    for (const [key, value] of normalized) {
      if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
      if (value === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

      shared.splitSafeKey(key, this.seperator);

      const tableName = this.getTableName(key);
      const tableKey = this.getTableKey(key);
      const tableData = this.getTableData(tableName);

      const cloned = shared.cloneValue(value);
      functions.set(tableKey, cloned, tableData, this.seperator);

      this._applyTtlOption(key, options);
      this.markDirty(tableName);

      touchedTables.add(tableName);
      results[key] = shared.cloneValue(cloned);
    }

    if (this.autoFlush) {
      for (const tableName of touchedTables) {
        this.syncFlush(tableName);
      }
    };

    return results;
  }

  get(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    this._pruneTtl(key);

    const parts = shared.splitSafeKey(key, this.seperator);
    const hasSeparator = parts.length > 1;

    if (!hasSeparator) {
      const tableFilePath = functions.ensureNormalizedTableFilePath(this.dbFolder, key);

      if (fs.existsSync(tableFilePath)) return shared.cloneValue(this.getTableData(key));
    };

    const tableName = this.getTableName(key);
    const tableKey = this.getTableKey(key);
    const tableData = this.getTableData(tableName);

    try {
      return shared.cloneValue(functions.get(tableData, this.seperator, ...tableKey.split(this.seperator)));
    } catch (err) {
      if (err instanceof TypeError) throw err;

      return undefined;
    }
  }

  delete(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (this.ttlStore) this.ttlStore.clearPrefix(key, this.seperator);

    if (!this.has(key)) return false;
    return this._deleteRaw(key);
  }

  getAllData() {
    this._pruneTtl(null);

    const allData = {};
    const tableFiles = functions.listTableFiles(this.dbFolder);

    for (const tableName of tableFiles) {
      const tableData = this.getTableData(tableName);

      if (tableName === this.defaultTable) {
        Object.assign(allData, shared.cloneValue(tableData));
      } else {
        for (const [k, v] of Object.entries(tableData)) {
          allData[`${tableName}${this.seperator}${k}`] = shared.cloneValue(v);
        }
      };
    }

    return allData;
  }

  deleteAll() {
    if (this.ttlStore) this.ttlStore.clearAll();

    const tableFiles = functions.listTableFiles(this.dbFolder);

    for (const tableName of tableFiles) {
      const cacheTableName = functions.normalizeTableName(tableName);

      this.tableCache.set(cacheTableName, { data: {}, dirty: true, loaded: true });
      this.syncFlush(cacheTableName);
    }

    return true;
  }

  backup(file) {
    if (!file) throw new Error('Please provide a name for the backup file.');
    if (file.endsWith('.json')) throw new TypeError('File extensions should be omitted from the filename.');

    this.flushAll();
    functions.ensureFolder(file);

    const backupTables = functions.listTableFiles(file);

    for (const tableName of backupTables) {
      const backupFilePath = functions.getTableFilePath(file, tableName);
      if (fs.existsSync(backupFilePath)) fs.unlinkSync(backupFilePath);
    }

    const tableNames = functions.listTableFiles(this.dbFolder);
    for (const tableName of tableNames) {
      const tableData = this.getTableData(tableName);

      functions.atomicWrite(file, tableName, tableData, this.readable, this.encryptionKey);
    }

    return true;
  }

  loadBackup(filePath) {
    if (!filePath || !fs.existsSync(filePath)) throw new Error('Please enter a correct file path.');

    this.destroy();
    functions.ensureFolder(this.dbFolder);

    const fileStat = fs.statSync(filePath);
    if (fileStat.isDirectory()) {
      const tableNames = functions.listTableFiles(filePath);

      for (const tableName of tableNames) {
        const backupTablePath = functions.getTableFilePath(filePath, tableName);
        const raw = fs.readFileSync(backupTablePath, 'utf8');
        const tableData = JSON.parse(shared.decryptText(raw, this.encryptionKey));
        const normalizedTableName = functions.normalizeTableName(tableName);

        this.tableCache.set(normalizedTableName, { data: tableData, dirty: false, loaded: true });
        functions.atomicWrite(this.dbFolder, normalizedTableName, tableData, this.readable, this.encryptionKey);
      }

      return true;
    };

    if (!filePath.includes('.json')) throw new TypeError('File in the path you show is not a json file.');

    const raw = fs.readFileSync(filePath, 'utf8');
    const content = JSON.parse(shared.decryptText(raw, this.encryptionKey));

    this.setMany(content);

    return true;
  }

  destroy() {
    if (this.ttlStore) this.ttlStore.clearAll();

    for (const timer of this.writeQueue.values()) {
      clearTimeout(timer);
    }

    this.writeQueue.clear();
    this.tableCache.clear();

    const tableFiles = functions.listTableFiles(this.dbFolder);

    for (const tableName of tableFiles) {
      const filePath = functions.getTableFilePath(this.dbFolder, tableName);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    return true;
  }

  getByteSize() {
    this.flushAll();

    const tableFiles = functions.listTableFiles(this.dbFolder);
    let total = 0;

    for (const tableName of tableFiles) {
      const filePath = functions.getTableFilePath(this.dbFolder, tableName);
      if (fs.existsSync(filePath)) total += fs.statSync(filePath).size;
    }

    return total;
  }

  length(key = 'all') {
    const mode = typeof key === 'string' ? key.toLowerCase() : 'all';
    const allData = this.getAllData();

    if (mode.includes('object')) return Object.entries(allData).length;
    return JSON.stringify(allData).length;
  }

  tables() {
    return functions.listTableFiles(this.dbFolder);
  }

  migrate(sourcePath) {
    const defaultSourceFile = path.join(this.dbFolder, `${this.dbName}.json`);
    let sourceFile = sourcePath || defaultSourceFile;

    if (!sourcePath && this.isEmptyObjectFile(defaultSourceFile)) {
      const fallbackSourceFile = path.join('.', this.dbName, `${this.dbName}.json`);

      if (path.resolve(fallbackSourceFile) !== path.resolve(defaultSourceFile) && fs.existsSync(fallbackSourceFile) && !this.isEmptyObjectFile(fallbackSourceFile)) sourceFile = fallbackSourceFile;
    };

    if (!fs.existsSync(sourceFile)) throw new Error(`Source file not found: ${sourceFile}`);

    const raw = fs.readFileSync(sourceFile, 'utf8');
    const oldData = JSON.parse(shared.decryptText(raw, this.encryptionKey));
    let migratedCount = 0;
    let migratedTables = 0;
    const renamedTables = [];

    this.destroy();
    functions.ensureFolder(this.dbFolder);
    this.ensureRootTableFile();

    for (const [key, value] of Object.entries(oldData)) {
      if (key.includes(this.seperator)) {
        this.set(key, value);

        migratedCount += 1;

        continue;
      };

      if (shared.isPlainObject(value) && key !== this.defaultTable) {
        const tableData = this.noBlankData ? functions.removeEmptyData({ ...value }) : value;

        const normalizedTableName = functions.normalizeTableName(key);
        if (normalizedTableName !== key) renamedTables.push(`${key} -> ${normalizedTableName}`);

        this.tableCache.set(normalizedTableName, { data: tableData, dirty: false, loaded: true });
        functions.atomicWrite(this.dbFolder, normalizedTableName, tableData, this.readable, this.encryptionKey);

        migratedCount += 1;
        migratedTables += 1;

        continue;
      };

      this.set(key, value);
      migratedCount += 1;
    }

    const backupPath = sourceFile.replace('.json', '.backup.json');
    if (this.readable) fs.writeFileSync(backupPath, JSON.stringify(oldData, null, 2), 'utf8');
    else fs.copyFileSync(sourceFile, backupPath);

    console.log(`[MZRDB Migration] Migrated ${migratedCount} keys from ${sourceFile}`);

    if (migratedTables > 0) console.log(`[MZRDB Migration] Split ${migratedTables} top-level objects into table files`);
    if (renamedTables.length > 0) console.log(`[MZRDB Migration] Renamed tables: ${renamedTables.join(', ')}`);

    console.log(`[MZRDB Migration] Original file backed up to ${backupPath}`);
    console.log(`[MZRDB Migration] Created tables: ${this.tables().join(', ')}`);

    return true;
  }
}

module.exports = MultiFileJsonDB;