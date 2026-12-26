/**
 * Semilla de la bitácora del grupo «dinero»: las filas de A10 y A12, los historiales
 * de cada detalle de A7, A8 y A9, y un relleno determinista (ingresos, cortes de la
 * pasarela, compras y reservas vencidas del 01/12/2026 al 04/12/2026) para que la
 * tabla de A10 tenga varias páginas creíbles.
 *
 * La bitácora común guarda actor, acción, detalle, rifa, usuario y pantalla; lo que
 * A10 muestra además (origen, área, motivo, antes y después…) va en `EXTRAS_SEMILLA`,
 * con la clave «cuando|acción|detalle».
 */
import type { Actor, ClavePersona, FechaHora, IdRifa, IdUsuario } from "../../tipos/comun";
import type { RegistroSemilla } from "../tipos";
import { boleto, pesos } from "../../../locales/formato";
import { claveSemilla, separarExtra, type ExtraBitacora, type ExtraPropio } from "./util";
import { USUARIOS_DINERO } from "./datos";

const SEMILLA: { r: RegistroSemilla; e: ExtraPropio }[] = [];

const P = (clave: ClavePersona): Actor => ({ tipo: "persona", clave });
const U = (id: IdUsuario): Actor => ({ tipo: "usuario", id });
const ASISTENTE: Actor = { tipo: "asistente" };
const SISTEMA: Actor = { tipo: "sistema" };
const h = (fecha: string, hora: string): FechaHora => `${fecha}T${hora.length === 5 ? hora + ":00" : hora}-05:00`;

interface Opciones extends ExtraBitacora {
  /** Id del diseño (BT-0048213); los demás los numera ejemplo/index.ts. */
  id?: string;
  detalle?: string;
  rifa?: IdRifa;
  usuario?: IdUsuario;
  pantalla?: string;
}

function s(cuando: FechaHora, actor: Actor, accion: string, o: Opciones = {}): void {
  const { id, detalle, rifa, usuario, pantalla, ...extra } = o;
  const partes = separarExtra(actor, extra);
  const r: RegistroSemilla = { cuando, actor: partes.actor, accion, ...partes.campos };
  if (id) r.id = id;
  if (detalle !== undefined) r.detalle = detalle;
  if (rifa) r.rifa = rifa;
  if (usuario) r.usuario = usuario;
  if (pantalla) r.pantalla = pantalla;
  SEMILLA.push({ r, e: partes.propio });
}

// ═════════════════════════════ Filas del diseño de A10 (y de la pestaña Bitácora de A12) ═════════════════════════════

s(h("2026-12-04", "10:38"), P("agomez"), "Cerró un caso", {
  rifa: "RF-00142", usuario: "US-105012", pantalla: "A9", tipo: "caso_alerta",
  detalle: "CS-0416 · Respuesta enviada al comprador", motivo: "Resuelto con información", objetos: ["CS-0416"],
  historial: { "*": "Cerró el caso" }, objeto: "CS-0416 · ¿Puedo comprar un boleto para otra persona?",
  antes: "Estado: Abierto", despues: "Estado: Cerrado",
});
s(h("2026-12-04", "10:12"), SISTEMA, "Abrió una alerta de fraude", {
  rifa: "RF-00142", usuario: "US-104871", pantalla: "A9", origen: "regla", area: "Compras", tipo: "caso_alerta",
  detalle: "CS-0425 · compras.ya compró 40 boletos en 9 minutos", objetos: ["CS-0425"], historial: { "*": "Abrió la alerta" },
});
s(h("2026-12-04", "09:15:22"), P("dcardenas"), "Aprobó un desembolso (1 de 2)", {
  id: "BT-0048213", rifa: "RF-00144", pantalla: "A7", tipo: "desembolso",
  detalle: `MV-004812 · ${pesos(22_275_000)}`, motivo: "Entrega cerrada y conciliación sin diferencias",
  objeto: "MV-004812 · Desembolso a Electro Antioquia S.A.S.", antes: "Estado: Por aprobar · 0 de 2", despues: "Estado: Aprobación 1 de 2",
  sesion: "Ingreso con segundo paso el 04/12/2026 08:51", ip: "190.0.0.0",
  objetos: ["MV-004812"], historial: { "*": "Aprobó (1 de 2)" },
});
s(h("2026-12-04", "07:58"), ASISTENTE, "Sugirió una alerta de fraude", {
  usuario: "US-100877", pantalla: "A9", area: "Fraude", tipo: "caso_alerta",
  detalle: "CS-0423 · karen.h y k.hoyos22 con el mismo documento · Confianza 94 %", objetos: ["CS-0423"],
  historial: { "*": "Sugirió la alerta" },
});
s(h("2026-12-04", "06:00"), SISTEMA, "Cargó el corte de la pasarela", {
  pantalla: "A7", area: "Pasarela", tipo: "compra", detalle: "3 partidas abiertas en RF-00142 y RF-00151", objetos: ["corte"],
});
s(h("2026-12-03", "18:22"), U("US-101201"), "Subió el acta de entrega", {
  rifa: "RF-00143", pantalla: "A8", tipo: "entrega", detalle: "Acta de entrega · PDF · 2 páginas", objetos: ["entrega:RF-00143"],
});
s(h("2026-12-03", "16:45"), P("crios"), "Propuso un cambio de configuración (1 de 2)", {
  pantalla: "A11", tipo: "configuracion", detalle: "Costo de la pasarela: de 2,9 % a 3,1 % desde 01/01/2027",
  motivo: "Cambio de tarifa del proveedor", objeto: "CF-0007 · Costo de la pasarela", antes: "2,9 %", despues: "3,1 % desde 01/01/2027 · Aprobación 1 de 2",
  objetos: ["CF-0007"], historial: { "*": "Propuso el cambio (1 de 2)" },
});
s(h("2026-12-03", "10:05"), P("vortiz"), "Aprobó una devolución (1 de 2)", {
  rifa: "RF-00148", pantalla: "A7", tipo: "devolucion", detalle: `MV-004820 · ${pesos(1_110_000)} a 37 compradores`,
  motivo: "Rifa suspendida", objeto: "MV-004820 · Devolución a 37 compradores", antes: "Estado: Por aprobar · 0 de 2", despues: "Estado: Aprobación 1 de 2",
  objetos: ["MV-004820"], historial: { "*": "Aprobó (1 de 2)" },
});

