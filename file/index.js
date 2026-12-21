'use strict';

const BaseAdapter = require('../adapters/BaseAdapter');
const shared = require('../functions/shared');
const { EventEmitter } = require('events');
const path = require('path');
const fs = require('fs');

const SUPPORTED_LANGUAGES = ['en', 'tr', 'es', 'de', 'pt'];
const BUILTIN_ADAPTERS = {
  jsondb: () => require('../adapters/jsondb'),
  'multifile-jsondb': () => require('../adapters/multifile-jsondb'),
  bsondb: () => require('../adapters/bsondb'),
  yamldb: () => require('../adapters/yamldb'),
  sqlitedb: () => require('../adapters/sqlitedb'),
  memorydb: () => require('../adapters/memorydb'),
  redisdb: () => require('../adapters/redisdb'),
  postgresdb: () => require('../adapters/postgresdb'),
  mongodb: () => require('../adapters/mongodb/index'),
};

const customAdapters = new Map();
let updateCheckDone = false;

function formatLanguageMessages(rawMessages, showSupportLink) {
  if (showSupportLink !== false) return rawMessages;

  const cleaned = { errors: {} };

  for (const [key, msg] of Object.entries((rawMessages && rawMessages.errors) || {})) {
    cleaned.errors[key] = String(msg)
      .replace(/\s*(Are you having errors\?|Sorun mu yaşıyorsun\?|¿Tienes problemas\?|Brauchst du Hilfe\?|Precisa de ajuda\?|Join my Discord server:).*$/i, '')
      .replace(/\s*Discord.*https:\/\/discord\.gg\/\S+/i, '')
      .trim();
  }

  return cleaned;
}

