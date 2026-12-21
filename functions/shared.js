'use strict';

const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);
const derivedKeyCache = new Map();

/**
 * Checks deep structural equality between two JSON-like values.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
function deepEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;

  return keysA.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
}

/**
 * Returns a deep clone so callers cannot mutate in-memory caches/stores by reference.
 * @template T
 * @param {T} value
 * @returns {T}
 */
function cloneValue(value) {
  if (value === null || typeof value !== 'object') return value;

  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value));
  }
}

/**
 * Converts a TTL duration (positive ms) or Date into an epoch expiration timestamp in ms.
 * @param {number | Date} ttl
 * @returns {number}
 */
function resolveExpiresAt(ttl) {
  if (ttl instanceof Date) {
    const ts = ttl.getTime();

    if (!Number.isFinite(ts)) throw new TypeError('[mzrdb] TTL Date must be a valid Date.');

    return ts;
  };

  if (typeof ttl !== 'number' || !Number.isFinite(ttl) || ttl <= 0) throw new TypeError('[mzrdb] TTL must be a positive number of milliseconds or a Date.');
  return Date.now() + Math.ceil(ttl);
}

/**
 * Sanitizes a SQL table identifier to alphanumeric and underscore characters.
 * @param {string} name
 * @param {string} [fallback='mzrdb_kv']
 * @returns {string}
 */
function sanitizeSqlIdentifier(name, fallback = 'mzrdb_kv') {
  const safe = String(name || fallback).replace(/[^A-Za-z0-9_]/g, '');
  if (!safe) throw new TypeError('Invalid SQL table name.');

  return safe;
}

/**
 * Checks whether a key segment is safe from prototype pollution.
 * @param {string} segment
 * @returns {boolean}
 */
function isSafeSegment(segment) {
  return typeof segment === 'string' && segment.length > 0 && !FORBIDDEN_SEGMENTS.has(segment);
}

/**
 * Splits a key path and validates every segment against prototype pollution.
 * @param {string} key
 * @param {string} separator
 * @returns {string[]}
 */
function splitSafeKey(key, separator = '.') {
  if (typeof key !== 'string' || key.length === 0) throw new TypeError('Key must be a non-empty string.');

  const parts = separator ? key.split(separator) : [key];

  for (const part of parts) {
    if (FORBIDDEN_SEGMENTS.has(part)) throw new TypeError(`Unsafe key segment "${part}" is not allowed.`);
  }

  return parts;
}

/**
 * Resolves a child filename inside a base directory and rejects path traversal.
 * @param {string} baseDir
 * @param {string} childName
 * @param {string} extension
 * @returns {string}
 */
function resolveSafeFilePath(baseDir, childName, extension = '.json') {
  const safeBase = path.resolve(baseDir);
  const fileName = extension && !childName.endsWith(extension) ? `${childName}${extension}` : childName;
  const targetPath = path.resolve(safeBase, fileName);

  const relative = path.relative(safeBase, targetPath);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new TypeError(`Unsafe path "${childName}" resolves outside database folder.`);

  return targetPath;
}

/**
 * Ensures an integer/non-prototype plain object check.
 * @param {unknown} value
 * @returns {boolean}
 */
function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;

  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Sets a nested property safely on an object.
 * @param {string} keyPath
 * @param {unknown} value
 * @param {Record<string, any>} obj
 * @param {string} separator
 */
function setNested(keyPath, value, obj, separator = '.') {
  const parts = splitSafeKey(keyPath, separator);
  let current = obj;

  for (let i = 0; i < parts.length - 1; i += 1) {
    const elem = parts[i];
    if (typeof current[elem] !== 'object' || current[elem] === null) current[elem] = {};

    current = current[elem];
  }

  current[parts[parts.length - 1]] = value;
}

/**
 * Reads a nested property safely without traversing Object.prototype properties.
 * @param {Record<string, any>} obj
 * @param {string} separator
 * @param {...string} parts
 * @returns {unknown}
 */