// ═════════════════════════════ A7 · historiales ═════════════════════════════

// Desembolso MV-004812 (RF-00144)
s(h("2026-12-02", "17:05"), P("jtorres"), "Pidió un desembolso", {
  rifa: "RF-00144", pantalla: "A7", tipo: "desembolso", detalle: `MV-004812 · ${pesos(22_275_000)}`,
  objetos: ["MV-004812", "desembolso:RF-00144"], historial: { "*": "Pidió el desembolso" },
});
s(h("2026-12-02", "16:58"), P("agomez"), "Cerró una entrega", {
  rifa: "RF-00144", pantalla: "A8", tipo: "entrega", detalle: "Televisor LG OLED 65\" · boleto N.º 0381",
  objetos: ["entrega:RF-00144"], historial: { "*": "Cerró la entrega" },
});
s(h("2026-11-28", "09:30"), P("jtorres"), "Confirmó el resultado del sorteo", {
  rifa: "RF-00144", pantalla: "A6", tipo: "sorteo", detalle: "Lotería de Medellín 27/11/2026 · premio mayor 5381 · boleto N.º 0381",
  objetos: ["sorteo:RF-00144"],
});
// Desembolso MV-004797 (RF-00145): lo pidió Camila Ríos
s(h("2026-12-01", "11:30"), P("crios"), "Pidió un desembolso", {
  rifa: "RF-00145", pantalla: "A7", tipo: "desembolso", detalle: `MV-004797 · ${pesos(7_698_240)}`,
  objetos: ["MV-004797", "desembolso:RF-00145"], historial: { "*": "Pidió el desembolso" },
});
s(h("2026-11-30", "16:20"), P("agomez"), "Cerró una entrega", {
  rifa: "RF-00145", pantalla: "A8", tipo: "entrega", detalle: "Portátil Lenovo Yoga 7 · boleto N.º 0017",
  objetos: ["entrega:RF-00145"], historial: { "*": "Cerró la entrega" },
});
s(h("2026-11-26", "09:20"), P("jtorres"), "Confirmó el resultado del sorteo", {
  rifa: "RF-00145", pantalla: "A6", tipo: "sorteo", detalle: "Lotería de Manizales 25/11/2026 · premio mayor 3617 · boleto N.º 0017",
  objetos: ["sorteo:RF-00145"],
});
// Desembolso MV-004809 (RF-00147)
s(h("2026-12-03", "11:05"), P("agomez"), "Pidió un desembolso", {
  rifa: "RF-00147", pantalla: "A7", tipo: "desembolso", detalle: `MV-004809 · ${pesos(4_455_000)}`,
  objetos: ["MV-004809", "desembolso:RF-00147"], historial: { "*": "Pidió el desembolso" },
});
s(h("2026-12-03", "09:10"), P("agomez"), "Cerró una entrega", {
  rifa: "RF-00147", pantalla: "A8", tipo: "entrega", detalle: "PlayStation 5 Pro · boleto N.º 0024",
  objetos: ["entrega:RF-00147"], historial: { "*": "Cerró la entrega" },
});
s(h("2026-11-27", "09:25"), P("agomez"), "Confirmó el resultado del sorteo", {
  rifa: "RF-00147", pantalla: "A6", tipo: "sorteo", detalle: "Lotería de Bogotá 26/11/2026 · premio mayor 9024 · boleto N.º 0024",
  objetos: ["sorteo:RF-00147"],
});
// Desembolso MV-004815 (RF-00152)
s(h("2026-12-03", "14:30"), P("jtorres"), "Pidió un desembolso", {
  rifa: "RF-00152", pantalla: "A7", tipo: "desembolso", detalle: `MV-004815 · ${pesos(3_118_500)}`,
  objetos: ["MV-004815", "desembolso:RF-00152"], historial: { "*": "Pidió el desembolso" },
});
s(h("2026-12-02", "11:40"), P("agomez"), "Cerró una entrega", {
  rifa: "RF-00152", pantalla: "A8", tipo: "entrega", detalle: "Tablet Samsung Galaxy Tab S10 · boleto N.º 0063",
  objetos: ["entrega:RF-00152"], historial: { "*": "Cerró la entrega" },
});
s(h("2026-11-22", "09:35"), P("jtorres"), "Confirmó el resultado del sorteo", {
  rifa: "RF-00152", pantalla: "A6", tipo: "sorteo", detalle: "Lotería de Boyacá 21/11/2026 · premio mayor 1163 · boleto N.º 0063",
  objetos: ["sorteo:RF-00152"],
});

