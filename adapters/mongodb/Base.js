'use strict';

const EventEmitter = require('events').EventEmitter;
const mongoose = require('mongoose');

class Base extends EventEmitter {
  constructor(mongoURL, connectionOptions = {}) {
    super();

    if (!mongoURL || typeof mongoURL !== 'string' || !mongoURL.startsWith('mongodb')) throw new TypeError('No valid mongodb url was provided!');
    if (typeof connectionOptions !== 'object' || connectionOptions === null) throw new TypeError(`Expected Object for connectionOptions, received ${typeof connectionOptions}`);

    this.mongoURI = mongoURL;
    this.options = connectionOptions;
    this.connection = this._create();

    mongoose.connection.on('error', (e) => {
      this.emit('error', e);
    });

    mongoose.connection.on('open', () => {
      this.readyMongo = new Date();

      console.log('[MZRDB] Connected MongoDB');
    });
  }

  _create() {
    if (mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) {
      this.readyMongo = this.readyMongo || new Date();

      return Promise.resolve(mongoose.connection);
    };

    return mongoose.connect(this.mongoURI, this.options);
  }

  _destroyDatabase() {
    mongoose.disconnect();
    this.readyMongo = undefined;

    return true;
  }

  get _state() {
    if (!mongoose.connection || typeof mongoose.connection.readyState !== 'number') return 'Disconnected';

    switch (mongoose.connection.readyState) {
      case 0: return 'Disconnected';
      case 1: return 'Connected with mzrdb';
      case 2: return 'Connecting';
      case 3: return 'Disconnecting';
      default: return 'Disconnected';
    }
  }
}

module.exports = Base;