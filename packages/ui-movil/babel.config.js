// Babel solo para las pruebas (jest-expo). Metro usa la configuración de cada app.
module.exports = function (api) {
  api.cache(true);
  return { presets: ["babel-preset-expo"] };
};
