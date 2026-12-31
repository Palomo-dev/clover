/**
 * Comprueba un sorteo de Clover SIN Clover: otro lenguaje, solo lo que trae Node y sin leer nada del servidor.
 *
 *   node comprobar_sorteo.mjs prueba.json          la respuesta de GET /rifas/{codigo}/prueba-sorteo
 *   node comprobar_sorteo.mjs --lote               lee «semilla<TAB>aleatoriedad» por línea y escribe el número (examen)
 *
 * Pide la ronda directamente al faro público y repite la cuenta: SHA-256(«clover-azar-1|semilla|valor del faro»).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const FARO = 'https://api.drand.sh/52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971/public/';
const numeroDe = (semilla, valor) => BigInt('0x' + createHash('sha256').update(`clover-azar-1|${semilla}|${valor}`, 'utf8').digest('hex'));

const [modo] = process.argv.slice(2);
if (modo === '--lote') {
  const lineas = readFileSync(0, 'utf8').split('\n').filter(Boolean);
  process.stdout.write(lineas.map((l) => numeroDe(...l.split('\t')).toString()).join('\n'));
} else {
  const { datos, resultado } = JSON.parse(readFileSync(modo, 'utf8'));
  const { semilla, ronda } = datos.prueba;
  const faro = await (await fetch(FARO + ronda)).json();
  const numero = numeroDe(semilla, faro.randomness);
  const cifras = resultado.cifras;
  const salio = (numero % 10n ** BigInt(cifras)).toString().padStart(cifras, '0');
  const bien = numero.toString() === datos.numero_aleatorio && salio === resultado.ultimas_cifras;
  console.log(`Ronda ${ronda} del faro: ${faro.randomness}\nNúmero al azar: ${numero}\nÚltimas ${cifras} cifras: ${salio}`);
  console.log(bien ? 'COINCIDE con lo publicado.' : `NO COINCIDE: Clover publicó ${datos.numero_aleatorio}.`);
  process.exitCode = bien ? 0 : 1;
}
