'use strict';

const AsyncBaseAdapter = require('./AsyncBaseAdapter');
const shared = require('../functions/shared');

function encodeFirebaseKey(key) {
  return encodeURIComponent(String(key)).replace(/[.$#[\]/]/g, (ch) =>
    `%${ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`
  );
}

function decodeFirebaseKey(key) {
  return decodeURIComponent(String(key));
}

function sanitizeBasePath(rawPath) {
  const cleaned = String(rawPath || 'mzrdb').replace(/^\/+|\/+$/g, '');
  if (!cleaned || cleaned.split('/').some((seg) => !seg || seg === '..' || seg === '.')) throw new TypeError(`Invalid Firebase base path "${rawPath}".`);

  return cleaned;
}

class FirebaseDB extends AsyncBaseAdapter {
  constructor(options = {}) {
    super(options);

    this.options = options;
    this.basePath = sanitizeBasePath(options.path || options.ref || options.basePath || options.dbName || 'mzrdb');
    this.ttlNode = options.ttlKey || '__mzrdb_ttl';
    this.admin = options.admin || null;
    this.app = options.app || null;
    this.database = options.database || null;
    this.isExternal = Boolean(options.database || options.app);
    this._initPromise = null;
  }

  async _init() {
    if (this.database) return this.database;

    if (!this._initPromise) {
      this._initPromise = (async () => {
        if (!this.app) {
          if (!this.admin) {
            try {
              this.admin = require('firebase-admin');
            } catch {
              throw new Error("You must install 'firebase-admin' module to use the firebasedb adapter. (npm i firebase-admin)");
            }
          };

          const existingApps = typeof this.admin.getApps === 'function'
            ? this.admin.getApps()
            : (Array.isArray(this.admin.apps) ? this.admin.apps : []);

          const emulatorHost = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
          const databaseURL = this.options.databaseURL
            || this.options.url
            || (emulatorHost ? `http://${emulatorHost}/?ns=mzrdb-default` : undefined);

          const appConfig = { databaseURL };
          const certFn = typeof this.admin.cert === 'function'
            ? this.admin.cert
            : this.admin.credential && this.admin.credential.cert;

          const adcFn = typeof this.admin.applicationDefault === 'function'
            ? this.admin.applicationDefault
            : this.admin.credential && this.admin.credential.applicationDefault;

          if (this.options.credential) appConfig.credential = this.options.credential;
          else if (this.options.serviceAccount && typeof certFn === 'function') appConfig.credential = certFn(this.options.serviceAccount);
          else if (!emulatorHost && typeof adcFn === 'function') appConfig.credential = adcFn();

          this.app = existingApps[0] || this.admin.initializeApp(appConfig);
        };

        if (typeof this.app.database === 'function') {
          this.database = this.app.database();
        } else {
          const { getDatabase } = require('firebase-admin/database');

          this.database = getDatabase(this.app);
        };

        return this.database;
      })().finally(() => {
        this._initPromise = null;
      });
    };

    return this._initPromise;
  }

  _ref(rootKey) {
    return this.database.ref(`${this.basePath}/${encodeFirebaseKey(rootKey)}`);
  }

  async _readRawRoot(rootKey) {
    await this._init();

    const snap = await this._ref(rootKey).once('value');
    const exists = typeof snap.exists === 'function' ? snap.exists() : snap.val() !== undefined && snap.val() !== null;
    if (!exists) return undefined;

    const raw = snap.val();
    if (this.encryptionKey) return this._deserialize(raw);

    return shared.cloneValue(raw);
  }

  async _writeRawRoot(rootKey, value) {
    await this._init();

    const payload = this.noBlankData && shared.isPlainObject(value)
      ? shared.removeEmptyData(shared.cloneValue(value))
      : value;

    const stored = this.encryptionKey ? this._serialize(payload) : payload;
    await this._ref(rootKey).set(stored);
  }

  async _deleteRawRoot(rootKey) {
    await this._init();
    await this._ref(rootKey).remove();
  }

  async _readTtlMap() {
    await this._init();

    const snap = await this._ref(this.ttlNode).once('value');
    const exists = typeof snap.exists === 'function' ? snap.exists() : snap.val() !== undefined && snap.val() !== null;
    if (!exists) return {};

    const raw = snap.val();

    const decodedObj = this.encryptionKey ? this._deserialize(raw) : raw;
    if (!decodedObj || typeof decodedObj !== 'object') return {};

    const map = {};

    for (const [encodedKey, expiresAt] of Object.entries(decodedObj)) {
      if (typeof expiresAt === 'number' && Number.isFinite(expiresAt)) map[decodeFirebaseKey(encodedKey)] = expiresAt;
    }

    return map;
  }

  async _writeTtlMap(ttlMap) {
    await this._init();

    const keys = Object.keys(ttlMap || {});
    if (keys.length === 0) {
      await this._ref(this.ttlNode).remove();

      return;
    };

    const encoded = {};

    for (const k of keys) {
      encoded[encodeFirebaseKey(k)] = ttlMap[k];
    }

    const stored = this.encryptionKey ? this._serialize(encoded) : encoded;
    await this._ref(this.ttlNode).set(stored);
  }

  async _deleteRawKey(key) {
    const parts = shared.splitSafeKey(key, this.seperator);
    if (parts.length === 1) {
      const existing = await this._readRawRoot(parts[0]);
      if (existing === undefined) return false;

      await this._deleteRawRoot(parts[0]);
      return true;
    };

    const rootObj = await this._readRawRoot(parts[0]);
    if (!rootObj || typeof rootObj !== 'object') return false;

    const removed = shared.removeNested(rootObj, parts.slice(1), this.seperator);
    if (!removed) return false;

    if (this.noBlankData) shared.removeEmptyData(rootObj);
    if (shared.isPlainObject(rootObj) && Object.keys(rootObj).length === 0) await this._deleteRawRoot(parts[0]);
    else await this._writeRawRoot(parts[0], rootObj);

    return true;
  }

  async _pruneMatching(targetKey = null) {
    const ttlMap = await this._readTtlMap();

    const keys = Object.keys(ttlMap);
    if (keys.length === 0) return 0;

    const now = Date.now();
    const expired = [];

    for (const entryKey of keys) {
      if (now < ttlMap[entryKey]) continue;

      if (!targetKey || entryKey === targetKey || entryKey.startsWith(`${targetKey}${this.seperator}`) || targetKey.startsWith(`${entryKey}${this.seperator}`)) expired.push(entryKey);
    }

    if (expired.length === 0) return 0;

    for (const expiredKey of expired) {
      delete ttlMap[expiredKey];

      await this._deleteRawKey(expiredKey);
      this._emitExpire(expiredKey);
    }

    await this._writeTtlMap(ttlMap);
    return expired.length;
  }

  async set(key, data, options) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const clonedData = shared.cloneValue(data);

    if (parts.length === 1) {
      await this._writeRawRoot(parts[0], clonedData);
    } else {
      const existing = await this._readRawRoot(parts[0]);
      const rootObj = existing && typeof existing === 'object' && existing !== null ? existing : {};

      shared.setNested(parts.slice(1).join(this.seperator), clonedData, rootObj, this.seperator);

      await this._writeRawRoot(parts[0], rootObj);
    };

    const hasTtl = options && typeof options === 'object' && options.ttl !== undefined && options.ttl !== null;
    const keepTtl = Boolean(options && typeof options === 'object' && options.keepTtl);

    if (hasTtl || !keepTtl) {
      const ttlMap = await this._readTtlMap();
      const prevHad = Object.prototype.hasOwnProperty.call(ttlMap, key);

      if (hasTtl) {
        ttlMap[key] = shared.resolveExpiresAt(options.ttl);

        await this._writeTtlMap(ttlMap);
      } else if (prevHad) {
        delete ttlMap[key];

        await this._writeTtlMap(ttlMap);
      };
    };

    return shared.cloneValue(clonedData);
  }

  async get(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    await this._pruneMatching(key);

    const parts = shared.splitSafeKey(key, this.seperator);

    const rootValue = await this._readRawRoot(parts[0]);
    if (rootValue === undefined) return undefined;

    if (parts.length === 1) return shared.cloneValue(rootValue);
    return shared.cloneValue(shared.getNested(rootValue, this.seperator, ...parts.slice(1)));
  }

  async delete(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const ttlMap = await this._readTtlMap();
    const prefix = `${key}${this.seperator}`;
    let ttlChanged = false;

    for (const k of Object.keys(ttlMap)) {
      if (k === key || k.startsWith(prefix)) {
        delete ttlMap[k];

        ttlChanged = true;
      };
    }

    if (ttlChanged) await this._writeTtlMap(ttlMap);
    return this._deleteRawKey(key);
  }

  async ttl(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    shared.splitSafeKey(key, this.seperator);

    const ttlMap = await this._readTtlMap();
    if (!Object.prototype.hasOwnProperty.call(ttlMap, key)) return null;

    const remaining = ttlMap[key] - Date.now();
    if (remaining <= 0) {
      delete ttlMap[key];

      await this._writeTtlMap(ttlMap);
      await this._deleteRawKey(key);
      this._emitExpire(key);

      return 0;
    };

    return remaining;
  }

  async persist(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    shared.splitSafeKey(key, this.seperator);

    const ttlMap = await this._readTtlMap();
    if (!Object.prototype.hasOwnProperty.call(ttlMap, key)) return false;

    delete ttlMap[key];

    await this._writeTtlMap(ttlMap);
    return true;
  }

  async pruneExpired() {
    return this._pruneMatching(null);
  }

  async getAllData() {
    await this._init();
    await this._pruneMatching(null);

    const snap = await this.database.ref(this.basePath).once('value');
    const exists = typeof snap.exists === 'function' ? snap.exists() : snap.val() !== undefined && snap.val() !== null;
    const raw = exists ? snap.val() : {};
    const out = {};

    for (const [encodedKey, val] of Object.entries(raw || {})) {
      const decodedKey = decodeFirebaseKey(encodedKey);
      if (decodedKey === this.ttlNode) continue;

      out[decodedKey] = this.encryptionKey ? this._deserialize(val) : shared.cloneValue(val);
    }

    return out;
  }

  async deleteAll() {
    await this._init();
    await this.database.ref(this.basePath).remove();

    return true;
  }

  async connection() {
    await this._init();
    await this.database.ref(this.basePath).once('value');

    return true;
  }

  async disconnect() {
    if (this.database && typeof this.database.goOffline === 'function' && !this.isExternal) this.database.goOffline();

    return true;
  }

  async close() {
    return this.disconnect();
  }
}

module.exports = FirebaseDB;