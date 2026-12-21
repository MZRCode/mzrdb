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
  mysqldb: () => require('../adapters/mysqldb'),
  firebasedb: () => require('../adapters/firebasedb'),
  mongodb: () => require('../adapters/mongodb/index'),
};

const ADAPTER_ALIASES = {
  json: 'jsondb',
  yaml: 'yamldb',
  bson: 'bsondb',
  sqlite: 'sqlitedb',
  memory: 'memorydb',
  redis: 'redisdb',
  postgres: 'postgresdb',
  postgresql: 'postgresdb',
  mysql: 'mysqldb',
  firebase: 'firebasedb',
  mongo: 'mongodb',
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

    const isMongoTarget = options.adapter === 'mongodb' || options.adapter === 'mongo' || Boolean(options.mongoOptions);

    this.mongo = false;
    this.mongoOptions = options.mongoOptions || (isMongoTarget && options.url ? { url: options.url, schema: options.schema } : null);
    this.extraAdapterOptions = {
      ...options,
      ...(options.adapterOptions || {}),
      ...(options.mysqlOptions || {}),
      ...(options.firebaseOptions || {}),
    };

    this.adapterClass = null;
    this.adapter = null;
    this.adapterName = 'json';
    this.options = {};
    this._adapterDirty = true;
    this.migrations = [];
    this.webPanel = typeof options.webPanel === 'object' ? Boolean(options.webPanel) : Boolean(options.webPanel);
    this.webPanelOptions = options.webPanelOptions || (typeof options.webPanel === 'object' && options.webPanel !== null ? options.webPanel : {});
    this.webPort = options.webPort || this.webPanelOptions.port || 2229;
    this.webPanelServer = null;

    if (options.adapter) this.setAdapter(options.adapter, this.mongoOptions || this.extraAdapterOptions);
    if (this.webPanel) this.setWebPanel(true, this.webPort, this.webPanelOptions);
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
    const onExpire = (expiredKey) => this.emit('expire', { key: expiredKey });
    const mongoOpts = this.mongoOptions
      ? { ...this.mongoOptions, seperator: separator, separator, message: this.message, onExpire }
      : { seperator: separator, separator, message: this.message, onExpire };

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
      onExpire,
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

  _emitMutation(result, key, onResolved) {
    const handle = (resolved) => {
      onResolved(resolved);

      return resolved;
    };

    if (result && typeof result.then === 'function') return result.then(handle);
    return handle(result);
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

  setEncryptionKey(encryptionKey) {
    return this.setEncryption(encryptionKey);
  }

  _disposeWebPanel() {
    if (!this.webPanelServer) return;

    try {
      if (typeof this.webPanelServer.closeIdleConnections === 'function') this.webPanelServer.closeIdleConnections();

      this.webPanelServer.close();
    } catch { }

    this.webPanelServer = null;
  }

  setWebPanel(enabled, portOrOptions = 2229, options = {}) {
    let port = portOrOptions;
    let panelOptions = options;

    if (typeof portOrOptions === 'object' && portOrOptions !== null) {
      panelOptions = portOrOptions;
      port = panelOptions.port !== undefined ? panelOptions.port : 2229;
    };

    this._disposeWebPanel();

    if (enabled !== true) {
      this.webPanel = false;

      return false;
    };

    this.webPanel = true;
    this.webPort = port !== undefined ? Number(port) : 2229;
    this.webPanelOptions = panelOptions && typeof panelOptions === 'object' ? { ...panelOptions } : {};

    const { startStudioServer } = require('../bin/mzrdb-studio');

    this.webPanelServer = startStudioServer({
      ...this.webPanelOptions,
      db: this,
      adapter: this.adapterName,
      separator: this.seperator,
      port: this.webPort,
    });

    return true;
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

    const resolvedAdapter = Object.prototype.hasOwnProperty.call(ADAPTER_ALIASES, adapter)
      ? ADAPTER_ALIASES[adapter]
      : adapter;

    if (customAdapters.has(resolvedAdapter)) {
      this._disposeCurrentAdapter();
      this.adapterClass = customAdapters.get(resolvedAdapter);
      this.adapter = null;
      this.mongo = false;
      this.adapterName = resolvedAdapter;

      if (options && typeof options === 'object') this.extraAdapterOptions = { ...(this.extraAdapterOptions || {}), ...options };

      this._adapterDirty = true;

      return true;
    };

    if (!Object.prototype.hasOwnProperty.call(BUILTIN_ADAPTERS, resolvedAdapter)) throw new TypeError(`Please write down one of the adapters we support. (${MZRdb.getRegisteredAdapters().join(' / ')})`);

    if (resolvedAdapter !== 'mongodb') {
      this._disposeCurrentAdapter();

      const AdapterCtor = BUILTIN_ADAPTERS[resolvedAdapter]();

      this.adapterClass = AdapterCtor;
      this.adapter = null;
      this.mongo = false;
      this.adapterName = resolvedAdapter.endsWith('db') ? resolvedAdapter.slice(0, -2) : resolvedAdapter;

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

    return this._emitMutation(adapter.add(key, value), key, (resolved) => {
      this.emit('set', { key, value: resolved, result: resolved });
    });
  }

  subtract(key, value) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (value === undefined || value === null) throw new TypeError(this.message.errors.blankData);
    if (typeof value === 'boolean' || Number.isNaN(Number(value))) throw new TypeError(this.message.errors.blankNumber);

    return this._emitMutation(adapter.subtract(key, value), key, (resolved) => {
      if (resolved === 0) this.emit('delete', { key, result: true });
      else this.emit('set', { key, value: resolved, result: resolved });
    });
  }

  sub(key, value) {
    return this.subtract(key, value);
  }

  push(key, data) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (data === undefined) throw new TypeError(this.message.errors.blankData);

    return this._emitMutation(adapter.push(key, data), key, (resolved) => {
      this.emit('set', { key, value: resolved, result: resolved });
    });
  }

  unpush(key, data) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (data === undefined) throw new TypeError(this.message.errors.blankData);

    return this._emitMutation(adapter.unpush(key, data), key, (resolved) => {
      this.emit('set', { key, value: resolved, result: resolved });
    });
  }

  delByPriority(key, value) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (value === undefined || value === null) throw new TypeError(this.message.errors.blankNumber);
    if (Number.isNaN(Number(value))) throw new TypeError(this.message.errors.blankNumber);

    return this._emitMutation(adapter.delByPriority(key, value), key, (resolved) => {
      if (resolved !== false) this.emit('set', { key, value: resolved, result: resolved });
    });
  }

  setByPriority(key, data, value) {
    const adapter = this._ensureAdapter();

    if (!key) throw new TypeError(this.message.errors.blankName);
    if (data === undefined) throw new TypeError(this.message.errors.blankData);
    if (value === undefined || value === null) throw new TypeError(this.message.errors.blankNumber);
    if (Number.isNaN(Number(value))) throw new TypeError(this.message.errors.blankNumber);

    return this._emitMutation(adapter.setByPriority(key, data, value), key, (resolved) => {
      if (resolved !== false) this.emit('set', { key, value: resolved, result: resolved });
    });
  }

  all(key = 'all') {
    const adapter = this._ensureAdapter();

    if (typeof key !== 'string' || !key.trim()) return adapter.all('all');

    const normalized = key.trim().toLowerCase();
    if (normalized === 'all' || normalized === 'object' || normalized === 'keys' || normalized === 'values') return adapter.all(normalized);

    return this.get(key);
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
    if (['redis', 'postgres', 'mysql', 'firebase'].includes(this.adapterName)) return `Remote (${this.adapterName})`;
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
    this._disposeWebPanel();

    const flushRes = this.flush();
    const finish = () => {
      if (!this.adapter) return true;

      if (typeof this.adapter.close === 'function') {
        const closed = this.adapter.close();

        if (closed && typeof closed.then === 'function') return closed.then(() => true).catch(() => true);
      };

      return true;
    };

    if (flushRes && typeof flushRes.then === 'function') return flushRes.then(finish, finish);
    return finish();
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

  async moveFromMongo(source) {
    this._ensureAdapter();

    let rows = [];
    if (source && typeof source.all === 'function') rows = await source.all();
    else if (Array.isArray(source)) rows = source;
    else if (source && typeof source === 'object') rows = Object.values(source);

    for (const item of rows) {
      if (item && item.key !== undefined && item.value !== undefined) await this.set(item.key, item.value);
    }

    return true;
  }

  path(prefix) {
    return createScopedDb(this, prefix);
  }

  registerMigration(nameOrFn, fn) {
    if (typeof nameOrFn === 'function') {
      this.migrations.push({ name: nameOrFn.name || `migration_${this.migrations.length + 1}`, fn: nameOrFn });

      return true;
    };

    if (typeof nameOrFn !== 'string' || !nameOrFn.trim()) throw new TypeError('[mzrdb] Migration name must be a non-empty string.');
    if (typeof fn !== 'function') throw new TypeError('[mzrdb] Migration handler must be a function.');

    this.migrations.push({ name: nameOrFn, fn });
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

    return this._emitMutation(adapter.findAndUpdate(key, query, update), key, (resolved) => {
      if (Array.isArray(resolved) && resolved.length > 0) this.emit('set', { key, result: resolved });
    });
  }

  findAndDelete(key, query) {
    const adapter = this._ensureAdapter();

    return this._emitMutation(adapter.findAndDelete(key, query), key, (resolved) => {
      if (Array.isArray(resolved) && resolved.length > 0) this.emit('set', { key, result: resolved });
    });
  }

  findOneAndUpdate(key, query, update) {
    const adapter = this._ensureAdapter();

    return this._emitMutation(adapter.findOneAndUpdate(key, query, update), key, (resolved) => {
      this.emit('set', { key, result: resolved });
    });
  }

  findOneAndDelete(key, query) {
    const adapter = this._ensureAdapter();

    return this._emitMutation(adapter.findOneAndDelete(key, query), key, (resolved) => {
      this.emit('set', { key, result: resolved });
    });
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

  migrate(sourcePathOrMigrations, context = {}) {
    const adapter = this._ensureAdapter();

    if (Array.isArray(sourcePathOrMigrations)) {
      return (async () => {
        for (const migration of sourcePathOrMigrations) {
          if (typeof migration === 'function') await migration(this, context);
          else if (migration && typeof migration.fn === 'function') await migration.fn(this, context);
        }

        return true;
      })();
    };

    if (typeof sourcePathOrMigrations === 'string') {
      if (typeof adapter.migrate === 'function') return adapter.migrate(sourcePathOrMigrations);

      throw new Error('migrate(sourcePath) is only available with multifile-jsondb adapter');
    };

    if (this.migrations.length > 0) {
      const ctx = sourcePathOrMigrations && typeof sourcePathOrMigrations === 'object' ? sourcePathOrMigrations : context;

      return (async () => {
        for (const migration of this.migrations) {
          await migration.fn(this, ctx);
        }

        return true;
      })();
    };

    if (typeof adapter.migrate === 'function') return adapter.migrate(sourcePathOrMigrations);

    throw new Error('migrate() requires registered migrations or multifile-jsondb adapter');
  }
}

const ASYNC_METHODS = [
  'set', 'get', 'fetch', 'has', 'check', 'type', 'delete', 'del',
  'ensure', 'update', 'setMany', 'getMany', 'deleteMany',
  'ttl', 'persist', 'pruneExpired',
  'add', 'subtract', 'sub', 'push', 'unpush', 'delByPriority', 'setByPriority',
  'all', 'getAll', 'fetchAll', 'deleteAll', 'clear',
  'startsWith', 'endsWith', 'includes',
  'find', 'findOne', 'findAndUpdate', 'findAndDelete', 'findOneAndUpdate', 'findOneAndDelete',
];

for (const method of ASYNC_METHODS) {
  MZRdb.prototype[`${method}Async`] = async function (...args) {
    return await this[method](...args);
  };
}

function createScopedDb(db, prefix) {
  shared.splitSafeKey(prefix, db.seperator);

  const joinKey = (key) => {
    if (key === undefined || key === null || key === '') throw new TypeError(db._loadMessages().errors.blankName);

    return `${prefix}${db.seperator}${key}`;
  };

  const applyAllMode = (value, mode = 'all') => {
    const base = value && typeof value === 'object' ? value : (value === undefined ? {} : value);
    if (typeof mode !== 'string') return base;

    const normalized = mode.toLowerCase();
    if (normalized === 'all') return base;
    if (normalized === 'object') return base && typeof base === 'object' ? Object.entries(base) : [];
    if (normalized === 'keys') return base && typeof base === 'object' ? Object.keys(base) : [];
    if (normalized === 'values') return base && typeof base === 'object' ? Object.values(base) : [];

    return db.get(joinKey(mode));
  };

  const scoped = {
    set: (key, value, options) => db.set(joinKey(key), value, options),
    get: (key) => db.get(joinKey(key)),
    fetch: (key) => db.fetch(joinKey(key)),
    has: (key) => db.has(joinKey(key)),
    check: (key) => db.check(joinKey(key)),
    type: (key) => db.type(joinKey(key)),
    delete: (key) => db.delete(joinKey(key)),
    del: (key) => db.del(joinKey(key)),
    ensure: (key, defaultValue) => db.ensure(joinKey(key), defaultValue),
    update: (key, updater, options) => db.update(joinKey(key), updater, options),
    ttl: (key) => db.ttl(joinKey(key)),
    persist: (key) => db.persist(joinKey(key)),
    add: (key, value) => db.add(joinKey(key), value),
    subtract: (key, value) => db.subtract(joinKey(key), value),
    sub: (key, value) => db.sub(joinKey(key), value),
    push: (key, value) => db.push(joinKey(key), value),
    unpush: (key, value) => db.unpush(joinKey(key), value),
    delByPriority: (key, index) => db.delByPriority(joinKey(key), index),
    setByPriority: (key, value, index) => db.setByPriority(joinKey(key), value, index),
    find: (key, query, options) => db.find(joinKey(key), query, options),
    findOne: (key, query) => db.findOne(joinKey(key), query),
    findAndUpdate: (key, query, upd) => db.findAndUpdate(joinKey(key), query, upd),
    findAndDelete: (key, query) => db.findAndDelete(joinKey(key), query),
    findOneAndUpdate: (key, query, upd) => db.findOneAndUpdate(joinKey(key), query, upd),
    findOneAndDelete: (key, query) => db.findOneAndDelete(joinKey(key), query),
    setMany: (entries, options) => {
      const normalized = Array.isArray(entries) ? entries : Object.entries(entries || {});
      const prefixed = normalized.map(([k, v]) => [joinKey(k), v]);
      const res = db.setMany(prefixed, options);

      const mapBack = () => {
        const out = {};

        for (const [k] of normalized) {
          out[k] = res[joinKey(k)];
        }

        return out;
      };

      if (res && typeof res.then === 'function') {
        return res.then((resolved) => {
          const out = {};

          for (const [k] of normalized) {
            out[k] = resolved[joinKey(k)];
          }

          return out;
        });
      };

      return mapBack();
    },
    getMany: (keys) => {
      if (!Array.isArray(keys)) throw new TypeError('Keys must be an array.');

      const res = db.getMany(keys.map(joinKey));
      const mapBack = (resolved) => {
        const out = {};

        for (const k of keys) {
          out[k] = resolved[joinKey(k)];
        }

        return out;
      };

      if (res && typeof res.then === 'function') return res.then(mapBack);
      return mapBack(res);
    },
    deleteMany: (keys) => {
      if (!Array.isArray(keys)) throw new TypeError('Keys must be an array.');

      return db.deleteMany(keys.map(joinKey));
    },
    all: (mode = 'all') => {
      const res = db.get(prefix);
      if (res && typeof res.then === 'function') return res.then((val) => applyAllMode(val, mode));

      return applyAllMode(res, mode);
    },
    getAll: () => scoped.all('all'),
    fetchAll: () => scoped.all('all'),
    deleteAll: (key) => (key ? db.delete(joinKey(key)) : db.delete(prefix)),
    clear: (key) => scoped.deleteAll(key),
    startsWith: (p) => {
      const filterObj = (obj) => Object.keys(obj || {}).filter((k) => k.startsWith(p)).map((k) => ({ key: k, data: obj[k] }));
      const allRes = scoped.all('all');

      return allRes && typeof allRes.then === 'function' ? allRes.then(filterObj) : filterObj(allRes);
    },
    endsWith: (s) => {
      const filterObj = (obj) => Object.keys(obj || {}).filter((k) => k.endsWith(s)).map((k) => ({ key: k, data: obj[k] }));
      const allRes = scoped.all('all');

      return allRes && typeof allRes.then === 'function' ? allRes.then(filterObj) : filterObj(allRes);
    },
    includes: (sub) => {
      const filterObj = (obj) => Object.keys(obj || {}).filter((k) => k.includes(sub)).map((k) => ({ key: k, data: obj[k] }));
      const allRes = scoped.all('all');

      return allRes && typeof allRes.then === 'function' ? allRes.then(filterObj) : filterObj(allRes);
    },
    path: (child) => createScopedDb(db, joinKey(child)),
    on: (...args) => db.on(...args),
    once: (...args) => db.once(...args),
    off: (...args) => db.off(...args),
  };

  for (const method of ASYNC_METHODS) {
    if (typeof scoped[method] === 'function') scoped[`${method}Async`] = async (...args) => await scoped[method](...args);
  }

  return scoped;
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