function formatByteSize(bytes) {
  if (bytes < 1024) return `${bytes} Bytes`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} Kb`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} Mb`;

  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Gb`;
}

class MZRdb extends EventEmitter {
  /**
   * Creates a new isolated MZRdb instance.
   * @param {object} [options]
   */
  constructor(options = {}) {
    super();

    this.file = options.file || options.dbName || 'mzrdb';
    this.folder = options.folder || options.dbFolder || 'mzrdb';
    this.noBlankData = Boolean(options.noBlankData);
    this.readable = Boolean(options.readable);
    this.lang = options.language && SUPPORTED_LANGUAGES.includes(options.language.toLowerCase())
      ? options.language.toLowerCase()
      : 'en';

    this.checkUpdates = options.checkUpdates === true;
    this.showSupportLink = options.showSupportLink !== false;
    this.seperator = options.separator || options.seperator || '.';
    this.encryptionKey = options.encryptionKey || null;
    this.autoFlush = options.autoFlush !== undefined ? Boolean(options.autoFlush) : true;
    this.writeDelay = typeof options.writeDelay === 'number' ? options.writeDelay : 100;

    this.mongo = false;
    this.mongoOptions = options.mongoOptions || (options.url ? { url: options.url, schema: options.schema } : null);
    this.extraAdapterOptions = { ...options };
    this.adapterClass = null;
    this.adapter = null;
    this.adapterName = 'json';
    this.options = {};
    this._adapterDirty = true;

    if (options.adapter) this.setAdapter(options.adapter, this.mongoOptions || options);
  }

  static registerAdapter(name, AdapterClass) {
    if (typeof name !== 'string' || name.trim() === '') throw new TypeError('[mzrdb] Adapter name must be a non-empty string.');
    if (typeof AdapterClass !== 'function') throw new TypeError('[mzrdb] Adapter must be a class or constructor function.');

    customAdapters.set(name, AdapterClass);
    return true;
  }

  static getRegisteredAdapters() {
    return [...Object.keys(BUILTIN_ADAPTERS), ...customAdapters.keys()];
  }

  registerAdapter(name, AdapterClass) {
    return MZRdb.registerAdapter(name, AdapterClass);
  }

  _disposeCurrentAdapter() {
    if (!this.adapter) return;
    if (typeof this.adapter.flush === 'function') {
      try {
        this.adapter.flush();
      } catch { } // Ignore flush errors on disposal
    };

    if (typeof this.adapter.close === 'function') {
      try {
        this.adapter.close();
      } catch { } // Ignore close errors on disposal
    };
  }

  _runUpdateCheckOnce() {
    if (!this.checkUpdates || updateCheckDone || typeof fetch !== 'function') return;

    updateCheckDone = true;

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;

    if (timer && typeof timer.unref === 'function') timer.unref();

    fetch('https://registry.npmjs.org/mzrdb/latest', controller ? { signal: controller.signal } : undefined)
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        const currentVersion = require('../package.json').version;

        if (data && data.version && data.version !== currentVersion) console.warn(this.message.errors.oldVersion);
      })
      .catch(() => { })
      .finally(() => {
        if (timer) clearTimeout(timer);
      });
  }

  _loadMessages() {
    const langCode = this.lang && SUPPORTED_LANGUAGES.includes(this.lang.toLowerCase())
      ? this.lang.toLowerCase()
      : 'en';

    const rawMessage = require(`../language/${langCode}.json`);

    this.message = formatLanguageMessages(rawMessage, this.showSupportLink);
    return this.message;
  }

  setOptions() {
    this._disposeCurrentAdapter();

    const AdapterCtor =
      this.adapterClass ||
      (typeof this.adapter === 'function' ? this.adapter : null) ||
      BUILTIN_ADAPTERS.jsondb();

    const adapterName = this.adapterName || 'json';
    this.isMongoSpecialSchema = Boolean(this.mongoOptions && this.mongoOptions.schema);

    const langCode = this.lang && SUPPORTED_LANGUAGES.includes(this.lang.toLowerCase())
      ? this.lang.toLowerCase()
      : 'en';

    this._loadMessages();

    const separator = this.seperator || '.';
    const mongoOpts = this.mongoOptions
      ? { ...this.mongoOptions, seperator: separator, separator, message: this.message }
      : { seperator: separator, separator, message: this.message };

    this.options = {
      ...(this.extraAdapterOptions || {}),
      dbName: this.file || 'mzrdb',
      dbFolder: this.folder || 'mzrdb',
      noBlankData: Boolean(this.noBlankData),
      readable: Boolean(this.readable),
      language: langCode,
      checkUpdates: Boolean(this.checkUpdates),
      showSupportLink: Boolean(this.showSupportLink),
      isMongo: this.mongo,
      mongoOptions: mongoOpts,
      isMongoSpecialSchema: this.isMongoSpecialSchema,
      seperator: separator,
      separator,
      encryptionKey: this.encryptionKey,
      autoFlush: this.autoFlush,
      writeDelay: this.writeDelay,
      message: this.message,
    };

    this.adapterClass = AdapterCtor;
    this.adapter = this.mongo
      ? new AdapterCtor(this.options.mongoOptions)
      : new AdapterCtor(this.options);

    this.adapterName = adapterName;
    this._adapterDirty = false;

    this._runUpdateCheckOnce();
    return this.adapter;
  }

  _ensureAdapter() {
    if (this._adapterDirty || !this.adapter) this.setOptions();

    return this.adapter;
  }

  _emitResult(result, eventName, payload) {
    if (result && typeof result.then === 'function') {
      return result.then((resolved) => {
        this.emit(eventName, { ...payload, result: resolved });

        return resolved;
      });
    };

    this.emit(eventName, { ...payload, result });
    return result;
  }

  setCheckUpdates(bool) {
    this.checkUpdates = bool === true;
    this._adapterDirty = true;

    if (this.checkUpdates) this._ensureAdapter();
    return this.checkUpdates;
  }

  setShowSupportLink(bool) {
    this.showSupportLink = bool !== false;
    this._adapterDirty = true;

    return this.showSupportLink;
  }

  setSeperator(key) {
    if (typeof key !== 'string' || key.length === 0) throw new TypeError('[mzrdb] Separator must be a non-empty string.');

    this.seperator = key;

    if (this.options) this.options.seperator = key;
    if (this.options && this.options.mongoOptions) this.options.mongoOptions.seperator = key;

    this._adapterDirty = true;
    return true;
  }

  setSeparator(key) {
    return this.setSeperator(key);
  }

  setLanguage(lang) {
    this.lang = lang && SUPPORTED_LANGUAGES.includes(lang.toLowerCase())
      ? lang.toLowerCase()
      : 'en';

    this._adapterDirty = true;
    return lang;
  }

  setEncryption(encryptionKey) {
    this.encryptionKey = encryptionKey || null;
    this._adapterDirty = true;

    return Boolean(this.encryptionKey);
  }

  setAutoFlush(bool) {
    this.autoFlush = bool !== false;
    this._adapterDirty = true;

    return this.autoFlush;
  }

  setAdapter(adapter, options) {
    if (!this.message) this._loadMessages();

    if (typeof adapter === 'function') {
      this._disposeCurrentAdapter();
      this.adapterClass = adapter;
      this.adapter = null;
      this.mongo = false;
      this.adapterName = adapter.name ? adapter.name.toLowerCase() : 'custom';
      this._adapterDirty = true;

      return true;
    };

    if (typeof adapter !== 'string' || adapter.length < 1) throw new TypeError(this.message.errors.blankName);

    if (customAdapters.has(adapter)) {
      this._disposeCurrentAdapter();
      this.adapterClass = customAdapters.get(adapter);
      this.adapter = null;
      this.mongo = false;
      this.adapterName = adapter;
      this._adapterDirty = true;

      return true;
    };

    if (!Object.prototype.hasOwnProperty.call(BUILTIN_ADAPTERS, adapter)) throw new TypeError(`Please write down one of the adapters we support. (${MZRdb.getRegisteredAdapters().join(' / ')})`);

    if (adapter !== 'mongodb') {
      this._disposeCurrentAdapter();
      const AdapterCtor = BUILTIN_ADAPTERS[adapter]();

      this.adapterClass = AdapterCtor;
      this.adapter = null;
      this.mongo = false;
      this.adapterName = adapter.endsWith('db') ? adapter.slice(0, -2) : adapter;

      if (options && typeof options === 'object') {
        this.extraAdapterOptions = { ...(this.extraAdapterOptions || {}), ...options };

        if (options.autoFlush !== undefined) this.autoFlush = Boolean(options.autoFlush);
        if (options.writeDelay !== undefined) this.writeDelay = options.writeDelay;
        if (options.encryptionKey !== undefined) this.encryptionKey = options.encryptionKey;
      };

      this._adapterDirty = true;
      return true;
    };

    try {
      require('mongoose');
    } catch {
      throw new Error("You must install 'mongoose' module to use this adapter. (npm i mongoose)");
    }

    this._disposeCurrentAdapter();
    const MongoCtor = BUILTIN_ADAPTERS.mongodb();

    this.adapterClass = MongoCtor;
    this.adapter = null;
    this.mongo = true;
    this.mongoOptions = options || { seperator: this.seperator };
    this.adapterName = 'mongo';
    this._adapterDirty = true;
    this._ensureAdapter();

    return true;
  }

  setFolder(folder) {
    this.folder = folder;
    this._adapterDirty = true;

    return true;
  }

  setFile(file) {
    this.file = file;
    this._adapterDirty = true;

    return true;
  }

  setReadable(boolean) {
    this.readable = boolean === true;
    this._adapterDirty = true;

    return this.readable;
  }

  setNoBlankData(boolean) {
    this.noBlankData = boolean === true;
    this._adapterDirty = true;

    return this.noBlankData;
  }

  set(key, data, options) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (data === undefined) throw new TypeError(this.message.errors.blankData);

    const res = adapter.set(key, data, options);
    return this._emitResult(res, 'set', { key, value: data, options });
  }

  get(key) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);

    return adapter.get(key);
  }

  fetch(key) {
    return this.get(key);
  }

  has(key) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);

    try {
      return adapter.has(key);
    } catch (err) {
      if (err instanceof TypeError) throw err;

      return false;
    }
  }

  check(key) {
    return this.has(key);
  }

  type(key) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);

    try {
      return adapter.type(key);
    } catch {
      return null;
    }
  }

  delete(key) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);

    const res = adapter.delete(key);
    return this._emitResult(res, 'delete', { key });
  }

  del(key) {
    return this.delete(key);
  }

  ensure(key, defaultValue) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (defaultValue === undefined) throw new TypeError(this.message.errors.blankData);

    const existing = adapter.get(key);
    if (existing && typeof existing.then === 'function') {
      return existing.then((val) => {
        if (val !== undefined) return val;

        return this.set(key, defaultValue);
      });
    };

    if (existing !== undefined) return existing;
    return this.set(key, defaultValue);
  }

  update(key, updater, options) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (typeof updater !== 'function') throw new TypeError('Updater must be a function.');

    const current = adapter.get(key);
    if (current && typeof current.then === 'function') {
      return current.then((val) => {
        const nextValue = updater(val);
        if (nextValue === undefined) return this.delete(key).then(() => undefined);

        return this.set(key, nextValue, options);
      });
    };

    const nextValue = updater(current);
    if (nextValue === undefined) {
      this.delete(key);

      return undefined;
    };

    return this.set(key, nextValue, options);
  }

  setMany(entries, options) {
    const adapter = this._ensureAdapter();
    const res = adapter.setMany(entries, options);
    const normalized = Array.isArray(entries) ? entries : Object.entries(entries || {});

    if (res && typeof res.then === 'function') {
      return res.then((resolved) => {
        for (const [k, v] of normalized) this.emit('set', { key: k, value: v, options, result: v });

        return resolved;
      });
    };

    for (const [k, v] of normalized) this.emit('set', { key: k, value: v, options, result: v });
    return res;
  }

  getMany(keys) {
    const adapter = this._ensureAdapter();

    return adapter.getMany(keys);
  }

  deleteMany(keys) {
    const adapter = this._ensureAdapter();
    const res = adapter.deleteMany(keys);

    if (res && typeof res.then === 'function') {
      return res.then((resolved) => {
        for (const k of keys) this.emit('delete', { key: k, result: resolved });

        return resolved;
      });
    };

    for (const k of keys) this.emit('delete', { key: k, result: res });
    return res;
  }

  ttl(key) {
    const adapter = this._ensureAdapter();
    if (typeof adapter.ttl === 'function') return adapter.ttl(key);

    return null;
  }

  persist(key) {
    const adapter = this._ensureAdapter();
    if (typeof adapter.persist === 'function') return adapter.persist(key);

    return false;
  }

  pruneExpired() {
    const adapter = this._ensureAdapter();
    if (typeof adapter.pruneExpired === 'function') return adapter.pruneExpired();

    return 0;
  }

  add(key, value) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (value === undefined || value === null) throw new TypeError(this.message.errors.blankData);
    if (typeof value === 'boolean' || Number.isNaN(Number(value))) throw new TypeError(this.message.errors.blankNumber);

    return adapter.add(key, value);
  }

  subtract(key, value) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (value === undefined || value === null) throw new TypeError(this.message.errors.blankData);
    if (typeof value === 'boolean' || Number.isNaN(Number(value))) throw new TypeError(this.message.errors.blankNumber);

    return adapter.subtract(key, value);
  }

  sub(key, value) {
    return this.subtract(key, value);
  }

  push(key, data) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (data === undefined) throw new TypeError(this.message.errors.blankData);

    return adapter.push(key, data);
  }

  unpush(key, data) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (data === undefined) throw new TypeError(this.message.errors.blankData);

    return adapter.unpush(key, data);
  }

  delByPriority(key, value) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (value === undefined || value === null) throw new TypeError(this.message.errors.blankNumber);
    if (Number.isNaN(Number(value))) throw new TypeError(this.message.errors.blankNumber);

    return adapter.delByPriority(key, value);
  }

  setByPriority(key, data, value) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (data === undefined) throw new TypeError(this.message.errors.blankData);
    if (value === undefined || value === null) throw new TypeError(this.message.errors.blankNumber);
    if (Number.isNaN(Number(value))) throw new TypeError(this.message.errors.blankNumber);

    return adapter.setByPriority(key, data, value);
  }

  all(key = 'all') {
    const adapter = this._ensureAdapter();

    return adapter.all(typeof key === 'string' ? key.toLowerCase() : 'all');
  }

  getAll() {
    const adapter = this._ensureAdapter();

    return adapter.getAll();
  }

  fetchAll() {
    const adapter = this._ensureAdapter();

    return adapter.fetchAll();
  }

  deleteAll() {
    const adapter = this._ensureAdapter();
    const res = adapter.deleteAll();

    return this._emitResult(res, 'clear', {});
  }

  clear() {
    const adapter = this._ensureAdapter();
    const res = adapter.clear();

    return this._emitResult(res, 'clear', {});
  }

  backup(file) {
    const adapter = this._ensureAdapter();

    return adapter.backup(file);
  }

  loadBackup(filePath) {
    const adapter = this._ensureAdapter();

    if (!filePath) throw new TypeError(this.message.errors.blankData);
    if (typeof filePath !== 'string') throw new TypeError(this.message.errors.blankType);

    return adapter.loadBackup(filePath);
  }

  async move(quickDB) {
    const adapter = this._ensureAdapter();

    console.log('QuickDB to mzrdb: Started copying database.');

    const rawEntries = typeof quickDB.fetchAll === 'function'
      ? await quickDB.fetchAll()
      : await quickDB.all();

    const list = Array.isArray(rawEntries) ? rawEntries : Object.entries(rawEntries || {}).map(([k, v]) => ({ ID: k, data: v }));

    for (const item of list) {
      const k = item.ID ?? item.id ?? item.key;
      const v = item.data !== undefined ? item.data : item.value;

      if (k !== undefined && v !== undefined) {
        await adapter.set(k, v);

        console.log(`QuickDB to mzrdb: Copied ${k}`);
      };
    }

    return true;
  }

  get version() {
    return require('../package.json').version;
  }

  get size() {
    const adapter = this._ensureAdapter();

    if (this.mongo) return 'Remote (MongoDB)';
    if (this.adapterName === 'redis' || this.adapterName === 'postgres') return `Remote (${this.adapterName})`;
    if (typeof adapter.getByteSize === 'function') return formatByteSize(adapter.getByteSize());

    const dbName = this.options.dbName || 'mzrdb';
    const dbFolder = this.options.dbFolder || 'mzrdb';
    const ext = this.adapterName || 'json';
    const filePath = shared.resolveSafeFilePath(dbFolder, dbName, `.${ext}`);

    return formatByteSize(fs.statSync(filePath).size);
  }

  length(key = 'all') {
    const adapter = this._ensureAdapter();

    return adapter.length(key);
  }

  startsWith(key) {
    const adapter = this._ensureAdapter();

    return adapter.startsWith(key);
  }

  endsWith(key) {
    const adapter = this._ensureAdapter();

    return adapter.endsWith(key);
  }

  includes(key) {
    const adapter = this._ensureAdapter();

    return adapter.includes(key);
  }

  destroy() {
    const adapter = this._ensureAdapter();

    return adapter.destroy();
  }

  flush() {
    const adapter = this._ensureAdapter();
    if (typeof adapter.flush === 'function') return adapter.flush();

    return true;
  }

  close() {
    this.flush();
    this._disposeCurrentAdapter();

    return true;
  }

  transaction(fn) {
    if (typeof fn !== 'function') throw new TypeError('Transaction callback must be a function.');

    const adapter = this._ensureAdapter();
    if (typeof adapter.transaction === 'function') return adapter.transaction(() => fn(this));

    return fn(this);
  }

  get ping() {
    const adapter = this._ensureAdapter();

    return adapter.ping();
  }

  deleteMongo() {
    this._disposeCurrentAdapter();
    this.adapterClass = BUILTIN_ADAPTERS.jsondb();
    this.adapter = null;
    this.mongo = false;
    this.adapterName = 'json';
    this._adapterDirty = true;
    this._ensureAdapter();

    return true;
  }

  async moveToMongo(source) {
    const adapter = this._ensureAdapter();

    console.log('[MZRDB - JSON TO MONGO] Started copying database.');

    let dataObj = source;

    if (typeof source === 'string') {
      const resolved = path.resolve(source);

      dataObj = JSON.parse(fs.readFileSync(resolved, 'utf8'));
    };

    for (const key of Object.keys(dataObj || {})) {
      await adapter.set(key, dataObj[key]);

      console.log(`[MZRDB - JSON TO MONGO] Copied ${key}`);
    }

    return true;
  }

  uptime() {
    const adapter = this._ensureAdapter();

    return adapter.uptime();
  }

  connection() {
    const adapter = this._ensureAdapter();
    if (typeof adapter.connection === 'function') return adapter.connection();

    return adapter.connecetion();
  }

  connecetion() {
    return this.connection();
  }

  disconnect() {
    const adapter = this._ensureAdapter();

    return adapter.disconnect();
  }

  export(fileName) {
    const adapter = this._ensureAdapter();
    if (typeof adapter.export === 'function') return adapter.export(fileName);

    return adapter.exports(fileName);
  }

  exports(fileName) {
    return this.export(fileName);
  }

  find(key, query, options) {
    const adapter = this._ensureAdapter();

    return adapter.find(key, query, options);
  }

  findAndUpdate(key, query, update) {
    const adapter = this._ensureAdapter();

    return adapter.findAndUpdate(key, query, update);
  }

  findAndDelete(key, query) {
    const adapter = this._ensureAdapter();

    return adapter.findAndDelete(key, query);
  }

  findOneAndUpdate(key, query, update) {
    const adapter = this._ensureAdapter();

    return adapter.findOneAndUpdate(key, query, update);
  }

  findOneAndDelete(key, query) {
    const adapter = this._ensureAdapter();

    return adapter.findOneAndDelete(key, query);
  }

  findOne(key, query) {
    const adapter = this._ensureAdapter();

    return adapter.findOne(key, query);
  }

  tables() {
    const adapter = this._ensureAdapter();
    if (typeof adapter.tables === 'function') return adapter.tables();

    throw new Error('tables() is only available with multifile-jsondb adapter');
  }

  migrate(sourcePath) {
    const adapter = this._ensureAdapter();
    if (typeof adapter.migrate === 'function') return adapter.migrate(sourcePath);

    throw new Error('migrate() is only available with multifile-jsondb adapter');
  }
}

function createDatabase(options = {}) {
  return new MZRdb(options);
}

const defaultInstance = new MZRdb();

const protoKeys = [
  ...Object.getOwnPropertyNames(MZRdb.prototype),
  ...Object.getOwnPropertyNames(EventEmitter.prototype),
];

for (const prop of protoKeys) {
  if (prop === 'constructor') continue;

  const descriptor =
    Object.getOwnPropertyDescriptor(MZRdb.prototype, prop) ||
    Object.getOwnPropertyDescriptor(EventEmitter.prototype, prop);

  if (descriptor && typeof descriptor.value === 'function') defaultInstance[prop] = descriptor.value.bind(defaultInstance);
}

defaultInstance.MZRdb = MZRdb;
defaultInstance.createDatabase = createDatabase;
defaultInstance.registerAdapter = MZRdb.registerAdapter;
defaultInstance.BaseAdapter = BaseAdapter;
defaultInstance.default = defaultInstance;

process.once('beforeExit', () => {
  if (defaultInstance.adapter && typeof defaultInstance.adapter.flush === 'function') defaultInstance.adapter.flush();
});

module.exports = defaultInstance;