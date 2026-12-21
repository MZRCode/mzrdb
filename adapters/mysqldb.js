'use strict';

const AsyncBaseAdapter = require('./AsyncBaseAdapter');
const shared = require('../functions/shared');

function createMysqlPool(options) {
  if (options.pool || options.client) return { pool: options.pool || options.client, isExternal: true };

  let mysql;

  try {
    mysql = require('mysql2/promise');
  } catch {
    throw new Error("You must install 'mysql2' module to use the mysqldb adapter. (npm i mysql2)");
  }

  const uri = options.url || options.connectionString;
  const pool = uri
    ? mysql.createPool(uri)
    : mysql.createPool({
      host: options.host || 'localhost',
      port: options.port || 3306,
      user: options.user,
      password: options.password,
      database: options.database,
      waitForConnections: options.waitForConnections !== false,
      connectionLimit: options.connectionLimit || 10,
      queueLimit: options.queueLimit || 0,
      ssl: options.ssl,
      ...(options.mysqlOptions || {}),
    });

  return { pool, isExternal: false };
}

class MySQLDB extends AsyncBaseAdapter {
  constructor(options = {}) {
    super(options);

    const { pool, isExternal } = createMysqlPool(options);

    this.pool = pool;
    this.isExternal = isExternal;
    this.tableName = shared.sanitizeSqlIdentifier(options.table || options.tableName || options.schema || options.dbName || 'mzrdb_kv', 'mzrdb_kv');
    this._initialized = false;
    this._initPromise = null;
  }

  async _ensureTable(runner = this.pool) {
    if (this._initialized) return;

    if (!this._initPromise) {
      this._initPromise = runner
        .query(`
          CREATE TABLE IF NOT EXISTS \`${this.tableName}\` (
            \`key\` VARCHAR(191) NOT NULL PRIMARY KEY,
            \`value\` LONGTEXT NOT NULL,
            \`expires_at\` BIGINT NULL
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

    const res = await runner.query(sql, params);
    return Array.isArray(res) ? res[0] : (res && res.rows ? res.rows : res);
  }

  async _readRootRow(rootKey, runner = this.pool) {
    const rows = await this._query(
      `SELECT \`value\`, \`expires_at\` FROM \`${this.tableName}\` WHERE \`key\` = ? LIMIT 1`,
      [rootKey],
      runner
    );

    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) return undefined;

    if (row.expires_at !== null && row.expires_at !== undefined && Number(row.expires_at) <= Date.now()) {
      await this._query(`DELETE FROM \`${this.tableName}\` WHERE \`key\` = ?`, [rootKey], runner);

      this._emitExpire(rootKey);

      return undefined;
    };

    return {
      value: this._deserialize(row.value),
      expiresAt: row.expires_at !== null && row.expires_at !== undefined ? Number(row.expires_at) : null,
    };
  }

