export type SupportedLanguage = 'en' | 'tr' | 'es' | 'de' | 'pt';
export type BuiltinAdapterName =
  | 'jsondb'
  | 'multifile-jsondb'
  | 'sqlitedb'
  | 'bsondb'
  | 'yamldb'
  | 'memorydb'
  | 'redisdb'
  | 'postgresdb'
  | 'mongodb';

export type AdapterName = BuiltinAdapterName | (string & {});
export type DataValue = boolean | string | number | Record<string, any> | any[] | null;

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
  host?: string;
  port?: number;
  password?: string;
  db?: number;
  prefix?: string;
  tableName?: string;
  connectionString?: string;
  ssl?: any;
  client?: any;
  pool?: any;
}

export interface SetOptions {
  /** Time-to-live in milliseconds before the key expires automatically. */
  ttl?: number;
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

  static registerAdapter(name: string, AdapterClass: new (options?: any) => any): boolean;
  static getRegisteredAdapters(): string[];
  registerAdapter(name: string, AdapterClass: new (options?: any) => any): boolean;

  on(event: 'set' | 'delete' | 'clear' | 'error' | string, listener: (...args: any[]) => void): this;
  once(event: string, listener: (...args: any[]) => void): this;
  off(event: string, listener: (...args: any[]) => void): this;

  setLanguage(language: SupportedLanguage): string;
  setReadable(readable: boolean): boolean;
  setNoBlankData(noBlankData: boolean): boolean;
  setCheckUpdates(checkUpdates: boolean): boolean;
  setShowSupportLink(showSupportLink: boolean): boolean;
  setEncryption(encryptionKey: string | null): boolean;
  setAutoFlush(autoFlush: boolean): boolean;
  setAdapter(adapter: AdapterName | (new (options?: any) => any), options?: MongoOptions | Record<string, any>): true;
  setFolder(folderName: string): true;
  setFile(fileName: string): true;
  setSeperator(separator: string): true;
  setSeparator(separator: string): true;
  setOptions(): any;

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
  all(mode?: 'all' | 'object' | 'keys' | 'values'): any;
  getAll(): Record<string, DataValue>;
  fetchAll(): Record<string, DataValue>;
  deleteAll(): true;
  clear(): true;

  startsWith<T = DataValue>(prefix: string): Array<KeyDataPair<T>>;
  includes<T = DataValue>(substring: string): Array<KeyDataPair<T>>;
  endsWith<T = DataValue>(suffix: string): Array<KeyDataPair<T>>;

  backup(fileName: string): true | string;
  loadBackup(filePath: string): true;
  destroy(): true;
  flush(): boolean;
  close(): boolean;
  transaction<R = any>(fn: (tx: MZRdb) => R): R;
  length(type?: 'all' | 'char' | 'object' | 'word'): number;

  move(quickDB: QuickDB): Promise<true>;
  moveToMongo(jsondb: string | Record<string, any>): Promise<true>;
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
  migrate(sourcePath?: string): true;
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

export declare function createDatabase(options?: MZRdbOptions): MZRdb;
export declare function registerAdapter(name: string, AdapterClass: new (options?: any) => any): boolean;
export declare function on(event: 'set' | 'delete' | 'clear' | 'error' | string, listener: (...args: any[]) => void): MZRdbSingleton;
export declare function once(event: string, listener: (...args: any[]) => void): MZRdbSingleton;
export declare function off(event: string, listener: (...args: any[]) => void): MZRdbSingleton;

export declare function setLanguage(language: SupportedLanguage): string;
export declare function setReadable(readable: boolean): boolean;
export declare function setNoBlankData(noBlankData: boolean): boolean;
export declare function setCheckUpdates(checkUpdates: boolean): boolean;
export declare function setShowSupportLink(showSupportLink: boolean): boolean;
export declare function setEncryption(encryptionKey: string | null): boolean;
export declare function setAutoFlush(autoFlush: boolean): boolean;
export declare function setAdapter(adapter: AdapterName | (new (options?: any) => any), options?: MongoOptions | Record<string, any>): true;
export declare function setFolder(folderName: string): true;
export declare function setFile(fileName: string): true;
export declare function setSeperator(separator: string): true;
export declare function setSeparator(separator: string): true;
export declare function setOptions(): any;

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
export declare function all(mode?: 'all' | 'object' | 'keys' | 'values'): any;
export declare function getAll(): Record<string, DataValue>;
export declare function fetchAll(): Record<string, DataValue>;
export declare function deleteAll(): true;
export declare function clear(): true;

export declare function startsWith<T = DataValue>(prefix: string): Array<KeyDataPair<T>>;
export declare function includes<T = DataValue>(substring: string): Array<KeyDataPair<T>>;
export declare function endsWith<T = DataValue>(suffix: string): Array<KeyDataPair<T>>;

export declare function backup(fileName: string): true | string;
export declare function loadBackup(filePath: string): true;
export declare function destroy(): true;
export declare function flush(): boolean;
export declare function close(): boolean;
export declare function transaction<R = any>(fn: (tx: MZRdb) => R): R;
export declare function length(type?: 'all' | 'char' | 'object' | 'word'): number;

export declare function move(quickDB: QuickDB): Promise<true>;
export declare function moveToMongo(jsondb: string | Record<string, any>): Promise<true>;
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
export declare function migrate(sourcePath?: string): true;

export { del as delete };
export { exports as export };

declare const defaultDb: MZRdbSingleton;
export default defaultDb;