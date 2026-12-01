#!/usr/bin/env node
/**
 * Genera `src/api/contrato.ts` a partir del contrato de la API de Clover.
 *
 * Lee `docs/api/openapi.json` (esquemas y rutas) y `docs/api/ESTADO.md` (qué está «listo» y qué
 * «pendiente») y escribe:
 *   - un tipo TypeScript por cada esquema de `components.schemas`;
 *   - `Operaciones`: por cada «MÉTODO /ruta», los tipos de parámetros de ruta, consulta, cuerpo y respuesta;
 *   - `OPERACIONES`: la misma tabla en tiempo de ejecución (método, ruta, id, estado y códigos de respuesta);
 *   - `RUTAS_PENDIENTES`: lo que ESTADO.md anuncia como «pendiente» y todavía no existe.
 *
 * Node puro, sin dependencias. Uso (desde el paquete): `npm run contrato`.
 * Opciones: `--openapi <ruta>`, `--estado <ruta>`, `--salida <ruta>`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const paquete = resolve(aqui, '..');
const raiz = resolve(paquete, '..', '..');

function opcion(nombre, porDefecto) {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 && process.argv[i + 1] ? resolve(process.cwd(), process.argv[i + 1]) : porDefecto;
}

const rutaOpenapi = opcion('openapi', resolve(raiz, 'docs/api/openapi.json'));
const rutaEstado = opcion('estado', resolve(raiz, 'docs/api/ESTADO.md'));
const rutaSalida = opcion('salida', resolve(paquete, 'src/api/contrato.ts'));

const contrato = JSON.parse(readFileSync(rutaOpenapi, 'utf8'));
const esquemas = contrato.components?.schemas ?? {};
const METODOS = ['get', 'post', 'put', 'patch', 'delete'];

// ---------------------------------------------------------------------------------------------
// ESTADO.md: filas «| Pantalla | `GET` | `/ruta` | Qué hace | listo |»

/** @type {Map<string, { estado: string; pantalla: string; que: string }>} */
const estadoPorRuta = new Map();
if (existsSync(rutaEstado)) {
  for (const linea of readFileSync(rutaEstado, 'utf8').split(/\r?\n/)) {
    const celdas = linea.split('|').map((c) => c.trim());
    if (celdas.length < 7) continue;
    const metodo = celdas[2]?.replace(/`/g, '');
    const ruta = celdas[3]?.replace(/`/g, '');
    const estado = celdas[5]?.toLowerCase();
    if (!metodo || !ruta?.startsWith('/') || !/^[A-Z]+$/.test(metodo)) continue;
    estadoPorRuta.set(`${metodo} ${ruta}`, { estado: estado ?? '', pantalla: celdas[1] ?? '', que: celdas[4] ?? '' });
  }
}

// ---------------------------------------------------------------------------------------------
// Esquemas → tipos

/** Nombre de tipo válido en TypeScript. */
function nombreTipo(nombre) {
  const limpio = nombre.replace(/[^A-Za-z0-9_]/g, '_');
  return /^[0-9]/.test(limpio) ? `_${limpio}` : limpio;
}

function nombreRef(ref) {
  return nombreTipo(ref.split('/').pop());
}

