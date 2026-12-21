export type SupportedLanguage = 'en' | 'tr' | 'es' | 'de' | 'pt';
export type SyncAdapterName =
  | 'jsondb'
  | 'multifile-jsondb'
  | 'sqlitedb'
  | 'bsondb'
  | 'yamldb'
  | 'memorydb';

export type AsyncAdapterName =
  | 'redisdb'
  | 'postgresdb'
  | 'mysqldb'
  | 'firebasedb'
  | 'mongodb';

export type BuiltinAdapterName = SyncAdapterName | AsyncAdapterName;
export type AdapterAliasName =
  | 'json'
  | 'yaml'
  | 'bson'
  | 'sqlite'
  | 'memory'
  | 'redis'
  | 'postgres'
  | 'postgresql'
  | 'mysql'
  | 'firebase'
  | 'mongo';

export type AdapterName = BuiltinAdapterName | AdapterAliasName | (string & {});
export type DataValue = boolean | string | number | Record<string, any> | any[] | null;
export type DatabaseEvent = 'set' | 'delete' | 'clear' | 'expire' | 'error' | (string & {});

export interface QuickDB {
  target?: string | null;
  table?: string;
  fetchAll?: () => Array<{ ID: string; data: any }> | Promise<Array<{ ID: string; data: any }>>;
  all?: () => Promise<Array<{ id?: string; ID?: string; key?: string; value?: any; data?: any }>>;
}

export interface MongoOptions {
  url: string;
  seperator?: string;
  separator?: string;
  schema?: string | null;
  connectionOptions?: Record<string, any>;
}

export interface MySQLOptions {
  url?: string;
  connectionString?: string;
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  table?: string;
  tableName?: string;
  pool?: any;
  client?: any;
  waitForConnections?: boolean;
  connectionLimit?: number;
  queueLimit?: number;
  ssl?: any;
  mysqlOptions?: Record<string, any>;
}

export interface FirebaseOptions {
  url?: string;
  databaseURL?: string;
  path?: string;
  ref?: string;
  basePath?: string;
  app?: any;
  admin?: any;
  database?: any;
  credential?: any;
  serviceAccount?: Record<string, any>;
  ttlKey?: string;
}

export interface WebPanelOptions {
  port?: number;
  host?: string;
  title?: string;
  password?: string | null;
  token?: string | null;
  readonly?: boolean;
  pollingInterval?: number;
  actions?: {
    import?: boolean;
    export?: boolean;
    deleteAll?: boolean;
  };

  theme?: {
    primary?: string;
    background?: string;
    surface?: string;
    muted?: string;
    text?: string;
  };
}

export interface MZRdbOptions {
  adapter?: AdapterName | (new (options?: any) => any);
  folder?: string;
  dbFolder?: string;
  file?: string;
  dbName?: string;
  separator?: string;
  seperator?: string;
  readable?: boolean;
  noBlankData?: boolean;
  language?: SupportedLanguage;
  checkUpdates?: boolean;
  showSupportLink?: boolean;
  encryptionKey?: string | null;
  autoFlush?: boolean;
  writeDelay?: number;
  url?: string;
  schema?: string | null;
  mongoOptions?: MongoOptions;
  mysqlOptions?: MySQLOptions;
  firebaseOptions?: FirebaseOptions;
  adapterOptions?: Record<string, any>;
  webPanel?: boolean | WebPanelOptions;
  webPanelOptions?: WebPanelOptions;
  webPort?: number;
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  table?: string;
  db?: number;
  prefix?: string;
  tableName?: string;
  connectionString?: string;
  ssl?: any;
  client?: any;
  pool?: any;
  waitForConnections?: boolean;
  connectionLimit?: number;
  queueLimit?: number;
  databaseURL?: string;
  path?: string;
  ref?: string;
  basePath?: string;
  app?: any;
  admin?: any;
  firebaseDatabase?: any;
  credential?: any;
  serviceAccount?: Record<string, any>;
}

export interface SetOptions {
  /** Time-to-live in milliseconds or an expiration Date before the key expires automatically. */
  ttl?: number | Date;
  /** Preserve an existing TTL when overwriting a key's value. */
  keepTtl?: boolean;
}

export interface QueryOperators<T = any> {
  $eq?: T;
  $ne?: T;
  $gt?: number;
  $gte?: number;
  $lt?: number;
  $lte?: number;
  $in?: any[];
  $nin?: any[];
  $includes?: any;
  $regex?: RegExp | string;
  $exists?: boolean;
}

export type FindQuery<T = Record<string, any>> =
  | { [K in keyof T]?: T[K] | QueryOperators<T[K]> }
  | Record<string, any>
  | ((doc: T) => boolean);

export interface FindOptions<T = Record<string, any>> {
  sort?: Record<string, 1 | -1 | 'asc' | 'desc'> | ((a: T, b: T) => number);
  limit?: number;
  skip?: number;
}

export interface KeyDataPair<T = DataValue> {
  key: string;
  data: T;
}

export interface PingMetrics {
  read: string;
  write: string;
  average: string;
}

export interface WebPanelServer {
  readonly listening: boolean;
  address(): { port: number; family: string; address: string } | string | null;
  close(callback?: (err?: Error) => void): this;
  on(event: string, listener: (...args: any[]) => void): this;
  once(event: string, listener: (...args: any[]) => void): this;
  [key: string]: any;
}