// Conciliación RF-00151 y RF-00142 (corte del 04/12/2026 06:00)
s(h("2026-12-04", "06:00"), SISTEMA, "Abrió una partida de conciliación", {
  rifa: "RF-00151", usuario: "US-100552", pantalla: "A7", area: "Pasarela", tipo: "compra",
  detalle: `MV-004801 · + ${pesos(150_000)} · juanca88`,
  objetos: ["conciliacion:RF-00151", "CS-0418", "MV-004801"],
  historial: { "*": "Abrió la partida de + $ 150.000 de juanca88", "CS-0418": "Abrió la partida de conciliación de + $ 150.000" },
});
s(h("2026-12-04", "06:00"), SISTEMA, "Abrió una partida de conciliación", {
  rifa: "RF-00151", usuario: "US-100745", pantalla: "A7", area: "Pasarela", tipo: "compra",
  detalle: `MV-004803 · − ${pesos(150_000)} · andres.m`,
  objetos: ["conciliacion:RF-00151", "MV-004803"], historial: { "*": "Abrió la partida de − $ 150.000 de andres.m" },
});
s(h("2026-12-04", "06:00"), SISTEMA, "Abrió una partida de conciliación", {
  rifa: "RF-00142", usuario: "US-100318", pantalla: "A7", area: "Pasarela", tipo: "compra",
  detalle: `MV-004804 · + ${pesos(80_000)} · pao.v`,
  objetos: ["conciliacion:RF-00142", "CS-0417", "MV-004804"],
  historial: { "*": "Abrió la partida de + $ 80.000 de pao.v", "CS-0417": "Abrió la partida de conciliación de + $ 80.000" },
});
s(h("2026-12-03", "08:40"), P("crios"), "Marcó como explicada una partida", {
  rifa: "RF-00151", usuario: "US-100631", pantalla: "A7", tipo: "compra",
  detalle: "MV-004795 y MV-004796 · diana.s · Devolución MV-004819 en trámite", motivo: "Devolución en trámite",
  objetos: ["conciliacion:RF-00151", "MV-004795"], historial: { "*": "Marcó como explicada la partida de diana.s" },
});

// Contracargos de RF-00142 (los cinco en 48 horas)
const CONTRACARGOS: [string, string, IdUsuario, string, number][] = [
  ["MV-004611", "2026-12-02T09:12:00-05:00", "US-100877", "karen.h", 815],
  ["MV-004612", "2026-12-02T09:13:00-05:00", "US-100877", "karen.h", 816],
  ["MV-004613", "2026-12-02T09:15:00-05:00", "US-100877", "karen.h", 817],
  ["MV-004630", "2026-12-03T08:40:00-05:00", "US-104512", "k.hoyos22", 818],
  ["MV-004631", "2026-12-03T08:41:00-05:00", "US-104512", "k.hoyos22", 819],
];
for (const [mv, cuando, usuario, alias, n] of CONTRACARGOS) {
  s(cuando, SISTEMA, "Registró un contracargo", {
    rifa: "RF-00142", usuario, pantalla: "A7", area: "Pasarela", tipo: "compra",
    detalle: `${mv} · ${alias} · N.º ${boleto(n, 1000)} · ${pesos(80_000)} · El titular no reconoce la compra`,
    objetos: [mv, "conciliacion:RF-00142"], historial: { "*": `Registró el contracargo de ${alias}` },
  });
}
s(h("2026-12-03", "09:31"), SISTEMA, "Abrió una alerta de fraude", {
  rifa: "RF-00142", usuario: "US-100877", pantalla: "A9", origen: "regla", area: "Contracargos", tipo: "caso_alerta",
  detalle: "CS-0424 · 5 contracargos en 48 horas sobre RF-00142 · karen.h y k.hoyos22", objetos: ["CS-0424"],
  historial: { "*": "Abrió la alerta" },
});

