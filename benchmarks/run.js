'use strict';

const { createDatabase } = require('../file/index');
const { performance } = require('node:perf_hooks');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

function parseArgs(argv) {
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;

    const eq = token.indexOf('=');
    if (eq !== -1) {
      flags[token.slice(2, eq)] = token.slice(eq + 1);
    } else {
      const next = argv[i + 1];

      if (next !== undefined && !next.startsWith('--')) {
        flags[token.slice(2)] = next;

        i += 1;
      } else {
        flags[token.slice(2)] = true;
      };
    };
  }

  return flags;
}

function makeRecords(count) {
  const list = new Array(count);

  for (let i = 0; i < count; i += 1) {
    list[i] = {
      id: i + 1,
      slug: `user-${i + 1}`,
      active: i % 2 === 0,
      balance: (i * 37) % 10000,
      tags: [`role-${i % 5}`, `tier-${i % 3}`],
    };
  }

  return list;
}

function measure(fn) {
  const start = performance.now();
  const result = fn();

  return { ms: performance.now() - start, result };
}

async function measureAsync(fn) {
  const start = performance.now();
  const result = await fn();

  return { ms: performance.now() - start, result };
}

function benchAdapter(label, adapter, extraOpts = {}, bulkCount = 5000, incCount = 300, hotReads = 50) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mzrdb-bench-'));

  try {
    const bulkData = makeRecords(bulkCount);
    const incData = makeRecords(incCount);

    const bulkDb = createDatabase({ adapter, folder: dir, file: 'bulk', ...extraOpts });
    const bulkWrite = measure(() => {
      bulkDb.set('records', bulkData);
      bulkDb.flush();
    });

    const bulkColdRead = adapter === 'memorydb'
      ? { ms: null }
      : measure(() => {
        const reader = createDatabase({ adapter, folder: dir, file: 'bulk', ...extraOpts });
        const val = reader.get('records');

        reader.close();
        return val.length;
      });

    const hotRead = measure(() => {
      let len = 0;

      for (let i = 0; i < hotReads; i += 1) {
        len = bulkDb.get('records').length;
      }

      return len;
    });

    const sizeText = bulkDb.size;
    bulkDb.close();

    const incDb = createDatabase({ adapter, folder: dir, file: 'inc', ...extraOpts });
    const incWrite = measure(() => {
      for (let i = 0; i < incData.length; i += 1) {
        incDb.set(`users.u${i}`, incData[i]);
      }

      incDb.flush();
    });

    const batchWrite = measure(() => {
      const entries = {};

      for (let i = 0; i < incData.length; i += 1) {
        entries[`batch.u${i}`] = incData[i];
      }

      incDb.setMany(entries);
      incDb.flush();
    });

    incDb.close();

    return {
      adapter: label,
      [`bulkWrite (${bulkCount})`]: `${bulkWrite.ms.toFixed(2)} ms`,
      coldRead: bulkColdRead.ms === null ? '-' : `${bulkColdRead.ms.toFixed(2)} ms`,
      [`hotRead (${hotReads}x avg)`]: `${(hotRead.ms / hotReads).toFixed(3)} ms`,
      [`incWrite (${incCount})`]: `${incWrite.ms.toFixed(2)} ms`,
      [`setMany (${incCount})`]: `${batchWrite.ms.toFixed(2)} ms`,
      size: sizeText,
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function benchRemoteAdapter(label, adapter, opts, bulkCount = 5000, incCount = 300, hotReads = 50) {
  const bulkData = makeRecords(bulkCount);
  const incData = makeRecords(incCount);

  const db = createDatabase({ adapter, ...opts });

  try {
    await db.deleteAll();

    const bulkWrite = await measureAsync(() => db.set('records', bulkData));
    const coldRead = await measureAsync(async () => {
      const reader = createDatabase({ adapter, ...opts });
      const val = await reader.get('records');

      if (adapter !== 'mongodb' && adapter !== 'firebasedb' && typeof reader.disconnect === 'function') await reader.disconnect();
      return val.length;
    });

    const hotRead = await measureAsync(async () => {
      let len = 0;

      for (let i = 0; i < hotReads; i += 1) {
        len = (await db.get('records')).length;
      }

      return len;
    });

    await db.deleteAll();

    const incWrite = await measureAsync(async () => {
      for (let i = 0; i < incData.length; i += 1) {
        await db.set(`users.u${i}`, incData[i]);
      }
    });

    const batchWrite = await measureAsync(async () => {
      const entries = {};

      for (let i = 0; i < incData.length; i += 1) {
        entries[`batch.u${i}`] = incData[i];
      }

      await db.setMany(entries);
    });

    await db.deleteAll();

    return {
      adapter: label,
      [`bulkWrite (${bulkCount})`]: `${bulkWrite.ms.toFixed(2)} ms`,
      coldRead: `${coldRead.ms.toFixed(2)} ms`,
      [`hotRead (${hotReads}x avg)`]: `${(hotRead.ms / hotReads).toFixed(3)} ms`,
      [`incWrite (${incCount})`]: `${incWrite.ms.toFixed(2)} ms`,
      [`setMany (${incCount})`]: `${batchWrite.ms.toFixed(2)} ms`,
      size: db.size,
    };
  } finally {
    if (typeof db.disconnect === 'function') await db.disconnect();
  }
}

function safeCanRequire(pkg) {
  try {
    require.resolve(pkg);

    return true;
  } catch {
    return false;
  }
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));

  console.log(`mzrdb benchmark (Node ${process.version}, ${os.platform()} ${os.arch()})`);

  const rows = [
    benchAdapter('jsondb', 'jsondb'),
    benchAdapter('multifile-jsondb (autoFlush: true)', 'multifile-jsondb', { autoFlush: true }),
    benchAdapter('multifile-jsondb (autoFlush: false)', 'multifile-jsondb', { autoFlush: false }),
    benchAdapter('sqlitedb (node:sqlite)', 'sqlitedb'),
    benchAdapter('memorydb', 'memorydb'),
  ];

  if (safeCanRequire('bson')) rows.push(benchAdapter('bsondb', 'bsondb'));
  else console.log('[info] bsondb skipped (install optional peer `bson` to include it).');

  if (safeCanRequire('yaml')) rows.push(benchAdapter('yamldb', 'yamldb'));
  else console.log('[info] yamldb skipped (install optional peer `yaml` to include it).');

  const redisUrl = flags['redis-url'] || process.env.REDIS_URL;
  if (redisUrl && (safeCanRequire('ioredis') || safeCanRequire('redis'))) rows.push(await benchRemoteAdapter('redisdb', 'redisdb', { url: redisUrl, prefix: 'mzrdb_bench:' }));
  else console.log('[info] redisdb skipped (pass --redis-url <url> with ioredis/redis installed).');

  const postgresUrl = flags['postgres-url'] || process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (postgresUrl && safeCanRequire('pg')) rows.push(await benchRemoteAdapter('postgresdb', 'postgresdb', { url: postgresUrl, tableName: 'mzrdb_bench_kv' }));
  else console.log('[info] postgresdb skipped (pass --postgres-url <url> with pg installed).');

  const mongoUrl = flags['mongo-url'] || process.env.MONGO_URL;
  if (mongoUrl && safeCanRequire('mongoose')) rows.push(await benchRemoteAdapter('mongodb', 'mongodb', { url: mongoUrl, schema: 'mzrdb_bench' }));
  else console.log('[info] mongodb skipped (pass --mongo-url <url> with mongoose installed).');

  const mysqlUrl = (typeof flags['mysql-url'] === 'string' && flags['mysql-url']) || process.env.MYSQL_URL;
  if (mysqlUrl && (safeCanRequire('mysql2/promise') || safeCanRequire('mysql2'))) rows.push(await benchRemoteAdapter('mysqldb', 'mysqldb', { url: mysqlUrl, tableName: 'mzrdb_bench_kv' }));
  else console.log('[info] mysqldb skipped (pass --mysql-url <url> with mysql2 installed).');

  const firebaseUrl = (typeof flags['firebase-url'] === 'string' && flags['firebase-url'])
    || process.env.FIREBASE_DATABASE_URL
    || process.env.FIREBASE_URL
    || (process.env.FIREBASE_DATABASE_EMULATOR_HOST ? `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}/?ns=mzrdb-bench` : '');

  const firebaseKeyPath = (typeof flags['firebase-service-account'] === 'string' && flags['firebase-service-account'])
    || process.env.FIREBASE_SERVICE_ACCOUNT;

  if (firebaseUrl && safeCanRequire('firebase-admin')) {
    const firebaseOpts = { databaseURL: firebaseUrl, path: 'mzrdb_bench' };
    if (firebaseKeyPath) firebaseOpts.serviceAccount = JSON.parse(fs.readFileSync(path.resolve(firebaseKeyPath), 'utf8'));

    rows.push(await benchRemoteAdapter('firebasedb', 'firebasedb', firebaseOpts));
  } else {
    console.log('[info] firebasedb skipped (pass --firebase-url <url> or set FIREBASE_DATABASE_EMULATOR_HOST with firebase-admin installed).');
  };

  console.table(rows);
}

main().catch((err) => {
  console.error(err);

  process.exitCode = 1;
});