export type MigrationFn = (db: MZRdb | AsyncMZRdb, context?: Record<string, any>) => void | Promise<void>;

export interface ScopedDatabase {
  on(event: DatabaseEvent, listener: (...args: any[]) => void): MZRdb;
  once(event: DatabaseEvent, listener: (...args: any[]) => void): MZRdb;
  off(event: DatabaseEvent, listener: (...args: any[]) => void): MZRdb;
  path(prefix: string): ScopedDatabase;

  set<T = DataValue>(key: string, value: T, options?: SetOptions): T;
  get<T = DataValue>(key: string): T | undefined;
  fetch<T = DataValue>(key: string): T | undefined;
  has(key: string): boolean;
  check(key: string): boolean;
  type(key: string): string | null;
  del(key: string): boolean;
  delete(key: string): boolean;
  ensure<T = DataValue>(key: string, defaultValue: T): T;
  update<T = DataValue>(key: string, updater: (current: T | undefined) => T, options?: SetOptions): T;
  setMany(entries: Record<string, any> | Array<[string, any]>, options?: SetOptions): Record<string, any>;
  getMany<T = DataValue>(keys: string[]): Record<string, T | undefined>;
  deleteMany(keys: string[]): number;
  ttl(key: string): number | null;
  persist(key: string): boolean;
  add(key: string, value: number): number;
  subtract(key: string, value: number): number;
  sub(key: string, value: number): number;
  push<T = any>(key: string, value: T): T[];
  unpush<T = any>(key: string, value: T): T[];
  setByPriority<T = any>(key: string, value: T, index: number): T[] | false;
  delByPriority<T = any>(key: string, index: number): T[] | false;
  all(mode?: 'all'): Record<string, DataValue>;
  all(mode: 'object'): Array<[string, DataValue]>;
  all(mode: 'keys'): string[];
  all(mode: 'values'): DataValue[];
  all<T = any>(key: string): T;
  all(mode?: string): any;
  getAll(): Record<string, DataValue>;
  fetchAll(): Record<string, DataValue>;
  deleteAll(key?: string): boolean;
  clear(key?: string): boolean;
  startsWith<T = DataValue>(prefix: string): Array<KeyDataPair<T>>;
  includes<T = DataValue>(substring: string): Array<KeyDataPair<T>>;
  endsWith<T = DataValue>(suffix: string): Array<KeyDataPair<T>>;
  find<T = Record<string, any>>(key: string, query: FindQuery<T>, options?: FindOptions<T>): T[];
  findOne<T = Record<string, any>>(key: string, query: FindQuery<T>): T | null;
  findAndUpdate<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Array<{ old: T; new: T }>;
  findAndDelete<T = Record<string, any>>(key: string, query: FindQuery<T>): T[];
  findOneAndUpdate<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): { old: T; new: T };
  findOneAndDelete<T = Record<string, any>>(key: string, query: FindQuery<T>): T;

  setAsync<T = DataValue>(key: string, value: T, options?: SetOptions): Promise<T>;
  getAsync<T = DataValue>(key: string): Promise<T | undefined>;
  fetchAsync<T = DataValue>(key: string): Promise<T | undefined>;
  hasAsync(key: string): Promise<boolean>;
  checkAsync(key: string): Promise<boolean>;
  typeAsync(key: string): Promise<string | null>;
  delAsync(key: string): Promise<boolean>;
  deleteAsync(key: string): Promise<boolean>;
  ensureAsync<T = DataValue>(key: string, defaultValue: T): Promise<T>;
  updateAsync<T = DataValue>(key: string, updater: (current: T | undefined) => T, options?: SetOptions): Promise<T>;
  setManyAsync(entries: Record<string, any> | Array<[string, any]>, options?: SetOptions): Promise<Record<string, any>>;
  getManyAsync<T = DataValue>(keys: string[]): Promise<Record<string, T | undefined>>;
  deleteManyAsync(keys: string[]): Promise<number>;
  ttlAsync(key: string): Promise<number | null>;
  persistAsync(key: string): Promise<boolean>;
  addAsync(key: string, value: number): Promise<number>;
  subtractAsync(key: string, value: number): Promise<number>;
  subAsync(key: string, value: number): Promise<number>;
  pushAsync<T = any>(key: string, value: T): Promise<T[]>;
  unpushAsync<T = any>(key: string, value: T): Promise<T[]>;
  setByPriorityAsync<T = any>(key: string, value: T, index: number): Promise<T[] | false>;
  delByPriorityAsync<T = any>(key: string, index: number): Promise<T[] | false>;
  allAsync(mode?: 'all'): Promise<Record<string, DataValue>>;
  allAsync(mode: 'object'): Promise<Array<[string, DataValue]>>;
  allAsync(mode: 'keys'): Promise<string[]>;
  allAsync(mode: 'values'): Promise<DataValue[]>;
  allAsync<T = any>(key: string): Promise<T>;
  allAsync(mode?: string): Promise<any>;
  getAllAsync(): Promise<Record<string, DataValue>>;
  fetchAllAsync(): Promise<Record<string, DataValue>>;
  deleteAllAsync(key?: string): Promise<boolean>;
  clearAsync(key?: string): Promise<boolean>;
  startsWithAsync<T = DataValue>(prefix: string): Promise<Array<KeyDataPair<T>>>;
  includesAsync<T = DataValue>(substring: string): Promise<Array<KeyDataPair<T>>>;
  endsWithAsync<T = DataValue>(suffix: string): Promise<Array<KeyDataPair<T>>>;
  findAsync<T = Record<string, any>>(key: string, query: FindQuery<T>, options?: FindOptions<T>): Promise<T[]>;
  findOneAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T | null>;
  findAndUpdateAsync<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Promise<Array<{ old: T; new: T }>>;
  findAndDeleteAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T[]>;
  findOneAndUpdateAsync<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Promise<{ old: T; new: T }>;
  findOneAndDeleteAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T>;
}