function getNested(obj, separator = '.', ...parts) {
  let current = obj;

  for (const key of parts) {
    if (FORBIDDEN_SEGMENTS.has(key)) throw new TypeError(`Unsafe key segment "${key}" is not allowed.`);
    if (current === undefined || current === null || typeof current !== 'object') return undefined;
    if (!Object.prototype.hasOwnProperty.call(current, key)) return undefined;

    current = current[key];
  }

  return current;
}

/**
 * Removes a nested property safely from an object.
 * @param {Record<string, any>} obj
 * @param {string | string[]} keyPath
 * @param {string} separator
 * @returns {boolean}
 */
function removeNested(obj, keyPath, separator = '.') {
  if (!obj || !keyPath) return false;

  const parts = Array.isArray(keyPath) ? [...keyPath] : splitSafeKey(keyPath, separator);

  let current = obj;

  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];

    if (FORBIDDEN_SEGMENTS.has(part)) throw new TypeError(`Unsafe key segment "${part}" is not allowed.`);
    if (!current || typeof current !== 'object' || !Object.prototype.hasOwnProperty.call(current, part)) return false;

    current = current[part];
  }

  const lastKey = parts[parts.length - 1];
  if (FORBIDDEN_SEGMENTS.has(lastKey)) throw new TypeError(`Unsafe key segment "${lastKey}" is not allowed.`);
  if (!current || typeof current !== 'object' || !Object.prototype.hasOwnProperty.call(current, lastKey)) return false;

  delete current[lastKey];
  return true;
}

/**
 * Recursively deletes null, empty strings, and empty objects while preserving 0, false, and arrays.
 * @param {Record<string, any>} obj
 * @returns {Record<string, any>}
 */
function removeEmptyData(obj) {
  if (!obj || typeof obj !== 'object') return obj;

  for (const key of Object.keys(obj)) {
    const value = obj[key];

    if (value === null || value === '') {
      delete obj[key];
    } else if (Array.isArray(value)) {
      continue;
    } else if (typeof value === 'object') {
      removeEmptyData(value);

      if (Object.keys(value).length === 0) delete obj[key];
    };
  }

  return obj;
}

/**
 * Derives and caches a 32-byte AES-256 key from a user secret.
 * @param {string} secret
 * @returns {Buffer}
 */
function deriveKey(secret) {
  if (typeof secret !== 'string' || secret.length === 0) throw new TypeError('Encryption key must be a non-empty string.');
  if (!derivedKeyCache.has(secret)) derivedKeyCache.set(secret, crypto.scryptSync(secret, 'mzrdb-encryption-salt-v1', 32));

  return derivedKeyCache.get(secret);
}

/**
 * Encrypts a UTF-8 string using AES-256-GCM.
 * @param {string} plaintext
 * @param {string} secret
 * @returns {string}
 */
function encryptText(plaintext, secret) {
  const key = deriveKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return JSON.stringify({
    __mzrdb_encrypted: 'v1',
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    data: encrypted.toString('hex'),
  });
}

/**
 * Decrypts a payload produced by encryptText, or returns plaintext if not encrypted.
 * @param {string} payload
 * @param {string | null | undefined} secret
 * @returns {string}
 */
function decryptText(payload, secret) {
  if (typeof payload !== 'string') return payload;

  let parsed;

  try {
    parsed = JSON.parse(payload);
  } catch {
    return payload;
  }

  if (!parsed || typeof parsed !== 'object' || parsed.__mzrdb_encrypted !== 'v1') return payload;
  if (!secret) throw new Error('[mzrdb] Database file is encrypted. Provide encryptionKey to read it.');

  const key = deriveKey(secret);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(parsed.iv, 'hex'));

  decipher.setAuthTag(Buffer.from(parsed.tag, 'hex'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(parsed.data, 'hex')),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}

/**
 * Atomically writes UTF-8 content via temp file rename.
 * @param {string} targetPath
 * @param {string} content
 */
function atomicWriteFile(targetPath, content) {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;

  fs.writeFileSync(tempPath, content, 'utf8');
  fs.renameSync(tempPath, targetPath);
}

