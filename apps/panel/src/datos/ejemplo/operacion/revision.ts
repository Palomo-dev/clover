/**
 * A4 · Revisión de rifas. 14 por revisar (8 del diseño + 6 de relleno, riesgo bajo y
 * sin vencer hoy), 5 devueltas y 3 rechazadas (RF-00160 con reapertura 1 de 2).
 * El chequeo de reglas se calcula con los datos de cada rifa.
 */
import type { ClavePersona, IdRifa, Parametros, Rifa } from "../../tipos/comun";
import { PARAMETROS_EJEMPLO } from "../parametros";
import { calendarioVenta, diasMinimos, plazoMinimo } from "./coljuegos";
import type {
  ChequeoRegla, DetalleRevision, FilaRevision, PestanaRifas, ReglaTamano, RepositorioOperacion,
} from "../../tipos/operacion";
import {
  MOTIVO_POR_REGLA, motivosDevolverRifa, MOTIVOS_REABRIR_RIFA, MOTIVOS_RECHAZO_REAPERTURA, MOTIVOS_RECHAZO_RIFA, PISO_PREMIO,
} from "../../tipos/operacion";
import { cifrasDe, puedeSegundaAprobacion, tamanoDe, tamanoPorValidar } from "../../../reglas";
import { fecha, numero, pesos, porcentaje } from "../../../locales/formato";
import type { Contexto } from "../contexto";
import type { EstadoOperacion, Revision } from "./estado";
import { crearTramitePorRadicar } from "./autorizaciones";
import {
  ASISTENTE, P, U, coincide, ev, exito, falla, fechaDe, historial, mesTexto, mismoDia, ms, nombre,
  paginar, porcentajeDe, RANGO_RIESGO, revisarMotivo, revisarNota, sumarHoras, textoOpcion, type Semilla,
} from "./utiles";

const T = (f: string, h: string) => `${f}T${h}:00-05:00`;
const VENCE_HORAS = 72;
const FOTOS = ["Foto 1 de 3 · caja sellada", "Foto 2 de 3 · serial en la caja", "Foto 3 de 3 · factura junto a la caja"];

type SemillaRevision = Partial<Omit<Revision, "id" | "riesgo" | "recibido" | "estado" | "orden">> &
  Pick<Revision, "id" | "riesgo" | "recibido"> & { estado?: Revision["estado"] };

/** Datos por omisión de una revisión a partir de la rifa (factura, póliza y derechos en regla). */
function completar(s: SemillaRevision, rifa: Rifa, orden: number): Revision {
  const n = Number(rifa.id.slice(3));
  const total = rifa.boletos * rifa.precio;
  const creada = rifa.creada ?? s.recibido;
  const juridica = rifa.rifador.includes("S.A.S.");
  return {
    estado: "por_revisar",
    orden,
    otrasDelMes: [],
    categoria: "Tecnología",
    descripcion: `${rifa.nombre}. Nuevo, en caja sellada.`,
    factura: {
      archivo: { nombre: `factura-FE-${40_000 + n * 7}.pdf`, peso: `${180 + (n % 90)} KB` },
      numero: `FE-${40_000 + n * 7}`,
      emisor: "Almacenes Tecnológicos del Eje S.A.S.",
      aNombreDe: rifa.rifador,
      fecha: fechaDe(sumarHoras(creada, -24 * 5)),
      valor: rifa.premio,
      serial: `SN${(n * 7919).toString(36).toUpperCase().padStart(6, "0")}`,
      serialEnFoto: true,
    },
    poliza: {
      archivo: { nombre: `poliza-21-45-10${2_000_000 + n * 113}.pdf`, peso: `${280 + (n % 60)} KB` },
      numero: `21-45-10${2_000_000 + n * 113}`,
      valorAsegurado: rifa.premio,
      vigenciaDesde: fechaDe(creada),
      vigenciaHasta: fechaDe(sumarHoras(rifa.sorteo, 24 * 31)),
    },
    pagos: [
      {
        concepto: "Derechos de explotación 14 %",
        movimiento: `MV-${103_500 + n}`,
        cuando: sumarHoras(creada, 0.25),
        valor: Math.round(total * 0.14),
        estado: "conciliado",
      },
    ],
    rifador: { tipoPersona: juridica ? "persona jurídica" : "persona natural", verificado: "2026-03-01" },
    excluidos: [],
    ...s,
  };
}