export interface AsyncScopedDatabase {
  on(event: DatabaseEvent, listener: (...args: any[]) => void): AsyncMZRdb;
  once(event: DatabaseEvent, listener: (...args: any[]) => void): AsyncMZRdb;
  off(event: DatabaseEvent, listener: (...args: any[]) => void): AsyncMZRdb;
  path(prefix: string): AsyncScopedDatabase;

  set<T = DataValue>(key: string, value: T, options?: SetOptions): Promise<T>;
  get<T = DataValue>(key: string): Promise<T | undefined>;
  fetch<T = DataValue>(key: string): Promise<T | undefined>;
  has(key: string): Promise<boolean>;
  check(key: string): Promise<boolean>;
  type(key: string): Promise<string | null>;
  del(key: string): Promise<boolean>;
  delete(key: string): Promise<boolean>;
  ensure<T = DataValue>(key: string, defaultValue: T): Promise<T>;
  update<T = DataValue>(key: string, updater: (current: T | undefined) => T | Promise<T>, options?: SetOptions): Promise<T>;
  setMany(entries: Record<string, any> | Array<[string, any]>, options?: SetOptions): Promise<Record<string, any>>;
  getMany<T = DataValue>(keys: string[]): Promise<Record<string, T | undefined>>;
  deleteMany(keys: string[]): Promise<number>;
  ttl(key: string): Promise<number | null>;
  persist(key: string): Promise<boolean>;
  add(key: string, value: number): Promise<number>;
  subtract(key: string, value: number): Promise<number>;
  sub(key: string, value: number): Promise<number>;
  push<T = any>(key: string, value: T): Promise<T[]>;
  unpush<T = any>(key: string, value: T): Promise<T[]>;
  setByPriority<T = any>(key: string, value: T, index: number): Promise<T[] | false>;
  delByPriority<T = any>(key: string, index: number): Promise<T[] | false>;
  all(mode?: 'all'): Promise<Record<string, DataValue>>;
  all(mode: 'object'): Promise<Array<[string, DataValue]>>;
  all(mode: 'keys'): Promise<string[]>;
  all(mode: 'values'): Promise<DataValue[]>;
  all<T = any>(key: string): Promise<T>;
  all(mode?: string): Promise<any>;
  getAll(): Promise<Record<string, DataValue>>;
  fetchAll(): Promise<Record<string, DataValue>>;
  deleteAll(key?: string): Promise<boolean>;
  clear(key?: string): Promise<boolean>;
  startsWith<T = DataValue>(prefix: string): Promise<Array<KeyDataPair<T>>>;
  includes<T = DataValue>(substring: string): Promise<Array<KeyDataPair<T>>>;
  endsWith<T = DataValue>(suffix: string): Promise<Array<KeyDataPair<T>>>;
  find<T = Record<string, any>>(key: string, query: FindQuery<T>, options?: FindOptions<T>): Promise<T[]>;
  findOne<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T | null>;
  findAndUpdate<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Promise<Array<{ old: T; new: T }>>;
  findAndDelete<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T[]>;
  findOneAndUpdate<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Promise<{ old: T; new: T }>;
  findOneAndDelete<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T>;
}

export declare class BaseAdapter {
  constructor(options?: Record<string, any>);
  get(key: string): any;
  set(key: string, data: any, options?: SetOptions): any;
  delete(key: string): boolean;
  getAllData(): Record<string, any>;
  deleteAll(): boolean;
}

export declare class MZRdb {
  constructor(options?: MZRdbOptions);

  readonly version: string;
  readonly size: string;
  readonly ping: PingMetrics;
  readonly webPanelServer: WebPanelServer | null;

  static registerAdapter(name: string, AdapterClass: new (options?: any) => any): boolean;
  static getRegisteredAdapters(): string[];
  registerAdapter(name: string, AdapterClass: new (options?: any) => any): boolean;

  on(event: DatabaseEvent, listener: (...args: any[]) => void): this;
  once(event: DatabaseEvent, listener: (...args: any[]) => void): this;
  off(event: DatabaseEvent, listener: (...args: any[]) => void): this;

  setLanguage(language: SupportedLanguage): string;
  setReadable(readable: boolean): boolean;
  setNoBlankData(noBlankData: boolean): boolean;
  setCheckUpdates(checkUpdates: boolean): boolean;
  setShowSupportLink(showSupportLink: boolean): boolean;
  setEncryption(encryptionKey: string | null): boolean;
  setEncryptionKey(encryptionKey: string | null): boolean;
  setAutoFlush(autoFlush: boolean): boolean;
  setWebPanel(enabled: boolean, port?: number | WebPanelOptions, options?: WebPanelOptions): boolean;
  setAdapter(adapter: AdapterName | (new (options?: any) => any), options?: MongoOptions | MySQLOptions | FirebaseOptions | Record<string, any>): true;
  setFolder(folderName: string): true;
  setFile(fileName: string): true;
  setSeperator(separator: string): true;
  setSeparator(separator: string): true;
  setOptions(): any;

