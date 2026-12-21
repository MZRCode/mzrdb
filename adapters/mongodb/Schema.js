const { Schema, model, models } = require('mongoose');

const Default = new Schema({
  key: {
    type: Schema.Types.String,
    required: true,
  },
  value: {
    type: Schema.Types.Mixed,
    required: true,
  },
});

module.exports = (schema) => {
  const modelName = typeof schema === 'string' && schema.trim() ? schema : 'JSON';

  return models[modelName] || model(modelName, Default);
};