/**
 * Evaluates whether a single field value matches a condition or operator object.
 * @param {unknown} fieldValue
 * @param {unknown} expected
 * @returns {boolean}
 */
function matchesCondition(fieldValue, expected) {
  if (isPlainObject(expected)) {
    const ops = Object.keys(expected);
    const hasOperator = ops.some((k) => k.startsWith('$'));

    if (hasOperator) {
      return ops.every((op) => {
        const target = expected[op];

        switch (op) {
          case '$eq': return fieldValue === target;
          case '$ne': return fieldValue !== target;
          case '$gt': return typeof fieldValue === 'number' && fieldValue > target;
          case '$gte': return typeof fieldValue === 'number' && fieldValue >= target;
          case '$lt': return typeof fieldValue === 'number' && fieldValue < target;
          case '$lte': return typeof fieldValue === 'number' && fieldValue <= target;
          case '$in': return Array.isArray(target) && target.includes(fieldValue);
          case '$nin': return Array.isArray(target) && !target.includes(fieldValue);
          case '$includes':
            if (Array.isArray(fieldValue)) return fieldValue.includes(target);
            if (typeof fieldValue === 'string') return fieldValue.includes(String(target));

            return false;
          case '$regex': {
            const regex = target instanceof RegExp ? target : new RegExp(String(target));

            return typeof fieldValue === 'string' && regex.test(fieldValue);
          }
          case '$exists':
            return Boolean(target) ? fieldValue !== undefined : fieldValue === undefined;
          default:
            return false;
        }
      });
    };
  };

  return fieldValue === expected;
}

/**
 * Evaluates whether a document matches a query object or predicate function.
 * @param {Record<string, any>} doc
 * @param {Record<string, any> | ((doc: any) => boolean)} query
 * @returns {boolean}
 */
function matchesQuery(doc, query) {
  if (typeof query === 'function') return Boolean(query(doc));
  if (!doc || typeof doc !== 'object') return false;

  return Object.keys(query).every((queryKey) => {
    const expected = query[queryKey];
    if (isPlainObject(expected) && Object.prototype.hasOwnProperty.call(expected, '$exists')) return matchesCondition(queryKey in doc ? doc[queryKey] : undefined, expected);

    return queryKey in doc && matchesCondition(doc[queryKey], expected);
  });
}

/**
 * Applies optional sort, skip, and limit to query results.
 * @param {Array<any>} docs
 * @param {{ sort?: Record<string, 1 | -1 | 'asc' | 'desc'> | ((a: any, b: any) => number), limit?: number, skip?: number }} [options]
 * @returns {Array<any>}
 */
function applyFindOptions(docs, options) {
  if (!options || typeof options !== 'object') return docs;

  let result = [...docs];

  if (typeof options.sort === 'function') {
    result.sort(options.sort);
  } else if (isPlainObject(options.sort)) {
    const entries = Object.entries(options.sort);

    result.sort((a, b) => {
      for (const [field, dir] of entries) {
        const order = dir === -1 || dir === 'desc' ? -1 : 1;
        const av = a?.[field];
        const bv = b?.[field];

        if (av === bv) continue;
        if (av === undefined || av === null) return 1;
        if (bv === undefined || bv === null) return -1;

        return av > bv ? order : -order;
      }

      return 0;
    });
  };

  const skip = typeof options.skip === 'number' && options.skip > 0 ? options.skip : 0;
  if (skip > 0) result = result.slice(skip);

  if (typeof options.limit === 'number' && options.limit >= 0) result = result.slice(0, options.limit);
  return result;
}

/**
 * Validates query arguments consistently across all adapters.
 */
function validateQueryArgs(key, query, messages, requireUpdate = false, update = undefined) {
  if (typeof key !== 'string' || key.trim() === '') throw new TypeError(messages.nonEmptyString);
  if (typeof query !== 'function' && (typeof query !== 'object' || query === null)) throw new TypeError(messages.queryMustObjects);
  if (requireUpdate && typeof update !== 'function' && (typeof update !== 'object' || update === null)) throw new TypeError(messages.updateMustObjects);
}

