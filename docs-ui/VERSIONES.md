# Versiones fijadas de Clover

Fecha: 30/11/2026. Dueña de este archivo: la sesión del sistema de diseño (`packages/`, `docs-ui/`, `package.json` de la raíz).

Todas las apps usan **exactamente** estas versiones. Si necesitas otra, pídela; no la cambies en tu app, porque hay un solo `node_modules` y un solo `package-lock.json` en la raíz.

## Cómo se eligieron

- **Expo, React Native y React**: la tabla de compatibilidad que trae Expo SDK 58 (`expo/bundledNativeModules.json` de `expo@58.1.0`, la misma que usa `npx expo install`) y la plantilla oficial `expo-template-blank-typescript@sdk-58`. React queda en la versión exacta que pide Expo (19.3.0); Next.js 16 acepta `^19`, así que web y móvil comparten la misma copia de React. La raíz lo fuerza con `overrides`.
- **Next.js**: la última estable en npm (`next@16.4.6`), cuyos pares son `react ^19` y `node >=20.9`.
- **TypeScript 6.0**, no 7: `typescript-eslint@8.74.0` solo admite `typescript >=4.8.4 <6.1.0`, y la plantilla de Expo SDK 58 usa `~6.0.3`.
- **ESLint 9**, no 10: `eslint-config-next@16.4.6` y los complementos de React aún se prueban sobre la 9.

## Tabla

| Paquete | Versión | Dónde |
| --- | --- | --- |
| Node | 22.14.0 (mínimo 22.14) | equipo |
| npm | 11.0.0 (workspaces) | equipo |
| `react` | `19.3.0` (exacta) | todas |
| `react-dom` | `19.3.0` (exacta) | web, Expo web |
| `next` | `16.4.6` | web y panel |
| `eslint-config-next` | `16.4.6` | web y panel |
| `expo` | `~58.1.0` | móvil |
| `react-native` | `0.88.1` (exacta) | móvil |
| `react-native-web` | `~0.21.4` | móvil (Expo para web) |
| `@expo/metro-runtime` | `~58.0.17` | móvil (Expo para web) |
| `expo-font` | `~58.0.12` | móvil |
| `expo-status-bar` | `~58.0.5` | móvil |
| `expo-router` | `~58.0.33` | móvil, si usas rutas |
| `react-native-svg` | `15.16.0` | móvil (íconos y logos) |
| `react-native-safe-area-context` | `~5.11.1` | móvil |
| `react-native-reanimated` | `4.7.1` | móvil, solo si de verdad lo necesitas |
| `expo-camera` | `~58.0.14` | móvil (escáner de QR) |
| `typescript` | `~6.0.3` | raíz |
| `@types/react` | `~19.3.0` | todas |
| `@types/node` | `^22.15.0` | raíz |
| `eslint` | `9.39.5` | raíz |
| `typescript-eslint` | `8.74.0` | `@clover/config` |
| `@eslint/js` | `9.39.5` | `@clover/config` |
| `eslint-plugin-react-hooks` | `7.1.1` | `@clover/config` |
| `vitest` | `5.1.2` | raíz: pruebas de paquetes y apps web |
| `jsdom` | `27.4.0` (la 31 pide Node 22.22+) | pruebas de componentes web |
| `@testing-library/react` | `16.3.3` | pruebas de componentes web |
| `jest-expo` | `~58.0.16` | pruebas de apps y componentes móviles |
| `jest` | `~30.5.2` (la que pide `jest-expo`) | pruebas móviles |
| `test-renderer` | `1.3.0` (la que pide `jest-expo`) | pruebas móviles |
| `@testing-library/react-native` | `14.1.0` | pruebas móviles |
| `@types/jest` | `30.0.0` | pruebas móviles |
| `@testing-library/user-event` | `14.6.13` | pruebas web |
| `@testing-library/jest-dom` | `8.0.0` | pruebas web |
| `@expo-google-fonts/geist` | `0.4.2` | fuentes en móvil (las trae `@clover/ui-movil`) |
| `@expo-google-fonts/geist-mono` | `0.4.3` | fuentes en móvil (las trae `@clover/ui-movil`) |

Todas las filas quedaron confirmadas con la instalación del 30/11/2026: tipos, lint y pruebas pasan en `@clover/tokens`, `@clover/ui-web` y `@clover/ui-movil`.

Aviso esperado: npm marca `eslint@9.39.5` como «no longer supported». Se queda en la 9 a propósito: `eslint-plugin-react`, `eslint-plugin-import` y `eslint-plugin-jsx-a11y`, que trae `eslint-config-next@16.4.6`, solo admiten hasta ESLint 9.

## Corredor de pruebas

- **Web, panel y paquetes**: Vitest 5 (`vitest run`), con `jsdom` y Testing Library para componentes.
- **Móvil**: `jest-expo` (el preset oficial de Expo) con Testing Library para React Native.

## Convenciones para cada app

- Nombre del paquete: `@clover/<carpeta>` (por ejemplo, `@clover/compradores-web`).
- Scripts: `dev`, `build`, `tipos` (`tsc --noEmit`), `lint` y `test` (y `prueba` como alias de `test`).
- TypeScript: `"extends": "@clover/config/tsconfig.nextjs.json"` (Next.js) o `"@clover/config/tsconfig.expo.json"` (Expo). Para paquetes sin React: `tsconfig.base.json`.
- ESLint: `eslint.config.mjs` con `export { default } from "@clover/config/eslint";` (o compón `base`, `react` y `pruebas`; en Next.js agrega `eslint-config-next`).
- Next.js: `transpilePackages: ["@clover/tokens", "@clover/ui-web"]` en `next.config.ts`; los paquetes se publican como fuente TypeScript.
- Expo: Expo SDK 58 detecta solo el monorepo de npm; no hace falta tocar `metro.config.js` salvo para algo propio.
- Puertos: galería web 3100 · galería de Expo para web 8100 · apps 3101, 3102, 3103, 8101 y 8102 · API 8000.
- Dependencias en tu `package.json` con estas mismas versiones; luego instala desde la raíz con el candado `.instalando` (ver abajo).

## Candado para instalar

Hay seis sesiones y un solo `node_modules`. Antes de cualquier `npm install`:

```sh
mkdir C:\Users\USUARIO\clover\.instalando   # si ya existe, falla: espera 30 s y reintenta
npm install                                # desde la raíz
rmdir C:\Users\USUARIO\clover\.instalando
```

Nunca borres `node_modules` ni `package-lock.json` de la raíz.
