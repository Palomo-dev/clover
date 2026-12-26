/**
 * Datos del diseño (diseno/rifa/f6.md y las mesas R14 a R18) que el repositorio de
 * `@clover/datos-rifadores` aún no trae o trae distinto. Regla de CONSTRUIR.md: si no cuadra,
 * manda el diseño. Todo esto debería pasar al paquete (ver el informe del flujo 6).
 * Lo que sí trae el repositorio (rifa, ventas, bloques, mapa, resultado, entrega, liquidación,
 * rifador, reglas) se lee de ahí.
 */
import type { FechaISO, InstanteISO } from "@clover/datos-rifadores";

/** Horas de cada escena (la barra de estado siempre dice 9:41). */
export const ESCENA = {
  /** «Hoy» de R14 y R18. */
  hoy: "2026-11-30T09:41:00-05:00",
  /** R14 · Sin ventas aún: primer día en venta. */
  sinVentas: "2026-11-21T09:41:00-05:00",
  /** R15 (a) · Ventas cerradas (el cierre lo da la rifa: día hábil anterior), esperando el sorteo del mismo día. */
  cierre: "2027-01-15T20:12:00-05:00",
  /** R16 · día de la propuesta, confirmación y entrega. */
  propuesta: "2027-01-18",
  confirmada: "2027-01-19",
  entrega: "2027-01-22T10:15:00-05:00",
} as const satisfies Record<string, InstanteISO | FechaISO>;

/** Enlace corto de la rifa en el diseño (el repositorio trae `clover.co/r/moto-mt03`). */
export const ENLACES: Record<string, string> = { "RF-00142": "clover.co/r/mdv-mt03-2027" };

/** Compradores recientes de R14 (el repositorio trae otras ventas recientes). */
export interface CompradorPanel {
  alias: string;
  nombreParcial: string;
  boletos: number;
  /** Hora de la compra de hoy. */
  hora: string;
  /** Con la API: fecha y hora completas de la compra (no todas son de hoy). */
  cuando?: string;
  /** Número que compró (si se conoce), para el detalle de la celda. */
  numero?: number;
}

export const COMPRADORES: Record<string, CompradorPanel[]> = {
  "RF-00142": [
    { alias: "laura.r", nombreParcial: "Laura R.", boletos: 1, hora: "09:32", numero: 427 },
    { alias: "jdmontoya", nombreParcial: "Juan D.", boletos: 4, hora: "08:57" },
    { alias: "caro.vel", nombreParcial: "Carolina V.", boletos: 2, hora: "08:15" },
    { alias: "motero.cali", nombreParcial: "Felipe O.", boletos: 10, hora: "07:48" },
    { alias: "sandra.mz", nombreParcial: "Sandra M.", boletos: 1, hora: "06:20" },
  ],
};

/**
 * Reporte previo al sorteo (R15). Las listas salen unos minutos después del cierre de ventas (en el diseño, 5 y
 * 12 minutos); la hora de cierre la da la rifa (A-01), no se escribe aquí.
 */
export const REPORTE_PREVIO = {
  codigo: "RP-0000-2027",
  minutosListaClover: 5,
  minutosListaOperador: 12,
};

/** Publicación del resultado y aviso al ganador (R15). */
export const PUBLICACION = {
  confirmado: "23:41",
  notificado: "23:45",
};

/** Datos del ganador que el tipo `Comprador` no trae (solo se muestran después de verificarlo). */
export const GANADOR_EXTRA = {
  cedulaTerminaEn: "4821",
  celular: "300 000 0000",
};

/** Datos de la entrega (R16) propuestos en el diseño. */
export const ENTREGA_DISENO = {
  fecha: "22/01/2027",
  hora: "10:00",
  lugar: "Sede Motos del Valle · Calle 0 # 0-00, Cali",
  lugarCorto: "Sede Motos del Valle, Cali",
  cargo: "Representante legal",
  telefono: "602 000 0000",
  serial: "N.º 0000000000",
  /** Horas de la escena del día de la entrega. */
  horaFotos: "10:22",
  horaFirmaEntrega: "10:29",
  horaFirmaRecibe: "10:31",
  horaDeclaracionLaura: "10:35",
  horaDeclaracionPropia: "10:38",
  horaRegistro: "10:40",
  /**
   * @deprecated Plazo de entrega escrito a mano. R16 ya lo lee de `reglas.plazoEntregaDias`; solo lo usa todavía
   * R18 (`app/cuenta/historial.tsx`, fuera de esta tanda). Quitarlo cuando R18 lea las reglas.
   */
  diasPlazo: 30,
  /** Días hábiles que tarda Clover en revisar el acta (supuesto del diseño; el paquete aún no trae este plazo). */
  diasRevision: 5,
};

