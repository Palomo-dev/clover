/**
 * Datos fijos del grupo «dinero»: rifas RF-00143 a RF-00159 (g2 §0.4), usuarios
 * nuevos (US-105001 a US-105041) y lo que cada rifa necesita para A7, A8 y A12
 * (derechos, resultado, ganador, cuenta de destino, premio y comprobantes).
 *
 * Las rifas de las apps (RF-00139, RF-00142, RF-00151) están en ejemplo/rifas.ts y
 * aquí solo se nombran por id. Los rifadores son los del registro común (US-1012xx).
 */
import type { ClavePersona, Fecha, FechaHora, IdMovimiento, IdRifa, IdUsuario, ResultadoSorteo, Rifa, Usuario } from "../../tipos/comun";
import type { CuentaDestino, DatosComprador, GeneroDocumento } from "../../tipos/dinero";
import { numeroGanador } from "../../../reglas/tamano";

const AUT = "Res. 0000 de 2026";

/**
 * Resultado confirmado (lo que A6 deja en `Rifa.resultado`). El número ganador sale
 * de `numeroGanador`. Boyacá 28/11/2026 usa el premio mayor corregido del grupo 1
 * (4985, serie 087; ver operacion/sorteos.ts, RF-00168): diferencia con el diseño.
 */
function res(boletos: number, numero: string, serie: string, confirmado: string, por: ClavePersona, ganadorId: IdUsuario): ResultadoSorteo {
  const g = numeroGanador(boletos, { numero, serie });
  if (!g.ok) throw new Error(`Resultado inválido: ${numero}`);
  return { premioMayor: { numero, serie }, numero: g.numero, confirmado: `${confirmado}:00-05:00`, confirmadoPor: por, ganadorId };
}
const NIT = "900.000.000-0";

