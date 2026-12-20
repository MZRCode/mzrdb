#!/usr/bin/env node

const path = require('path');
const bson = require('bson');
const fs = require('fs');

const JsonAdapter = require('mzrdb/adapters/jsondb');
const BsonAdapter = require('mzrdb/adapters/bsondb');

const rootDir = path.resolve(__dirname, '..');
const benchRoot = path.join(rootDir, '.benchmarks-memory');
const separator = '.';

const args = parseArgs(process.argv.slice(2));
const records = numberArg(args.records, 20000);
const payloadSize = numberArg(args.payloadSize, 2048);
const readIterations = numberArg(args.readIterations, 5);
const adapterFilter = String(args.adapter || 'all').toLowerCase();
const summaryOnly = args.summaryOnly === true || args.compact === true;
const BSON_MAX_DOCUMENT_BYTES = 16 * 1024 * 1024;

function parseArgs(argv) {
  const parsed = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;

    const [rawKey, inlineValue] = token.slice(2).split('=');
    const nextToken = argv[i + 1];
    const value = inlineValue ?? (nextToken && !nextToken.startsWith('--') ? nextToken : true);

    parsed[rawKey] = value;

    if (inlineValue === undefined && value !== true) i += 1;
  }

  return parsed;
}

function numberArg(value, fallback) {
  if (value === undefined) return fallback;

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function ensureCleanDir(dirPath) {
  fs.rmSync(dirPath, { recursive: true, force: true });
  fs.mkdirSync(dirPath, { recursive: true });
}

function createDataset(count, textSize) {
  const records = new Array(count);
  const blob = 'x'.repeat(textSize);

  for (let i = 0; i < count; i += 1) {
    records[i] = {
      id: i + 1,
      slug: `record-${i + 1}`,
      active: i % 2 === 0,
      payload: blob,
      meta: {
        priority: i % 5,
        bucket: i % 25,
      },
    };
  }

  return records;
}

function mb(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function mbNumber(bytes) {
  return Number((bytes / 1024 / 1024).toFixed(2));
}

function snapshot(label) {
  if (global.gc) global.gc();

  const usage = process.memoryUsage();

  return {
    label,
    rss: usage.rss,
    heapUsed: usage.heapUsed,
    heapTotal: usage.heapTotal,
    external: usage.external,
  };
}

function formatDelta(current, previous, key) {
  const diff = current[key] - previous[key];
  const sign = diff > 0 ? '+' : '';

  return `${sign}${mb(diff)}`;
}

function printSnapshots(title, snapshots) {
  console.log(`\n=== ${title} ===`);
  console.table(toSnapshotTable(snapshots));
}

function fileBytes(filePath) {
  return fs.statSync(filePath).size;
}

function makeOptions(folder, file) {
  return {
    dbName: file,
    dbFolder: folder,
    readable: false,
    noBlankData: false,
    seperator: separator,
    message: { errors: {} },
  };
}

function measureDirect(Adapter, adapterName, extension, recordCount, textSize) {
  const folder = path.join('.benchmarks-memory', adapterName);
  const file = 'memory';
  const absFolder = path.join(rootDir, folder);
  const dbFile = path.join(absFolder, `${file}.${extension}`);
  const options = makeOptions(folder, file);

  ensureCleanDir(absFolder);

  let datasetRecordCount = recordCount;
  let datasetPayloadSize = textSize;
  let dataset = createDataset(datasetRecordCount, datasetPayloadSize);
  let fallbackApplied = false;
  let fallbackNote = null;

  if (adapterName === 'bsondb') {
    const estimatedBytes = bson.calculateObjectSize({ records: dataset });

    if (estimatedBytes > BSON_MAX_DOCUMENT_BYTES) {
      const fallback = pickSafeBsonDataset(recordCount, textSize);

      datasetRecordCount = fallback.records;
      datasetPayloadSize = fallback.payloadSize;
      dataset = createDataset(datasetRecordCount, datasetPayloadSize);

      const fallbackEstimatedBytes = bson.calculateObjectSize({ records: dataset });
      if (fallbackEstimatedBytes > BSON_MAX_DOCUMENT_BYTES) {
        return {
          adapter: adapterName,
          skipped: true,
          skipReason: 'Skipped: BSON dataset still exceeds single-document size limit.',
          suggestedArgs: suggestBsonArgs(recordCount, textSize),
        };
      };

      fallbackApplied = true;
      fallbackNote = '';
    };
  };

  let writer = new Adapter(options);

  try {
    writer.set('records', dataset);
  } catch (error) {
    throw new Error(`${adapterName} write failed: ${error.message}`);
  }

  writer = null;
  dataset = null;

  let db = null;
  const snapshots = [];

  snapshots.push(snapshot('baseline'));

  db = new Adapter(options);
  snapshots.push(snapshot('after constructor'));

  let firstRead = db.get('records');
  if (!Array.isArray(firstRead) || firstRead.length !== datasetRecordCount) throw new Error(`${adapterName} validation failed after first read.`);

  snapshots.push(snapshot('after first get'));

  for (let i = 0; i < readIterations; i += 1) {
    const result = db.get('records');
    if (result.length !== datasetRecordCount) throw new Error(`${adapterName} validation failed on iteration ${i + 1}.`);
  }

  snapshots.push(snapshot(`after ${readIterations} repeated gets`));

  firstRead = null;
  db = null;
  snapshots.push(snapshot('after release'));

  return {
    adapter: adapterName,
    extension,
    dbFile,
    dbFileBytes: fileBytes(dbFile),
    snapshots,
    fallbackApplied,
    fallbackNote,
    effectiveRecords: datasetRecordCount,
    effectivePayloadSize: datasetPayloadSize,
  };
}

function captureFailure(adapterName, error) {
  return {
    adapter: adapterName,
    error: error && error.message ? error.message : String(error),
  };
}

function toSnapshotTable(snapshots) {
  const base = snapshots[0];

  return snapshots.map((item) => ({
    stage: item.label,
    rssMB: mbNumber(item.rss),
    rssDeltaMB: signedMbNumber(item.rss - base.rss),
    heapUsedMB: mbNumber(item.heapUsed),
    heapUsedDeltaMB: signedMbNumber(item.heapUsed - base.heapUsed),
    heapTotalMB: mbNumber(item.heapTotal),
    heapTotalDeltaMB: signedMbNumber(item.heapTotal - base.heapTotal),
    externalMB: mbNumber(item.external),
    externalDeltaMB: signedMbNumber(item.external - base.external),
  }));
}

function signedMbNumber(bytes) {
  const value = mbNumber(bytes);

  return bytes >= 0 ? `+${value}` : `${value}`;
}

function buildSummaryRow(result) {
  if (result.skipped) {
    return {
      adapter: result.adapter,
      status: 'SKIPPED',
      fileSizeMB: '-',
      ctorHeapDeltaMB: '-',
      firstGetHeapDeltaMB: '-',
      repeatedReadHeapDeltaMB: '-',
      releaseHeapDeltaMB: '-',
      note: result.skipReason,
    };
  };

  const baseline = result.snapshots[0];
  const afterConstructor = result.snapshots[1];
  const afterFirstGet = result.snapshots[2];
  const afterReads = result.snapshots[3];
  const afterRelease = result.snapshots[4];

  return {
    adapter: result.adapter,
    status: 'OK',
    fileSizeMB: mbNumber(result.dbFileBytes),
    ctorHeapDeltaMB: signedMbNumber(afterConstructor.heapUsed - baseline.heapUsed),
    firstGetHeapDeltaMB: signedMbNumber(afterFirstGet.heapUsed - baseline.heapUsed),
    repeatedReadHeapDeltaMB: signedMbNumber(afterReads.heapUsed - afterConstructor.heapUsed),
    releaseHeapDeltaMB: signedMbNumber(afterRelease.heapUsed - baseline.heapUsed),
    note: result.adapter === 'jsondb'
      ? ''
      : (result.fallbackApplied ? result.fallbackNote : 'Preloads into this.content'),
  };
}

function buildFailureRow(failure) {
  return {
    adapter: failure.adapter,
    status: 'FAILED',
    fileSizeMB: '-',
    ctorHeapDeltaMB: '-',
    firstGetHeapDeltaMB: '-',
    repeatedReadHeapDeltaMB: '-',
    releaseHeapDeltaMB: '-',
    note: failure.error,
  };
}

function suggestBsonArgs(recordCount, textSize) {
  const conservativePayloadSize = Math.max(32, Math.floor(textSize * 0.25));

  return `--adapter=bsondb --records ${recordCount} --payloadSize ${conservativePayloadSize} --readIterations ${readIterations}`;
}

function pickSafeBsonDataset(recordCount, textSize) {
  let nextPayloadSize = textSize;

  while (nextPayloadSize >= 32) {
    const estimatedBytes = bson.calculateObjectSize({
      records: createDataset(recordCount, nextPayloadSize),
    });

    if (estimatedBytes <= BSON_MAX_DOCUMENT_BYTES * 0.8) {
      return {
        records: recordCount,
        payloadSize: nextPayloadSize,
      };
    };

    nextPayloadSize = Math.floor(nextPayloadSize * 0.75);
  }

  return {
    records: recordCount,
    payloadSize: 32,
  };
}

function main() {
  const targets = [];
  const summaryRows = [];

  if (adapterFilter === 'all' || adapterFilter === 'jsondb') targets.push({ Adapter: JsonAdapter, name: 'jsondb', extension: 'json' });
  if (adapterFilter === 'all' || adapterFilter === 'bsondb') targets.push({ Adapter: BsonAdapter, name: 'bsondb', extension: 'bson' });
  if (targets.length === 0) throw new Error('Unknown adapter. Use --adapter=jsondb, --adapter=bsondb or --adapter=all.');

  if (!summaryOnly) {
    console.log('MZRDB memory benchmark');
    console.log(`Node: ${process.version}`);
    console.log(`Records: ${records}`);
    console.log(`Payload size per record: ${payloadSize} bytes`);
    console.log(`Read iterations: ${readIterations}`);
    console.log(`GC exposed: ${global.gc ? 'yes' : 'no'} (use "node --expose-gc" for cleaner numbers)`);
  };

  for (const target of targets) {
    try {
      const result = measureDirect(target.Adapter, target.name, target.extension, records, payloadSize);
      summaryRows.push(buildSummaryRow(result));

      if (result.skipped) {
        if (!summaryOnly) {
          console.log(`=== ${result.adapter} direct adapter ===`);
          console.log(result.skipReason);
          console.log(`Try: node --expose-gc benchmarks/memory-usage.js ${result.suggestedArgs}`);
        };

        continue;
      };

      if (!summaryOnly) printSnapshots(`${target.name} direct adapter`, result.snapshots);
    } catch (error) {
      const failure = captureFailure(target.name, error);
      summaryRows.push(buildFailureRow(failure));

      if (!summaryOnly) {
        console.log(`=== ${failure.adapter} direct adapter ===`);
        console.log(`Failed: ${failure.error}`);

        if (failure.adapter === 'bsondb') {
          console.log('Likely cause: BSON stores the payload as a single document and commonly hits the ~16 MB document size ceiling on large datasets.');
          console.log('Retry with a smaller dataset, for example: --records 5000 --payloadSize 1024');
        };
      };
    }
  }

  if (summaryOnly) {
    console.log('MZRDB memory benchmark summary');
    console.log(`Node: ${process.version}`);
    console.log(`Records: ${records}`);
    console.log(`Payload size per record: ${payloadSize} bytes`);
    console.log(`Read iterations: ${readIterations}`);
    console.log('');
  } else {
    console.log('\n=== Summary ===');
  };

  console.table(summaryRows);
}

main();