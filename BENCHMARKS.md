# mzrdb Benchmarks
Reproducible benchmark comparing mzrdb's local storage adapters on the same synthetic dataset.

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

## Measured Results
| Adapter | Bulk Write (5,000) | Cold Read | Hot Read (50x avg) | Incremental Write (300) | `setMany` (300) | Disk Size |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`jsondb`** | 6.82 ms | 3.48 ms | 2.892 ms | 99.79 ms | 1.17 ms | 424.54 Kb |
| **`multifile-jsondb` (`autoFlush: true`)** | 1.73 ms | 3.06 ms | **0.008 ms** | 25.77 ms | 1.55 ms | 424.54 Kb |
| **`multifile-jsondb` (`autoFlush: false`)** | **0.86 ms** | 3.10 ms | **0.007 ms** | **2.34 ms** | **1.08 ms** | 424.54 Kb |
| **`sqlitedb` (`node:sqlite`, WAL)** | 7.35 ms | 3.19 ms | 2.902 ms | 96.17 ms | **0.84 ms** | 498.73 Kb |
| **`memorydb`** | 0.11 ms | - | 0.000 ms | 0.48 ms | 1.05 ms | 424.54 Kb |

## Key Takeaways
1. **Hot Reads (`0.007 ms` vs `2.892 ms`):** `multifile-jsondb` keeps loaded tables cached in memory and serves repeated reads ~360x faster than re-parsing a full JSON file.
2. **Table Isolation:** In `multifile-jsondb`, writing to `users.u1` only rewrites `users.json` instead of serializing unrelated tables (`config.json`, `economy.json`, etc.).
3. **Batching (`setMany`):** Using `setMany()` reduces 300 incremental writes from `96–99 ms` down to `~0.84–1.55 ms` on both `sqlitedb` and `jsondb` by grouping disk/transaction writes.
4. **Deferred Flush (`autoFlush: false`):** Ideal for bursty workloads such as game/economy loops, reducing 300 incremental writes from `25.77 ms` to `2.34 ms` (remember to call `db.flush()` or `db.close()` on shutdown).

## Run Yourself
```bash
npm run benchmark
```