// Devolución MV-004820 (RF-00148 suspendida)
s(h("2026-12-01", "15:30"), P("vortiz"), "Suspendió una rifa", {
  rifa: "RF-00148", usuario: "US-101206", pantalla: "A4", tipo: "bloqueo_sancion",
  detalle: "Kit de herramientas DeWalt · 37 boletos vendidos", motivo: "La factura del premio no está a nombre del rifador",
  antes: "Estado: En venta", despues: "Estado: Suspendida", objetos: ["MV-004820"], historial: { "*": "Suspendió la rifa" },
});
s(h("2026-12-01", "15:31"), SISTEMA, "Creó una devolución", {
  rifa: "RF-00148", pantalla: "A7", area: "Finanzas", tipo: "devolucion", detalle: `MV-004820 · ${pesos(1_110_000)} a 37 compradores`,
  motivo: "Rifa suspendida", objetos: ["MV-004820"], historial: { "*": "Creó la devolución por la suspensión" },
});
// Devolución MV-004819 (CS-0415, cobro duplicado de diana.s)
s(h("2026-12-02", "19:20"), U("US-100631"), "Abrió un caso", {
  rifa: "RF-00151", usuario: "US-100631", pantalla: "A9", tipo: "caso_alerta", detalle: "CS-0415 · Me cobraron dos veces el boleto",
  objetos: ["CS-0415"], historial: { "*": "Abrió el caso" },
});
s(h("2026-12-03", "08:31"), P("agomez"), "Pidió una devolución", {
  rifa: "RF-00151", usuario: "US-100631", pantalla: "A9", tipo: "devolucion", detalle: `MV-004819 · ${pesos(150_000)} · diana.s`,
  motivo: "Cobro duplicado", objetos: ["MV-004819", "CS-0415"],
  historial: { "*": "Pidió la devolución", "CS-0415": "Escaló a Finanzas con la devolución MV-004819" },
});
// Devoluciones ya pagadas
const DEVUELTAS: [string, IdRifa, IdUsuario, string, number, ClavePersona, string, string, string, string, string][] = [
  ["MV-004788", "RF-00147", "US-100552", "juanca88", 50_000, "agomez", "2026-11-24T10:10", "2026-11-25T09:00", "2026-11-25T11:20", "2026-11-28T10:00", "Cobro duplicado"],
  ["MV-004761", "RF-00150", "US-100745", "andres.m", 55_000, "jtorres", "2026-11-18T15:40", "2026-11-19T09:10", "2026-11-19T10:05", "2026-11-22T10:00", "Pago sin boleto emitido"],
  ["MV-004740", "RF-00145", "US-100318", "pao.v", 90_000, "agomez", "2026-11-17T16:00", "2026-11-18T08:45", "2026-11-18T09:30", "2026-11-20T10:00", "Cobro duplicado"],
];
for (const [mv, rifa, usuario, alias, valor, pidio, pedida, a1, a2, pagada, motivo] of DEVUELTAS) {
  const det = `${mv} · ${pesos(valor)} · ${alias}`;
  s(`${pedida}:00-05:00`, P(pidio), "Pidió una devolución", { rifa, usuario, pantalla: "A9", tipo: "devolucion", detalle: det, motivo, objetos: [mv], historial: { "*": "Pidió la devolución" } });
  s(`${a1}:00-05:00`, P("crios"), "Aprobó una devolución (1 de 2)", { rifa, usuario, pantalla: "A7", tipo: "devolucion", detalle: det, motivo, objetos: [mv], historial: { "*": "Aprobó (1 de 2)" } });
  s(`${a2}:00-05:00`, P("dcardenas"), "Aprobó una devolución (2 de 2)", { rifa, usuario, pantalla: "A7", tipo: "devolucion", detalle: det, motivo, objetos: [mv], historial: { "*": "Aprobó (2 de 2)" } });
  s(`${pagada}:00-05:00`, SISTEMA, "Pagó una devolución", { rifa, usuario, pantalla: "A7", area: "Pasarela", tipo: "devolucion", detalle: det, objetos: [mv], historial: { "*": "Pagó la devolución" } });
}

// Derechos recibidos (pestaña «Derechos»)
const DERECHOS: [string, IdRifa, IdUsuario, string, number, string][] = [
  ["MV-004806", "RF-00158", "US-101201", "2026-12-02T19:30", 300_000, "Consignó $ 300.000 de $ 350.000"],
  ["MV-004807", "RF-00157", "US-101217", "2026-12-03T09:48", 560_000, "Pagó los derechos completos"],
  ["MV-004808", "RF-00156", "US-100142", "2026-12-03T15:12", 4_200_000, "Pagó los derechos completos"],
  ["MV-004821", "RF-00159", "US-101216", "2026-12-04T08:10", 280_000, "Pagó los derechos completos"],
];
for (const [mv, rifa, rifador, cuando, valor, texto] of DERECHOS) {
  s(`${cuando}:00-05:00`, U(rifador), "Pagó derechos de explotación", {
    rifa, usuario: rifador, pantalla: "A7", tipo: "compra", detalle: `${mv} · ${pesos(valor)} · ${texto}`,
    objetos: [`derechos:${rifa}`], historial: { "*": `Pagó ${pesos(valor)}` },
  });
}

