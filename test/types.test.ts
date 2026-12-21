import db, { createDatabase, MZRdb, registerAdapter, BaseAdapter, type MZRdbOptions } from '../typings/index';

const opts: MZRdbOptions = {
  adapter: 'multifile-jsondb',
  folder: './tmp-types',
  language: 'tr',
  showSupportLink: false,
};

const instance = createDatabase(opts);

instance.set<number>('score', 10, { ttl: 5000 });

const score: number | undefined = instance.get<number>('score');
const ensured: { coins: number } = instance.ensure('user', { coins: 100 });
const txResult: string = instance.transaction((tx) => {
  tx.add('score', 5);

  return 'ok';
});

const direct = new MZRdb({ adapter: 'sqlitedb' });
const players = direct.find<{ name: string; score: number }>(
  'players',
  { score: { $gte: 100 } },
  { sort: { score: -1 }, limit: 5 }
);

class Custom extends BaseAdapter {
  get(key: string) { return key; }
}

registerAdapter('typed-custom', Custom);

db.setAdapter('redisdb', { url: 'redis://127.0.0.1:6379' });
db.setAdapter('postgresdb', { url: 'postgres://localhost/app' });
db.setAdapter('mysqldb', { host: 'localhost', user: 'root', database: 'app' });
db.setAdapter('firebasedb', { databaseURL: 'https://demo.firebaseio.com' });

const scoped = instance.path('users');
scoped.set('1.name', 'Ada');

const asyncMysql = createDatabase({ adapter: 'mysqldb', host: 'localhost', database: 'app' });
const mysqlPromise: Promise<string | undefined> = asyncMysql.get<string>('k');
const syncAsyncPromise: Promise<number | undefined> = instance.getAsync<number>('score');
const allKeys: string[] = instance.all('keys');
const scopedAll: Record<string, any> | undefined = instance.all<Record<string, any>>('users');
const asyncScopedAll: Promise<{ name: string } | undefined> = asyncMysql.all<{ name: string }>('users.1');

instance.registerMigration('v1', async (migratedDb) => {
  await migratedDb.setAsync('migrated', true);
});

void score;
void ensured;
void txResult;
void players;
void mysqlPromise;
void syncAsyncPromise;
void allKeys;
void scopedAll;
void asyncScopedAll;