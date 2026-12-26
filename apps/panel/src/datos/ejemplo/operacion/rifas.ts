/**
 * Rifas del grupo «Operación» (COMUN §11.2): RF-00136, RF-00137, RF-00138, RF-00140,
 * RF-00160 y RF-00161 a RF-00177, más las de relleno RF-00301 a RF-00313 (pedido a la
 * sesión: registrar ese rango para g1). Las de las apps (RF-00139, RF-00142, RF-00151)
 * viven en ejemplo/rifas.ts y aquí solo se nombran por id.
 *
 * Todas cumplen el calendario real de cada lotería: Medellín viernes 23:00, Bogotá
 * jueves 22:30, Manizales miércoles 23:00, Boyacá sábado 22:40.
 */
import type {
  Aprobacion, CantidadBoletos, ClavePersona, EstadoRifa, FechaHora, IdRifa, IdUsuario, Loteria, Pesos, Rifa,
} from "../../tipos/comun";

const RES = "Res. 0000 de 2026";

function r(
  id: IdRifa, nombre: string, rifadorId: IdUsuario, rifador: string, boletos: CantidadBoletos, precio: Pesos,
  premio: Pesos, loteria: Loteria, sorteo: FechaHora, estado: EstadoRifa, vendidos: number, creada: FechaHora,
  autorizacion?: string,
): Rifa {
  return { id, nombre, rifadorId, rifador, boletos, precio, premio, loteria, sorteo, estado, vendidos, creada, ...(autorizacion ? { autorizacion } : {}) };
}

const MED = (f: string): FechaHora => `${f}T23:00:00-05:00`;
const MAN = MED;
const BOG = (f: string): FechaHora => `${f}T22:30:00-05:00`;
const BOY = (f: string): FechaHora => `${f}T22:40:00-05:00`;
const T = (f: string, h: string): FechaHora => `${f}T${h}:00-05:00`;

const TUNJA = ["US-101214", "Herramientas Tunja S.A.S."] as const;
const ANDINOS = ["US-101219", "Electrodomésticos Andinos S.A.S."] as const;
const ANTIOQUIA = ["US-101203", "Electro Antioquia S.A.S."] as const;
const GAMER = ["US-101202", "Gamer Store Bogotá S.A.S."] as const;
const CICLO_BOY = ["US-101205", "Ciclo Boyacá S.A.S."] as const;
const COCINA = ["US-101207", "Cocina Fácil S.A.S."] as const;