  path(prefix: string): ScopedDatabase;

  set<T = DataValue>(key: string, value: T, options?: SetOptions): T;
  get<T = DataValue>(key: string): T | undefined;
  fetch<T = DataValue>(key: string): T | undefined;
  has(key: string): boolean;
  check(key: string): boolean;
  type(key: string): string | null;
  del(key: string): boolean;
  delete(key: string): boolean;

  ensure<T = DataValue>(key: string, defaultValue: T): T;
  update<T = DataValue>(key: string, updater: (current: T | undefined) => T, options?: SetOptions): T;
  setMany(entries: Record<string, any> | Array<[string, any]>, options?: SetOptions): Record<string, any>;
  getMany<T = DataValue>(keys: string[]): Record<string, T | undefined>;
  deleteMany(keys: string[]): number;

  ttl(key: string): number | null;
  persist(key: string): boolean;
  pruneExpired(): number;

  add(key: string, value: number): number;
  subtract(key: string, value: number): number;
  sub(key: string, value: number): number;

  push<T = any>(key: string, value: T): T[];
  unpush<T = any>(key: string, value: T): T[];
  setByPriority<T = any>(key: string, value: T, index: number): T[] | false;
  delByPriority<T = any>(key: string, index: number): T[] | false;

  all(mode?: 'all'): Record<string, DataValue>;
  all(mode: 'object'): Array<[string, DataValue]>;
  all(mode: 'keys'): string[];
  all(mode: 'values'): DataValue[];
  all<T = DataValue>(key: string): T | undefined;
  all(mode?: string): any;
  getAll(): Record<string, DataValue>;
  fetchAll(): Record<string, DataValue>;
  deleteAll(): true;
  clear(): true;

  startsWith<T = DataValue>(prefix: string): Array<KeyDataPair<T>>;
  includes<T = DataValue>(substring: string): Array<KeyDataPair<T>>;
  endsWith<T = DataValue>(suffix: string): Array<KeyDataPair<T>>;

  setAsync<T = DataValue>(key: string, value: T, options?: SetOptions): Promise<T>;
  getAsync<T = DataValue>(key: string): Promise<T | undefined>;
  fetchAsync<T = DataValue>(key: string): Promise<T | undefined>;
  hasAsync(key: string): Promise<boolean>;
  checkAsync(key: string): Promise<boolean>;
  typeAsync(key: string): Promise<string | null>;
  delAsync(key: string): Promise<boolean>;
  deleteAsync(key: string): Promise<boolean>;
  ensureAsync<T = DataValue>(key: string, defaultValue: T): Promise<T>;
  updateAsync<T = DataValue>(key: string, updater: (current: T | undefined) => T, options?: SetOptions): Promise<T>;
  setManyAsync(entries: Record<string, any> | Array<[string, any]>, options?: SetOptions): Promise<Record<string, any>>;
  getManyAsync<T = DataValue>(keys: string[]): Promise<Record<string, T | undefined>>;
  deleteManyAsync(keys: string[]): Promise<number>;
  ttlAsync(key: string): Promise<number | null>;
  persistAsync(key: string): Promise<boolean>;
  pruneExpiredAsync(): Promise<number>;
  addAsync(key: string, value: number): Promise<number>;
  subtractAsync(key: string, value: number): Promise<number>;
  subAsync(key: string, value: number): Promise<number>;
  pushAsync<T = any>(key: string, value: T): Promise<T[]>;
  unpushAsync<T = any>(key: string, value: T): Promise<T[]>;
  setByPriorityAsync<T = any>(key: string, value: T, index: number): Promise<T[] | false>;
  delByPriorityAsync<T = any>(key: string, index: number): Promise<T[] | false>;
  allAsync(mode?: 'all'): Promise<Record<string, DataValue>>;
  allAsync(mode: 'object'): Promise<Array<[string, DataValue]>>;
  allAsync(mode: 'keys'): Promise<string[]>;
  allAsync(mode: 'values'): Promise<DataValue[]>;
  allAsync<T = DataValue>(key: string): Promise<T | undefined>;
  allAsync(mode?: string): Promise<any>;
  getAllAsync(): Promise<Record<string, DataValue>>;
  fetchAllAsync(): Promise<Record<string, DataValue>>;
  deleteAllAsync(): Promise<true>;
  clearAsync(): Promise<true>;
  startsWithAsync<T = DataValue>(prefix: string): Promise<Array<KeyDataPair<T>>>;
  includesAsync<T = DataValue>(substring: string): Promise<Array<KeyDataPair<T>>>;
  endsWithAsync<T = DataValue>(suffix: string): Promise<Array<KeyDataPair<T>>>;
  findAsync<T = Record<string, any>>(key: string, query: FindQuery<T>, options?: FindOptions<T>): Promise<T[]>;
  findOneAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T | null>;
  findAndUpdateAsync<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Promise<Array<{ old: T; new: T }>>;
  findAndDeleteAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T[]>;
  findOneAndUpdateAsync<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Promise<{ old: T; new: T }>;
  findOneAndDeleteAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T>;