/** Comprobante de transferencia (R17). El repositorio dice cuenta «Corriente»; el diseño, «Ahorros». */
export const COMPROBANTE = {
  tipoCuenta: "Ahorros",
  referencia: "LQ-0000-2027",
};

/** Historial y cuenta (R18). */
export interface RifaAnterior {
  titulo: string;
  boletos: number;
  precio: number;
  vendidos: number;
  loteria: "medellin" | "manizales" | "bogota" | "boyaca";
  fechaSorteo: FechaISO;
  boletoGanador: number;
  entregado: FechaISO;
}

export const ANTERIORES: RifaAnterior[] = [
  { titulo: "Moto Yamaha XTZ 150 2026", boletos: 1000, precio: 30_000, vendidos: 1000, loteria: "boyaca", fechaSorteo: "2026-10-10", boletoGanador: 193, entregado: "2026-10-23" },
  { titulo: "Moto Honda CB190R 2026", boletos: 1000, precio: 40_000, vendidos: 960, loteria: "medellin", fechaSorteo: "2026-09-18", boletoGanador: 815, entregado: "2026-10-02" },
  { titulo: "Moto Suzuki Gixxer 150 2026", boletos: 1000, precio: 30_000, vendidos: 880, loteria: "manizales", fechaSorteo: "2026-08-19", boletoGanador: 548, entregado: "2026-08-28" },
  { titulo: "Moto Bajaj Pulsar NS 200 2026", boletos: 1000, precio: 35_000, vendidos: 1000, loteria: "bogota", fechaSorteo: "2026-07-16", boletoGanador: 71, entregado: "2026-07-24" },
  { titulo: "Moto Yamaha NMAX 155 2026", boletos: 1000, precio: 50_000, vendidos: 910, loteria: "medellin", fechaSorteo: "2026-06-12", boletoGanador: 736, entregado: "2026-06-19" },
];

/** Reputación: lo que el tipo `Rifador` no trae. */
export const REPUTACION = { aTiempo: 12, reclamos: 3, reclamosResueltos: 3 };

export interface DocumentoEmpresa {
  nombre: string;
  detalle: string;
  estado: "Verificado" | "Por vencer";
  icono: "documento" | "cedula" | "banco";
}

export const DOCUMENTOS_EMPRESA: DocumentoEmpresa[] = [
  { nombre: "RUT", detalle: "Actualizado 15/03/2025", estado: "Verificado", icono: "documento" },
  { nombre: "Certificado de cámara de comercio", detalle: "Expedido 02/11/2026 · Vence 02/12/2026", estado: "Por vencer", icono: "documento" },
  { nombre: "Cédula del representante legal", detalle: "Andrés Gómez · Verificada 15/03/2025", estado: "Verificado", icono: "cedula" },
  { nombre: "Certificación bancaria", detalle: "Cuenta terminada en 4321 · 15/03/2025", estado: "Verificado", icono: "banco" },
];

export const VENCE_CERTIFICADO: FechaISO = "2026-12-02";

export const DOCUMENTOS_RIFAS = [
  { nombre: "Pólizas", detalle: "12 pólizas · Rifas anteriores", icono: "poliza" },
  { nombre: "Resoluciones de autorización", detalle: "12 resoluciones · Rifas anteriores", icono: "autorizacion" },
  { nombre: "Actas de entrega", detalle: "12 actas", icono: "entregas" },
  { nombre: "Liquidaciones", detalle: "12 liquidaciones", icono: "finanzas" },
] as const;

export const CASOS = [
  { id: "SP-0003", asunto: "Ajuste de la liquidación de Moto Honda CB190R 2026", estado: "Resuelto", fecha: "2026-10-09" },
  { id: "SP-0002", asunto: "Reclamo de un comprador por un pago duplicado", estado: "Resuelto", fecha: "2026-08-20" },
] as const;

/** Horario de soporte (supuesto). */
export const HORARIO_SOPORTE = { desde: "08:00", hasta: "18:00" };
