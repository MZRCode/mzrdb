'use strict';

const shared = require('./shared');
const path = require('path');
const fs = require('fs');

module.exports.set = shared.setNested;
module.exports.get = shared.getNested;
module.exports.remove = shared.removeNested;
module.exports.removeEmptyData = shared.removeEmptyData;

module.exports.fetchFiles = function (dbFolder, dbName) {
  const bson = require('bson');

  if (!fs.existsSync(dbFolder)) fs.mkdirSync(dbFolder, { recursive: true });

  const filePath = shared.resolveSafeFilePath(dbFolder, dbName, '.bson');
  if (!fs.existsSync(filePath)) fs.writeFileSync(filePath, bson.serialize({}));

  return path.normalize(filePath);
};