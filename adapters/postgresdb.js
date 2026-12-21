'use strict';

const AsyncBaseAdapter = require('./AsyncBaseAdapter');
const shared = require('../functions/shared');

function sanitizeTableName(name) {
  const safe = String(name || 'mzrdb_kv').replace(/[^A-Za-z0-9_]/g, '');
  if (!safe) throw new TypeError('Invalid PostgreSQL table name.');

  return safe;
}

function createPgPool(options) {
  if (options.pool || options.client) return { pool: options.pool || options.client, isExternal: true };

  let pg;

  try {
    pg = require('pg');
  } catch {
    throw new Error("You must install 'pg' module to use the postgresdb adapter. (npm i pg)");
  }

  const Pool = pg.Pool || pg.Client;
  const pool = new Pool({
    connectionString: options.url || options.connectionString,
    host: options.host,
    port: options.port,
    user: options.user,
    password: options.password,
    database: options.database,
    ssl: options.ssl,
  });

  return { pool, isExternal: false };
}

class PostgresDB extends AsyncBaseAdapter {
  constructor(options = {}) {
    super(options);

    const { pool, isExternal } = createPgPool(options);

    this.pool = pool;
    this.isExternal = isExternal;
    this.tableName = sanitizeTableName(options.tableName || options.schema || options.dbName || 'mzrdb_kv');
    this._initialized = false;
    this._initPromise = null;
  }

  async _ensureTable(runner = this.pool) {
    if (this._initialized) return;

    if (!this._initPromise) {
      this._initPromise = runner
        .query(`
          CREATE TABLE IF NOT EXISTS "${this.tableName}" (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            expires_at BIGINT
          )
        `)
        .then(() => {
          this._initialized = true;
        })
        .finally(() => {
          this._initPromise = null;
        });
    };

    await this._initPromise;
  }

  async _query(sql, params = [], runner = this.pool) {
    await this._ensureTable(runner);

    return runner.query(sql, params);
  }

  async _pruneExpired(runner = this.pool) {
    await this._query(
      `DELETE FROM "${this.tableName}" WHERE expires_at IS NOT NULL AND expires_at <= $1`,
      [Date.now()],
      runner
    );
  }

  async set(key, data, options, runner = this.pool) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));
    if (data === undefined) throw new TypeError(this._err('blankData', 'Data is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const rootKey = parts[0];
    const ttlMs = options && typeof options === 'object' ? options.ttl : undefined;
    const expiresAt = ttlMs && Number.isFinite(ttlMs) && ttlMs > 0 ? Date.now() + Math.ceil(ttlMs) : null;

    let valueToStore = data;

    if (parts.length > 1) {
      const existingRoot = await this._readRoot(rootKey, runner);
      const rootObj = existingRoot && typeof existingRoot === 'object' ? existingRoot : {};

      shared.setNested(parts.slice(1).join(this.seperator), data, rootObj, this.seperator);
      valueToStore = rootObj;
    };

    await this._query(
      `
        INSERT INTO "${this.tableName}" (key, value, expires_at)
        VALUES ($1, $2, $3)
        ON CONFLICT (key) DO UPDATE
        SET value = EXCLUDED.value, expires_at = EXCLUDED.expires_at
      `,
      [rootKey, this._serialize(valueToStore), expiresAt],
      runner
    );

    return data;
  }

  async _readRoot(rootKey, runner = this.pool) {
    const res = await this._query(
      `SELECT value, expires_at FROM "${this.tableName}" WHERE key = $1`,
      [rootKey],
      runner
    );

    const row = res && res.rows && res.rows[0];
    if (!row) return undefined;

    if (row.expires_at !== null && row.expires_at !== undefined && Number(row.expires_at) <= Date.now()) {
      await this._query(`DELETE FROM "${this.tableName}" WHERE key = $1`, [rootKey], runner);

      return undefined;
    };

    return this._deserialize(row.value);
  }

  async get(key, runner = this.pool) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const rootValue = await this._readRoot(parts[0], runner);

    if (parts.length === 1) return rootValue;
    return shared.getNested(rootValue, this.seperator, ...parts.slice(1));
  }

  async delete(key, runner = this.pool) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    if (parts.length === 1) {
      const res = await this._query(`DELETE FROM "${this.tableName}" WHERE key = $1`, [parts[0]], runner);

      return Boolean(res && res.rowCount > 0);
    };

    const rootObj = await this._readRoot(parts[0], runner);
    if (!rootObj || typeof rootObj !== 'object') return false;

    const removed = shared.removeNested(rootObj, parts.slice(1), this.seperator);
    if (!removed) return false;

    if (shared.isPlainObject(rootObj) && Object.keys(rootObj).length === 0) await this._query(`DELETE FROM "${this.tableName}" WHERE key = $1`, [parts[0]], runner);
    else await this.set(parts[0], rootObj, undefined, runner);

    return true;
  }

  async ttl(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const res = await this._query(`SELECT expires_at FROM "${this.tableName}" WHERE key = $1`, [parts[0]]);

    const row = res && res.rows && res.rows[0];
    if (!row || row.expires_at === null || row.expires_at === undefined) return null;

    const remaining = Number(row.expires_at) - Date.now();
    if (remaining <= 0) {
      await this.delete(parts[0]);

      return 0;
    };

    return remaining;
  }

  async persist(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const res = await this._query(
      `UPDATE "${this.tableName}" SET expires_at = NULL WHERE key = $1 AND expires_at IS NOT NULL`,
      [parts[0]]
    );

    return Boolean(res && res.rowCount > 0);
  }

  async pruneExpired() {
    const res = await this._query(
      `DELETE FROM "${this.tableName}" WHERE expires_at IS NOT NULL AND expires_at <= $1`,
      [Date.now()]
    );

    return res && typeof res.rowCount === 'number' ? res.rowCount : 0;
  }

  async getAllData() {
    await this._pruneExpired();

    const res = await this._query(`SELECT key, value FROM "${this.tableName}"`);
    const out = {};

    for (const row of (res && res.rows) || []) {
      out[row.key] = this._deserialize(row.value);
    }

    return out;
  }

  async deleteAll() {
    await this._query(`DELETE FROM "${this.tableName}"`);

    return true;
  }

  async transaction(fn) {
    if (typeof fn !== 'function') throw new TypeError('Transaction callback must be a function.');

    const client = typeof this.pool.connect === 'function' ? await this.pool.connect() : this.pool;
    const shouldRelease = typeof client.release === 'function';

    try {
      await this._ensureTable(client);
      await client.query('BEGIN');

      const result = await fn(this);

      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');

      throw err;
    } finally {
      if (shouldRelease) client.release();
    }
  }

  async connection() {
    await this._query('SELECT 1');

    return true;
  }

  async disconnect() {
    if (!this.isExternal && typeof this.pool.end === 'function') await this.pool.end();

    return true;
  }

  async close() {
    return this.disconnect();
  }
}

module.exports = PostgresDB;