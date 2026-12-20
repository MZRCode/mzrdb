'use strict';

const { atomicWriteFile, encryptText, decryptText } = require('./shared');
const path = require('path');
const fs = require('fs');

/**
 * Persistent TTL metadata manager backed by a hidden sidecar file or in-memory map.
 */
class TtlStore {
  constructor(filePath = null, encryptionKey = null) {
    this.filePath = filePath;
    this.encryptionKey = encryptionKey || null;
    this.entries = new Map();
    this.loaded = false;
  }

  load() {
    if (this.loaded) return;

    this.loaded = true;

    if (!this.filePath || !fs.existsSync(this.filePath)) return;

    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const content = decryptText(raw, this.encryptionKey);
      const parsed = JSON.parse(content);

      if (parsed && typeof parsed === 'object') {
        for (const [key, expiresAt] of Object.entries(parsed)) {
          if (typeof expiresAt === 'number' && Number.isFinite(expiresAt)) this.entries.set(key, expiresAt);
        }
      };
    } catch {
      this.entries.clear();
    }
  }

  save() {
    if (!this.filePath) return;

    if (this.entries.size === 0) {
      if (fs.existsSync(this.filePath)) fs.unlinkSync(this.filePath);

      return;
    };

    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const serialized = JSON.stringify(Object.fromEntries(this.entries));
    const payload = this.encryptionKey ? encryptText(serialized, this.encryptionKey) : serialized;

    atomicWriteFile(this.filePath, payload);
  }

  set(key, ttlMs) {
    this.load();

    if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) throw new TypeError('[mzrdb] TTL must be a positive number of milliseconds.');

    this.entries.set(key, Date.now() + ttlMs);
    this.save();
  }

  clear(key) {
    this.load();

    if (!this.entries.has(key)) return false;

    this.entries.delete(key);
    this.save();

    return true;
  }

  clearPrefix(key, separator = '.') {
    this.load();

    let changed = false;
    const prefix = `${key}${separator}`;

    for (const entryKey of [...this.entries.keys()]) {
      if (entryKey === key || entryKey.startsWith(prefix)) {
        this.entries.delete(entryKey);

        changed = true;
      };
    }

    if (changed) this.save();
  }

  isExpired(key) {
    this.load();

    if (!this.entries.has(key)) return false;
    return Date.now() >= this.entries.get(key);
  }

  getRemaining(key) {
    this.load();

    if (!this.entries.has(key)) return null;

    const remaining = this.entries.get(key) - Date.now();
    if (remaining <= 0) {
      this.entries.delete(key);
      this.save();

      return 0;
    };

    return remaining;
  }

  getExpiredKeys(targetKey = null, separator = '.') {
    this.load();

    const now = Date.now();
    const expired = [];

    for (const [entryKey, expiresAt] of this.entries.entries()) {
      if (now < expiresAt) continue;
      if (!targetKey || entryKey === targetKey || entryKey.startsWith(`${targetKey}${separator}`) || targetKey.startsWith(`${entryKey}${separator}`)) expired.push(entryKey);
    }

    return expired;
  }

  prune(deleteCallback, targetKey = null, separator = '.') {
    const expired = this.getExpiredKeys(targetKey, separator);
    if (expired.length === 0) return 0;

    for (const expiredKey of expired) {
      this.entries.delete(expiredKey);
      deleteCallback(expiredKey);
    }

    this.save();
    return expired.length;
  }

  clearAll() {
    this.entries.clear();
    this.loaded = true;
    this.save();
  }
}

module.exports = TtlStore;