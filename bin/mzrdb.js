#!/usr/bin/env node
'use strict';

const { MZRdb } = require('../file/index');
const path = require('path');
const fs = require('fs');

function parseArgs(argv) {
  const positionals = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) {
      positionals.push(token);

      continue;
    };

    const eqIdx = token.indexOf('=');
    if (eqIdx !== -1) {
      const k = token.slice(2, eqIdx);
      const v = token.slice(eqIdx + 1);

      flags[k] = v;
    } else {
      const k = token.slice(2);
      const next = argv[i + 1];

      if (next !== undefined && !next.startsWith('--')) {
        flags[k] = next;

        i += 1;
      } else {
        flags[k] = true;
      };
    };
  }

  return { positionals, flags };
}

function parseJsonOrString(raw) {
  if (raw === undefined) return undefined;

  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function buildDb(flags) {
  return new MZRdb({
    adapter: typeof flags.adapter === 'string' ? flags.adapter : 'jsondb',
    folder: typeof flags.folder === 'string' ? flags.folder : 'mzrdb',
    file: typeof flags.file === 'string' ? flags.file : 'mzrdb',
    separator: typeof flags.separator === 'string' ? flags.separator : '.',
    readable: flags.readable === true || flags.readable === 'true',
    encryptionKey: typeof flags.key === 'string' ? flags.key : undefined,
    url: typeof flags.url === 'string' ? flags.url : undefined,
    tableName: typeof flags.table === 'string' ? flags.table : undefined,
    showSupportLink: false,
  });
}

function normalizeExportData(raw) {
  if (Array.isArray(raw)) {
    const out = {};

    for (const item of raw) {
      if (item && item.key !== undefined) out[item.key] = item.value;
    }

    return out;
  };

  return raw;
}

function printHelp() {
  console.log(`mzrdb CLI v${require('../package.json').version}

Usage:
  mzrdb <command> [arguments] [options]

Commands:
  info                     Show database adapter, size, and key/table count
  tables                   List tables (multifile-jsondb)
  get <key>                Read value by key path
  set <key> <value>        Store JSON or string value (--ttl <ms> optional)
  delete <key>             Delete a key path
  find <key> <jsonQuery>   Query an array collection with JSON filter
  migrate                  Migrate single-file jsondb into multifile-jsondb (--source <path>)
  backup <dest>            Create a database backup
  export <file>            Export database contents to a JSON file
  studio                   Launch local web UI to inspect and edit database keys
  mcp                      Start read-only stdio MCP server for AI agents (--write to allow edits)

Options:
  --adapter <name>         jsondb | multifile-jsondb | sqlitedb | bsondb | yamldb | memorydb | redisdb | postgresdb | mysqldb | firebasedb | mongodb
  --folder <dir>           Database folder (default: mzrdb)
  --file <name>            Database filename (default: mzrdb)
  --separator <char>       Key separator (default: .)
  --url <uri>              Connection URL for remote adapters (redis/postgres/mysql/mongo/firebase)
  --table <name>           Table/collection name for SQL or MongoDB adapters
  --readable               Pretty-print JSON/YAML output
  --key <secret>           Encryption key (AES-256-GCM)
  --ttl <ms>               Time-to-live in milliseconds for 'set'
  --source <path>          Source JSON file path for 'migrate'
  --port <number>          Port for 'studio' web UI (default: 4545)
  --host <addr>            Bind host for 'studio' web UI (default: 127.0.0.1)
  --password <secret>      Optional login password for 'studio' web UI
  --readonly               Disable edits in 'studio' web UI
  --write                  Enable write tools in 'mcp' mode
`);
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const command = positionals[0];

  if (!command || command === 'help' || flags.help) {
    printHelp();

    return;
  };

  if (command === 'studio') {
    const { startStudioServer } = require('./mzrdb-studio');

    startStudioServer({
      adapter: typeof flags.adapter === 'string' ? flags.adapter : 'multifile-jsondb',
      folder: typeof flags.folder === 'string' ? flags.folder : 'mzrdb',
      file: typeof flags.file === 'string' ? flags.file : 'mzrdb',
      separator: typeof flags.separator === 'string' ? flags.separator : '.',
      encryptionKey: typeof flags.key === 'string' ? flags.key : undefined,
      url: typeof flags.url === 'string' ? flags.url : undefined,
      tableName: typeof flags.table === 'string' ? flags.table : undefined,
      port: flags.port !== undefined ? Number(flags.port) : 4545,
      host: typeof flags.host === 'string' ? flags.host : undefined,
      password: typeof flags.password === 'string' ? flags.password : undefined,
      readonly: flags.readonly === true,
    });

    return;
  };

  if (command === 'mcp') {
    const { startMcpServer } = require('./mzrdb-mcp');

    startMcpServer({
      adapter: typeof flags.adapter === 'string' ? flags.adapter : 'multifile-jsondb',
      folder: typeof flags.folder === 'string' ? flags.folder : 'mzrdb',
      file: typeof flags.file === 'string' ? flags.file : 'mzrdb',
      separator: typeof flags.separator === 'string' ? flags.separator : '.',
      encryptionKey: typeof flags.key === 'string' ? flags.key : undefined,
      url: typeof flags.url === 'string' ? flags.url : undefined,
      tableName: typeof flags.table === 'string' ? flags.table : undefined,
      allowWrite: flags.write === true,
    });

    return;
  };

  const db = buildDb(flags);

  try {
    switch (command) {
      case 'info': {
        const info = {
          version: db.version,
          adapter: flags.adapter || 'jsondb',
          folder: flags.folder || 'mzrdb',
          file: flags.file || 'mzrdb',
          size: db.size,
          objects: await db.length('object'),
        };

        if ((flags.adapter || 'jsondb') === 'multifile-jsondb') info.tables = await db.tables();
        console.log(JSON.stringify(info, null, 2));

        break;
      }
      case 'tables': {
        const multiDb = buildDb({ ...flags, adapter: 'multifile-jsondb' });

        try {
          console.log(JSON.stringify(await multiDb.tables(), null, 2));
        } finally {
          await multiDb.close();
        }

        break;
      }
      case 'get': {
        const key = positionals[1];
        if (!key) throw new Error('Usage: mzrdb get <key>');

        const value = await db.get(key);
        console.log(value === undefined ? 'undefined' : JSON.stringify(value, null, 2));

        break;
      }
      case 'set': {
        const key = positionals[1];
        const rawVal = positionals[2];

        if (!key || rawVal === undefined) throw new Error('Usage: mzrdb set <key> <value>');

        const parsed = parseJsonOrString(rawVal);
        const ttl = flags.ttl !== undefined ? Number(flags.ttl) : undefined;
        const result = await db.set(key, parsed, ttl ? { ttl } : undefined);

        console.log(JSON.stringify(result, null, 2));

        break;
      }
      case 'delete':
      case 'del': {
        const key = positionals[1];
        if (!key) throw new Error('Usage: mzrdb delete <key>');

        console.log(JSON.stringify({ deleted: await db.delete(key) }));

        break;
      }
      case 'find': {
        const key = positionals[1];
        const rawQuery = positionals[2];

        if (!key || !rawQuery) throw new Error('Usage: mzrdb find <key> <jsonQuery>');

        const query = JSON.parse(rawQuery);
        console.log(JSON.stringify(await db.find(key, query), null, 2));

        break;
      }
      case 'migrate': {
        const multiDb = buildDb({ ...flags, adapter: 'multifile-jsondb' });
        const source = typeof flags.source === 'string' ? flags.source : positionals[1];

        try {
          await multiDb.migrate(source);
        } finally {
          await multiDb.close();
        }

        break;
      }
      case 'backup': {
        const dest = positionals[1];
        if (!dest) throw new Error('Usage: mzrdb backup <dest>');

        console.log(JSON.stringify({ ok: await db.backup(dest) }));

        break;
      }
      case 'export': {
        const dest = positionals[1];
        if (!dest) throw new Error('Usage: mzrdb export <file>');

        const resolved = path.resolve(dest.endsWith('.json') ? dest : `${dest}.json`);
        const exported = normalizeExportData(await db.all());
        fs.writeFileSync(resolved, JSON.stringify(exported, null, 2), 'utf8');

        console.log(JSON.stringify({ ok: true, path: resolved }));

        break;
      }
      default:
        console.error(`Unknown command: ${command}`);

        printHelp();
        process.exitCode = 1;
    }
  } finally {
    await db.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`[mzrdb CLI error] ${err.message}`);

    process.exitCode = 1;
  });
};

module.exports = { parseArgs, parseJsonOrString };