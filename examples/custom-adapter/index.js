'use strict';

const { BaseAdapter, registerAdapter, createDatabase } = require('mzrdb');

class CustomMapAdapter extends BaseAdapter {
  constructor(options) {
    super(options);

    this.map = new Map();
  }

  set(key, data) {
    this.map.set(key, data);

    return data;
  }

  get(key) {
    return this.map.get(key);
  }

  delete(key) {
    return this.map.delete(key);
  }

  getAllData() {
    return Object.fromEntries(this.map.entries());
  }

  deleteAll() {
    this.map.clear();

    return true;
  }
}

registerAdapter('custom-map', CustomMapAdapter);

const db = createDatabase({ adapter: 'custom-map' });
db.ensure('counter', 0);
db.add('counter', 42);

console.log('Counter:', db.get('counter')); // 42