export const RIFAS_G1: Rifa[] = [
  // A6 · sorteos del sábado 05/12/2026 (en venta).
  r("RF-00136", "Taladro inalámbrico Bosch", ...TUNJA, 100, 10_000, 489_000, "boyaca", BOY("2026-12-05"), "en_venta", 82, T("2026-10-20", "09:15"), RES),
  r("RF-00138", "Horno microondas Samsung 32 L", ...ANDINOS, 100, 12_000, 649_000, "boyaca", BOY("2026-12-05"), "en_venta", 95, T("2026-10-21", "11:40"), RES),

  // A4 · pestaña «Rechazadas».
  r("RF-00137", "Bono de compra en efectivo", "US-104590", "rifas.rapidas", 100, 10_000, 1_000_000, "bogota", BOG("2026-12-24"), "rechazada", 0, T("2026-11-22", "14:30")),
  r("RF-00140", "Moto Suzuki GN 125", "US-290034", "Juan Pablo Rincón", 100, 60_000, 4_500_000, "medellin", MED("2027-01-08"), "rechazada", 0, T("2026-11-24", "09:20")),
  r("RF-00160", "Freidora de aire Philips XXL", ...COCINA, 100, 20_000, 1_099_000, "bogota", BOG("2027-01-21"), "rechazada", 0, T("2026-12-01", "08:50")),

  // A5 · trámites ante el operador.
  r("RF-00161", "Smart TV Samsung 55\" Crystal UHD", ...ANTIOQUIA, 100, 40_000, 2_199_000, "medellin", MED("2027-01-22"), "radicada", 0, T("2026-11-20", "10:00")),
  r("RF-00162", "Moto Honda CB 190R 2027", "US-100142", "Motos del Valle S.A.S.", 1_000, 25_000, 12_990_000, "medellin", MED("2027-01-29"), "radicada", 0, T("2026-11-13", "09:00")),
  r("RF-00164", "Portátil MacBook Air 13\"", "US-102118", "Tecno Pereira S.A.S.", 100, 70_000, 5_299_000, "manizales", MAN("2027-02-10"), "radicada", 0, T("2026-11-21", "15:10")),
  r("RF-00165", "Monitor Samsung Odyssey G7 32\"", ...GAMER, 100, 20_000, 1_299_000, "bogota", BOG("2027-01-14"), "aprobada", 0, T("2026-11-30", "15:50")),
  r("RF-00166", "Consola Xbox Series X", ...GAMER, 100, 35_000, 2_699_000, "bogota", BOG("2027-01-28"), "aprobada", 0, T("2026-12-01", "09:30")),
  r("RF-00167", "Bicicleta de ruta Giant Contend AR 3", ...CICLO_BOY, 100, 50_000, 2_590_000, "boyaca", BOY("2027-01-23"), "radicada", 0, T("2026-11-18", "10:20")),
  r("RF-00176", "Equipo de sonido JBL PartyBox 710", ...ANTIOQUIA, 100, 45_000, 2_849_000, "medellin", MED("2027-02-05"), "aprobada", 0, T("2026-12-02", "09:00")),
  r("RF-00312", "Proyector Epson Home Cinema 2350", "US-101217", "Foto Centro Cali S.A.S.", 100, 45_000, 2_299_000, "bogota", BOG("2027-01-21"), "radicada", 0, T("2026-11-20", "10:00")),
  r("RF-00313", "Máquina de coser Singer Heavy Duty", "US-101218", "Casa Útil Medellín S.A.S.", 100, 14_000, 799_000, "medellin", MED("2027-01-22"), "radicada", 0, T("2026-11-24", "09:00")),

  // A6 · sorteo de hoy y corrección.
  r("RF-00163", "Televisor Samsung Neo QLED 65\"", ...ANTIOQUIA, 1_000, 12_000, 6_299_000, "medellin", MED("2026-12-04"), "ventas_cerradas", 1_000, T("2026-10-16", "10:30"), RES),
  r("RF-00168", "Generador eléctrico Honda EU22i", ...TUNJA, 100, 90_000, 6_490_000, "boyaca", BOY("2026-11-28"), "sorteada", 100, T("2026-10-19", "08:40"), RES),
  // (el resultado confirmado de la RF-00168 se agrega abajo)
  // A6 · Coljuegos A-20: el número ganador no se vendió («Próximo a reprogramar»).
  r("RF-00314", "Parlante Bose SoundLink Max", ...ANDINOS, 100, 25_000, 1_100_000, "manizales", MAN("2026-12-02"), "sorteada", 87, T("2026-10-14", "09:30"), RES),

  // A4 · por revisar (las 8 del diseño y 6 de relleno).
  r("RF-00170", "Portátil HP Pavilion 15", "US-402517", "Sergio Patiño", 100, 120_000, 3_450_000, "manizales", MAN("2027-01-13"), "en_revision", 0, T("2026-12-01", "10:41")),
  r("RF-00173", "Silla gamer Secretlab Titan", ...GAMER, 100, 50_000, 3_299_000, "bogota", BOG("2027-01-07"), "en_revision", 0, T("2026-12-03", "09:30")),
  r("RF-00169", "Cafetera Nespresso Vertuo", "US-101212", "Café y Casa S.A.S.", 100, 15_000, 749_000, "bogota", BOG("2026-12-31"), "en_revision", 0, T("2026-12-03", "17:10")),
  r("RF-00175", "Bicicleta Trek Marlin 5", ...CICLO_BOY, 100, 45_000, 2_150_000, "boyaca", BOY("2027-01-16"), "en_revision", 0, T("2026-12-01", "16:10")),
  r("RF-00172", "Lavadora Whirlpool 20 kg", "US-101377", "Hogar Bogotá S.A.S.", 100, 40_000, 2_399_000, "bogota", BOG("2027-01-14"), "en_revision", 0, T("2026-12-02", "08:00")),
  r("RF-00174", "Licuadora Oster Pro 1200", ...COCINA, 100, 12_000, 529_000, "boyaca", BOY("2027-01-09"), "en_revision", 0, T("2026-12-01", "19:30")),
  r("RF-00177", "Scooter eléctrico Segway Ninebot", "US-101210", "Movilidad Urbana S.A.S.", 100, 35_000, 1_899_000, "medellin", MED("2027-01-08"), "en_revision", 0, T("2026-12-04", "08:20")),
  r("RF-00171", "Gafas Meta Quest 3", "US-101211", "Juegos del Eje S.A.S.", 100, 25_000, 2_099_000, "manizales", MAN("2027-01-20"), "en_revision", 0, T("2026-12-03", "11:50")),
  r("RF-00301", "Barra de sonido Sony HT-S2000", "US-101216", "Música Medellín S.A.S.", 100, 15_000, 899_000, "medellin", MED("2027-01-22"), "en_revision", 0, T("2026-12-02", "15:20")),
  r("RF-00302", "Cámara instantánea Fujifilm Instax Mini 12", "US-101217", "Foto Centro Cali S.A.S.", 100, 8_000, 389_000, "manizales", MAN("2027-01-27"), "en_revision", 0, T("2026-12-03", "09:00")),
  r("RF-00303", "Aire acondicionado LG Dual Inverter 12.000 BTU", "US-101209", "Climas del Caribe S.A.S.", 100, 40_000, 2_249_000, "bogota", BOG("2027-01-28"), "en_revision", 0, T("2026-12-03", "11:10")),
  r("RF-00304", "Sierra circular Makita 7 1/4\"", ...TUNJA, 100, 18_000, 949_000, "boyaca", BOY("2027-01-30"), "en_revision", 0, T("2026-12-03", "13:50")),
  r("RF-00305", "Tablet Apple iPad Air 11\"", "US-101215", "Almacenes Tecnológicos del Eje S.A.S.", 100, 60_000, 3_299_000, "manizales", MAN("2027-02-03"), "en_revision", 0, T("2026-12-03", "20:00")),
  // Rifa de 100.000 boletos (tamaño «por validar»): punto de riesgo en el chequeo de A4.
  r("RF-00306", "Camioneta Toyota Corolla Cross Híbrida 2027", "US-101210", "Movilidad Urbana S.A.S.", 100_000, 4_000, 189_900_000, "medellin", MED("2027-02-26"), "en_revision", 0, T("2026-12-04", "07:30")),

  // A4 · pestaña «Devueltas».
  r("RF-00307", "Robot de cocina Thermomix TM6", ...ANDINOS, 100, 50_000, 2_390_000, "bogota", BOG("2027-02-11"), "devuelta", 0, T("2026-11-30", "10:00")),
  r("RF-00308", "Consola portátil Steam Deck OLED", "US-101211", "Juegos del Eje S.A.S.", 100, 30_000, 2_799_000, "medellin", MED("2027-02-05"), "devuelta", 0, T("2026-11-29", "12:00")),
  r("RF-00309", "Estufa de inducción Haceb 4 puestos", "US-101208", "Electro Medellín S.A.S.", 100, 25_000, 1_290_000, "medellin", MED("2027-02-12"), "devuelta", 0, T("2026-12-02", "11:00")),
  r("RF-00310", "Cámara de acción GoPro HERO13", "US-101204", "Ciclo Andes S.A.S.", 100, 30_000, 1_899_000, "boyaca", BOY("2027-02-06"), "devuelta", 0, T("2026-12-03", "08:00")),
  r("RF-00311", "Colchón doble Spring Air", "US-101213", "Distribuciones SP S.A.S.", 100, 20_000, 1_150_000, "bogota", BOG("2026-12-31"), "devuelta", 0, T("2026-12-02", "09:00")),
];

