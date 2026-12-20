#!/usr/bin/env node

const { performance } = require('perf_hooks');
const path = require('path');
const fs = require('fs');

const rootDir = path.resolve(__dirname, '..');
const benchRoot = path.join(rootDir, '.benchmarks-multifile');

const args = parseArgs(process.argv.slice(2));
const bulkRecords = numberArg(args.records, 20000);
const incrementalRecords = numberArg(args.incrementalRecords, 500);
const readIterations = numberArg(args.readIterations, 50);
const incrementalProgressStep = numberArg(args.incrementalProgressStep, 50);
const separator = '.';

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

function formatMs(value) {
    return `${value.toFixed(2)} ms`;
}

function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;

    const units = ['KB', 'MB', 'GB'];
    let size = bytes;
    let unit = -1;

    while (size >= 1024 && unit < units.length - 1) {
        size /= 1024;
        unit += 1;
    }

    return `${size.toFixed(2)} ${units[unit]}`;
}

function collectionSize(value) {
    if (Array.isArray(value)) return value.length;
    if (value && typeof value === 'object') return Object.keys(value).length;

    return 0;
}

function createDataset(count) {
    const records = new Array(count);

    for (let i = 0; i < count; i += 1) {
        records[i] = {
            id: i + 1,
            slug: `record-${i + 1}`,
            active: i % 2 === 0,
            score: (i * 17) % 1000,
            tags: [`tag-${i % 10}`, `group-${i % 25}`, `bucket-${i % 100}`],
            meta: {
                version: i % 7,
                nested: {
                    priority: i % 5,
                    checksum: `chk-${(i * 2654435761 >>> 0).toString(16)}`,
                },
            },
            payload: {
                title: `Synthetic record ${i + 1}`,
                description: `Payload for benchmark record ${i + 1}`,
            },
        };
    }

    return records;
}

function formatInteger(value) {
    return value.toLocaleString('tr-TR');
}

function logStep(message) {
    console.log(`[benchmark] ${message}`);
}

function freshMzrdb() {
    const modulePath = require.resolve('mzrdb');

    delete require.cache[modulePath];
    return require('mzrdb');
}

function createDbOptions(folder, file) {
    return {
        folder,
        file,
        readable: false,
        noBlankData: false,
        seperator: separator,
    };
}

function configureApiDb(adapterName, folder, file) {
    const db = freshMzrdb();

    db.setCheckUpdates(false);
    db.setFolder(folder);
    db.setFile(file);
    db.setReadable(false);
    db.setNoBlankData(false);
    db.setSeperator(separator);
    db.setAdapter(adapterName);

    return db;
}

function resolveDbFile(folder, file, extension) {
    return path.join(rootDir, folder, `${file}.${extension}`);
}

function timed(label, fn) {
    const startedAt = performance.now();
    const value = fn();
    const elapsedMs = performance.now() - startedAt;

    return {
        label,
        elapsedMs,
        value,
    };
}

function benchmarkApiBulk(adapterName, extension, records) {
    const folder = path.join('.benchmarks-multifile', `api-${adapterName}`);
    const file = 'bulk';

    ensureCleanDir(path.join(rootDir, folder));

    logStep(`API bulk start: ${adapterName} (${formatInteger(records.length)} records)`);
    const db = configureApiDb(adapterName, folder, file);

    const write = timed(`${adapterName}:api:bulkWrite`, () => db.set('records', records));
    const dbPath = resolveDbFile(folder, file, extension);
    const fileBytes = fs.statSync(dbPath).size;

    const coldReadDb = configureApiDb(adapterName, folder, file);
    const coldRead = timed(`${adapterName}:api:coldRead`, () => coldReadDb.get('records'));
    if (!Array.isArray(coldRead.value) || coldRead.value.length !== records.length) throw new Error(`${adapterName} api cold read validation failed.`);

    const hotReadDb = configureApiDb(adapterName, folder, file);
    const hotRead = timed(`${adapterName}:api:hotReads`, () => {
        let length = 0;

        for (let i = 0; i < readIterations; i += 1) {
            const result = hotReadDb.get('records');

            length = result.length;
        }

        return length;
    });

    return {
        layer: 'api',
        adapter: adapterName,
        scenario: 'bulk',
        records: records.length,
        writeMs: write.elapsedMs,
        coldReadMs: coldRead.elapsedMs,
        hotReadMs: hotRead.elapsedMs,
        hotReadAvgMs: hotRead.elapsedMs / readIterations,
        fileBytes,
    };
}

