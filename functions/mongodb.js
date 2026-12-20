'use strict';

const shared = require('./shared');

module.exports.set = shared.setNested;
module.exports.get = shared.getNested;
module.exports.remove = shared.removeNested;
module.exports.removeEmptyData = shared.removeEmptyData;