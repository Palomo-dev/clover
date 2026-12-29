// Lista todos los componentes propios de la app, con sus usos y sus posibles gemelos.
//   node rediseno/inventario.mjs            tabla en consola
//   node rediseno/inventario.mjs --json     rediseno/inventario.json (para juntar los cinco inventarios)
// Un componente es toda función con nombre en mayúscula que devuelve JSX (también las de `memo` y las flechas).
import ts from 'typescript';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APPS = join(AQUI, '..', '..');
const RAIZ = join(APPS, '..');
const PROPIA = 'compradores-web';

function archivos(dir) {
  let salida = [];
  let hijos = [];
  try { hijos = readdirSync(dir, { withFileTypes: true }); } catch { return salida; }
  for (const h of hijos) {
    if (['node_modules', '.next', 'build', 'dist', 'capturas'].includes(h.name)) continue;
    const ruta = join(dir, h.name);
    if (h.isDirectory()) salida = salida.concat(archivos(ruta));
    else if (/\.tsx$/.test(h.name) && !/\.test\.tsx$/.test(h.name)) salida.push(ruta);
  }
  return salida;
}

const conJsx = (nodo) => {
  let hay = false;
  const ver = (n) => { if (hay) return; if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)) hay = true; else ts.forEachChild(n, ver); };
  ver(nodo);
  return hay;
};

function componentes(carpeta) {
  const lista = [];
  for (const ruta of archivos(carpeta)) {
    const texto = readFileSync(ruta, 'utf8');
    const sf = ts.createSourceFile(ruta, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const anotar = (nombre, nodo, exportado) => {
      if (!/^[A-ZÁÉÍÓÚÑ]/.test(nombre) || !conJsx(nodo)) return;
      const linea = (p) => sf.getLineAndCharacterOfPosition(p).line + 1;
      const cuerpo = nodo.getText(sf);
      const clases = [...new Set([...cuerpo.matchAll(/\b(c[lw]-[a-z0-9-]+)/g)].map((m) => m[1]))];
      lista.push({ nombre, archivo: relative(carpeta, ruta).replaceAll('\\', '/'), linea: linea(nodo.getStart(sf)), lineas: linea(nodo.end) - linea(nodo.getStart(sf)) + 1, exportado, clases: clases.length });
    };
    for (const n of sf.statements) {
      const exp = Boolean(ts.canHaveModifiers(n) && ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
      if (ts.isFunctionDeclaration(n) && n.name) anotar(n.name.text, n, exp);
      if (ts.isVariableStatement(n)) for (const d of n.declarationList.declarations) if (ts.isIdentifier(d.name) && d.initializer) {
        const i = d.initializer;
        if (ts.isArrowFunction(i) || ts.isFunctionExpression(i) || ts.isCallExpression(i)) anotar(d.name.text, d, exp);
      }
    }
  }
  return lista;
}

const mia = join(APPS, PROPIA, 'src');
const propios = componentes(mia);
const textos = archivos(mia).map((r) => readFileSync(r, 'utf8'));
const otras = Object.fromEntries(['rifadores-web', 'panel', 'compradores-movil', 'rifadores-movil'].map((a) => [a, componentes(join(APPS, a, 'src'))]));
const sistema = new Set([...componentes(join(RAIZ, 'packages', 'ui-web', 'src')), ...componentes(join(RAIZ, 'packages', 'ui-movil', 'src'))].filter((c) => c.exportado).map((c) => c.nombre));
const RUTA = /(^|\/)(page|layout|template|not-found|error|loading)\.tsx$/;

for (const c of propios) {
  c.usos = textos.reduce((n, t) => n + (t.match(new RegExp(`<${c.nombre}\\b`, 'g'))?.length ?? 0), 0);
  c.enSistema = sistema.has(c.nombre);
  c.repetido = propios.filter((o) => o.nombre === c.nombre).length;
  c.mismoNombreEn = Object.entries(otras).filter(([, l]) => l.some((o) => o.nombre === c.nombre)).map(([a]) => a);
  c.ruta = RUTA.test(c.archivo) && c.usos === 0;
}

if (process.argv.includes('--json')) writeFileSync(join(AQUI, 'inventario.json'), JSON.stringify(propios, null, 1));
const piezas = propios.filter((c) => !c.ruta);
console.log(`${propios.length} componentes: ${piezas.length} propios y ${propios.length - piezas.length} de ruta (page/layout).`);
if (!process.argv.includes('--json')) for (const c of piezas) console.log([`${c.archivo}:${c.linea}`, c.nombre, `${c.lineas}l`, `${c.usos}u`, c.enSistema ? 'SIS' : '-', c.repetido > 1 ? `x${c.repetido}` : '-', c.mismoNombreEn.join(',')].join(' | '));
if (process.argv.includes('--otras')) for (const [a, l] of Object.entries(otras)) console.log(`\n## ${a} (${l.length}): ${[...new Set(l.map((c) => c.nombre))].join(', ')}`);
if (process.argv.includes('--otras')) console.log(`\n## sistema: ${[...sistema].sort().join(', ')}`);

// --md: tablas para REDISENO.md, a partir de destinos.mjs. Falla si un componente no tiene destino o tiene dos.
if (process.argv.includes('--md')) {
  const { GRUPOS } = await import('./destinos.mjs');
  const visto = new Map();
  const fallas = [];
  const buscar = (clave) => {
    const [nombre, parte] = clave.split('@');
    const h = piezas.filter((c) => c.nombre === nombre && (!parte || c.archivo.includes(parte)));
    if (h.length !== 1) { fallas.push(`${clave}: ${h.length} coincidencias`); return null; }
    const k = `${h[0].archivo}#${h[0].nombre}`;
    if (visto.has(k)) fallas.push(`${clave}: ya estaba en ${visto.get(k)}`);
    return visto.set(k, clave), h[0];
  };
  const T = { retira: ['Se retira', 'Lo cubre'], sube: ['Sube al sistema', 'Nombre propuesto'], queda: ['Se queda', 'Pantallas'] };
  const total = {};
  let md = '';
  for (const [destino, [titulo, col]] of Object.entries(T)) {
    const g = GRUPOS.filter((x) => x[0] === destino).map((x) => [...x, x[2].map(buscar).filter(Boolean)]);
    total[destino] = g.reduce((n, x) => n + x[5].length, 0);
    const gemelo = destino !== 'queda';
    md += `\n### ${titulo} (${total[destino]})\n\n| ${col} | Piezas de esta app | ${gemelo ? 'Gemelos en otras apps | ' : ''}Nota |\n| --- | --- | ${gemelo ? '--- | ' : ''}--- |\n`;
    for (const [, objetivo, , gemelos, nota, cs] of g) md += `| ${gemelo ? `\`${objetivo.replaceAll(' / ', '` / `').replaceAll(' + ', '` + `')}\`` : objetivo} | ${cs.map((c) => `\`${c.nombre}\` (${c.archivo.replace(/^locales\//, '').replaceAll('[', '\\[')}:${c.linea})`).join('<br>') || 'Escrito a mano'} | ${gemelo ? `${gemelos} | ` : ''}${nota} |\n`;
  }
  for (const c of piezas) if (!visto.has(`${c.archivo}#${c.nombre}`)) fallas.push(`sin destino: ${c.nombre} (${c.archivo})`);
  writeFileSync(join(AQUI, 'inventario.md'), md);
  console.log(total, fallas.length ? `\n${fallas.join('\n')}` : '\nCompleto: cada componente tiene un solo destino.');
  if (fallas.length) process.exitCode = 1;
}