  async _writeRootRow(rootKey, value, expiresAt, runner = this.pool) {
    const payload = this.noBlankData && shared.isPlainObject(value)
      ? shared.removeEmptyData(value)
      : value;

    await this._query(
      `
        INSERT INTO \`${this.tableName}\` (\`key\`, \`value\`, \`expires_at\`)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`), \`expires_at\` = VALUES(\`expires_at\`)
      `,
      [rootKey, this._serialize(payload), expiresAt],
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
        const existing = await this._readRootRow(rootKey, runner);

        if (existing) expiresAt = existing.expiresAt;
      };
    } else {
      const existing = await this._readRootRow(rootKey, runner);
      const rootObj = existing && typeof existing.value === 'object' && existing.value !== null
        ? existing.value
        : {};

      shared.setNested(parts.slice(1).join(this.seperator), clonedData, rootObj, this.seperator);
      valueToStore = rootObj;
      expiresAt = hasTtl ? shared.resolveExpiresAt(options.ttl) : (existing ? existing.expiresAt : null);
    };

    await this._writeRootRow(rootKey, valueToStore, expiresAt, runner);
    return shared.cloneValue(clonedData);
  }

  async get(key, runner = this.pool) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);

    const row = await this._readRootRow(parts[0], runner);
    if (!row) return undefined;

    if (parts.length === 1) return shared.cloneValue(row.value);
    return shared.cloneValue(shared.getNested(row.value, this.seperator, ...parts.slice(1)));
  }

  async delete(key, runner = this.pool) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    if (parts.length === 1) {
      const info = await this._query(`DELETE FROM \`${this.tableName}\` WHERE \`key\` = ?`, [parts[0]], runner);

      return Boolean(info && (info.affectedRows > 0 || info.rowCount > 0));
    };

    const existing = await this._readRootRow(parts[0], runner);
    if (!existing || !existing.value || typeof existing.value !== 'object') return false;

    const rootObj = existing.value;
    const removed = shared.removeNested(rootObj, parts.slice(1), this.seperator);
    if (!removed) return false;

    if (this.noBlankData) shared.removeEmptyData(rootObj);
    if (shared.isPlainObject(rootObj) && Object.keys(rootObj).length === 0) await this._query(`DELETE FROM \`${this.tableName}\` WHERE \`key\` = ?`, [parts[0]], runner);
    else await this._writeRootRow(parts[0], rootObj, existing.expiresAt, runner);

    return true;
  }

  async ttl(key) {
    if (!key) throw new TypeError(this._err('blankName', 'Key is required.'));

    const parts = shared.splitSafeKey(key, this.seperator);
    const rows = await this._query(
      `SELECT \`expires_at\` FROM \`${this.tableName}\` WHERE \`key\` = ? LIMIT 1`,
      [parts[0]]
    );

    const row = Array.isArray(rows) ? rows[0] : null;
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
    const info = await this._query(
      `UPDATE \`${this.tableName}\` SET \`expires_at\` = NULL WHERE \`key\` = ? AND \`expires_at\` IS NOT NULL`,
      [parts[0]]
    );

    return Boolean(info && (info.affectedRows > 0 || info.rowCount > 0));
  }

  async pruneExpired() {
    const now = Date.now();
    const expiredRows = await this._query(
      `SELECT \`key\` FROM \`${this.tableName}\` WHERE \`expires_at\` IS NOT NULL AND \`expires_at\` <= ?`,
      [now]
    );

    if (!Array.isArray(expiredRows) || expiredRows.length === 0) return 0;

    await this._query(
      `DELETE FROM \`${this.tableName}\` WHERE \`expires_at\` IS NOT NULL AND \`expires_at\` <= ?`,
      [now]
    );

    for (const row of expiredRows) {
      if (row && row.key) this._emitExpire(row.key);
    }

    return expiredRows.length;
  }

  async getAllData() {
    await this.pruneExpired();

    const rows = await this._query(`SELECT \`key\`, \`value\` FROM \`${this.tableName}\``);
    const out = {};

    for (const row of (Array.isArray(rows) ? rows : [])) {
      out[row.key] = this._deserialize(row.value);
    }

    return out;
  }

  async deleteAll() {
    await this._query(`DELETE FROM \`${this.tableName}\``);

    return true;
  }

  async transaction(fn) {
    if (typeof fn !== 'function') throw new TypeError('Transaction callback must be a function.');

    const conn = typeof this.pool.getConnection === 'function' ? await this.pool.getConnection() : this.pool;
    const shouldRelease = typeof conn.release === 'function';

    try {
      await this._ensureTable(conn);

      if (typeof conn.beginTransaction === 'function') await conn.beginTransaction();
      else await conn.query('BEGIN');

      const result = await fn(this);

      if (typeof conn.commit === 'function') await conn.commit();
      else await conn.query('COMMIT');

      return result;
    } catch (err) {
      if (typeof conn.rollback === 'function') await conn.rollback();
      else await conn.query('ROLLBACK');

      throw err;
    } finally {
      if (shouldRelease) conn.release();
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

module.exports = MySQLDB;