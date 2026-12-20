#!/usr/bin/env node

const { performance } = require('perf_hooks');
const path = require('path');
const fs = require('fs');

const rootDir = path.resolve(__dirname, '..');
const args = parseArgs(process.argv.slice(2));
const iterations = numberArg(args.iterations, 1000);
const warmup = numberArg(args.warmup, 100);
const key = args.key || 'afk.1143582409770684519.afk';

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
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function freshMzrdb() {
    const modulePath = require.resolve('mzrdb');

    delete require.cache[modulePath];
    return require('mzrdb');
}

function configure(adapterName, folder, file, readable) {
    const db = freshMzrdb();

    if (db.setCheckUpdates) db.setCheckUpdates(false);
    if (db.setSeperator) db.setSeperator('.');
    if (db.setReadable) db.setReadable(Boolean(readable));
    if (db.setNoBlankData) db.setNoBlankData(false);
    if (db.setAdapter) db.setAdapter(adapterName);
    if (db.setFolder) db.setFolder(folder);
    if (db.setFile) db.setFile(file);

    return db;
}

function timeGet(db, key) {
    const t0 = performance.now();
    const val = db.get(key);
    const t1 = performance.now();

    return { duration: t1 - t0, value: val };
}

function stats(durations) {
    const n = durations.length;
    if (n === 0) return null;

    const sorted = durations.slice().sort((a, b) => a - b);
    const sum = durations.reduce((a, b) => a + b, 0);
    const mean = sum / n;
    const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const variance = durations.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
    const std = Math.sqrt(variance);

    return { n, mean, median, min, max, std };
}

async function runScenario(label, adapter, folder, file, readable) {
    try {
        const db = configure(adapter, folder, file, readable);

        for (let i = 0; i < warmup; i++) {
            db.get(key);
        }

        const durations = new Array(iterations);
        let sampleValue;

        for (let i = 0; i < iterations; i++) {
            const { duration, value } = timeGet(db, key);

            durations[i] = duration;
            sampleValue = value;
        }

        const s = stats(durations);

        return { label, adapter, folder, file, readable: Boolean(readable), sampleValue, stats: s };
    } catch (err) {
        return { label, adapter, folder, file, readable: Boolean(readable), error: err && err.message ? err.message : String(err) };
    }
}

function printTable(results) {
    const table = results.map(r => {
        if (r.error) return { scenario: r.label, adapter: r.adapter, error: r.error };

        const st = r.stats;

        return {
            scenario: r.label,
            adapter: r.adapter,
            folder: r.folder,
            readable: r.readable,
            n: st.n,
            mean_ms: st.mean.toFixed(4),
            median_ms: st.median.toFixed(4),
            min_ms: st.min.toFixed(4),
            max_ms: st.max.toFixed(4),
            std_ms: st.std.toFixed(4),
            sampleValue: typeof r.sampleValue === 'undefined' ? '<<undefined>>' : JSON.stringify(r.sampleValue),
        };
    });

    console.log(`\nKey tested: ${key}`);
    console.log(`Iterations: ${iterations}  Warmup: ${warmup}`);
    console.table(table);
}

async function main() {
    const scenarios = [
        { label: 'jsondb (old-mzrdb relative)', adapter: 'jsondb', folder: 'old-mzrdb', file: 'mzrdb', readable: false },
        { label: 'multifile-jsondb (mzrdb relative)', adapter: 'multifile-jsondb', folder: 'mzrdb', file: 'mzrdb', readable: false },
        { label: 'multifile-jsondb (index.js readable=true)', adapter: 'multifile-jsondb', folder: 'mzrdb', file: 'mzrdb', readable: true },
    ];

    const results = [];

    for (const s of scenarios) {
        process.stdout.write(`Running: ${s.label} ... `);
        const res = await runScenario(s.label, s.adapter, s.folder, s.file, s.readable);

        results.push(res);
        process.stdout.write('done\n');
    }

    printTable(results);
}

main();