'use strict';

const AsyncBaseAdapter = require('./AsyncBaseAdapter');
const shared = require('../functions/shared');

function createRedisClient(options) {
  if (options.client) return { client: options.client, driver: 'custom' };

  try {
    const Redis = require('ioredis');

    const client = options.url
      ? new Redis(options.url, options.redisOptions || {})
      : new Redis({
        host: options.host || '127.0.0.1',
        port: options.port || 6379,
        password: options.password,
        db: options.db || 0,
        ...(options.redisOptions || {}),
      });

    return { client, driver: 'ioredis' };
  } catch { } // Fall back to official 'redis' v4+ client

  try {
    const redis = require('redis');

    const client = redis.createClient({
      url: options.url,
      socket: options.url ? undefined : { host: options.host || '127.0.0.1', port: options.port || 6379 },
      password: options.password,
      database: options.db || 0,
      ...(options.redisOptions || {}),
    });

    return { client, driver: 'redis' };
  } catch {
    throw new Error("You must install 'ioredis' or 'redis' module to use the redisdb adapter. (npm i ioredis)");
  }
}

class RedisDB extends AsyncBaseAdapter {
  constructor(options = {}) {
    super(options);

    const { client, driver } = createRedisClient(options);

    this.client = client;
    this.driver = driver;
    this.prefix = options.prefix !== undefined ? String(options.prefix) : `${options.dbName || 'mzrdb'}:`;
    this._connectPromise = null;
  }

  async _ready() {
    if (this.driver === 'redis' && !this.client.isOpen && typeof this.client.connect === 'function') {
      if (!this._connectPromise) {
        this._connectPromise = this.client.connect().finally(() => {
          this._connectPromise = null;
        });
      };

      await this._connectPromise;
    };

    return this.client;
  }

  _prefixedKey(rootKey) {
    return `${this.prefix}${rootKey}`;
  }

  async _setRaw(redisKey, payload, ttlMs) {
    const client = await this._ready();

    if (ttlMs && Number.isFinite(ttlMs) && ttlMs > 0) {
      if (this.driver === 'redis') await client.set(redisKey, payload, { PX: Math.ceil(ttlMs) });
      else await client.set(redisKey, payload, 'PX', Math.ceil(ttlMs));

      return;
    };

    await client.set(redisKey, payload);
  }

  async _keysWithPrefix() {
    const client = await this._ready();
    const pattern = `${this.prefix}*`;

    if (typeof client.keys === 'function') return client.keys(pattern);
    return [];
  }

  async set(key, data, options) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const rootKey = parts[0];
    const redisKey = this._prefixedKey(rootKey);
    const ttlMs = options && typeof options === 'object' ? options.ttl : undefined;

    if (parts.length === 1) {
      await this._setRaw(redisKey, this._serialize(data), ttlMs);

      return data;
    };

    const client = await this._ready();
    const existingRaw = await client.get(redisKey);
    const existing = existingRaw ? this._deserialize(existingRaw) : {};
    const rootObj = existing && typeof existing === 'object' ? existing : {};

    shared.setNested(parts.slice(1).join(this.seperator), data, rootObj, this.seperator);

    await this._setRaw(redisKey, this._serialize(rootObj), ttlMs);
    return data;
  }

  async get(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const client = await this._ready();

    const raw = await client.get(this._prefixedKey(parts[0]));
    if (raw === null || raw === undefined) return undefined;

    const rootValue = this._deserialize(raw);
    if (parts.length === 1) return rootValue;

    return shared.getNested(rootValue, this.seperator, ...parts.slice(1));
  }

  async delete(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const client = await this._ready();
    const redisKey = this._prefixedKey(parts[0]);

    if (parts.length === 1) {
      const removed = await client.del(redisKey);

      return Number(removed) > 0;
    };

    const raw = await client.get(redisKey);
    if (raw === null || raw === undefined) return false;

    const rootObj = this._deserialize(raw);
    if (!rootObj || typeof rootObj !== 'object') return false;

    const removed = shared.removeNested(rootObj, parts.slice(1), this.seperator);
    if (!removed) return false;

    if (shared.isPlainObject(rootObj) && Object.keys(rootObj).length === 0) await client.del(redisKey);
    else await this._setRaw(redisKey, this._serialize(rootObj));

    return true;
  }

  async ttl(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const client = await this._ready();

    if (typeof client.pttl === 'function') {
      const ms = await client.pttl(this._prefixedKey(parts[0]));

      return ms >= 0 ? ms : null;
    };

    if (typeof client.pTTL === 'function') {
      const ms = await client.pTTL(this._prefixedKey(parts[0]));

      return ms >= 0 ? ms : null;
    };

    return null;
  }

  async persist(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const client = await this._ready();

    if (typeof client.persist === 'function') return Boolean(await client.persist(this._prefixedKey(parts[0])));
    return false;
  }

  async getAllData() {
    const client = await this._ready();
    const keys = await this._keysWithPrefix();
    const out = {};

    for (const fullKey of keys) {
      const raw = await client.get(fullKey);

      if (raw !== null && raw !== undefined) out[fullKey.slice(this.prefix.length)] = this._deserialize(raw);
    }

    return out;
  }

  async deleteAll() {
    const client = await this._ready();
    const keys = await this._keysWithPrefix();

    if (keys.length > 0) await client.del(...keys);
    return true;
  }

  async connection() {
    const client = await this._ready();
    if (typeof client.ping === 'function') await client.ping();

    return true;
  }

  async disconnect() {
    if (typeof this.client.quit === 'function') await this.client.quit();
    else if (typeof this.client.disconnect === 'function') await this.client.disconnect();

    return true;
  }

  async close() {
    return this.disconnect();
  }
}

module.exports = RedisDB;