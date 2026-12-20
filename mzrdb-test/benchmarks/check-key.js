#!/usr/bin/env node

const path = require('path');

function freshMzrdb() {
    const modulePath = require.resolve('mzrdb');

    delete require.cache[modulePath];
    return require('mzrdb');
}

const rootDir = path.resolve(__dirname, '..');
const key = 'afk.1143582409770684519.afk';

function probe(adapter, folder, file) {
    try {
        const db = freshMzrdb();
        if (db.setCheckUpdates) db.setCheckUpdates(false);
        if (db.setSeperator) db.setSeperator('.');
        if (db.setReadable) db.setReadable(false);
        if (db.setNoBlankData) db.setNoBlankData(false);
        if (db.setAdapter) db.setAdapter(adapter);
        if (db.setFolder) db.setFolder(folder);
        if (db.setFile) db.setFile(file);

        const value = db.get(key);

        console.log(`\n=== Adapter: ${adapter} | folder: ${folder} | file: ${file} ===`);
        console.log('Value:', typeof value === 'undefined' ? '<<undefined>>' : JSON.stringify(value, null, 2));
    } catch (err) {
        console.error(`\n*** Error for adapter=${adapter} folder=${folder} file=${file}:`, err && err.message ? err.message : String(err));
    }
}

probe('jsondb', 'old-mzrdb', 'mzrdb');
probe('jsondb', path.join(rootDir, 'old-mzrdb'), 'mzrdb');
probe('multifile-jsondb', 'mzrdb', 'mzrdb');
probe('multifile-jsondb', path.join(rootDir, 'mzrdb'), 'mzrdb');

try {
    const dbr = freshMzrdb();

    dbr.setAdapter('multifile-jsondb');
    dbr.setReadable(true);
    dbr.setFolder('mzrdb');

    console.log('\n=== index.js style (multifile-jsondb, readable=true) ===');
    console.log('Value:', JSON.stringify(dbr.get(key), null, 2));
} catch (e) {
    console.error('Error in index.js style read (readable=true):', e && e.message ? e.message : String(e));
}

try {
    const dbnr = freshMzrdb();

    dbnr.setAdapter('multifile-jsondb');
    dbnr.setReadable(false);
    dbnr.setFolder('mzrdb');

    console.log('\n=== index.js style (multifile-jsondb, readable=false) ===');
    console.log('Value:', JSON.stringify(dbnr.get(key), null, 2));
} catch (e) {
    console.error('Error in index.js style read (readable=false):', e && e.message ? e.message : String(e));
}