// ═════════════════════════════ A8 · historiales de entregas ═════════════════════════════

s(h("2026-12-03", "18:24"), U("US-101201"), "Subió la declaración juramentada", {
  rifa: "RF-00143", pantalla: "A8", tipo: "entrega", detalle: "Declaración juramentada del ganador · PDF · 1 página", objetos: ["entrega:RF-00143"],
});
s(h("2026-12-01", "15:10"), U("US-101201"), "Agendó la entrega", {
  rifa: "RF-00143", pantalla: "A8", tipo: "entrega", detalle: "Para el 03/12/2026 16:00 en Tunja, Boyacá", objetos: ["entrega:RF-00143"],
});
s(h("2026-11-29", "11:02"), P("jtorres"), "Verificó al ganador", {
  rifa: "RF-00143", usuario: "US-100318", pantalla: "A8", tipo: "entrega", detalle: "pao.v · boleto N.º 0085 · documento coincide",
  objetos: ["entrega:RF-00143"], historial: { "*": "Verificó a la ganadora" },
});
s(h("2026-11-29", "09:40"), P("agomez"), "Confirmó el resultado del sorteo", {
  rifa: "RF-00143", pantalla: "A6", tipo: "sorteo", detalle: "Lotería de Boyacá 28/11/2026 · premio mayor 4985 · boleto N.º 0085",
  objetos: ["sorteo:RF-00143"],
});
// RF-00146 (vencida)
s(h("2026-12-03", "08:12"), U("US-100745"), "Abrió un caso", {
  rifa: "RF-00146", usuario: "US-100745", pantalla: "A9", tipo: "caso_alerta", detalle: "CS-0421 · Gané la freidora y no me la han entregado",
  objetos: ["entrega:RF-00146", "CS-0421"], historial: { "*": "Abrió el caso", "entrega:RF-00146": "Abrió el caso CS-0421" },
});
s(h("2026-11-30", "00:00"), SISTEMA, "Marcó la entrega como vencida", {
  rifa: "RF-00146", pantalla: "A8", area: "Entregas", tipo: "entrega", detalle: "Plazo de 30 días vencido el 29/11/2026", objetos: ["entrega:RF-00146"],
});
s(h("2026-10-30", "14:05"), P("jtorres"), "Verificó al ganador", {
  rifa: "RF-00146", usuario: "US-100745", pantalla: "A8", tipo: "entrega", detalle: "andres.m · boleto N.º 0030 · documento coincide", objetos: ["entrega:RF-00146"],
});
s(h("2026-10-30", "09:20"), P("agomez"), "Confirmó el resultado del sorteo", {
  rifa: "RF-00146", pantalla: "A6", tipo: "sorteo", detalle: "Lotería de Bogotá 29/10/2026 · premio mayor 6630 · boleto N.º 0030", objetos: ["sorteo:RF-00146"],
});
s(h("2026-12-03", "22:30"), ASISTENTE, "Sugirió una alerta de fraude", {
  rifa: "RF-00146", usuario: "US-101377", pantalla: "A9", area: "Fraude", tipo: "caso_alerta",
  detalle: "CS-0426 · Hogar Bogotá S.A.S. con entrega vencida y otra rifa por sortear · Confianza 71 %", objetos: ["CS-0426"],
  historial: { "*": "Sugirió la alerta" },
});
// RF-00149, RF-00150, RF-00153
s(h("2026-12-02", "10:17"), U("US-101202"), "Subió el acta de entrega", {
  rifa: "RF-00149", pantalla: "A8", tipo: "entrega", detalle: "Acta de entrega · PDF · 2 páginas y foto de la entrega", objetos: ["entrega:RF-00149"],
});
s(h("2026-11-25", "11:00"), U("US-101202"), "Agendó la entrega", {
  rifa: "RF-00149", pantalla: "A8", tipo: "entrega", detalle: "Para el 01/12/2026 15:00 en Bogotá", objetos: ["entrega:RF-00149"],
});
s(h("2026-11-19", "14:20"), P("agomez"), "Verificó al ganador", {
  rifa: "RF-00149", usuario: "US-100631", pantalla: "A8", tipo: "entrega", detalle: "diana.s · boleto N.º 0046 · documento coincide",
  objetos: ["entrega:RF-00149"], historial: { "*": "Verificó a la ganadora" },
});
s(h("2026-12-03", "19:30"), U("US-101203"), "Agendó la entrega", {
  rifa: "RF-00150", pantalla: "A8", tipo: "entrega", detalle: "Para el 05/12/2026 10:00 en Medellín", objetos: ["entrega:RF-00150"],
});
s(h("2026-11-21", "15:30"), P("jtorres"), "Verificó al ganador", {
  rifa: "RF-00150", usuario: "US-100552", pantalla: "A8", tipo: "entrega", detalle: "juanca88 · boleto N.º 0009 · documento coincide", objetos: ["entrega:RF-00150"],
});
s(h("2026-11-28", "16:05"), P("agomez"), "Verificó al ganador", {
  rifa: "RF-00153", usuario: "US-100877", pantalla: "A8", tipo: "entrega", detalle: "karen.h · boleto N.º 0081 · documento coincide",
  objetos: ["entrega:RF-00153"], historial: { "*": "Verificó a la ganadora" },
});