  backup(fileName: string): true | string;
  loadBackup(filePath: string): true;
  destroy(): true;
  flush(): boolean;
  close(): boolean | Promise<boolean>;
  transaction<R = any>(fn: (tx: MZRdb) => R): R;
  length(type?: 'all' | 'char' | 'object' | 'word'): number;

  move(quickDB: QuickDB): Promise<true>;
  moveToMongo(jsondb: string | Record<string, any>): Promise<true>;
  moveFromMongo(source: Array<{ key: string; value: any }> | Record<string, { key: string; value: any }> | MZRdb | AsyncMZRdb): Promise<true>;
  uptime(): Promise<number>;
  connection(): Promise<string | boolean>;
  connecetion(): Promise<string | boolean>;
  disconnect(): Promise<boolean>;
  exports(fileName: string): true | Promise<true>;
  export(fileName: string): true | Promise<true>;
  deleteMongo(): true;

  find<T = Record<string, any>>(key: string, query: FindQuery<T>, options?: FindOptions<T>): T[];
  findOne<T = Record<string, any>>(key: string, query: FindQuery<T>): T | null;
  findAndUpdate<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Array<{ old: T; new: T }>;
  findAndDelete<T = Record<string, any>>(key: string, query: FindQuery<T>): T[];
  findOneAndUpdate<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): { old: T; new: T };
  findOneAndDelete<T = Record<string, any>>(key: string, query: FindQuery<T>): T;

  tables(): string[];
  registerMigration(name: string, fn: MigrationFn): true;
  registerMigration(fn: MigrationFn): true;
  migrate(sourcePath?: string): true | Promise<true>;
  migrate(migrations: Array<MigrationFn | { name?: string; fn: MigrationFn }>, context?: Record<string, any>): Promise<true>;
  migrate(context: Record<string, any>): Promise<true>;
}

export declare class AsyncMZRdb {
  constructor(options?: MZRdbOptions);

  readonly version: string;
  readonly size: string;
  readonly ping: Promise<PingMetrics>;
  readonly webPanelServer: WebPanelServer | null;

  on(event: DatabaseEvent, listener: (...args: any[]) => void): this;
  once(event: DatabaseEvent, listener: (...args: any[]) => void): this;
  off(event: DatabaseEvent, listener: (...args: any[]) => void): this;

  setLanguage(language: SupportedLanguage): string;
  setReadable(readable: boolean): boolean;
  setNoBlankData(noBlankData: boolean): boolean;
  setCheckUpdates(checkUpdates: boolean): boolean;
  setShowSupportLink(showSupportLink: boolean): boolean;
  setEncryption(encryptionKey: string | null): boolean;
  setEncryptionKey(encryptionKey: string | null): boolean;
  setAutoFlush(autoFlush: boolean): boolean;
  setWebPanel(enabled: boolean, port?: number | WebPanelOptions, options?: WebPanelOptions): boolean;
  setAdapter(adapter: AdapterName | (new (options?: any) => any), options?: MongoOptions | MySQLOptions | FirebaseOptions | Record<string, any>): true;
  setFolder(folderName: string): true;
  setFile(fileName: string): true;
  setSeperator(separator: string): true;
  setSeparator(separator: string): true;
  setOptions(): any;

  path(prefix: string): AsyncScopedDatabase;

  set<T = DataValue>(key: string, value: T, options?: SetOptions): Promise<T>;
  get<T = DataValue>(key: string): Promise<T | undefined>;
  fetch<T = DataValue>(key: string): Promise<T | undefined>;
  has(key: string): Promise<boolean>;
  check(key: string): Promise<boolean>;
  type(key: string): Promise<string | null>;
  del(key: string): Promise<boolean>;
  delete(key: string): Promise<boolean>;

  ensure<T = DataValue>(key: string, defaultValue: T): Promise<T>;
  update<T = DataValue>(key: string, updater: (current: T | undefined) => T | Promise<T>, options?: SetOptions): Promise<T>;
  setMany(entries: Record<string, any> | Array<[string, any]>, options?: SetOptions): Promise<Record<string, any>>;
  getMany<T = DataValue>(keys: string[]): Promise<Record<string, T | undefined>>;
  deleteMany(keys: string[]): Promise<number>;

  ttl(key: string): Promise<number | null>;
  persist(key: string): Promise<boolean>;
  pruneExpired(): Promise<number>;

  add(key: string, value: number): Promise<number>;
  subtract(key: string, value: number): Promise<number>;
  sub(key: string, value: number): Promise<number>;

  push<T = any>(key: string, value: T): Promise<T[]>;
  unpush<T = any>(key: string, value: T): Promise<T[]>;
  setByPriority<T = any>(key: string, value: T, index: number): Promise<T[] | false>;
  delByPriority<T = any>(key: string, index: number): Promise<T[] | false>;

  all(mode?: 'all'): Promise<Record<string, DataValue> | Array<{ key: string; value: any }>>;
  all(mode: 'object'): Promise<Array<[string, DataValue]>>;
  all(mode: 'keys'): Promise<string[]>;
  all(mode: 'values'): Promise<DataValue[]>;
  all<T = DataValue>(key: string): Promise<T | undefined>;
  all(mode?: string): Promise<any>;
  getAll(): Promise<Record<string, DataValue> | Array<{ key: string; value: any }>>;
  fetchAll(): Promise<Record<string, DataValue> | Array<{ key: string; value: any }>>;
  deleteAll(): Promise<true>;
  clear(): Promise<true>;