export const RIFAS_DINERO: Rifa[] = [
  { id: "RF-00143", nombre: "Bicicleta Specialized Rockhopper", rifadorId: "US-101201", rifador: "Ruedas de Boyacá S.A.S.", boletos: 100, precio: 45_000, premio: 2_150_000, loteria: "boyaca", sorteo: "2026-11-28T22:40:00-05:00", estado: "sorteada", vendidos: 100, autorizacion: AUT, creada: "2026-10-10T10:20:00-05:00", resultado: res(100, "4985", "087", "2026-11-29T09:40", "agomez", "US-100318") },
  { id: "RF-00144", nombre: "Televisor LG OLED 65\"", rifadorId: "US-101203", rifador: "Electro Antioquia S.A.S.", boletos: 1000, precio: 25_000, premio: 10_990_000, loteria: "medellin", sorteo: "2026-11-27T23:00:00-05:00", estado: "premio_entregado", vendidos: 1000, autorizacion: AUT, creada: "2026-10-02T09:15:00-05:00", resultado: res(1000, "5381", "214", "2026-11-28T09:30", "jtorres", "US-105038") },
  { id: "RF-00145", nombre: "Portátil Lenovo Yoga 7", rifadorId: "US-102118", rifador: "Tecno Pereira S.A.S.", boletos: 100, precio: 90_000, premio: 4_299_000, loteria: "manizales", sorteo: "2026-11-25T23:00:00-05:00", estado: "premio_entregado", vendidos: 96, autorizacion: AUT, creada: "2026-10-01T11:40:00-05:00", resultado: res(100, "3617", "045", "2026-11-26T09:20", "jtorres", "US-105039") },
  { id: "RF-00146", nombre: "Freidora de aire Oster 5,5 L", rifadorId: "US-101377", rifador: "Hogar Bogotá S.A.S.", boletos: 100, precio: 20_000, premio: 899_000, loteria: "bogota", sorteo: "2026-10-29T22:30:00-05:00", estado: "sorteada", vendidos: 100, autorizacion: AUT, creada: "2026-09-18T15:05:00-05:00", resultado: res(100, "6630", "152", "2026-10-30T09:20", "agomez", "US-100745") },
  { id: "RF-00147", nombre: "PlayStation 5 Pro", rifadorId: "US-101202", rifador: "Gamer Store Bogotá S.A.S.", boletos: 100, precio: 50_000, premio: 3_799_000, loteria: "bogota", sorteo: "2026-11-26T22:30:00-05:00", estado: "premio_entregado", vendidos: 100, autorizacion: AUT, creada: "2026-10-05T16:30:00-05:00", resultado: res(100, "9024", "098", "2026-11-27T09:25", "agomez", "US-105040") },
  { id: "RF-00148", nombre: "Kit de herramientas DeWalt", rifadorId: "US-101206", rifador: "Ferretería El Tornillo S.A.S.", boletos: 100, precio: 30_000, premio: 1_650_000, loteria: "boyaca", sorteo: "2026-12-12T22:40:00-05:00", estado: "suspendida", vendidos: 37, autorizacion: AUT, creada: "2026-11-02T08:50:00-05:00" },
  { id: "RF-00149", nombre: "Consola Nintendo Switch 2", rifadorId: "US-101202", rifador: "Gamer Store Bogotá S.A.S.", boletos: 100, precio: 40_000, premio: 2_399_000, loteria: "manizales", sorteo: "2026-11-18T23:00:00-05:00", estado: "sorteada", vendidos: 100, autorizacion: AUT, creada: "2026-09-28T10:10:00-05:00", resultado: res(100, "0846", "201", "2026-11-19T09:30", "jtorres", "US-100631") },
  { id: "RF-00150", nombre: "Lavadora LG 17 kg", rifadorId: "US-101203", rifador: "Electro Antioquia S.A.S.", boletos: 100, precio: 55_000, premio: 2_590_000, loteria: "medellin", sorteo: "2026-11-20T23:00:00-05:00", estado: "sorteada", vendidos: 100, autorizacion: AUT, creada: "2026-09-30T14:25:00-05:00", resultado: res(100, "2209", "033", "2026-11-21T09:45", "jtorres", "US-100552") },
  { id: "RF-00152", nombre: "Tablet Samsung Galaxy Tab S10", rifadorId: "US-102118", rifador: "Tecno Pereira S.A.S.", boletos: 100, precio: 35_000, premio: 1_899_000, loteria: "boyaca", sorteo: "2026-11-21T22:40:00-05:00", estado: "premio_entregado", vendidos: 100, autorizacion: AUT, creada: "2026-09-29T09:35:00-05:00", resultado: res(100, "1163", "176", "2026-11-22T09:35", "jtorres", "US-105041") },
  { id: "RF-00153", nombre: "Aspiradora robot Roborock Q7", rifadorId: "US-101218", rifador: "Casa Útil Medellín S.A.S.", boletos: 100, precio: 25_000, premio: 1_290_000, loteria: "medellin", sorteo: "2026-11-27T23:00:00-05:00", estado: "sorteada", vendidos: 92, autorizacion: AUT, creada: "2026-10-12T13:00:00-05:00", resultado: res(100, "5381", "214", "2026-11-28T09:35", "jtorres", "US-100877") },
  { id: "RF-00156", nombre: "Moto eléctrica Super Soco CPx", rifadorId: "US-100142", rifador: "Motos del Valle S.A.S.", boletos: 1000, precio: 30_000, premio: 14_990_000, loteria: "medellin", sorteo: "2027-02-05T23:00:00-05:00", estado: "en_revision", vendidos: 0, creada: "2026-12-02T09:30:00-05:00" },
  { id: "RF-00157", nombre: "Cámara Sony ZV-E10 II", rifadorId: "US-101217", rifador: "Foto Centro Cali S.A.S.", boletos: 100, precio: 40_000, premio: 2_349_000, loteria: "manizales", sorteo: "2027-01-20T23:00:00-05:00", estado: "en_revision", vendidos: 0, creada: "2026-12-01T17:20:00-05:00" },
  { id: "RF-00158", nombre: "Patineta eléctrica Xiaomi 4 Pro", rifadorId: "US-101201", rifador: "Ruedas de Boyacá S.A.S.", boletos: 100, precio: 25_000, premio: 1_349_000, loteria: "boyaca", sorteo: "2027-01-23T22:40:00-05:00", estado: "en_revision", vendidos: 0, creada: "2026-12-01T12:05:00-05:00" },
  { id: "RF-00159", nombre: "Guitarra Yamaha Pacifica 112V", rifadorId: "US-101216", rifador: "Música Medellín S.A.S.", boletos: 100, precio: 20_000, premio: 1_150_000, loteria: "bogota", sorteo: "2027-01-21T22:30:00-05:00", estado: "en_revision", vendidos: 0, creada: "2026-12-03T18:45:00-05:00" },
];

