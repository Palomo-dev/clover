/**
 * Rifas, usuarios y fichas del grupo 3 (moderación).
 * Rifas: solo RF-00178 a RF-00182 (COMUN §11.2) más las de las apps por id.
 * Usuarios: US-103518 y US-104771 (g3) y US-106001 en adelante. Los rifadores
 * compartidos (US-1012xx) y los de §11.3 vienen del registro común.
 */
import type { Fecha, FechaHora, IdRifa, IdUsuario, Rifa, Usuario } from "../../tipos/comun";
import type { FichaUsuarioModeracion } from "../../tipos/moderacion";
import { aleatorio, f, t } from "./util";

export const RIFAS_MODERACION: Rifa[] = [
  {
    id: "RF-00178", nombre: "Televisor Sony Bravia 8 65\"", rifadorId: "US-101208", rifador: "Electro Medellín S.A.S.",
    boletos: 1000, precio: 25_000, premio: 10_499_000, loteria: "medellin", sorteo: t("22/01/2027 23:00"),
    estado: "en_venta", vendidos: 312, autorizacion: "Res. 0000 de 2026", creada: t("12/11/2026 10:20"),
  },
  {
    id: "RF-00179", nombre: "Bicicleta Scott Scale 970", rifadorId: "US-101204", rifador: "Ciclo Andes S.A.S.",
    boletos: 100, precio: 45_000, premio: 3_490_000, loteria: "boyaca", sorteo: t("09/01/2027 22:40"),
    estado: "en_venta", vendidos: 41, autorizacion: "Res. 0000 de 2026", creada: t("20/11/2026 15:05"),
  },
  {
    id: "RF-00180", nombre: "PlayStation 5 Pro", rifadorId: "US-101202", rifador: "Gamer Store Bogotá S.A.S.",
    boletos: 100, precio: 50_000, premio: 3_599_000, loteria: "bogota", sorteo: t("14/01/2027 22:30"),
    estado: "en_venta", vendidos: 57, autorizacion: "Res. 0000 de 2026", creada: t("18/11/2026 11:40"),
  },
  {
    id: "RF-00181", nombre: "Reloj Apple Watch Series 11", rifadorId: "US-102118", rifador: "Tecno Pereira S.A.S.",
    boletos: 100, precio: 35_000, premio: 2_299_000, loteria: "manizales", sorteo: t("13/01/2027 23:00"),
    estado: "en_venta", vendidos: 63, autorizacion: "Res. 0000 de 2026", creada: t("19/11/2026 09:15"),
  },
  {
    id: "RF-00182", nombre: "Hidrolavadora Kärcher K5", rifadorId: "US-101206", rifador: "Ferretería El Tornillo S.A.S.",
    boletos: 100, precio: 30_000, premio: 1_899_000, loteria: "boyaca", sorteo: t("16/01/2027 22:40"),
    estado: "en_venta", vendidos: 22, autorizacion: "Res. 0000 de 2026", creada: t("23/11/2026 16:30"),
  },
];

/** Lo que la tarjeta de la rifa muestra y `Rifa` no trae: desde cuándo está en venta o en su estado. */
export const EXTRA_RIFAS: Partial<Record<IdRifa, { enVentaDesde?: Fecha; estadoDesde?: FechaHora }>> = {
  "RF-00142": { enVentaDesde: f("17/11/2026"), estadoDesde: t("17/11/2026 09:00") },
  "RF-00151": { enVentaDesde: f("12/11/2026"), estadoDesde: t("12/11/2026 08:30") },
  "RF-00139": { enVentaDesde: f("28/10/2026"), estadoDesde: t("03/12/2026 22:30") },
  "RF-00178": { enVentaDesde: f("24/11/2026"), estadoDesde: t("24/11/2026 10:00") },
  "RF-00179": { enVentaDesde: f("27/11/2026"), estadoDesde: t("27/11/2026 10:00") },
  "RF-00180": { enVentaDesde: f("25/11/2026"), estadoDesde: t("25/11/2026 09:30") },
  "RF-00181": { enVentaDesde: f("26/11/2026"), estadoDesde: t("26/11/2026 11:00") },
  "RF-00182": { enVentaDesde: f("01/12/2026"), estadoDesde: t("01/12/2026 08:00") },
};