const SEMILLAS: SemillaRevision[] = [
  {
    id: "RF-00170", riesgo: "alto", recibido: T("2026-12-01", "11:05"), responsable: "agomez",
    sugerencia: {
      accion: "Devolver al rifador",
      motivo: "El premio declarado ($ 3.450.000) es el 28,8 % del total emitido; el mínimo es $ 3.600.000. Y la factura está a nombre de Distribuciones SP S.A.S., no de Sergio Patiño.",
      confianza: 88,
    },
    descripcion: "Portátil HP Pavilion 15 2 en 1, 16 GB de memoria, 512 GB de almacenamiento. Nuevo, en caja sellada.",
    precioReferencia: { valor: 3_899_000, nota: "Consultado por el asistente en 3 tiendas el 01/12/2026. Solo es una referencia." },
    factura: {
      archivo: { nombre: "factura-FE-88213.pdf", peso: "220 KB" }, numero: "FE-88213",
      emisor: "Almacenes Tecnológicos del Eje S.A.S.", aNombreDe: "Distribuciones SP S.A.S.", nit: "901.000.000-0",
      fecha: "2026-11-25", valor: 3_450_000, serial: "PF4X9K2M", serialEnFoto: true,
    },
    poliza: {
      archivo: { nombre: "poliza-21-45-101998877.pdf", peso: "312 KB" }, numero: "21-45-101998877",
      valorAsegurado: 3_450_000, vigenciaDesde: "2026-12-01", vigenciaHasta: "2027-02-13",
    },
    pagos: [{ concepto: "Derechos de explotación 14 %", movimiento: "MV-103877", cuando: T("2026-12-01", "10:58"), valor: 1_680_000, estado: "conciliado" }],
    rifador: { tipoPersona: "persona natural", verificado: "2026-11-12" },
    redaccion: "Hola, Sergio. Para aprobar tu rifa faltan dos cambios: 1) el premio debe valer al menos el 30 % de lo que emites; con un portátil de $ 3.450.000, baja el boleto a $ 115.000 o menos. 2) Sube una factura a tu nombre. Si el portátil lo compró tu empresa, crea la rifa desde la cuenta de la empresa.",
  },
  {
    id: "RF-00173", riesgo: "alto", recibido: T("2026-12-03", "09:40"), otrasDelMes: ["RF-00165", "RF-00166"], categoria: "Hogar",
    sugerencia: {
      accion: "Rechazar",
      motivo: "Gamer Store Bogotá S.A.S. ya tiene la RF-00165 y la RF-00166 en diciembre de 2026: esta sería la tercera del mes.",
      confianza: 90,
    },
  },
  {
    id: "RF-00169", riesgo: "alto", recibido: T("2026-12-03", "17:22"), categoria: "Hogar",
    sugerencia: {
      accion: "Devolver al rifador",
      motivo: "El sorteo queda a 28 días de la solicitud (el mínimo es 30). Además, la foto 1 del premio aparece publicada en otra tienda en línea: pide fotos propias con el serial.",
      confianza: 79,
    },
  },
  {
    id: "RF-00175", riesgo: "medio", recibido: T("2026-12-01", "16:30"), categoria: "Deportes",
    poliza: {
      archivo: { nombre: "poliza-21-45-101990412.pdf", peso: "298 KB" }, numero: "21-45-101990412",
      valorAsegurado: 1_900_000, vigenciaDesde: "2026-12-01", vigenciaHasta: "2027-02-16",
    },
    sugerencia: { accion: "Devolver al rifador", motivo: "La póliza cubre $ 1.900.000 y el premio vale $ 2.150.000.", confianza: 91 },
  },
  {
    id: "RF-00172", riesgo: "medio", recibido: T("2026-12-02", "08:15"), categoria: "Electrodomésticos", nivel: "verificada", pagos: [],
    descripcion: "20 kg, inverter. Nueva, en caja.",
    sugerencia: {
      accion: "Aprobar",
      motivo: "Factura, serial y fotos coinciden. Hogar Bogotá S.A.S. tiene otra rifa con resultado por confirmar: tenlo en cuenta.",
      confianza: 79,
    },
  },
  { id: "RF-00174", riesgo: "bajo", recibido: T("2026-12-01", "19:50"), categoria: "Electrodomésticos", otrasDelMes: ["RF-00160"] },
  {
    id: "RF-00177", riesgo: "bajo", recibido: T("2026-12-04", "08:31"), categoria: "Movilidad",
    sugerencia: { accion: "Aprobar", motivo: "Sin señales de riesgo en fotos, factura ni rifador.", confianza: 92 },
  },
  { id: "RF-00171", riesgo: "bajo", recibido: T("2026-12-03", "12:04"), categoria: "Tecnología" },
  // Relleno: riesgo bajo, todo en regla.
  { id: "RF-00301", riesgo: "bajo", recibido: T("2026-12-02", "15:40"), categoria: "Tecnología" },
  { id: "RF-00302", riesgo: "bajo", recibido: T("2026-12-03", "09:12"), categoria: "Tecnología" },
  { id: "RF-00303", riesgo: "bajo", recibido: T("2026-12-03", "11:30"), categoria: "Electrodomésticos" },
  { id: "RF-00304", riesgo: "bajo", recibido: T("2026-12-03", "14:05"), categoria: "Herramientas" },
  { id: "RF-00305", riesgo: "bajo", recibido: T("2026-12-03", "20:18"), categoria: "Tecnología" },
  {
    id: "RF-00306", riesgo: "bajo", recibido: T("2026-12-04", "08:50"), categoria: "Vehículos", otrasDelMes: ["RF-00177"],
    descripcion: "Camioneta Toyota Corolla Cross Híbrida 2027, 0 kilómetros, con matrícula a nombre del ganador.",
    fotos: ["Foto 1 de 3 · vehículo en el concesionario", "Foto 2 de 3 · número de chasis", "Foto 3 de 3 · factura y ficha técnica"],
    factura: {
      archivo: { nombre: "factura-FE-77310.pdf", peso: "240 KB" }, numero: "FE-77310", emisor: "Autos del Valle de Aburrá S.A.S.",
      aNombreDe: "Movilidad Urbana S.A.S.", fecha: "2026-12-01", valor: 189_900_000, serial: "9BRKZAAG7T0123456", serialEnFoto: true,
    },
    sugerencia: {
      accion: "Revisar el tamaño",
      motivo: "Fotos, factura y póliza en regla. El tamaño de 100.000 boletos está por validar con la autoridad: confirma que se puede radicar antes de aprobar.",
      confianza: 68,
    },
  },
  // Pestaña «Devueltas».
  {
    id: "RF-00307", riesgo: "medio", recibido: T("2026-11-30", "10:15"), estado: "devuelta", categoria: "Electrodomésticos",
    devolucion: {
      quien: "jtorres", cuando: T("2026-12-03", "10:20"), motivos: ["poliza_vence"],
      mensaje: "La póliza vence el 15/02/2027 y la entrega puede ir hasta el 13/03/2027. Amplía la vigencia y vuelve a enviarla.",
    },
  },
  {
    id: "RF-00308", riesgo: "medio", recibido: T("2026-11-29", "12:10"), estado: "devuelta", categoria: "Tecnología",
    devolucion: {
      quien: "agomez", cuando: T("2026-12-02", "16:05"), motivos: ["serial_no_coincide"],
      mensaje: "El serial de la foto 2 no es el mismo de la factura. Sube una foto donde se lea el serial completo de la caja.",
    },
  },
  {
    id: "RF-00309", riesgo: "bajo", recibido: T("2026-12-02", "11:05"), estado: "devuelta", categoria: "Electrodomésticos",
    devolucion: {
      quien: "vortiz", cuando: T("2026-12-03", "15:40"), motivos: ["fotos_insuficientes"],
      mensaje: "Las fotos no muestran la estufa ni su caja: solo la factura. Sube tres fotos del premio en su caja sellada.",
    },
  },
  {
    id: "RF-00310", riesgo: "medio", recibido: T("2026-12-03", "08:30"), estado: "devuelta", categoria: "Tecnología",
    pagos: [{ concepto: "Derechos de explotación 14 %", movimiento: "MV-103808", cuando: T("2026-12-03", "08:12"), valor: 420_000, estado: "por_verificar" }],
    devolucion: {
      quien: "jtorres", cuando: T("2026-12-04", "09:10"), motivos: ["faltan_derechos"],
      mensaje: "El pago de los derechos ($ 420.000) aún no aparece conciliado. Envía el comprobante de la consignación.",
    },
  },
  {
    id: "RF-00311", riesgo: "bajo", recibido: T("2026-12-02", "09:20"), estado: "devuelta", categoria: "Hogar",
    devolucion: {
      quien: "agomez", cuando: T("2026-12-03", "08:45"), motivos: ["sorteo_30_dias"],
      mensaje: "El sorteo del 31/12/2026 queda a 29 días de la solicitud. Elige una fecha a 30 días o más, por ejemplo el 07/01/2027.",
    },
  },
  // Pestaña «Rechazadas».
  {
    id: "RF-00160", riesgo: "alto", recibido: T("2026-12-01", "09:12"), estado: "rechazada", categoria: "Electrodomésticos",
    factura: {
      archivo: { nombre: "factura-FE-30551.pdf", peso: "164 KB" }, numero: "FE-30551", emisor: "Electrodomésticos Andinos S.A.S.",
      aNombreDe: "Cocina Fácil S.A.S.", fecha: "2026-11-27", valor: 1_099_000, serial: "HD9285XL", serialEnFoto: true,
    },
    pagos: [{ concepto: "Derechos de explotación 14 %", movimiento: "MV-103871", cuando: T("2026-12-01", "09:05"), valor: 280_000, estado: "conciliado" }],
    rechazo: {
      quien: "jtorres", cuando: T("2026-12-02", "15:20"),
      motivo: { codigo: "documentos_falsos", detalle: "El emisor no reconoció la factura FE-30551." },
    },
    apelacion: { archivo: { nombre: "apelacion-RF-00160.pdf", peso: "148 KB" }, cuando: T("2026-12-03", "17:05") },
    reapertura: {
      accion: "reabrir_rifa",
      motivo: {
        codigo: "apelacion_valida",
        detalle: "El emisor, Electrodomésticos Andinos S.A.S., certificó el 03/12/2026 que la factura FE-30551 es auténtica. Su sistema de facturación estuvo caído el día de nuestra consulta.",
      },
      primera: { quien: "vortiz", cuando: T("2026-12-04", "09:30") },
    },
  },
  {
    id: "RF-00140", riesgo: "alto", recibido: T("2026-11-24", "09:45"), estado: "rechazada", categoria: "Vehículos",
    rechazo: {
      quien: "agomez", cuando: T("2026-11-27", "10:12"),
      motivo: { codigo: "premio_dinero_o_usado", detalle: "La moto es modelo 2019 y tiene 18.000 km: es un bien usado." },
    },
  },
  {
    id: "RF-00137", riesgo: "alto", recibido: T("2026-11-22", "14:40"), estado: "rechazada", categoria: "Bonos", nivel: "verificada", pagos: [],
    rechazo: {
      quien: "jtorres", cuando: T("2026-11-24", "16:47"),
      motivo: { codigo: "premio_dinero_o_usado", detalle: "El premio es un bono canjeable por dinero en efectivo." },
    },
  },
];