// ───────────────────────────── Usuarios nuevos (US-105001 a US-105041) ─────────────────────────────

const NOMBRES: [string, string][] = [
  ["Sofía Martínez", "Bogotá"], ["Mateo Rojas", "Tunja"], ["Valeria Castro", "Cali"], ["Camilo Herrera", "Medellín"],
  ["Isabella Gutiérrez", "Bucaramanga"], ["Nicolás Ramírez", "Duitama"], ["Mariana López", "Sogamoso"], ["Felipe Moreno", "Bogotá"],
  ["Gabriela Jiménez", "Paipa"], ["Sebastián Ortega", "Tunja"], ["Daniela Quintero", "Pereira"], ["Alejandro Suárez", "Bogotá"],
  ["Manuela Ospina", "Manizales"], ["Tomás Arango", "Medellín"], ["Luisa Bedoya", "Armenia"], ["David Zapata", "Chiquinquirá"],
  ["Natalia Gil", "Tunja"], ["Esteban Vélez", "Envigado"], ["Carolina Toro", "Bogotá"], ["Miguel Duque", "Villa de Leyva"],
  ["Ana María Cano", "Medellín"], ["Jhon Fredy Mosquera", "Cali"], ["Paula Giraldo", "Manizales"], ["Óscar Londoño", "Tunja"],
  ["Lina Peña", "Bogotá"], ["Cristian Cardona", "Pereira"], ["Yuliana Arias", "Sogamoso"], ["Brayan Cortés", "Soacha"],
  ["Juliana Salcedo", "Barranquilla"], ["Kevin Montoya", "Bello"], ["Ximena Villa", "Duitama"], ["Hernán Correa", "Tunja"],
  ["Viviana Patiño", "Ibagué"], ["Wilson Álvarez", "Neiva"], ["Angie Rendón", "Itagüí"], ["Jorge Henao", "Tunja"],
  ["Marcela Escobar", "Bogotá"], ["Fabián Orozco", "Rionegro"], ["Tatiana Ruiz", "Pereira"], ["Ricardo Pérez", "Bogotá"],
  ["María Fernanda Uribe", "Tunja"],
];

const sinTilde = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const USUARIOS_DINERO: Usuario[] = NOMBRES.map(([nombre, ciudad], i) => {
  const partes = nombre.split(" ");
  const alias = `${sinTilde(partes[0] ?? "usuario")}.${sinTilde(partes.at(-1) ?? "x").slice(0, 3)}${i % 3 === 0 ? String(10 + i) : ""}`;
  const mes = String(1 + (i % 9)).padStart(2, "0");
  return {
    id: `US-${105001 + i}` as IdUsuario, alias, nombre, tipo: "comprador", estado: "activo", ciudad,
    desde: `2026-${mes}-${String(3 + (i % 25)).padStart(2, "0")}`, verificado: true,
  };
});

export const idGenerado = (n: number): IdUsuario => `US-${105000 + n}` as IdUsuario;

