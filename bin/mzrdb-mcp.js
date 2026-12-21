'use strict';

const { MZRdb } = require('../file/index');
const readline = require('readline');

function createMcpTools(allowWrite) {
  const tools = [
    {
      name: 'mzrdb_stats',
      description: 'Return mzrdb adapter configuration, disk size, and top-level record/table counts.',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'mzrdb_tables',
      description: 'List table names when using multifile-jsondb or top-level keys for other adapters.',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'mzrdb_get',
      description: 'Read a value by dot-notation key path.',
      inputSchema: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'Dot-notation key path to read.' },
        },
        required: ['key'],
      },
    },
    {
      name: 'mzrdb_keys',
      description: 'Filter top-level keys by prefix, suffix, or substring.',
      inputSchema: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['startsWith', 'endsWith', 'includes', 'all'] },
          pattern: { type: 'string', description: 'Pattern string when mode is not all.' },
        },
      },
    },
    {
      name: 'mzrdb_find',
      description: 'Query an array collection using equality or comparison operators ($gt, $lt, $in, $regex) with optional sort/limit.',
      inputSchema: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'Key holding an array of objects.' },
          query: { type: 'object', description: 'Query filter object.' },
          sort: { type: 'object', description: 'Sort map such as { "score": -1 }.' },
          limit: { type: 'number', description: 'Maximum results to return.' },
          skip: { type: 'number', description: 'Results to skip.' },
        },
        required: ['key', 'query'],
      },
    },
  ];

  if (allowWrite) {
    tools.push(
      {
        name: 'mzrdb_set',
        description: 'Set a key-value pair with optional TTL in milliseconds.',
        inputSchema: {
          type: 'object',
          properties: {
            key: { type: 'string' },
            value: {},
            ttl: { type: 'number', description: 'Optional expiration time in ms.' },
          },
          required: ['key', 'value'],
        },
      },
      {
        name: 'mzrdb_delete',
        description: 'Delete a key path from the database.',
        inputSchema: {
          type: 'object',
          properties: {
            key: { type: 'string' },
          },
          required: ['key'],
        },
      }
    );
  };

  return tools;
}

async function handleToolCall(db, allowWrite, name, args = {}) {
  switch (name) {
    case 'mzrdb_stats': {
      const payload = {
        version: db.version,
        adapter: db.adapterName,
        size: db.size,
        objects: await db.length('object'),
      };

      if (db.options.dbName && typeof db.adapter?.tables === 'function') payload.tables = await db.tables();
      return payload;
    }
    case 'mzrdb_tables':
      return typeof db.adapter?.tables === 'function' ? await db.tables() : await db.all('keys');
    case 'mzrdb_get':
      return { key: args.key, value: (await db.get(args.key)) ?? null };
    case 'mzrdb_keys': {
      const mode = args.mode || 'all';

      if (mode === 'startsWith') return await db.startsWith(args.pattern);
      if (mode === 'endsWith') return await db.endsWith(args.pattern);
      if (mode === 'includes') return await db.includes(args.pattern);

      return await db.all('keys');
    }
    case 'mzrdb_find':
      return await db.find(args.key, args.query, {
        sort: args.sort,
        limit: args.limit,
        skip: args.skip,
      });
    case 'mzrdb_set': {
      if (!allowWrite) throw new Error('Write access is disabled. Start MCP server with --write to allow writes.');

      const opts = args.ttl ? { ttl: args.ttl } : undefined;

      return { key: args.key, value: await db.set(args.key, args.value, opts) };
    }
    case 'mzrdb_delete': {
      if (!allowWrite) throw new Error('Write access is disabled. Start MCP server with --write to allow writes.');

      return { key: args.key, deleted: await db.delete(args.key) };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function startMcpServer(options = {}) {
  const allowWrite = Boolean(options.allowWrite);

  const db = new MZRdb({
    adapter: options.adapter || 'multifile-jsondb',
    folder: options.folder || 'mzrdb',
    file: options.file || 'mzrdb',
    separator: options.separator || '.',
    encryptionKey: options.encryptionKey || null,
    url: options.url,
    tableName: options.tableName,
    adapterOptions: options.adapterOptions,
    showSupportLink: false,
  });

  const tools = createMcpTools(allowWrite);
  const rl = readline.createInterface({ input: process.stdin, terminal: false });

  function send(msg) {
    process.stdout.write(`${JSON.stringify(msg)}\n`);
  }

  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let req;

    try {
      req = JSON.parse(trimmed);
    } catch {
      return;
    }

    const { id, method, params } = req;

    if (id === undefined) return;

    try {
      if (method === 'initialize') {
        send({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: { name: 'mzrdb-mcp', version: require('../package.json').version },
          },
        });
      } else if (method === 'ping') {
        send({ jsonrpc: '2.0', id, result: {} });
      } else if (method === 'tools/list') {
        send({ jsonrpc: '2.0', id, result: { tools } });
      } else if (method === 'tools/call') {
        const result = await handleToolCall(db, allowWrite, params?.name, params?.arguments);

        send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
          },
        });
      } else {
        send({
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        });
      };
    } catch (err) {
      send({
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err.message },
      });
    }
  });

  rl.on('close', () => {
    Promise.resolve(db.close()).catch(() => { });
  });
}

module.exports = { startMcpServer, createMcpTools, handleToolCall };