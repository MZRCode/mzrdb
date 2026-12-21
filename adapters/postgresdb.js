'use strict';

const AsyncBaseAdapter = require('./AsyncBaseAdapter');
const shared = require('../functions/shared');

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
    this.tableName = shared.sanitizeSqlIdentifier(options.tableName || options.schema || options.dbName || 'mzrdb_kv', 'mzrdb_kv');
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
    const hasTtl = options && typeof options === 'object' && options.ttl !== undefined && options.ttl !== null;
    const keepTtl = Boolean(options && typeof options === 'object' && options.keepTtl);
    const clonedData = shared.cloneValue(data);

    let valueToStore = clonedData;
    let expiresAt = null;

    if (parts.length === 1) {
      if (hasTtl) expiresAt = shared.resolveExpiresAt(options.ttl);
      else if (keepTtl) {
        const existingRow = await this._readRootRow(rootKey, runner);

        if (existingRow) expiresAt = existingRow.expiresAt;
      };
    } else {
      const existingRow = await this._readRootRow(rootKey, runner);
      const rootObj = existingRow && typeof existingRow.value === 'object' && existingRow.value !== null
        ? existingRow.value
        : {};

      shared.setNested(parts.slice(1).join(this.seperator), clonedData, rootObj, this.seperator);
      valueToStore = rootObj;
      expiresAt = hasTtl ? shared.resolveExpiresAt(options.ttl) : (existingRow ? existingRow.expiresAt : null);
    };

    const payload = this.noBlankData && shared.isPlainObject(valueToStore)
      ? shared.removeEmptyData(valueToStore)
      : valueToStore;

    await this._query(
      `
        INSERT INTO "${this.tableName}" (key, value, expires_at)
        VALUES ($1, $2, $3)
        ON CONFLICT (key) DO UPDATE
        SET value = EXCLUDED.value, expires_at = EXCLUDED.expires_at
      `,
      [rootKey, this._serialize(payload), expiresAt],
      runner
    );

    return shared.cloneValue(clonedData);
  }

  async _readRootRow(rootKey, runner = this.pool) {
    const res = await this._query(
      `SELECT value, expires_at FROM "${this.tableName}" WHERE key = $1`,
      [rootKey],
      runner
    );

    const row = res && res.rows && res.rows[0];
    if (!row) return undefined;

    if (row.expires_at !== null && row.expires_at !== undefined && Number(row.expires_at) <= Date.now()) {
      await this._query(`DELETE FROM "${this.tableName}" WHERE key = $1`, [rootKey], runner);

      this._emitExpire(rootKey);

      return undefined;
    };

    return {
      value: this._deserialize(row.value),
      expiresAt: row.expires_at !== null && row.expires_at !== undefined ? Number(row.expires_at) : null,
    };
  }

  async _readRoot(rootKey, runner = this.pool) {
    const row = await this._readRootRow(rootKey, runner);

    return row ? row.value : undefined;
  }

  async get(key, runner = this.pool) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const rootValue = await this._readRoot(parts[0], runner);

    if (parts.length === 1) return shared.cloneValue(rootValue);
    return shared.cloneValue(shared.getNested(rootValue, this.seperator, ...parts.slice(1)));
  }

  async delete(key, runner = this.pool) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    if (parts.length === 1) {
      const res = await this._query(`DELETE FROM "${this.tableName}" WHERE key = $1`, [parts[0]], runner);

      return Boolean(res && res.rowCount > 0);
    };

    const existingRow = await this._readRootRow(parts[0], runner);
    if (!existingRow || !existingRow.value || typeof existingRow.value !== 'object') return false;

    const rootObj = existingRow.value;
    const removed = shared.removeNested(rootObj, parts.slice(1), this.seperator);
    if (!removed) return false;

    if (this.noBlankData) shared.removeEmptyData(rootObj);
    if (shared.isPlainObject(rootObj) && Object.keys(rootObj).length === 0) {
      await this._query(`DELETE FROM "${this.tableName}" WHERE key = $1`, [parts[0]], runner);
    } else {
      await this._query(
        `
          INSERT INTO "${this.tableName}" (key, value, expires_at)
          VALUES ($1, $2, $3)
          ON CONFLICT (key) DO UPDATE
          SET value = EXCLUDED.value, expires_at = EXCLUDED.expires_at
        `,
        [parts[0], this._serialize(rootObj), existingRow.expiresAt],
        runner
      );
    };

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

      this._emitExpire(parts[0]);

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
      `DELETE FROM "${this.tableName}" WHERE expires_at IS NOT NULL AND expires_at <= $1 RETURNING key`,
      [Date.now()]
    );

    if (res && Array.isArray(res.rows) && res.rows.length > 0) {
      for (const row of res.rows) {
        if (row && row.key) this._emitExpire(row.key);
      }

      return res.rows.length;
    };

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