/** Datos fijos de la tarjeta del rifador (A13). Los rechazos y sanciones se calculan. */
export const RIFADORES_VIDEO: Partial<Record<IdUsuario, { rifasRealizadas: number; premiosEntregados: number; videosPublicados: number }>> = {
  "US-101204": { rifasRealizadas: 3, premiosEntregados: 3, videosPublicados: 6 },
  "US-101202": { rifasRealizadas: 2, premiosEntregados: 2, videosPublicados: 4 },
  "US-101377": { rifasRealizadas: 4, premiosEntregados: 4, videosPublicados: 5 },
  "US-102118": { rifasRealizadas: 7, premiosEntregados: 7, videosPublicados: 11 },
  "US-101208": { rifasRealizadas: 6, premiosEntregados: 6, videosPublicados: 9 },
  "US-100142": { rifasRealizadas: 12, premiosEntregados: 12, videosPublicados: 18 },
  "US-101206": { rifasRealizadas: 1, premiosEntregados: 1, videosPublicados: 2 },
};

/** Usuarios con nombre propio en g3. */
const NOMBRADOS: Usuario[] = [
  { id: "US-103518", alias: "camilo.ar", nombre: "Camilo Arango", tipo: "comprador", estado: "activo", ciudad: "Medellín", desde: f("02/08/2026") },
  { id: "US-104771", alias: "ganafacil.col", nombre: "Gustavo Ruiz", tipo: "comprador", estado: "activo", ciudad: "Pereira", desde: f("30/09/2026") },
  { id: "US-106001", alias: "sebas.lopez", nombre: "Sebastián López", tipo: "comprador", estado: "activo", ciudad: "Bogotá", desde: f("03/05/2026") },
  { id: "US-106002", alias: "tatiana.q", nombre: "Tatiana Quintero", tipo: "comprador", estado: "activo", ciudad: "Cali", desde: f("21/07/2026") },
  { id: "US-106003", alias: "sorteos.express", tipo: "rifador", estado: "en_verificacion", desde: f("01/12/2026"), verificado: false },
  { id: "US-106004", alias: "el.rifas.co", tipo: "rifador", estado: "en_verificacion", desde: f("22/11/2026"), verificado: false },
  { id: "US-106005", alias: "promos.rifas", tipo: "comprador", estado: "activo", desde: f("29/11/2026") },
  { id: "US-106006", alias: "mafe.27", nombre: "María Fernanda Duarte", tipo: "comprador", estado: "activo", ciudad: "Ibagué", desde: f("11/06/2026") },
  { id: "US-106007", alias: "la.vecina.rifa", tipo: "comprador", estado: "activo", desde: f("15/10/2026") },
  { id: "US-106008", alias: "stiven_07", nombre: "Stiven Morales", tipo: "comprador", estado: "activo", ciudad: "Cartagena", desde: f("09/04/2026") },
  { id: "US-106009", alias: "yeison.r", nombre: "Yeison Rentería", tipo: "comprador", estado: "activo", ciudad: "Quibdó", desde: f("27/08/2026") },
];

const NOMBRES = [
  "Mateo", "Valeria", "Santiago", "Isabella", "Samuel", "Mariana", "Alejandro", "Luciana", "Nicolás", "Gabriela",
  "Daniel", "Sara", "Felipe", "Natalia", "Tomás", "Manuela", "Juan José", "Daniela", "Emiliano", "Antonia",
  "Sebastián", "Juliana", "David", "Salomé", "Martín", "Camila", "Jerónimo", "Laura Sofía", "Simón", "Ana María",
];
const APELLIDOS = [
  "Álvarez", "Bermúdez", "Cardona", "Castaño", "Cuéllar", "Echeverri", "Franco", "Gaviria", "Henao", "Jaramillo",
  "Londoño", "Mejía", "Montoya", "Naranjo", "Ocampo", "Orozco", "Patiño", "Quintero", "Rendón", "Restrepo",
  "Ríos", "Sierra", "Tobón", "Uribe", "Valencia", "Villegas", "Zapata", "Arbeláez", "Botero", "Correa",
  "Durán", "Giraldo", "Hincapié", "Ibarra", "Lozano", "Marín", "Niño", "Ospina", "Pineda", "Rojas",
];
const CIUDADES = ["Bogotá", "Medellín", "Cali", "Barranquilla", "Bucaramanga", "Pereira", "Manizales", "Cúcuta", "Ibagué", "Santa Marta", "Villavicencio", "Neiva", "Pasto", "Montería", "Tunja"];