/** Resultado confirmado de la RF-00168 (A6 lo corrige con doble aprobación). */
const r168 = RIFAS_G1.find((x) => x.id === "RF-00168");
if (r168) {
  r168.resultado = {
    premioMayor: { numero: "4958", serie: "087" }, numero: "58", confirmado: T("2026-11-29", "09:10"), confirmadoPor: "agomez", ganadorId: "US-100631",
  };
}

/** Resultado confirmado de la RF-00314: ganó el 07, que no se vendió (sin `ganadorId`). */
const r314 = RIFAS_G1.find((x) => x.id === "RF-00314");
if (r314) {
  r314.resultado = { premioMayor: { numero: "6107", serie: "045" }, numero: "07", confirmado: T("2026-12-03", "09:40"), confirmadoPor: "dcardenas" };
}

const A = (quien: ClavePersona, cuando: FechaHora): Aprobacion => ({ quien, cuando });

/** Quién aprobó cada rifa en A4 (separación de funciones en A6). */
export const APROBACIONES_G1: [IdRifa, Aprobacion][] = [
  ["RF-00136", A("jtorres", T("2026-10-22", "10:00"))],
  ["RF-00138", A("vortiz", T("2026-10-23", "09:30"))],
  ["RF-00139", A("agomez", T("2026-10-28", "11:20"))],
  ["RF-00142", A("vortiz", T("2026-11-12", "10:30"))],
  ["RF-00151", A("jtorres", T("2026-10-15", "16:00"))],
  ["RF-00161", A("jtorres", T("2026-11-26", "09:40"))],
  ["RF-00162", A("agomez", T("2026-11-18", "10:00"))],
  ["RF-00163", A("jtorres", T("2026-10-21", "10:05"))],
  ["RF-00164", A("jtorres", T("2026-11-24", "09:00"))],
  ["RF-00165", A("agomez", T("2026-12-02", "10:15"))],
  ["RF-00166", A("jtorres", T("2026-12-03", "16:40"))],
  ["RF-00167", A("jtorres", T("2026-11-20", "15:02"))],
  ["RF-00168", A("dcardenas", T("2026-10-20", "15:30"))],
  ["RF-00176", A("agomez", T("2026-12-03", "11:25"))],
  ["RF-00312", A("vortiz", T("2026-11-25", "14:00"))],
  ["RF-00314", A("vortiz", T("2026-10-16", "11:00"))],
  ["RF-00313", A("agomez", T("2026-11-27", "17:00"))],
];