export function revisionesSemilla(rifas: Map<IdRifa, Rifa>): Revision[] {
  return SEMILLAS.map((s, orden) => {
    const rifa = rifas.get(s.id);
    if (!rifa) throw new Error(`Falta la rifa ${s.id} para A4`);
    return completar(s, rifa, orden);
  });
}

export const BITACORA_REVISION: Semilla[] = [
  ev(T("2026-12-04", "08:40"), P("agomez"), "Se asignó la rifa", { pantalla: "A4", rifa: "RF-00170" }),
  ev(T("2026-12-01", "11:06"), ASISTENTE, "Marcó riesgo alto (confianza 88 %)", { pantalla: "A4", rifa: "RF-00170" }),
  ev(T("2026-12-01", "11:05"), U("US-402517"), "Envió la rifa a revisión", { pantalla: "A4", rifa: "RF-00170" }),
  ev(T("2026-12-01", "10:58"), "Pasarela", "Pago de derechos MV-103877 por $ 1.680.000", { pantalla: "A4", rifa: "RF-00170" }),
  ev(T("2026-12-01", "10:41"), U("US-402517"), "Creó la rifa", { pantalla: "A4", rifa: "RF-00170" }),
  ev(T("2026-12-04", "09:30"), P("vortiz"), "Pidió reabrir la rifa (aprobación 1 de 2)", { pantalla: "A4", rifa: "RF-00160" }),
  ev(T("2026-12-03", "17:05"), U("US-101207"), "Presentó una apelación", { pantalla: "A4", rifa: "RF-00160" }),
  ev(T("2026-12-02", "15:20"), P("jtorres"), "Rechazó la rifa: documentos falsos o alterados", { pantalla: "A4", rifa: "RF-00160" }),
  ev(T("2026-12-01", "09:12"), U("US-101207"), "Envió la rifa a revisión", { pantalla: "A4", rifa: "RF-00160" }),
  ev(T("2026-11-27", "10:12"), P("agomez"), "Rechazó la rifa: el premio es dinero o un bien usado", { pantalla: "A4", rifa: "RF-00140" }),
  ev(T("2026-11-24", "09:45"), U("US-290034"), "Envió la rifa a revisión", { pantalla: "A4", rifa: "RF-00140" }),
  ev(T("2026-11-24", "16:47"), P("jtorres"), "Rechazó la rifa: el premio es dinero o un bien usado", { pantalla: "A4", rifa: "RF-00137" }),
  ev(T("2026-11-22", "14:40"), U("US-104590"), "Envió la rifa a revisión", { pantalla: "A4", rifa: "RF-00137" }),
  ev(T("2026-11-30", "16:20"), U("US-101202"), "Envió la rifa a revisión", { pantalla: "A4", rifa: "RF-00165" }),
];

