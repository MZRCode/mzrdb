'use strict';

const { createDatabase } = require('../file/index');
const { performance } = require('node:perf_hooks');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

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

function main() {
  console.log(`mzrdb benchmark (Node ${process.version}, ${os.platform()} ${os.arch()})`);

  const rows = [
    benchAdapter('jsondb', 'jsondb'),
    benchAdapter('multifile-jsondb (autoFlush: true)', 'multifile-jsondb', { autoFlush: true }),
    benchAdapter('multifile-jsondb (autoFlush: false)', 'multifile-jsondb', { autoFlush: false }),
    benchAdapter('sqlitedb (node:sqlite)', 'sqlitedb'),
    benchAdapter('memorydb', 'memorydb'),
  ];

  console.table(rows);
}

main();