/** Los 37 compradores de RF-00148 (uno por boleto) y sus números, deterministas. */
export const COMPRADORES_RF00148: { usuario: IdUsuario; boleto: number }[] = Array.from({ length: 37 }, (_, i) => ({
  usuario: idGenerado(i + 1),
  boleto: (i * 37 + 11) % 100,
}));

// ───────────────────────────── Lo que cada rifa necesita ─────────────────────────────

export interface InfoRifa {
  nit: string;
  cuenta?: CuentaDestino;
  derechos: { pagados: Fecha; girados?: Fecha; movimiento: IdMovimiento };
  /** Hora de la segunda fuente del resultado (pie del visor del acta en A12). */
  segundaFuente?: FechaHora;
  premio?: { factura: string; serial: { etiqueta: string; valor: string }; lugar: string };
  /** Fechas de comprobantes que no salen de otra parte. */
  resolucion?: Fecha;
  factura?: Fecha;
  poliza?: Fecha;
}

const cuenta = (titular: string, terminacion: string, verificada: Fecha): CuentaDestino => ({
  titular, nit: NIT, tipo: "ahorros", terminacion, verificada,
});
const C_ELECTRO = cuenta("Electro Antioquia S.A.S.", "4417", "2026-09-12");
const C_GAMER = cuenta("Gamer Store Bogotá S.A.S.", "2290", "2026-08-20");
const C_TECNO = cuenta("Tecno Pereira S.A.S.", "7731", "2026-08-03");
const C_RUEDAS = cuenta("Ruedas de Boyacá S.A.S.", "5520", "2026-09-15");
const C_HOGAR = cuenta("Hogar Bogotá S.A.S.", "1189", "2026-07-11");
const C_CASA = cuenta("Casa Útil Medellín S.A.S.", "6604", "2026-09-22");

