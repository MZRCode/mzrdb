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

void score;
void ensured;
void txResult;
void players;