function benchmarkApiIncremental(adapterName, extension, records) {
    const folder = path.join('.benchmarks-multifile', `api-${adapterName}`);
    const file = 'incremental';

    ensureCleanDir(path.join(rootDir, folder));

    logStep(`API incremental start: ${adapterName} (${formatInteger(records.length)} records)`);
    const db = configureApiDb(adapterName, folder, file);

    const write = timed(`${adapterName}:api:incrementalWrite`, () => {
        for (let i = 0; i < records.length; i += 1) {
            db.set(`records.${i}`, records[i]);

            if ((i + 1) % incrementalProgressStep === 0 || i === records.length - 1) logStep(`API incremental progress: ${adapterName} ${formatInteger(i + 1)}/${formatInteger(records.length)}`);
        }
    });

    const dbPath = resolveDbFile(folder, file, extension);
    const fileBytes = fs.statSync(dbPath).size;

    const readDb = configureApiDb(adapterName, folder, file);
    const read = timed(`${adapterName}:api:incrementalRead`, () => readDb.get('records'));
    if (collectionSize(read.value) !== records.length) throw new Error(`${adapterName} api incremental read validation failed.`);

    return {
        layer: 'api',
        adapter: adapterName,
        scenario: 'incremental',
        records: records.length,
        writeMs: write.elapsedMs,
        coldReadMs: read.elapsedMs,
        hotReadMs: null,
        hotReadAvgMs: null,
        fileBytes,
    };
}

function benchmarkDirectBulk(Adapter, adapterName, extension, records) {
    const folder = path.join('.benchmarks-multifile', `direct-${adapterName}`);
    const file = 'bulk';

    ensureCleanDir(path.join(rootDir, folder));

    const options = {
        ...createDbOptions(folder, file),
        dbName: file,
        dbFolder: folder,
        message: { errors: {} },
    };

    logStep(`Direct bulk start: ${adapterName} (${formatInteger(records.length)} records)`);
    const adapter = new Adapter(options);

    const write = timed(`${adapterName}:direct:bulkWrite`, () => adapter.set('records', records));
    const dbPath = resolveDbFile(folder, file, extension);
    const fileBytes = fs.statSync(dbPath).size;

    const coldRead = timed(`${adapterName}:direct:coldRead`, () => {
        const freshAdapter = new Adapter(options);

        return freshAdapter.get('records');
    });

    if (!Array.isArray(coldRead.value) || coldRead.value.length !== records.length) throw new Error(`${adapterName} direct cold read validation failed.`);

    const hotAdapter = new Adapter(options);
    const hotRead = timed(`${adapterName}:direct:hotReads`, () => {
        let length = 0;

        for (let i = 0; i < readIterations; i += 1) {
            const result = hotAdapter.get('records');

            length = result.length;
        }

        return length;
    });

    return {
        layer: 'direct',
        adapter: adapterName,
        scenario: 'bulk',
        records: records.length,
        writeMs: write.elapsedMs,
        coldReadMs: coldRead.elapsedMs,
        hotReadMs: hotRead.elapsedMs,
        hotReadAvgMs: hotRead.elapsedMs / readIterations,
        fileBytes,
    };
}

function benchmarkDirectIncremental(Adapter, adapterName, extension, records) {
    const folder = path.join('.benchmarks-multifile', `direct-${adapterName}`);
    const file = 'incremental';

    ensureCleanDir(path.join(rootDir, folder));

    const options = {
        ...createDbOptions(folder, file),
        dbName: file,
        dbFolder: folder,
        message: { errors: {} },
    };

    logStep(`Direct incremental start: ${adapterName} (${formatInteger(records.length)} records)`);
    const adapter = new Adapter(options);

    const write = timed(`${adapterName}:direct:incrementalWrite`, () => {
        for (let i = 0; i < records.length; i += 1) {
            adapter.set(`records.${i}`, records[i]);

            if ((i + 1) % incrementalProgressStep === 0 || i === records.length - 1) logStep(`Direct incremental progress: ${adapterName} ${formatInteger(i + 1)}/${formatInteger(records.length)}`);
        }
    });

    const dbPath = resolveDbFile(folder, file, extension);
    const fileBytes = fs.statSync(dbPath).size;

    const read = timed(`${adapterName}:direct:incrementalRead`, () => {
        const freshAdapter = new Adapter(options);

        return freshAdapter.get('records');
    });

    if (collectionSize(read.value) !== records.length) throw new Error(`${adapterName} direct incremental read validation failed.`);

    return {
        layer: 'direct',
        adapter: adapterName,
        scenario: 'incremental',
        records: records.length,
        writeMs: write.elapsedMs,
        coldReadMs: read.elapsedMs,
        hotReadMs: null,
        hotReadAvgMs: null,
        fileBytes,
    };
}