export const INFO_RIFAS: Partial<Record<IdRifa, InfoRifa>> = {
  "RF-00142": { nit: NIT, derechos: { pagados: "2026-11-02", girados: "2026-11-15", movimiento: "MV-004198" } },
  "RF-00151": { nit: NIT, cuenta: C_TECNO, derechos: { pagados: "2026-10-28", girados: "2026-10-31", movimiento: "MV-004095" } },
  "RF-00139": {
    nit: NIT, cuenta: C_HOGAR, derechos: { pagados: "2026-10-20", girados: "2026-10-31", movimiento: "MV-004021" },
    premio: { factura: "FE-11872 a nombre de Hogar Bogotá S.A.S.", serial: { etiqueta: "Serial", valor: "RT40-0391772" }, lugar: "Bogotá, Bogotá D. C." },
  },
  "RF-00143": {
    nit: NIT, cuenta: C_RUEDAS, derechos: { pagados: "2026-10-13", girados: "2026-10-15", movimiento: "MV-003927" },
    premio: { factura: "FE-88213 a nombre de Ruedas de Boyacá S.A.S.", serial: { etiqueta: "Serial del marco", valor: "WSBC604123456K" }, lugar: "Tunja, Boyacá" },
  },
  "RF-00144": {
    nit: NIT, cuenta: C_ELECTRO, derechos: { pagados: "2026-10-08", girados: "2026-10-15", movimiento: "MV-003911" },
    segundaFuente: "2026-11-28T09:12:00-05:00",
    premio: { factura: "FE-61402 a nombre de Electro Antioquia S.A.S.", serial: { etiqueta: "Serial", valor: "LGOLED65-2609-1183" }, lugar: "Medellín, Antioquia" },
    resolucion: "2026-10-14", factura: "2026-10-05", poliza: "2026-10-10",
  },
  "RF-00145": {
    nit: NIT, cuenta: C_TECNO, derechos: { pagados: "2026-10-06", girados: "2026-10-15", movimiento: "MV-003902" },
    premio: { factura: "FE-40318 a nombre de Tecno Pereira S.A.S.", serial: { etiqueta: "Serial", valor: "PF-4KX92B" }, lugar: "Pereira, Risaralda" },
  },
  "RF-00146": {
    nit: NIT, cuenta: C_HOGAR, derechos: { pagados: "2026-09-22", girados: "2026-09-30", movimiento: "MV-003655" },
    premio: { factura: "FE-31877 a nombre de Hogar Bogotá S.A.S.", serial: { etiqueta: "Serial", valor: "OS-AF55-208311" }, lugar: "Manizales, Caldas" },
  },
  "RF-00147": {
    nit: NIT, cuenta: C_GAMER, derechos: { pagados: "2026-10-09", girados: "2026-10-15", movimiento: "MV-003918" },
    premio: { factura: "FE-50377 a nombre de Gamer Store Bogotá S.A.S.", serial: { etiqueta: "Serial", valor: "S01-F5512376" }, lugar: "Bogotá, Bogotá D. C." },
  },
  "RF-00148": { nit: NIT, derechos: { pagados: "2026-11-05", girados: "2026-11-15", movimiento: "MV-004266" } },
  "RF-00149": {
    nit: NIT, cuenta: C_GAMER, derechos: { pagados: "2026-10-01", girados: "2026-10-15", movimiento: "MV-003870" },
    premio: { factura: "FE-50412 a nombre de Gamer Store Bogotá S.A.S.", serial: { etiqueta: "Serial", valor: "HEG-S-7731902" }, lugar: "Bogotá, Bogotá D. C." },
  },
  "RF-00150": {
    nit: NIT, cuenta: C_ELECTRO, derechos: { pagados: "2026-10-03", girados: "2026-10-15", movimiento: "MV-003884" },
    premio: { factura: "FE-22790 a nombre de Electro Antioquia S.A.S.", serial: { etiqueta: "Serial", valor: "LG-WT17-604118" }, lugar: "Medellín, Antioquia" },
  },
  "RF-00152": {
    nit: NIT, cuenta: C_TECNO, derechos: { pagados: "2026-10-02", girados: "2026-10-15", movimiento: "MV-003889" },
    premio: { factura: "FE-40355 a nombre de Tecno Pereira S.A.S.", serial: { etiqueta: "Serial", valor: "R52X10QWE7Z" }, lugar: "Tunja, Boyacá" },
  },
  "RF-00153": {
    nit: NIT, cuenta: C_CASA, derechos: { pagados: "2026-10-14", girados: "2026-10-15", movimiento: "MV-003948" },
    premio: { factura: "FE-77105 a nombre de Casa Útil Medellín S.A.S.", serial: { etiqueta: "Serial", valor: "RRQ7-2611-0457" }, lugar: "Bucaramanga, Santander" },
  },
};

export function info(id: IdRifa): InfoRifa {
  const i = INFO_RIFAS[id];
  if (!i) throw new Error(`Sin datos de dinero para ${id}`);
  return i;
}

/** Las 13 rifas que ve la autoridad, en el orden de la tabla de A12 (las en revisión no se muestran). */
export const RIFAS_FISCALIZACION: IdRifa[] = [
  "RF-00142", "RF-00151", "RF-00139", "RF-00143", "RF-00144", "RF-00147", "RF-00145", "RF-00148",
  "RF-00153", "RF-00152", "RF-00150", "RF-00149", "RF-00146",
];

// ───────────────────────────── A-05 · Registro del jugador ─────────────────────────────

const DEPARTAMENTO: Record<string, string> = {
  Bogotá: "Bogotá D. C.", Tunja: "Boyacá", Duitama: "Boyacá", Sogamoso: "Boyacá", Paipa: "Boyacá", Chiquinquirá: "Boyacá",
  "Villa de Leyva": "Boyacá", Cali: "Valle del Cauca", Medellín: "Antioquia", Envigado: "Antioquia", Bello: "Antioquia",
  Itagüí: "Antioquia", Rionegro: "Antioquia", Bucaramanga: "Santander", Pereira: "Risaralda", Manizales: "Caldas",
  Armenia: "Quindío", Soacha: "Cundinamarca", Barranquilla: "Atlántico", Ibagué: "Tolima", Neiva: "Huila", Cúcuta: "Norte de Santander",
};

