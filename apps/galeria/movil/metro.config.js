/* eslint-disable @typescript-eslint/no-require-imports -- Metro lee este archivo como CommonJS. */
// Metro de la galería móvil. Expo SDK 58 ya detecta el monorepo de npm (watchFolders y
// nodeModulesPaths); aquí solo se dejan fuera carpetas que la galería no usa y que hacen
// que el observador de archivos tarde tanto en arrancar que falla («Failed to start watch mode»):
// las compilaciones .next de las apps web (cambian todo el tiempo), el backend y el diseño.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const raiz = path.resolve(__dirname, "../../..");
const escapar = (ruta) => ruta.replace(/[\\/]/g, "[\\\\/]").replace(/\./g, "\\.");

const fuera = [
  /[\\/]\.next[\\/].*/,
  /[\\/]\.git[\\/].*/,
  new RegExp(`^${escapar(path.join(raiz, "backend"))}[\\\\/].*`),
  new RegExp(`^${escapar(path.join(raiz, "diseno"))}[\\\\/].*`),
  new RegExp(`^${escapar(path.join(raiz, "docs"))}[\\\\/].*`),
  new RegExp(`^${escapar(path.join(raiz, "docs-ui"))}[\\\\/].*`),
];

const previo = config.resolver.blockList;
config.resolver.blockList = [...(Array.isArray(previo) ? previo : previo ? [previo] : []), ...fuera];

module.exports = config;