function sinTildes(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Usuarios generados de forma determinista: US-106010 en adelante. */
export const CANTIDAD_GENERADOS = 90;
const GENERADOS: Usuario[] = (() => {
  const azar = aleatorio(20261204);
  const usados = new Set<string>();
  const lista: Usuario[] = [];
  for (let i = 0; lista.length < CANTIDAD_GENERADOS; i++) {
    const nombre = NOMBRES[i % NOMBRES.length] ?? "Ana";
    const apellido = APELLIDOS[(i * 7 + Math.floor(i / NOMBRES.length)) % APELLIDOS.length] ?? "Ríos";
    const completo = `${nombre} ${apellido}`;
    if (usados.has(completo)) continue;
    usados.add(completo);
    const n = sinTildes(nombre.split(" ")[0] ?? nombre), a = sinTildes(apellido);
    const forma = i % 4;
    const alias =
      forma === 0 ? `${n}.${a.slice(0, 4)}`
      : forma === 1 ? `${n}_${a}${10 + (i % 80)}`
      : forma === 2 ? `${a}.${n.slice(0, 3)}`
      : `${n}${a.slice(0, 1)}.${90 + (i % 10)}`;
    const mes = 1 + Math.floor(azar() * 10);
    const dia = 1 + Math.floor(azar() * 27);
    lista.push({
      id: `US-${106010 + lista.length}`,
      alias,
      nombre: completo,
      tipo: i % 9 === 4 ? "comprador_y_rifador" : "comprador",
      estado: "activo",
      ciudad: CIUDADES[i % CIUDADES.length] ?? "Bogotá",
      desde: `2026-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`,
    });
  }
  return lista;
})();

/** Usuario generado número `i` (0 = US-106010). */
export function generado(i: number): Usuario {
  const u = GENERADOS[i];
  if (!u) throw new Error(`No hay usuario generado ${i}`);
  return u;
}

/** Todos los usuarios nuevos del grupo, con estado «activo»; index.ts les pone el de sus sanciones. */
export const USUARIOS_BASE: Usuario[] = [...NOMBRADOS, ...GENERADOS];

/** Datos de la ficha de moderación que `Usuario` no trae (A14 y A15). */
export const FICHAS_EXTRA: Partial<Record<IdUsuario, Partial<Pick<FichaUsuarioModeracion, "desde" | "boletos" | "tipo">>>> = {
  "US-100552": { desde: f("14/09/2026"), boletos: { clase: "comprados", cantidad: 6, rifas: 2 } },
  "US-103518": { boletos: { clase: "vigentes", cantidad: 9, rifas: 3, destacado: { numero: 812, rifa: "RF-00142" } } },
  "US-104771": { boletos: { clase: "vigentes", cantidad: 0, rifas: 0 } },
  "US-104590": { desde: f("21/08/2026"), boletos: { clase: "vigentes", cantidad: 0, rifas: 0 } },
  "US-100214": { desde: f("14/03/2026"), boletos: { clase: "comprados", cantidad: 4, rifas: 2 } },
  "US-100745": { desde: f("06/06/2026"), boletos: { clase: "comprados", cantidad: 3, rifas: 2 } },
  "US-100318": { desde: f("19/07/2026") },
  "US-100631": { desde: f("02/05/2026") },
  "US-100877": { desde: f("25/08/2026") },
};