/** Eventos de relleno («Creó la rifa», «Envió la rifa a revisión», devoluciones), según las rifas. */
export function bitacoraRelleno(revisiones: Revision[], rifas: Map<IdRifa, Rifa>): Semilla[] {
  const conHistorial = new Set(["RF-00170", "RF-00160", "RF-00140", "RF-00137"]);
  return revisiones
    .filter((r) => !conHistorial.has(r.id))
    .flatMap((r) => {
      const rifa = rifas.get(r.id);
      if (!rifa) return [];
      const lista: Semilla[] = [
        ev(rifa.creada ?? r.recibido, U(rifa.rifadorId), "Creó la rifa", { pantalla: "A4", rifa: r.id }),
        ev(r.recibido, U(rifa.rifadorId), "Envió la rifa a revisión", { pantalla: "A4", rifa: r.id }),
      ];
      if (r.riesgo === "alto") {
        lista.push(ev(sumarHoras(r.recibido, 1 / 60), ASISTENTE, `Marcó riesgo alto (confianza ${r.sugerencia?.confianza ?? 80} %)`, { pantalla: "A4", rifa: r.id }));
      }
      if (r.devolucion) {
        const textos = r.devolucion.motivos.map((m) => textoOpcion(motivosDevolverRifa(r.nivel), m).toLowerCase()).join("; ");
        lista.push(ev(r.devolucion.cuando, P(r.devolucion.quien), `Devolvió la rifa: ${textos}`, { pantalla: "A4", rifa: r.id }));
      }
      return lista;
    });
}

// ───────────────────────────── Lógica ─────────────────────────────

export function reglaTamano(rifa: Rifa): ReglaTamano {
  const t = tamanoDe(rifa.boletos);
  return {
    boletos: rifa.boletos,
    cifras: t?.cifras ?? cifrasDe(rifa.boletos),
    regla: t?.regla ?? "Sin regla de sorteo en el catálogo",
    porValidar: tamanoPorValidar(rifa.boletos),
  };
}

/** Puntos básicos de un parámetro (100 = 1 %). */
const pb = (p: Parametros, clave: string, def: number) => {
  const v = p[clave]?.valor;
  return (typeof v === "number" ? v : def) / 10_000;
};