  startsWith<T = DataValue>(prefix: string): Promise<Array<KeyDataPair<T>>>;
  includes<T = DataValue>(substring: string): Promise<Array<KeyDataPair<T>>>;
  endsWith<T = DataValue>(suffix: string): Promise<Array<KeyDataPair<T>>>;

  setAsync<T = DataValue>(key: string, value: T, options?: SetOptions): Promise<T>;
  getAsync<T = DataValue>(key: string): Promise<T | undefined>;
  fetchAsync<T = DataValue>(key: string): Promise<T | undefined>;
  hasAsync(key: string): Promise<boolean>;
  checkAsync(key: string): Promise<boolean>;
  typeAsync(key: string): Promise<string | null>;
  delAsync(key: string): Promise<boolean>;
  deleteAsync(key: string): Promise<boolean>;
  ensureAsync<T = DataValue>(key: string, defaultValue: T): Promise<T>;
  updateAsync<T = DataValue>(key: string, updater: (current: T | undefined) => T | Promise<T>, options?: SetOptions): Promise<T>;
  setManyAsync(entries: Record<string, any> | Array<[string, any]>, options?: SetOptions): Promise<Record<string, any>>;
  getManyAsync<T = DataValue>(keys: string[]): Promise<Record<string, T | undefined>>;
  deleteManyAsync(keys: string[]): Promise<number>;
  ttlAsync(key: string): Promise<number | null>;
  persistAsync(key: string): Promise<boolean>;
  pruneExpiredAsync(): Promise<number>;
  addAsync(key: string, value: number): Promise<number>;
  subtractAsync(key: string, value: number): Promise<number>;
  subAsync(key: string, value: number): Promise<number>;
  pushAsync<T = any>(key: string, value: T): Promise<T[]>;
  unpushAsync<T = any>(key: string, value: T): Promise<T[]>;
  setByPriorityAsync<T = any>(key: string, value: T, index: number): Promise<T[] | false>;
  delByPriorityAsync<T = any>(key: string, index: number): Promise<T[] | false>;
  allAsync(mode?: 'all'): Promise<Record<string, DataValue> | Array<{ key: string; value: any }>>;
  allAsync(mode: 'object'): Promise<Array<[string, DataValue]>>;
  allAsync(mode: 'keys'): Promise<string[]>;
  allAsync(mode: 'values'): Promise<DataValue[]>;
  allAsync<T = DataValue>(key: string): Promise<T | undefined>;
  allAsync(mode?: string): Promise<any>;
  getAllAsync(): Promise<Record<string, DataValue> | Array<{ key: string; value: any }>>;
  fetchAllAsync(): Promise<Record<string, DataValue> | Array<{ key: string; value: any }>>;
  deleteAllAsync(): Promise<true>;
  clearAsync(): Promise<true>;
  startsWithAsync<T = DataValue>(prefix: string): Promise<Array<KeyDataPair<T>>>;
  includesAsync<T = DataValue>(substring: string): Promise<Array<KeyDataPair<T>>>;
  endsWithAsync<T = DataValue>(suffix: string): Promise<Array<KeyDataPair<T>>>;
  findAsync<T = Record<string, any>>(key: string, query: FindQuery<T>, options?: FindOptions<T>): Promise<T[]>;
  findOneAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T | null>;
  findAndUpdateAsync<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Promise<Array<{ old: T; new: T }>>;
  findAndDeleteAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T[]>;
  findOneAndUpdateAsync<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Promise<{ old: T; new: T }>;
  findOneAndDeleteAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T>;

  backup(fileName: string): Promise<true | string>;
  loadBackup(filePath: string): Promise<true>;
  destroy(): Promise<true>;
  flush(): boolean | Promise<boolean>;
  close(): Promise<boolean>;
  transaction<R = any>(fn: (tx: AsyncMZRdb) => R | Promise<R>): Promise<R>;
  length(type?: 'all' | 'char' | 'object' | 'word'): Promise<number>;

  move(quickDB: QuickDB): Promise<true>;
  moveToMongo(jsondb: string | Record<string, any>): Promise<true>;
  moveFromMongo(source: Array<{ key: string; value: any }> | Record<string, { key: string; value: any }> | MZRdb | AsyncMZRdb): Promise<true>;
  uptime(): Promise<number>;
  connection(): Promise<string | boolean>;
  connecetion(): Promise<string | boolean>;
  disconnect(): Promise<boolean>;
  exports(fileName: string): Promise<true>;
  export(fileName: string): Promise<true>;
  deleteMongo(): true;

  find<T = Record<string, any>>(key: string, query: FindQuery<T>, options?: FindOptions<T>): Promise<T[]>;
  findOne<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T | null>;
  findAndUpdate<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Promise<Array<{ old: T; new: T }>>;
  findAndDelete<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T[]>;
  findOneAndUpdate<T = Record<string, any>>(
    key: string,
    query: FindQuery<T>,
    update: Partial<T> | ((doc: T) => Partial<T>)
  ): Promise<{ old: T; new: T }>;
  findOneAndDelete<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T>;