// ═════════════════════════════ A9 · historiales de casos ═════════════════════════════

s(h("2026-12-03", "21:30"), U("US-100552"), "Abrió un caso", {
  rifa: "RF-00151", usuario: "US-100552", pantalla: "A9", tipo: "caso_alerta", detalle: "CS-0418 · Pagué y no me llegó el boleto",
  objetos: ["CS-0418"], historial: { "*": "Abrió el caso" },
});
s(h("2026-12-03", "21:41"), P("agomez"), "Tomó un caso", {
  rifa: "RF-00151", usuario: "US-100552", pantalla: "A9", tipo: "caso_alerta", detalle: "CS-0418", objetos: ["CS-0418"], historial: { "*": "Tomó el caso" },
});
s(h("2026-12-03", "22:55"), U("US-100318"), "Abrió un caso", {
  rifa: "RF-00142", usuario: "US-100318", pantalla: "A9", tipo: "caso_alerta", detalle: "CS-0417 · Pagué y la reserva se venció",
  objetos: ["CS-0417"], historial: { "*": "Abrió el caso" },
});
s(h("2026-12-04", "08:35"), P("jtorres"), "Tomó un caso", {
  rifa: "RF-00142", usuario: "US-100318", pantalla: "A9", tipo: "caso_alerta", detalle: "CS-0417", objetos: ["CS-0417"], historial: { "*": "Tomó el caso" },
});
s(h("2026-12-04", "09:05"), U("US-100214"), "Abrió un caso", {
  rifa: "RF-00142", usuario: "US-100214", pantalla: "A9", tipo: "caso_alerta", detalle: "CS-0419 · ¿Cómo sé que el sorteo es real?",
  objetos: ["CS-0419"], historial: { "*": "Abrió el caso" },
});
s(h("2026-12-03", "08:30"), P("agomez"), "Tomó un caso", {
  rifa: "RF-00146", usuario: "US-100745", pantalla: "A9", tipo: "caso_alerta", detalle: "CS-0421", objetos: ["CS-0421"], historial: { "*": "Tomó el caso" },
});
s(h("2026-12-04", "08:20"), P("agomez"), "Tomó una alerta", {
  usuario: "US-100877", pantalla: "A9", tipo: "caso_alerta", detalle: "CS-0423", objetos: ["CS-0423"], historial: { "*": "Tomó la alerta" },
});
s(h("2026-12-03", "10:02"), P("vortiz"), "Tomó una alerta", {
  rifa: "RF-00142", usuario: "US-100877", pantalla: "A9", tipo: "caso_alerta", detalle: "CS-0424", objetos: ["CS-0424"], historial: { "*": "Tomó la alerta" },
});
s(h("2026-12-03", "19:52"), SISTEMA, "Bloqueó un enlace de pago", {
  rifa: "RF-00150", usuario: "US-101203", pantalla: "A9", origen: "regla", area: "Chat", tipo: "bloqueo_sancion",
  detalle: "Chat de RF-00150 · Electro Antioquia S.A.S. → juanca88", objetos: ["CS-0428"],
});
s(h("2026-12-03", "19:52:30"), SISTEMA, "Abrió un caso", {
  rifa: "RF-00150", usuario: "US-101203", pantalla: "A9", area: "Chat", tipo: "caso_alerta", detalle: "CS-0428 · Enlace de pago bloqueado",
  objetos: ["CS-0428"], historial: { "*": "Abrió el caso CS-0428" },
});
s(h("2026-12-04", "08:40"), SISTEMA, "Bloqueó un teléfono", {
  rifa: "RF-00151", usuario: "US-102118", pantalla: "A9", origen: "regla", area: "Chat", tipo: "bloqueo_sancion",
  detalle: "Chat de RF-00151 · Tecno Pereira S.A.S. → diana.s", objetos: ["CS-0427"],
});
s(h("2026-12-04", "08:40:30"), SISTEMA, "Abrió un caso", {
  rifa: "RF-00151", usuario: "US-102118", pantalla: "A9", area: "Chat", tipo: "caso_alerta", detalle: "CS-0427 · Teléfono bloqueado",
  objetos: ["CS-0427"], historial: { "*": "Abrió el caso CS-0427" },
});
s(h("2026-12-03", "17:40"), U("US-105012"), "Abrió un caso", {
  rifa: "RF-00142", usuario: "US-105012", pantalla: "A9", tipo: "caso_alerta", detalle: "CS-0416 · ¿Puedo comprar un boleto para otra persona?",
  objetos: ["CS-0416"], historial: { "*": "Abrió el caso" },
});

// ═════════════════════════════ A12 · la autoridad consultó ═════════════════════════════