export function chequeo(r: Revision, rifa: Rifa, p: Parametros = PARAMETROS_EJEMPLO): ChequeoRegla[] {
  const total = rifa.boletos * rifa.precio;
  const nivel = r.nivel ?? "autorizada";
  const minimo = Math.ceil(total * pb(p, PISO_PREMIO.parametro, PISO_PREMIO.pb));
  const pct = porcentajeDe(rifa.premio, total);
  const creada = rifa.creada ?? r.recibido;
  // A-16: los días mínimos se cuentan desde la solicitud (el envío a revisión), no desde la creación.
  const plazo = plazoMinimo(r.recibido, rifa.sorteo, diasMinimos(p), "solicitud");
  const enMes = 1 + r.otrasDelMes.length;
  const mes = mesTexto(fechaDe(creada));
  const derechos = r.pagos.find((p) => p.concepto.startsWith("Derechos"));
  const derechosEsperados = Math.round(total * pb(p, "derechos_explotacion_pb", 1400));
  const filas: ChequeoRegla[] = [];
  const tam = reglaTamano(rifa);
  if (tam.porValidar) {
    filas.push({
      codigo: "tamano", tipo: "riesgo", cumple: false,
      dato: `${numero(rifa.boletos)} boletos · tamaño por validar con la autoridad · gana con ${tam.cifras} cifras`,
    });
  }
  filas.push(
    {
      codigo: "premio_minimo", tipo: "regla", cumple: rifa.premio >= minimo,
      dato: `${pesos(rifa.premio)} de ${pesos(total)} = ${porcentaje(pct, 1)} · mínimo ${pesos(minimo)}`,
    },
    {
      codigo: "maximo_rifas_mes", tipo: "regla", cumple: enMes <= 2,
      dato: enMes === 1 ? `1 en ${mes} (esta)` : `${enMes} en ${mes} (${r.otrasDelMes.join(", ")} y esta)`,
    },
    {
      codigo: "sorteo_30_dias", tipo: "regla", cumple: plazo.cumple,
      dato: `Solicitud ${fecha(plazo.solicitud)} → sorteo ${fecha(rifa.sorteo)} = ${plazo.dias} días · mínimo ${plazo.minimo}`,
    },
    {
      codigo: "poliza", tipo: "regla", cumple: r.poliza.valorAsegurado >= rifa.premio,
      dato: r.poliza.valorAsegurado === rifa.premio
        ? `${pesos(r.poliza.valorAsegurado)} = premio declarado`
        : `${pesos(r.poliza.valorAsegurado)} · premio declarado ${pesos(rifa.premio)}`,
    },
    {
      codigo: "factura_rifador", tipo: "regla", cumple: r.factura.aNombreDe === rifa.rifador,
      dato: `Factura a nombre de ${r.factura.aNombreDe}`,
    },
    {
      codigo: "derechos", tipo: "regla",
      cumple: !!derechos && derechos.estado === "conciliado" && derechos.valor >= derechosEsperados,
      dato: derechos
        ? `${pesos(derechos.valor)} · ${derechos.movimiento} · ${derechos.estado === "conciliado" ? "conciliado" : "por verificar"}`
        : `Falta el pago de ${pesos(derechosEsperados)}`,
    },
  );
  // Una Verificada por Clover no lleva póliza ni derechos: esas reglas no se le piden.
  const suyas = nivel === "verificada" ? filas.filter((f) => f.codigo !== "poliza" && f.codigo !== "derechos") : filas;
  // Lo que no cumple va primero (como en el diseño).
  return [...suyas.filter((f) => !f.cumple), ...suyas.filter((f) => f.cumple)];
}

function reglasQueFallan(r: Revision, rifa: Rifa, p?: Parametros) {
  return chequeo(r, rifa, p).filter((c) => c.tipo === "regla" && !c.cumple).map((c) => c.codigo);
}

export function filaRevision(r: Revision, rifa: Rifa, p?: Parametros): FilaRevision {
  const total = rifa.boletos * rifa.precio;
  return {
    id: r.id, nombre: rifa.nombre, rifadorId: rifa.rifadorId, rifador: rifa.rifador, riesgo: r.riesgo,
    premio: rifa.premio, porcentajePremio: porcentajeDe(rifa.premio, total), loteria: rifa.loteria,
    recibido: r.recibido, vence: sumarHoras(r.recibido, VENCE_HORAS), estado: r.estado,
    reglasQueFallan: reglasQueFallan(r, rifa, p),
    ...(r.nivel ? { nivel: r.nivel } : {}),
    ...(r.responsable ? { responsable: r.responsable } : {}),
    ...(r.aprobacion ? { aprobacion: r.aprobacion } : {}),
    ...(r.rechazo ? { rechazo: r.rechazo } : {}),
    ...(r.reapertura ? { reapertura: r.reapertura } : {}),
    ...(r.devolucion ? { devolucion: r.devolucion } : {}),
  };
}

const PESTANAS: Record<PestanaRifas, Revision["estado"]> = {
  borradores: "borrador",
  en_venta: "aprobada",
  por_revisar: "por_revisar",
  devueltas: "devuelta",
  aprobadas: "aprobada",
  rechazadas: "rechazada",
};

export function pendientesRevision(est: EstadoOperacion): Revision[] {
  return [...est.revisiones.values()].filter((r) => r.estado === "por_revisar");
}

type MetodosRevision = Pick<
  RepositorioOperacion,
  | "colaRevision" | "detalleRevision" | "aprobarRifa" | "devolverRifa" | "rechazarRifa"
  | "pedirReapertura" | "aprobarReapertura" | "rechazarReapertura"
>;

