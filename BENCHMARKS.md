# mzrdb Benchmarks
Reproducible benchmark comparing mzrdb's adapters on the same synthetic dataset.

## Test Environment
- **Runtime:** Node.js `v26.13.0`
- **OS / Arch:** Linux `x64`
- **Script:** `node benchmarks/run.js`
- **Workload:**
  - `bulkWrite`: Single `set('records', 5,000 objects)` + `flush()`
  - `coldRead`: Fresh database instance opening from disk and reading `'records'`
  - `hotRead`: Average per-call latency across 50 consecutive `get('records')` calls
  - `incWrite`: 300 sequential `db.set('users.uX', obj)` operations
  - `setMany`: Single batched `db.setMany(...)` call for 300 records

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

## Remote Adapters Benchmark Command
To reproduce against your own Redis, PostgreSQL, or MongoDB instances:

```bash
node benchmarks/run.js \
  --redis-url redis://127.0.0.1:6379 \
  --postgres-url postgres://user:pass@127.0.0.1:5432/db \
  --mongo-url mongodb://127.0.0.1:27017/mzrdb
```

## Key Takeaways
1. **Hot Reads (`0.008–0.009 ms` vs `2.825 ms`):** `multifile-jsondb` keeps loaded tables cached in memory and serves repeated reads hundreds of times faster than re-parsing a single JSON file on every call.
2. **Table Isolation:** In `multifile-jsondb`, writing to `users.u1` only rewrites `users.json` instead of serializing unrelated tables (`config.json`, `economy.json`, etc.).
3. **Local Batching (`setMany`):** `setMany()` reduces 300 incremental writes from `91–94 ms` down to `0.80–1.12 ms` on `sqlitedb` and `jsondb` (and from `4188.14 ms` to `22.65 ms` on `yamldb`).
4. **Remote Adapter `setMany` Profile:** On `redisdb`, `postgresdb`, and `mongodb`, `AsyncBaseAdapter` currently awaits each key sequentially over TCP unless wrapped in a server-side pipeline/transaction, which is why local `sqlitedb` / `multifile-jsondb` lead on high-frequency single-node workloads while remote backends scale across processes and hosts.
5. **Right Format for the Job:** `yamldb` is ideal for small human-editable config files (`~180 ms` hot read on 5k records), whereas `multifile-jsondb`, `sqlitedb`, and `bsondb` handle larger local datasets effortlessly.

## Run Yourself
```bash
npm run benchmark
```