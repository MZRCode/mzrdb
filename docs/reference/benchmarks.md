# Benchmarks
Measured on **Node.js v26.13.0** (`linux x64`) running `node benchmarks/run.js`:

| Adapter | Bulk Write (5,000) | Cold Read | Hot Read (50x avg) | Incremental Write (300) | `setMany` (300) | Disk Size |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`jsondb`** | 6.82 ms | 3.48 ms | 2.892 ms | 99.79 ms | 1.17 ms | 424.54 Kb |
| **`multifile-jsondb` (`autoFlush: true`)** | 1.73 ms | 3.06 ms | **0.008 ms** | 25.77 ms | 1.55 ms | 424.54 Kb |
| **`multifile-jsondb` (`autoFlush: false`)** | **0.86 ms** | 3.10 ms | **0.007 ms** | **2.34 ms** | **1.08 ms** | 424.54 Kb |
| **`sqlitedb` (`node:sqlite`, WAL)** | 7.35 ms | 3.19 ms | 2.902 ms | 96.17 ms | **0.84 ms** | 498.73 Kb |
| **`memorydb`** | 0.11 ms | - | 0.000 ms | 0.48 ms | 1.05 ms | 424.54 Kb |

## Why MultiFile JSON & Batching Matter
- **360x faster hot reads:** `multifile-jsondb` serves cached table reads in `0.007–0.008 ms` instead of re-reading and parsing JSON on every lookup.
- **Up to 100x faster bulk loops:** `setMany()` batches writes into a single atomic flush or SQLite transaction (`0.84 ms` on `sqlitedb`, `1.08 ms` on `multifile-jsondb`).