export function crearRevision(ctx: Contexto, est: EstadoOperacion): MetodosRevision {
  const rifaDe = (id: IdRifa) => ctx.rifas.get(id);

  function bloqueoAprobar(r: Revision, rifa: Rifa, quien: ClavePersona) {
    if (r.excluidos.includes(quien)) {
      return { razon: "rechazo_la_rifa" as const, texto: "No puedes decidir esta rifa: la rechazaste antes. La revisa alguien que no la rechazó." };
    }
    const fallan = reglasQueFallan(r, rifa, ctx.parametros).length;
    if (fallan > 0) {
      const primerNombre = rifa.rifador.split(" ")[0] ?? rifa.rifador;
      const quienCorrige = rifa.rifador.includes("S.A.S.") ? "el rifador" : primerNombre;
      return {
        razon: "reglas_no_cumplen" as const,
        texto: `No puedes aprobar: ${fallan === 1 ? "1 regla no se cumple" : `${fallan} reglas no se cumplen`}. Devuélvela para que ${quienCorrige} las corrija o recházala.`,
      };
    }
    return undefined;
  }

  function buscar(id: IdRifa): { r: Revision; rifa: Rifa } | null {
    const r = est.revisiones.get(id);
    const rifa = rifaDe(id);
    return r && rifa ? { r, rifa } : null;
  }

  return {
    async colaRevision(token, filtro) {
      const pestana = filtro.pestana ?? "por_revisar";
      const todas = [...est.revisiones.values()]
        .map((r) => ({ r, rifa: rifaDe(r.id) }))
        .filter((x): x is { r: Revision; rifa: Rifa } => !!x.rifa)
        .sort((a, b) => RANGO_RIESGO[a.r.riesgo] - RANGO_RIESGO[b.r.riesgo] || a.r.orden - b.r.orden);
      const cuenta = (e: Revision["estado"]) => todas.filter((x) => x.r.estado === e).length;
      const pend = todas.filter((x) => x.r.estado === "por_revisar");
      const ahora = ctx.ahora();
      const resumen = {
        porRevisar: pend.length,
        riesgoAlto: pend.filter((x) => x.r.riesgo === "alto").length,
        vencenHoy: pend.filter((x) => mismoDia(sumarHoras(x.r.recibido, VENCE_HORAS), ahora)).length,
        plazoHoras: 72 as const,
      };
      const s = ctx.exigir(token, "rifas.ver", false);
      if (!s.ok) {
        return { elementos: [], total: 0, pagina: 1, porPagina: 8, pestana, pestanas: { borradores: 0, en_venta: 0, por_revisar: 0, devueltas: 0, aprobadas: 0, rechazadas: 0 }, resumen };
      }
      const lista = todas
        .filter((x) => x.r.estado === PESTANAS[pestana])
        .filter((x) => !filtro.riesgo || x.r.riesgo === filtro.riesgo)
        .filter((x) => !filtro.loteria || x.rifa.loteria === filtro.loteria)
        .filter((x) => !filtro.nivel || (x.r.nivel ?? "autorizada") === filtro.nivel)
        .filter((x) => !filtro.responsable || x.r.responsable === filtro.responsable)
        .filter((x) => !filtro.regla || chequeo(x.r, x.rifa, ctx.parametros).some((c) => c.codigo === filtro.regla && !c.cumple))
        .filter((x) => coincide(filtro.busqueda, x.rifa.nombre, x.rifa.id, x.rifa.rifador))
        .map((x) => filaRevision(x.r, x.rifa, ctx.parametros));
      return {
        ...paginar(lista, filtro, 8),
        pestana,
        pestanas: { borradores: 0, en_venta: 0, por_revisar: pend.length, devueltas: cuenta("devuelta"), aprobadas: cuenta("aprobada"), rechazadas: cuenta("rechazada") },
        resumen,
      };
    },

    async detalleRevision(token, id) {
      const s = ctx.exigir(token, "rifas.ver", false);
      const x = buscar(id);
      if (!s.ok || !x) return null;
      const { r, rifa } = x;
      const quien = s.sesion.persona.clave;
      const total = rifa.boletos * rifa.precio;
      const chk = chequeo(r, rifa, ctx.parametros);
      const usuario = ctx.usuarios.get(rifa.rifadorId);
      const realizadas = [...ctx.rifas.values()].filter(
        (o) => o.rifadorId === rifa.rifadorId && ["sorteada", "premio_entregado", "liquidada"].includes(o.estado),
      ).length;
      const detalle: DetalleRevision = {
        ...filaRevision(r, rifa, ctx.parametros),
        ...(r.sugerencia && r.estado === "por_revisar" ? { sugerencia: r.sugerencia } : {}),
        chequeo: chk,
        rifa: {
          boletos: rifa.boletos, precio: rifa.precio, total, premio: rifa.premio, porcentaje: porcentajeDe(rifa.premio, total),
          loteria: rifa.loteria, sorteo: rifa.sorteo, tamano: reglaTamano(rifa), creada: rifa.creada ?? r.recibido,
          venta: calendarioVenta(rifa),
        },
        premioDetalle: {
          fotos: r.fotos ?? FOTOS, descripcion: r.descripcion, categoria: r.categoria, estadoDeclarado: "Nuevo",
          ...(r.precioReferencia ? { precioReferencia: r.precioReferencia } : {}),
        },
        propiedad: { ...r.factura, aNombreDelRifador: r.factura.aNombreDe === rifa.rifador },
        ...(r.nivel === "verificada" ? {} : { poliza: { ...r.poliza, tomador: rifa.rifador } }),
        pagos: r.pagos,
        rifadorDetalle: {
          id: rifa.rifadorId, nombre: rifa.rifador, tipoPersona: r.rifador.tipoPersona, ciudad: usuario?.ciudad ?? "",
          ...(r.rifador.verificado ? { verificado: r.rifador.verificado } : {}),
          rifasRealizadas: realizadas, rifasEnElMes: 1 + r.otrasDelMes.length,
          sanciones: usuario?.estado === "advertido" ? "Advertencia vigente" : "Ninguna",
        },
        ...(r.redaccion ? { redaccionSugerida: r.redaccion } : {}),
        motivosDelChequeo: [...new Set(chk.filter((c) => c.tipo === "regla" && !c.cumple).map((c) => MOTIVO_POR_REGLA[c.codigo]))],
        ...(r.apelacion ? { apelacion: r.apelacion } : {}),
        ...(r.pagos[0]?.estado === "conciliado" ? { derechosPagados: r.pagos[0].valor } : {}),
        excluidos: r.excluidos,
        historial: historial(ctx, { rifa: id }),
        acciones: [],
      };
      const perm = s.sesion.permisos;
      if (r.estado === "por_revisar" && perm.includes("rifas.decidir")) {
        const excluido = r.excluidos.includes(quien)
          ? { razon: "rechazo_la_rifa" as const, texto: "No puedes decidir esta rifa: la rechazaste antes. La revisa alguien que no la rechazó." }
          : undefined;
        const bloqueo = bloqueoAprobar(r, rifa, quien);
        detalle.acciones.push(
          { accion: "rechazar", ...(excluido ? { bloqueo: excluido } : {}) },
          { accion: "devolver", ...(excluido ? { bloqueo: excluido } : {}) },
          { accion: "aprobar", ...(bloqueo ? { bloqueo } : {}) },
          { accion: "asignar" },
        );
      }
      if (r.estado === "rechazada" && perm.includes("rifas.reabrir")) {
        const re = r.reapertura;
        if (!re || re.segunda || re.rechazo) {
          if (!re?.segunda) {
            detalle.acciones.push({
              accion: "pedir_reapertura",
              ...(r.rechazo?.quien === quien
                ? { bloqueo: { razon: "rechazo_la_rifa" as const, texto: "No puedes pedir la reapertura: rechazaste esta rifa." } }
                : {}),
            });
          }
        } else {
          let bloqueo: DetalleRevision["acciones"][number]["bloqueo"];
          if (!puedeSegundaAprobacion(re, quien)) {
            bloqueo = { razon: "misma_persona", texto: "Ya diste la aprobación 1. La segunda la da otra persona." };
          } else if (r.rechazo?.quien === quien) {
            bloqueo = { razon: "rechazo_la_rifa", texto: "No puedes dar la segunda aprobación: rechazaste esta rifa." };
          }
          detalle.acciones.push(
            { accion: "rechazar_reapertura", ...(bloqueo ? { bloqueo } : {}) },
            { accion: "aprobar_reapertura", ...(bloqueo ? { bloqueo } : {}) },
          );
        }
      }
      return detalle;
    },

    async aprobarRifa(token, id, nota) {
      const s = ctx.exigir(token, "rifas.decidir");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos esa rifa.");
      const { r, rifa } = x;
      if (r.estado !== "por_revisar") return falla("estado_invalido", "Esta rifa no está por revisar.");
      const quien = s.sesion.persona.clave;
      const bloqueo = bloqueoAprobar(r, rifa, quien);
      if (bloqueo) return falla(bloqueo.razon === "rechazo_la_rifa" ? "separacion_funciones" : "estado_invalido", bloqueo.texto);
      const cuando = ctx.ahora();
      r.estado = "aprobada";
      r.aprobacion = { quien, cuando };
      rifa.estado = "aprobada";
      est.aprobaciones.set(id, { quien, cuando });
      ctx.registrar({ actor: P(quien), accion: "Aprobó la rifa", pantalla: "A4", rifa: id, ...(nota ? { detalle: nota } : {}) });
      // Una Verificada por Clover no se radica: el rifador la publica cuando quiera.
      if (r.nivel !== "verificada") crearTramitePorRadicar(ctx, est, rifa, r, { quien, cuando });
      return exito(filaRevision(r, rifa, ctx.parametros), "Rifa aprobada. Queda en la bitácora.");
    },

    async devolverRifa(token, id, devolucion) {
      const s = ctx.exigir(token, "rifas.decidir");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos esa rifa.");
      const { r, rifa } = x;
      if (r.estado !== "por_revisar") return falla("estado_invalido", "Esta rifa no está por revisar.");
      const quien = s.sesion.persona.clave;
      if (r.excluidos.includes(quien)) return falla("separacion_funciones", "No puedes decidir esta rifa: la rechazaste antes.");
      if (devolucion.motivos.length === 0) return falla("motivo_requerido", "Elige al menos un motivo de la lista.");
      for (const codigo of devolucion.motivos) {
        const e = revisarMotivo({ codigo, detalle: devolucion.mensaje }, motivosDevolverRifa(r.nivel));
        if (e) return e;
      }
      r.estado = "devuelta";
      r.devolucion = { quien, cuando: ctx.ahora(), ...devolucion };
      rifa.estado = "devuelta";
      const textos = devolucion.motivos.map((m) => textoOpcion(motivosDevolverRifa(r.nivel), m).toLowerCase()).join("; ");
      ctx.registrar({
        actor: P(quien), accion: `Devolvió la rifa: ${textos}`, pantalla: "A4", rifa: id,
        detalle: `${devolucion.partioDelAsistente ? "Partió de la redacción del asistente. " : ""}${devolucion.mensaje}`,
      });
      return exito(filaRevision(r, rifa, ctx.parametros), "Rifa devuelta. Queda en la bitácora.");
    },

    async rechazarRifa(token, id, motivo) {
      const s = ctx.exigir(token, "rifas.decidir");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos esa rifa.");
      const { r, rifa } = x;
      if (r.estado !== "por_revisar") return falla("estado_invalido", "Esta rifa no está por revisar.");
      const quien = s.sesion.persona.clave;
      if (r.excluidos.includes(quien)) return falla("separacion_funciones", "No puedes decidir esta rifa: la rechazaste antes.");
      const e = revisarMotivo(motivo, MOTIVOS_RECHAZO_RIFA);
      if (e) return e;
      r.estado = "rechazada";
      r.rechazo = { quien, cuando: ctx.ahora(), motivo };
      delete r.reapertura;
      rifa.estado = "rechazada";
      const texto = textoOpcion(MOTIVOS_RECHAZO_RIFA, motivo.codigo);
      ctx.registrar({ actor: P(quien), accion: `Rechazó la rifa: ${texto.charAt(0).toLowerCase()}${texto.slice(1)}`, pantalla: "A4", rifa: id, detalle: motivo.detalle });
      const derechos = r.pagos.find((p) => p.estado === "conciliado");
      return exito(
        filaRevision(r, rifa, ctx.parametros),
        derechos
          ? `Rifa rechazada. Se abre en Finanzas la devolución de los derechos (${pesos(derechos.valor)}), con doble aprobación. Queda en la bitácora.`
          : "Rifa rechazada. Queda en la bitácora.",
      );
    },

    async pedirReapertura(token, id, motivo) {
      const s = ctx.exigir(token, "rifas.reabrir");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos esa rifa.");
      const { r } = x;
      if (r.estado !== "rechazada") return falla("estado_invalido", "Solo se reabre una rifa rechazada.");
      if (r.reapertura && !r.reapertura.segunda && !r.reapertura.rechazo) {
        return falla("estado_invalido", "Ya hay una reapertura esperando la segunda aprobación.");
      }
      const quien = s.sesion.persona.clave;
      if (r.rechazo?.quien === quien) return falla("separacion_funciones", "No puedes pedir la reapertura: rechazaste esta rifa.");
      const e = revisarMotivo(motivo, MOTIVOS_REABRIR_RIFA);
      if (e) return e;
      r.reapertura = { accion: "reabrir_rifa", motivo, primera: { quien, cuando: ctx.ahora() } };
      ctx.registrar({ actor: P(quien), accion: "Pidió reabrir la rifa (aprobación 1 de 2)", pantalla: "A4", rifa: id, detalle: motivo.detalle });
      return exito(r.reapertura, "Pediste reabrir la rifa. Falta la segunda aprobación. Queda en la bitácora.");
    },

    async aprobarReapertura(token, id, nota) {
      const s = ctx.exigir(token, "rifas.reabrir");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos esa rifa.");
      const { r, rifa } = x;
      const re = r.reapertura;
      if (r.estado !== "rechazada" || !re || re.segunda || re.rechazo) return falla("estado_invalido", "No hay una reapertura esperando la segunda aprobación.");
      const quien = s.sesion.persona.clave;
      if (!puedeSegundaAprobacion(re, quien)) return falla("misma_persona", "Ya diste la aprobación 1. La segunda la da otra persona.");
      if (r.rechazo?.quien === quien) return falla("separacion_funciones", "No puedes dar la segunda aprobación: rechazaste esta rifa.");
      const e = revisarNota(nota);
      if (e) return e;
      const cuando = ctx.ahora();
      re.segunda = { quien, cuando };
      r.estado = "por_revisar";
      r.recibido = cuando;
      r.excluidos = [...new Set([...r.excluidos, ...(r.rechazo ? [r.rechazo.quien] : [])])];
      delete r.responsable;
      rifa.estado = "en_revision";
      ctx.registrar({ actor: P(quien), accion: "Dio la segunda aprobación: la rifa vuelve a revisión", pantalla: "A4", rifa: id, detalle: nota });
      return exito(re, "Rifa reabierta: vuelve a En revisión con un plazo nuevo de 72 horas. Queda en la bitácora.");
    },

    async rechazarReapertura(token, id, motivo) {
      const s = ctx.exigir(token, "rifas.reabrir");
      if (!s.ok) return s;
      const x = buscar(id);
      if (!x) return falla("no_encontrado", "No encontramos esa rifa.");
      const re = x.r.reapertura;
      if (!re || re.segunda || re.rechazo) return falla("estado_invalido", "No hay una reapertura esperando la segunda aprobación.");
      const quien = s.sesion.persona.clave;
      if (!puedeSegundaAprobacion(re, quien)) return falla("misma_persona", "Ya diste la aprobación 1. La segunda la da otra persona.");
      const e = revisarMotivo(motivo, MOTIVOS_RECHAZO_REAPERTURA);
      if (e) return e;
      re.rechazo = { quien, cuando: ctx.ahora(), motivo };
      ctx.registrar({ actor: P(quien), accion: "Rechazó la reapertura de la rifa", pantalla: "A4", rifa: id, detalle: motivo.detalle });
      return exito(re, "Reapertura rechazada: la rifa sigue Rechazada. Queda en la bitácora.");
    },
  };
}

export function asignarRevision(est: EstadoOperacion, id: IdRifa, a: ClavePersona): boolean {
  const r = est.revisiones.get(id);
  if (!r || r.estado !== "por_revisar") return false;
  r.responsable = a;
  return true;
}

export function resumenRevisionTablero(est: EstadoOperacion, ahora: string) {
  const pend = pendientesRevision(est);
  const vences = pend.map((r) => sumarHoras(r.recibido, VENCE_HORAS));
  return {
    pendientes: pend.length,
    vencenHoy: vences.filter((v) => fechaDe(v) === fechaDe(ahora)).length,
    vences,
    masAntiguo: pend.map((r) => r.recibido).sort((a, b) => ms(a) - ms(b))[0],
    riesgoAlto: pend.filter((r) => r.riesgo === "alto").length,
  };
}

/** Uso interno de las pruebas y del tablero. */
export { nombre as nombrePersona };
