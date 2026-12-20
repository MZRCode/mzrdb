const db = require('mzrdb');

db.setAdapter('multifile-jsondb');
db.setReadable(true);

// db.migrate('./old-mzrdb/mzrdb.json');

console.log(db.get('afk'));
// console.log('------------------');
// console.log(db.get('afk.1502427564243943465'));
// console.log('------------------');
// console.log(db.get('afk.1143582409770684519.sebep'));