  registerMigration(name: string, fn: MigrationFn): true;
  registerMigration(fn: MigrationFn): true;
  migrate(migrations?: Array<MigrationFn | { name?: string; fn: MigrationFn }>, context?: Record<string, any>): Promise<true>;
  migrate(context?: Record<string, any>): Promise<true>;
}

export interface MZRdbSingleton extends MZRdb {
  MZRdb: typeof MZRdb;
  createDatabase: typeof createDatabase;
  registerAdapter: typeof registerAdapter;
  BaseAdapter: typeof BaseAdapter;
  default: MZRdbSingleton;
}

export declare const version: string;
export declare const size: string;
export declare const ping: PingMetrics;

export declare function createDatabase(options: MZRdbOptions & { adapter: AsyncAdapterName }): AsyncMZRdb;
export declare function createDatabase(options?: MZRdbOptions): MZRdb;
export declare function registerAdapter(name: string, AdapterClass: new (options?: any) => any): boolean;
export declare function on(event: DatabaseEvent, listener: (...args: any[]) => void): MZRdbSingleton;
export declare function once(event: DatabaseEvent, listener: (...args: any[]) => void): MZRdbSingleton;
export declare function off(event: DatabaseEvent, listener: (...args: any[]) => void): MZRdbSingleton;

export declare function setLanguage(language: SupportedLanguage): string;
export declare function setReadable(readable: boolean): boolean;
export declare function setNoBlankData(noBlankData: boolean): boolean;
export declare function setCheckUpdates(checkUpdates: boolean): boolean;
export declare function setShowSupportLink(showSupportLink: boolean): boolean;
export declare function setEncryption(encryptionKey: string | null): boolean;
export declare function setEncryptionKey(encryptionKey: string | null): boolean;
export declare function setAutoFlush(autoFlush: boolean): boolean;
export declare function setWebPanel(enabled: boolean, port?: number | WebPanelOptions, options?: WebPanelOptions): boolean;
export declare function setAdapter(adapter: AdapterName | (new (options?: any) => any), options?: MongoOptions | MySQLOptions | FirebaseOptions | Record<string, any>): true;
export declare function setFolder(folderName: string): true;
export declare function setFile(fileName: string): true;
export declare function setSeperator(separator: string): true;
export declare function setSeparator(separator: string): true;
export declare function setOptions(): any;

export declare function path(prefix: string): ScopedDatabase;

export declare function set<T = DataValue>(key: string, value: T, options?: SetOptions): T;
export declare function get<T = DataValue>(key: string): T | undefined;
export declare function fetch<T = DataValue>(key: string): T | undefined;
export declare function has(key: string): boolean;
export declare function check(key: string): boolean;
export declare function type(key: string): string | null;
export declare function del(key: string): boolean;

export declare function ensure<T = DataValue>(key: string, defaultValue: T): T;
export declare function update<T = DataValue>(key: string, updater: (current: T | undefined) => T, options?: SetOptions): T;
export declare function setMany(entries: Record<string, any> | Array<[string, any]>, options?: SetOptions): Record<string, any>;
export declare function getMany<T = DataValue>(keys: string[]): Record<string, T | undefined>;
export declare function deleteMany(keys: string[]): number;

export declare function ttl(key: string): number | null;
export declare function persist(key: string): boolean;
export declare function pruneExpired(): number;

export declare function add(key: string, value: number): number;
export declare function subtract(key: string, value: number): number;
export declare function sub(key: string, value: number): number;

export declare function push<T = any>(key: string, value: T): T[];
export declare function unpush<T = any>(key: string, value: T): T[];
export declare function setByPriority<T = any>(key: string, value: T, index: number): T[] | false;
export declare function delByPriority<T = any>(key: string, index: number): T[] | false;

export declare function all(mode?: 'all'): Record<string, DataValue>;
export declare function all(mode: 'object'): Array<[string, DataValue]>;
export declare function all(mode: 'keys'): string[];
export declare function all(mode: 'values'): DataValue[];
export declare function all<T = DataValue>(key: string): T | undefined;
export declare function all(mode?: string): any;
export declare function getAll(): Record<string, DataValue>;
export declare function fetchAll(): Record<string, DataValue>;
export declare function deleteAll(): true;
export declare function clear(): true;

export declare function startsWith<T = DataValue>(prefix: string): Array<KeyDataPair<T>>;
export declare function includes<T = DataValue>(substring: string): Array<KeyDataPair<T>>;
export declare function endsWith<T = DataValue>(suffix: string): Array<KeyDataPair<T>>;