/**
 * Registro de los compradores que el panel muestra (A9, A12, A8). El documento solo con
 * sus 4 últimos dígitos (nunca se guarda completo en los datos de ejemplo) y la dirección
 * solo como «registrada». Lugares por nombre mientras llega el catálogo DIVIPOLA.
 */
const BASE: [IdUsuario, string, string | undefined, string, string | undefined, GeneroDocumento, string, string, string, string][] = [
  // id, primer nombre, segundo nombre, primer apellido, segundo apellido, género, nacimiento, 4 dígitos, expedición, ciudad
  ["US-100214", "Laura", undefined, "Restrepo", "Gil", "femenino", "1994-06-18", "1187", "2012-07-02", "Cali"],
  ["US-100318", "Paola", "Andrea", "Vargas", "Ospina", "femenino", "1990-02-11", "5530", "2008-03-14", "Pereira"],
  ["US-100552", "Juan", "Carlos", "Pineda", "Arango", "masculino", "1988-09-23", "7702", "2006-10-30", "Medellín"],
  ["US-100631", "Diana", "Marcela", "Salazar", undefined, "femenino", "1997-12-05", "3049", "2016-01-18", "Bogotá"],
  ["US-100745", "Andrés", "Felipe", "Muñoz", "Cardona", "masculino", "1985-04-30", "9216", "2003-05-12", "Manizales"],
  ["US-100877", "Karen", "Lorena", "Hoyos", "Patiño", "femenino", "1992-08-14", "4821", "2010-09-01", "Bucaramanga"],
  ["US-104512", "Karen", "Lorena", "Hoyos", "Patiño", "femenino", "1992-08-14", "4821", "2010-09-01", "Bucaramanga"],
]

function registro(f: (typeof BASE)[number]): DatosComprador {
  const [, primerNombre, segundoNombre, primerApellido, segundoApellido, genero, nacimiento, cuatro, expedicion, ciudad] = f;
  const d: DatosComprador = {
    primerNombre, primerApellido, genero, fechaNacimiento: nacimiento, lugarNacimiento: ciudad, tipoDocumento: "cc",
    documento: `•••• ${cuatro}`, fechaExpedicion: expedicion, lugarExpedicion: ciudad, municipio: ciudad,
    direccionRegistrada: true, datosActualizados: "2026-11-20T10:00:00-05:00",
  };
  const dep = DEPARTAMENTO[ciudad];
  if (dep) d.departamento = dep;
  if (segundoNombre) d.segundoNombre = segundoNombre;
  if (segundoApellido) d.segundoApellido = segundoApellido;
  return d;
}

export const DATOS_COMPRADORES: Partial<Record<IdUsuario, DatosComprador>> = Object.fromEntries([
  ...BASE.map((f) => [f[0], registro(f)] as const),
  ...USUARIOS_DINERO.map((u, i) => {
    const [nombre = "Comprador", ...resto] = (u.nombre ?? "Comprador Clover").split(" ");
    const apellido = resto.at(-1) ?? "Clover";
    const segundo = resto.length > 1 ? resto[0] : undefined;
    const genero: GeneroDocumento = /a$/.test(nombre) || ["Isabella", "Luisa", "Juliana", "Ximena", "Angie", "Lina"].includes(nombre) ? "femenino" : "masculino";
    const anio = 1975 + ((i * 7) % 28);
    const fila: (typeof BASE)[number] = [
      u.id, nombre, segundo, apellido, undefined, genero, `${anio}-${String(1 + (i % 12)).padStart(2, "0")}-${String(3 + (i % 25)).padStart(2, "0")}`,
      String(1000 + ((i * 7919) % 9000)), `${anio + 18}-${String(1 + ((i + 5) % 12)).padStart(2, "0")}-15`, u.ciudad ?? "Bogotá",
    ];
    return [u.id, registro(fila)] as const;
  }),
]);
