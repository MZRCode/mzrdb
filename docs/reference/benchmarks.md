# Benchmarks
Measured on **Node.js v26.13.0** (`linux x64`) running `node benchmarks/run.js`:

## Measured Results (All 9 Adapters)
> `redisdb`, `postgresdb`, and `mongodb` were measured against local Docker containers on `127.0.0.1` (`localhost` TCP round-trip). Real-world remote latency depends on server hardware and network RTT.

| Adapter | Bulk Write (5,000) | Cold Read | Hot Read (50x avg) | Incremental Write (300) | `setMany` (300) | Storage / Size |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`jsondb`** | 7.61 ms | 7.77 ms | 2.825 ms | 93.83 ms | 1.12 ms | 424.54 Kb |
| **`multifile-jsondb` (`autoFlush: true`)** | 1.32 ms | **2.84 ms** | **0.008 ms** | 23.50 ms | 1.65 ms | 424.54 Kb |
| **`multifile-jsondb` (`autoFlush: false`)** | **0.88 ms** | 3.41 ms | **0.009 ms** | **1.89 ms** | 0.98 ms | 424.54 Kb |
| **`sqlitedb` (`node:sqlite`, WAL)** | 4.78 ms | 3.07 ms | 2.826 ms | 91.40 ms | **0.80 ms** | 498.73 Kb |
| **`memorydb`** | 0.09 ms | — | 0.000 ms | 0.46 ms | 0.51 ms | 424.54 Kb |
| **`bsondb`** (`bson`) | 9.47 ms | 6.91 ms | **0.000 ms** | 53.41 ms | 1.67 ms | 486.13 Kb |
| **`yamldb`** (`yaml`) | 355.15 ms | 206.68 ms | 180.291 ms | 4188.14 ms | 22.65 ms | 527.07 Kb |
| **`redisdb`** (`ioredis`, Docker localhost) | 1.32 ms | 5.20 ms | 3.110 ms | 93.44 ms | 80.51 ms | Remote (redis) |
| **`postgresdb`** (`pg`, Docker localhost) | 15.50 ms | 18.29 ms | 6.601 ms | 1939.35 ms | 1815.28 ms | Remote (postgres) |
| **`mongodb`** (`mongoose`, Docker localhost) | 85.50 ms | 9.95 ms | 4.274 ms | 374.28 ms | 329.92 ms | Remote (MongoDB) |

## Remote Adapters (`redisdb`, `postgresdb`, `mongodb`)
To benchmark against your own Redis, PostgreSQL, or MongoDB instances:

```bash
node benchmarks/run.js \
  --redis-url redis://127.0.0.1:6379 \
  --postgres-url postgres://user:pass@127.0.0.1:5432/db \
  --mongo-url mongodb://127.0.0.1:27017/mzrdb
```

## Why MultiFile JSON & Batching Matter
- **Fast hot reads:** `multifile-jsondb` serves cached table reads in `0.008–0.009 ms` instead of re-reading and parsing JSON on every lookup (`2.825 ms` on `jsondb`).
- **Fast local batching:** `setMany()` batches writes into a single atomic flush or SQLite transaction (`0.80 ms` on `sqlitedb`, `0.98 ms` on `multifile-jsondb`).
- **Remote `setMany` note:** On `redisdb`, `postgresdb`, and `mongodb`, `AsyncBaseAdapter` currently awaits each key sequentially over TCP, making `setMany` reflect per-key round-trips rather than a single network pipeline.
- **YAML trade-off:** `yamldb` is ideal for small human-editable configuration, while `multifile-jsondb`, `sqlitedb`, and `bsondb` scale cleanly to thousands of records.