function safeRequire(moduleName) {
    try {
        return require(moduleName);
    } catch (error) {
        return null;
    }
}

function printSummary(rows) {
    const table = rows.map(toTableRow);

    console.table(table);
}

function toTableRow(row) {
    return {
        layer: row.layer,
        adapter: row.adapter,
        scenario: row.scenario,
        records: row.records,
        write: row.error ? 'ERROR' : formatMs(row.writeMs),
        coldRead: row.error ? '-' : formatMs(row.coldReadMs),
        hotReadTotal: row.error ? '-' : (row.hotReadMs === null ? '-' : formatMs(row.hotReadMs)),
        hotReadAvg: row.error ? '-' : (row.hotReadAvgMs === null ? '-' : formatMs(row.hotReadAvgMs)),
        fileSize: row.error ? '-' : formatBytes(row.fileBytes),
        note: row.error ? row.error : '',
    };
}

function captureFailure(layer, adapter, scenario, records, error) {
    const message = error && error.message ? error.message : String(error);

    return {
        layer,
        adapter,
        scenario,
        records,
        error: message,
    };
}

function printContext() {
    console.log('MZRDB jsondb vs multifile-jsondb benchmark');
    console.log(`Node: ${process.version}`);
    console.log(`Bulk dataset size: ${formatInteger(bulkRecords)} records`);
    console.log(`Incremental dataset size: ${formatInteger(incrementalRecords)} records`);
    console.log(`Hot read iterations: ${formatInteger(readIterations)}`);
    console.log('');
}

function main() {
    ensureCleanDir(benchRoot);

    const bulkDataset = createDataset(bulkRecords);
    const incrementalDataset = createDataset(incrementalRecords);
    const rows = [];

    printContext();

    try {
        rows.push(benchmarkApiBulk('jsondb', 'json', bulkDataset));
    } catch (error) {
        rows.push(captureFailure('api', 'jsondb', 'bulk', bulkDataset.length, error));
    }

    try {
        rows.push(benchmarkApiIncremental('jsondb', 'json', incrementalDataset));
    } catch (error) {
        rows.push(captureFailure('api', 'jsondb', 'incremental', incrementalDataset.length, error));
    }

    try {
        const JsonAdapter = require('mzrdb/adapters/jsondb');

        rows.push(benchmarkDirectBulk(JsonAdapter, 'jsondb', 'json', bulkDataset));
        rows.push(benchmarkDirectIncremental(JsonAdapter, 'jsondb', 'json', incrementalDataset));
    } catch (error) {
        rows.push(captureFailure('direct', 'jsondb', 'bulk', bulkDataset.length, error));
    }

    try {
        rows.push(benchmarkApiBulk('multifile-jsondb', 'json', bulkDataset));
    } catch (error) {
        rows.push(captureFailure('api', 'multifile-jsondb', 'bulk', bulkDataset.length, error));
    }

    try {
        rows.push(benchmarkApiIncremental('multifile-jsondb', 'json', incrementalDataset));
    } catch (error) {
        rows.push(captureFailure('api', 'multifile-jsondb', 'incremental', incrementalDataset.length, error));
    }

    try {
        const MultiAdapter = require('mzrdb/adapters/multifile-jsondb');

        rows.push(benchmarkDirectBulk(MultiAdapter, 'multifile-jsondb', 'json', bulkDataset));
        rows.push(benchmarkDirectIncremental(MultiAdapter, 'multifile-jsondb', 'json', incrementalDataset));
    } catch (error) {
        rows.push(captureFailure('direct', 'multifile-jsondb', 'bulk', bulkDataset.length, error));
    }

    console.log('');

    printSummary(rows);
}

main();