export declare function setAsync<T = DataValue>(key: string, value: T, options?: SetOptions): Promise<T>;
export declare function getAsync<T = DataValue>(key: string): Promise<T | undefined>;
export declare function fetchAsync<T = DataValue>(key: string): Promise<T | undefined>;
export declare function hasAsync(key: string): Promise<boolean>;
export declare function checkAsync(key: string): Promise<boolean>;
export declare function typeAsync(key: string): Promise<string | null>;
export declare function delAsync(key: string): Promise<boolean>;
export declare function deleteAsync(key: string): Promise<boolean>;
export declare function ensureAsync<T = DataValue>(key: string, defaultValue: T): Promise<T>;
export declare function updateAsync<T = DataValue>(key: string, updater: (current: T | undefined) => T, options?: SetOptions): Promise<T>;
export declare function setManyAsync(entries: Record<string, any> | Array<[string, any]>, options?: SetOptions): Promise<Record<string, any>>;
export declare function getManyAsync<T = DataValue>(keys: string[]): Promise<Record<string, T | undefined>>;
export declare function deleteManyAsync(keys: string[]): Promise<number>;
export declare function ttlAsync(key: string): Promise<number | null>;
export declare function persistAsync(key: string): Promise<boolean>;
export declare function pruneExpiredAsync(): Promise<number>;
export declare function addAsync(key: string, value: number): Promise<number>;
export declare function subtractAsync(key: string, value: number): Promise<number>;
export declare function subAsync(key: string, value: number): Promise<number>;
export declare function pushAsync<T = any>(key: string, value: T): Promise<T[]>;
export declare function unpushAsync<T = any>(key: string, value: T): Promise<T[]>;
export declare function setByPriorityAsync<T = any>(key: string, value: T, index: number): Promise<T[] | false>;
export declare function delByPriorityAsync<T = any>(key: string, index: number): Promise<T[] | false>;
export declare function allAsync(mode?: 'all'): Promise<Record<string, DataValue>>;
export declare function allAsync(mode: 'object'): Promise<Array<[string, DataValue]>>;
export declare function allAsync(mode: 'keys'): Promise<string[]>;
export declare function allAsync(mode: 'values'): Promise<DataValue[]>;
export declare function allAsync<T = DataValue>(key: string): Promise<T | undefined>;
export declare function allAsync(mode?: string): Promise<any>;
export declare function getAllAsync(): Promise<Record<string, DataValue>>;
export declare function fetchAllAsync(): Promise<Record<string, DataValue>>;
export declare function deleteAllAsync(): Promise<true>;
export declare function clearAsync(): Promise<true>;
export declare function startsWithAsync<T = DataValue>(prefix: string): Promise<Array<KeyDataPair<T>>>;
export declare function includesAsync<T = DataValue>(substring: string): Promise<Array<KeyDataPair<T>>>;
export declare function endsWithAsync<T = DataValue>(suffix: string): Promise<Array<KeyDataPair<T>>>;
export declare function findAsync<T = Record<string, any>>(key: string, query: FindQuery<T>, options?: FindOptions<T>): Promise<T[]>;
export declare function findOneAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T | null>;
export declare function findAndUpdateAsync<T = Record<string, any>>(
  key: string,
  query: FindQuery<T>,
  update: Partial<T> | ((doc: T) => Partial<T>)
): Promise<Array<{ old: T; new: T }>>;
export declare function findAndDeleteAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T[]>;
export declare function findOneAndUpdateAsync<T = Record<string, any>>(
  key: string,
  query: FindQuery<T>,
  update: Partial<T> | ((doc: T) => Partial<T>)
): Promise<{ old: T; new: T }>;
export declare function findOneAndDeleteAsync<T = Record<string, any>>(key: string, query: FindQuery<T>): Promise<T>;

export declare function backup(fileName: string): true | string;
export declare function loadBackup(filePath: string): true;
export declare function destroy(): true;
export declare function flush(): boolean;
export declare function close(): boolean | Promise<boolean>;
export declare function transaction<R = any>(fn: (tx: MZRdb) => R): R;
export declare function length(type?: 'all' | 'char' | 'object' | 'word'): number;

export declare function move(quickDB: QuickDB): Promise<true>;
export declare function moveToMongo(jsondb: string | Record<string, any>): Promise<true>;
export declare function moveFromMongo(source: Array<{ key: string; value: any }> | Record<string, { key: string; value: any }> | MZRdb | AsyncMZRdb): Promise<true>;
export declare function uptime(): Promise<number>;
export declare function connection(): Promise<string | boolean>;
export declare function connecetion(): Promise<string | boolean>;
export declare function disconnect(): Promise<boolean>;
export declare function exports(fileName: string): true | Promise<true>;
export declare function deleteMongo(): true;

export declare function find<T = Record<string, any>>(key: string, query: FindQuery<T>, options?: FindOptions<T>): T[];
export declare function findOne<T = Record<string, any>>(key: string, query: FindQuery<T>): T | null;
export declare function findAndUpdate<T = Record<string, any>>(
  key: string,
  query: FindQuery<T>,
  update: Partial<T> | ((doc: T) => Partial<T>)
): Array<{ old: T; new: T }>;
export declare function findAndDelete<T = Record<string, any>>(key: string, query: FindQuery<T>): T[];
export declare function findOneAndUpdate<T = Record<string, any>>(
  key: string,
  query: FindQuery<T>,
  update: Partial<T> | ((doc: T) => Partial<T>)
): { old: T; new: T };
export declare function findOneAndDelete<T = Record<string, any>>(key: string, query: FindQuery<T>): T;

export declare function tables(): string[];
export declare function registerMigration(name: string, fn: MigrationFn): true;
export declare function registerMigration(fn: MigrationFn): true;
export declare function migrate(sourcePath?: string): true | Promise<true>;
export declare function migrate(migrations: Array<MigrationFn | { name?: string; fn: MigrationFn }>, context?: Record<string, any>): Promise<true>;
export declare function migrate(context: Record<string, any>): Promise<true>;

export { del as delete };
export { exports as export };

declare const defaultDb: MZRdbSingleton;
export default defaultDb;