s(h("2026-12-02", "15:24"), P("fiscal.01"), "Consultó la ficha de una rifa", {
  rifa: "RF-00144", pantalla: "A12", tipo: "consulta", detalle: "Ficha de RF-00144", objetos: ["fiscal"],
});
s(h("2026-12-02", "15:31"), P("fiscal.01"), "Exportó un reporte", {
  pantalla: "A12", tipo: "exportacion", detalle: "fiscalizacion_rifas_2026-10-01_a_2026-12-02.pdf · 13 registros", objetos: ["fiscal"],
});

// ═════════════════════════════ Relleno determinista ═════════════════════════════

let semillaAzar = 20261204;
function azar(): number {
  semillaAzar = (Math.imul(semillaAzar, 1103515245) + 12345) >>> 0;
  return (semillaAzar >>> 8) / 0x1000000;
}
const entre = (a: number, b: number) => a + Math.floor(azar() * (b - a + 1));
const dos = (n: number) => String(n).padStart(2, "0");

// Ingresos al panel (A11 muestra el último de cada persona).
const ULTIMO: [ClavePersona, string[]][] = [
  ["agomez", ["2026-12-01T07:08", "2026-12-02T07:04", "2026-12-03T07:01", "2026-12-04T07:02"]],
  ["jtorres", ["2026-12-01T07:46", "2026-12-02T07:52", "2026-12-03T07:49", "2026-12-03T18:10"]],
  ["crios", ["2026-12-01T07:41", "2026-12-02T07:38", "2026-12-03T07:44", "2026-12-04T07:45"]],
  ["smejia", ["2026-12-01T08:22", "2026-12-02T08:27", "2026-12-03T08:31", "2026-12-04T08:30"]],
  ["vortiz", ["2026-12-01T08:03", "2026-12-02T08:09", "2026-12-03T08:02", "2026-12-04T08:05"]],
  ["dcardenas", ["2026-12-01T08:47", "2026-12-02T08:55", "2026-12-03T08:49", "2026-12-04T08:51"]],
  ["fiscal.01", ["2026-12-02T15:20"]],
];
for (const [clave, veces] of ULTIMO) {
  for (const v of veces) {
    s(`${v}:00-05:00`, P(clave), "Ingresó al panel", { pantalla: "A1", tipo: "ingreso", detalle: "Ingreso con segundo paso", ip: "190.0.0.0" });
  }
}

// Cortes de la pasarela de los días anteriores.
for (const [dia, texto] of [["2026-12-01", "Sin partidas abiertas"], ["2026-12-02", "Sin partidas abiertas"], ["2026-12-03", "1 partida abierta en RF-00151"]] as const) {
  s(`${dia}T06:00:00-05:00`, SISTEMA, "Cargó el corte de la pasarela", { pantalla: "A7", area: "Pasarela", tipo: "compra", detalle: texto, objetos: ["corte"] });
}