/**
 * Finds all matching documents inside an array stored at key.
 */
function findDocs(data, key, query, messages, options) {
  validateQueryArgs(key, query, messages);

  const list = data || [];
  if (!Array.isArray(list)) throw new Error(messages.dataMustArray);

  const matched = list.filter((doc) => matchesQuery(doc, query));
  return applyFindOptions(matched, options);
}

/**
 * Finds the first matching document inside an array stored at key.
 */
function findOneDoc(data, key, query, messages) {
  validateQueryArgs(key, query, messages);

  const list = data || [];
  if (!Array.isArray(list)) throw new Error(messages.dataMustArray);

  return list.find((doc) => matchesQuery(doc, query)) || null;
}

/**
 * Computes updated array and diff records for findAndUpdate.
 */
function computeFindAndUpdate(data, key, query, update, messages) {
  validateQueryArgs(key, query, messages, true, update);

  const list = data || [];
  if (!Array.isArray(list)) throw new Error(messages.dataMustArray);

  const updatedDocs = [];
  const nextList = list.map((doc) => {
    if (!matchesQuery(doc, query)) return doc;

    const oldDoc = { ...doc };
    const patch = typeof update === 'function' ? update(oldDoc) : update;
    const newDoc = { ...oldDoc, ...patch };

    updatedDocs.push({ old: oldDoc, new: newDoc });
    return newDoc;
  });

  return { updatedDocs, nextList };
}

/**
 * Computes updated array and deleted records for findAndDelete.
 */
function computeFindAndDelete(data, key, query, messages) {
  validateQueryArgs(key, query, messages);

  const list = data || [];
  if (!Array.isArray(list)) throw new Error(messages.dataMustArray);

  const deletedDocs = [];
  const nextList = list.filter((doc) => {
    if (matchesQuery(doc, query)) {
      deletedDocs.push(doc);

      return false;
    };

    return true;
  });

  return { deletedDocs, nextList };
}

/**
 * Computes updated array and diff record for findOneAndUpdate.
 */
function computeFindOneAndUpdate(data, key, query, update, messages) {
  validateQueryArgs(key, query, messages, true, update);

  const list = data || [];
  if (!Array.isArray(list)) throw new Error(messages.dataMustArray);

  let result = null;
  const nextList = list.map((doc) => {
    if (result || !matchesQuery(doc, query)) return doc;

    const oldDoc = { ...doc };
    const patch = typeof update === 'function' ? update(oldDoc) : update;
    const newDoc = { ...oldDoc, ...patch };

    result = { old: oldDoc, new: newDoc };
    return newDoc;
  });

  if (!result) throw new Error(messages.noDocMatchedQuery);
  return { result, nextList };
}

/**
 * Computes updated array and deleted record for findOneAndDelete.
 */
function computeFindOneAndDelete(data, key, query, messages) {
  validateQueryArgs(key, query, messages);

  const list = data || [];
  if (!Array.isArray(list)) throw new Error(messages.dataMustArray);

  let deletedDoc = null;
  const nextList = list.filter((doc) => {
    if (!deletedDoc && matchesQuery(doc, query)) {
      deletedDoc = { ...doc };

      return false;
    };

    return true;
  });

  if (!deletedDoc) throw new Error(messages.noDocMatchedQuery);
  return { deletedDoc, nextList };
}

module.exports = {
  FORBIDDEN_SEGMENTS,
  deepEqual,
  cloneValue,
  resolveExpiresAt,
  sanitizeSqlIdentifier,
  isSafeSegment,
  splitSafeKey,
  resolveSafeFilePath,
  isPlainObject,
  setNested,
  getNested,
  removeNested,
  removeEmptyData,
  encryptText,
  decryptText,
  atomicWriteFile,
  matchesCondition,
  matchesQuery,
  applyFindOptions,
  findDocs,
  findOneDoc,
  computeFindAndUpdate,
  computeFindAndDelete,
  computeFindOneAndUpdate,
  computeFindOneAndDelete,
};