function literal(valor) {
  return typeof valor === 'string' ? `'${valor.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : JSON.stringify(valor);
}

function clave(nombre) {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(nombre) ? nombre : literal(nombre);
}

function comentario(texto, sangria) {
  if (!texto) return '';
  const lineas = String(texto).trim().split(/\r?\n/);
  if (lineas.length === 1) return `${sangria}/** ${lineas[0].replace(/\*\//g, '* /')} */\n`;
  return `${sangria}/**\n${lineas.map((l) => `${sangria} * ${l.replace(/\*\//g, '* /')}`.trimEnd()).join('\n')}\n${sangria} */\n`;
}

function unir(tipos) {
  const unicos = [...new Set(tipos)];
  return unicos.length === 0 ? 'never' : unicos.join(' | ');
}

/** Convierte un esquema JSON a una expresión de tipo. */
function tipoDe(esquema, sangria = '') {
  if (!esquema || typeof esquema !== 'object' || Object.keys(esquema).length === 0) return 'unknown';
  if (esquema.$ref) return nombreRef(esquema.$ref);
  if (esquema.const !== undefined) return literal(esquema.const);
  if (Array.isArray(esquema.enum)) return unir(esquema.enum.map(literal));
  const variantes = esquema.anyOf ?? esquema.oneOf;
  if (Array.isArray(variantes)) return unir(variantes.map((v) => envolver(tipoDe(v, sangria))));
  if (Array.isArray(esquema.allOf)) return esquema.allOf.map((v) => envolver(tipoDe(v, sangria))).join(' & ');
  if (Array.isArray(esquema.type)) return unir(esquema.type.map((t) => tipoDe({ ...esquema, type: t }, sangria)));
  switch (esquema.type) {
    case 'string':
      return 'string';
    case 'integer':
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'null':
      return 'null';
    case 'array':
      return `${envolver(tipoDe(esquema.items, sangria))}[]`;
    case 'object':
      return tipoObjeto(esquema, sangria);
    default:
      return esquema.properties ? tipoObjeto(esquema, sangria) : 'unknown';
  }
}

function envolver(tipo) {
  return /[|&]/.test(tipo) && !/^\{[\s\S]*\}$/.test(tipo) ? `(${tipo})` : tipo;
}

/** Nota de formato para el comentario de un campo. */
function notaFormato(esquema) {
  const formatos = new Set();
  const visitar = (e) => {
    if (!e || typeof e !== 'object') return;
    if (e.format) formatos.add(e.format);
    for (const v of e.anyOf ?? e.oneOf ?? []) visitar(v);
  };
  visitar(esquema);
  if (formatos.has('date-time')) return 'Fecha y hora ISO 8601.';
  if (formatos.has('date')) return 'Fecha ISO (AAAA-MM-DD).';
  if (formatos.has('uuid')) return 'UUID.';
  return '';
}

/** Descripción y nota de formato, separadas por punto. */
function textoCampo(descripcion, nota) {
  const d = descripcion ? String(descripcion).trim().replace(/([^.!?»)])$/, '$1.') : '';
  return [d, nota].filter(Boolean).join(' ');
}

function tipoObjeto(esquema, sangria) {
  const props = esquema.properties ?? {};
  const nombres = Object.keys(props);
  if (nombres.length === 0) {
    const extra = esquema.additionalProperties;
    if (extra && typeof extra === 'object') return `Record<string, ${tipoDe(extra, sangria)}>`;
    return 'Record<string, unknown>';
  }
  const requeridos = new Set(esquema.required ?? []);
  const adentro = `${sangria}  `;
  const lineas = nombres.map((n) => {
    const p = props[n];
    const texto = textoCampo(p.description, notaFormato(p));
    return `${comentario(texto, adentro)}${adentro}${clave(n)}${requeridos.has(n) ? '' : '?'}: ${tipoDe(p, adentro)};`;
  });
  return `{\n${lineas.join('\n')}\n${sangria}}`;
}

function declaracion(nombre, esquema) {
  const texto = esquema.description && esquema.description !== esquema.title ? esquema.description : '';
  const doc = comentario(texto, '');
  const tipo = tipoDe(esquema);
  const esObjeto = tipo.startsWith('{');
  return esObjeto
    ? `${doc}export interface ${nombreTipo(nombre)} ${tipo}`
    : `${doc}export type ${nombreTipo(nombre)} = ${tipo};`;
}

// ---------------------------------------------------------------------------------------------
// Rutas → operaciones

function parametrosDe(operacion, lugar) {
  const lista = (operacion.parameters ?? []).filter((p) => p.in === lugar);
  if (lista.length === 0) return 'never';
  const lineas = lista.map((p) => {
    const texto = textoCampo(p.description, notaFormato(p.schema));
    return `${comentario(texto, '      ')}      ${clave(p.name)}${p.required ? '' : '?'}: ${tipoDe(p.schema, '      ')};`;
  });
  return `{\n${lineas.join('\n')}\n    }`;
}

/** Esquema JSON de un contenido: «application/json», con o sin «; charset=utf-8». */
function esquemaJson(contenido) {
  if (!contenido) return undefined;
  const clave = Object.keys(contenido).find((c) => c.split(';')[0].trim() === 'application/json');
  return clave ? contenido[clave]?.schema : undefined;
}

function respuestaDe(operacion) {
  const exitos = Object.entries(operacion.responses ?? {}).filter(([codigo]) => codigo.startsWith('2'));
  if (exitos.length === 0) return 'unknown';
  return unir(
    exitos.map(([, r]) => {
      const esquema = esquemaJson(r.content);
      return esquema ? tipoDe(esquema, '    ') : 'null';
    }),
  );
}

const operaciones = [];
for (const [ruta, item] of Object.entries(contrato.paths ?? {})) {
  for (const metodo of METODOS) {
    const op = item[metodo];
    if (!op) continue;
    const M = metodo.toUpperCase();
    const id = `${M} ${ruta}`;
    const enEstado = estadoPorRuta.get(id);
    operaciones.push({
      id,
      metodo: M,
      ruta,
      operacion: op.operationId ?? '',
      resumen: op.summary ?? enEstado?.que ?? '',
      estado: enEstado ? (enEstado.estado === 'listo' ? 'listo' : 'pendiente') : 'fuera_del_plan',
      pantalla: enEstado?.pantalla ?? '',
      exitos: Object.keys(op.responses ?? {}).filter((c) => c.startsWith('2')).map(Number),
      ruta_: parametrosDe(op, 'path'),
      consulta: parametrosDe(op, 'query'),
      encabezados: parametrosDe(op, 'header'),
      cuerpo: esquemaJson(op.requestBody?.content) ? tipoDe(esquemaJson(op.requestBody.content), '    ') : 'never',
      cuerpoRequerido: Boolean(op.requestBody?.required),
      salida: respuestaDe(op),
    });
  }
}

const pendientes = [...estadoPorRuta.entries()]
  .filter(([id, e]) => e.estado !== 'listo' && !operaciones.some((o) => o.id === id))
  .map(([id, e]) => ({ id, ...e }));

// ---------------------------------------------------------------------------------------------
// Salida

const origen = relative(paquete, rutaOpenapi).replace(/\\/g, '/');
const origenEstado = relative(paquete, rutaEstado).replace(/\\/g, '/');
const partes = [];
partes.push(`/**
 * GENERADO, no editar. Sale de \`${origen}\` y \`${origenEstado}\` con
 * \`npm run contrato\` (herramientas/generar-contrato.mjs). Para cambiarlo, regenera el contrato del backend.
 *
 * ${contrato.info?.title ?? 'API'} ${contrato.info?.version ?? ''} · OpenAPI ${contrato.openapi ?? ''}
 * ${Object.keys(esquemas).length} esquemas · ${operaciones.length} operaciones (${operaciones.filter((o) => o.estado === 'listo').length} «listo») · ${pendientes.length} rutas pendientes
 */
`);

partes.push('// ---- Esquemas (components.schemas) ----\n');
for (const [nombre, esquema] of Object.entries(esquemas)) partes.push(`${declaracion(nombre, esquema)}\n`);

partes.push(`// ---- Operaciones ----

/** Estado de una ruta según ESTADO.md: «listo», «pendiente» o implementada fuera del plan. */
export type EstadoOperacion = 'listo' | 'pendiente' | 'fuera_del_plan';

/** Tipos de cada operación: parámetros de ruta, consulta, encabezados, cuerpo y respuesta de éxito. */
export interface Operaciones {`);
for (const o of operaciones) {
  partes.push(`${comentario(`${o.resumen}${o.pantalla ? ` · ${o.pantalla}` : ''} · ${o.estado}`, '  ')}  ${literal(o.id)}: {
    ruta: ${o.ruta_};
    consulta: ${o.consulta};
    encabezados: ${o.encabezados};
    cuerpo: ${o.cuerpo};
    salida: ${o.salida};
  };`);
}
partes.push('}\n');

partes.push(`export type ClaveOperacion = keyof Operaciones;

export interface InfoOperacion {
  metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  ruta: string;
  operacion: string;
  estado: EstadoOperacion;
  /** Códigos HTTP de éxito. */
  exitos: readonly number[];
  /** Si el cuerpo es obligatorio. */
  cuerpoRequerido: boolean;
}

/** Tabla de operaciones en tiempo de ejecución. */
export const OPERACIONES: { readonly [K in ClaveOperacion]: InfoOperacion } = {`);
for (const o of operaciones) {
  partes.push(
    `  ${literal(o.id)}: { metodo: ${literal(o.metodo)}, ruta: ${literal(o.ruta)}, operacion: ${literal(o.operacion)}, estado: ${literal(o.estado)}, exitos: [${o.exitos.join(', ')}], cuerpoRequerido: ${o.cuerpoRequerido} },`,
  );
}
partes.push('};\n');

partes.push(`/** Rutas que ESTADO.md anuncia como pendientes y que todavía no están en el contrato. */
export const RUTAS_PENDIENTES: readonly { id: string; pantalla: string; que: string }[] = [`);
for (const p of pendientes) {
  partes.push(`  { id: ${literal(p.id)}, pantalla: ${literal(p.pantalla)}, que: ${literal(p.que)} },`);
}
partes.push('];\n');

writeFileSync(rutaSalida, `${partes.join('\n')}`.replace(/\n{3,}/g, '\n\n'), 'utf8');
console.log(
  `contrato.ts: ${Object.keys(esquemas).length} esquemas, ${operaciones.length} operaciones, ${pendientes.length} pendientes → ${relative(process.cwd(), rutaSalida)}`,
);