// Compras: los boletos que ya tienen dueño en la historia no se repiten.
const OCUPADOS_142 = new Set([427, 512, 815, 816, 817, 818, 819]);
const OCUPADOS_151 = new Set([71, 92, 93, 95]);
const COMPRADORES: IdUsuario[] = [
  "US-100214", "US-100318", "US-100552", "US-100631", "US-100745", ...USUARIOS_DINERO.slice(0, 36).map((u) => u.id),
];
const usados142 = new Set<number>();
function boletoLibre(ocupados: Set<number>, usados: Set<number>, total: number): number {
  for (;;) {
    const n = entre(0, total - 1);
    if (!ocupados.has(n) && !usados.has(n)) {
      usados.add(n);
      return n;
    }
  }
}
const DIAS = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];
for (const dia of DIAS) {
  const compras = dia === "2026-12-04" ? 14 : 44;
  for (let i = 0; i < compras; i++) {
    const hora = dia === "2026-12-04" ? entre(6, 9) : entre(7, 22);
    const comprador = COMPRADORES[entre(0, COMPRADORES.length - 1)] ?? "US-100214";
    const n = boletoLibre(OCUPADOS_142, usados142, 1000);
    s(`${dia}T${dos(hora)}:${dos(entre(0, 59))}:${dos(entre(0, 59))}-05:00`, U(comprador), "Compró un boleto", {
      rifa: "RF-00142", usuario: comprador, pantalla: "App", tipo: "compra", detalle: `N.º ${boleto(n, 1000)} · ${pesos(80_000)}`,
    });
  }
}
// compras.ya: 40 boletos en 9 minutos (origen de la alerta CS-0425).
for (let i = 0; i < 40; i++) {
  const n = boletoLibre(OCUPADOS_142, usados142, 1000);
  const seg = 3 * 60 + Math.floor((i * 9 * 60) / 40);
  s(`2026-12-04T10:${dos(Math.floor(seg / 60))}:${dos(seg % 60)}-05:00`, U("US-104871"), "Compró un boleto", {
    rifa: "RF-00142", usuario: "US-104871", pantalla: "App", tipo: "compra", detalle: `N.º ${boleto(n, 1000)} · ${pesos(80_000)}`,
  });
}
// RF-00151: las compras de diana.s y andres.m del diseño y algunas más.
s(h("2026-12-02", "19:02"), U("US-100631"), "Compró un boleto", { rifa: "RF-00151", usuario: "US-100631", pantalla: "App", tipo: "compra", detalle: `N.º 0071 · ${pesos(150_000)} · MV-004795` });
s(h("2026-12-02", "19:03"), U("US-100631"), "Pagó dos veces el mismo boleto", { rifa: "RF-00151", usuario: "US-100631", pantalla: "App", tipo: "compra", detalle: `N.º 0071 · ${pesos(150_000)} · MV-004796` });
s(h("2026-12-03", "20:29"), U("US-100745"), "Compró un boleto", { rifa: "RF-00151", usuario: "US-100745", pantalla: "App", tipo: "compra", detalle: `N.º 0092 · ${pesos(150_000)} · MV-004803` });
s(h("2026-12-03", "20:31"), SISTEMA, "Recibió un pago rechazado", { rifa: "RF-00151", usuario: "US-100745", pantalla: "App", area: "Pasarela", tipo: "compra", detalle: "MV-004803 · la pasarela rechazó el pago del N.º 0092" });
s(h("2026-12-03", "21:03"), U("US-100552"), "Reservó un boleto", { rifa: "RF-00151", usuario: "US-100552", pantalla: "App", tipo: "compra", detalle: "N.º 0093 · reserva de 10 minutos" });
s(h("2026-12-03", "21:13"), SISTEMA, "Venció una reserva", { rifa: "RF-00151", usuario: "US-100552", pantalla: "App", area: "Compras", tipo: "compra", detalle: "N.º 0093 · juanca88" });
s(h("2026-12-03", "21:14"), SISTEMA, "Recibió un pago sin boleto", { rifa: "RF-00151", usuario: "US-100552", pantalla: "App", area: "Pasarela", tipo: "compra", detalle: `MV-004801 · ${pesos(150_000)} · juanca88` });
s(h("2026-12-03", "22:30"), U("US-100318"), "Reservó un boleto", { rifa: "RF-00142", usuario: "US-100318", pantalla: "App", tipo: "compra", detalle: "N.º 0512 · reserva de 10 minutos" });
s(h("2026-12-03", "22:40"), SISTEMA, "Venció una reserva", { rifa: "RF-00142", usuario: "US-100318", pantalla: "App", area: "Compras", tipo: "compra", detalle: "N.º 0512 · pao.v" });
s(h("2026-12-03", "22:41"), SISTEMA, "Recibió un pago sin boleto", { rifa: "RF-00142", usuario: "US-100318", pantalla: "App", area: "Pasarela", tipo: "compra", detalle: `MV-004804 · ${pesos(80_000)} · pao.v` });
const usados151 = new Set<number>();
for (const dia of DIAS.slice(0, 3)) {
  for (let i = 0; i < 3; i++) {
    const comprador = COMPRADORES[entre(0, COMPRADORES.length - 1)] ?? "US-100214";
    const n = boletoLibre(OCUPADOS_151, usados151, 100);
    s(`${dia}T${dos(entre(8, 21))}:${dos(entre(0, 59))}:${dos(entre(0, 59))}-05:00`, U(comprador), "Compró un boleto", {
      rifa: "RF-00151", usuario: comprador, pantalla: "App", tipo: "compra", detalle: `N.º ${boleto(n, 100)} · ${pesos(150_000)}`,
    });
  }
}
// Reservas que vencieron sin pago.
for (let i = 0; i < 28; i++) {
  const dia = DIAS[entre(0, 3)] ?? "2026-12-01";
  const rifa: IdRifa = azar() < 0.8 ? "RF-00142" : "RF-00151";
  const comprador = COMPRADORES[entre(0, COMPRADORES.length - 1)] ?? "US-100214";
  const alias = USUARIOS_DINERO.find((u) => u.id === comprador)?.alias ?? "comprador";
  const total = rifa === "RF-00142" ? 1000 : 100;
  const horaMax = dia === "2026-12-04" ? 9 : 22;
  s(`${dia}T${dos(entre(7, horaMax))}:${dos(entre(0, 59))}:${dos(entre(0, 59))}-05:00`, SISTEMA, "Venció una reserva", {
    rifa, usuario: comprador, pantalla: "App", area: "Compras", tipo: "compra", detalle: `N.º ${boleto(entre(0, total - 1), total)} · ${alias}`,
  });
}

/** La semilla que se mezcla en la bitácora común (ejemplo/index.ts la ordena y le pone id y huella). */
export const BITACORA_DINERO: RegistroSemilla[] = SEMILLA.map((x) => x.r);

/** Datos extra de cada registro sembrado, con la clave «cuando|acción|detalle». */
export const EXTRAS_SEMILLA: ReadonlyMap<string, ExtraPropio> = new Map(
  SEMILLA.map((x) => [claveSemilla(x.r.cuando, x.r.accion, x.r.detalle), x.e] as const),
);
