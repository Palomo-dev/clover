"use server";
/**
 * Acciones de lo que solo tiene el servidor: revisión automática, respaldo de Clover, regalos, pagos que
 * salen solos, videollamadas, entregas por premio, reprogramación y pedidos de dos personas.
 * Cada una llama al repositorio con la sesión y, si sale bien, deja el aviso, revalida y vuelve a `volver`.
 * Las reglas (permiso, motivo, segunda persona) las valida el servidor.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerRepositorio, type Repositorio } from "@/datos";
import { AREAS_REVISION, type AreaRevision } from "@/datos/tipos/automatica";
import type { Fecha, IdCaso, IdMovimiento, IdRifa, IdUsuario, IdVideo, Motivo, Resultado } from "@/datos/tipos/comun";
import type { DiaSemana } from "@/datos/tipos/dinero";
import { CLAVES_PESO, type AlcanceTerritorio, type ArchivoSubido, type CambioLoteria, type ClavePeso, type CorreccionPremioVideo, type LlamadaRespaldo } from "@/datos/tipos/servidor";
import { cambioDe } from "@/locales/servidor/contenido-video";
import { COMO_ESCRIBIRLOS, puntosEscritos } from "@/locales/servidor/puntos";
import { leerToken } from "@/locales/sesion";
import { aEstado, avisar, leerMotivo, type EstadoAccion } from "./comun";
import type { EstadoClaves } from "./estado";

const texto = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const marcado = (fd: FormData, k: string) => ["on", "si", "true"].includes(String(fd.get(k) ?? ""));
const motivo = (fd: FormData): Motivo => {
  const m = leerMotivo(fd);
  return { codigo: m.codigo ?? "", detalle: (m.detalle ?? "").trim() };
};
/** «$ 12.500.000» → 12500000. */
const pesos = (fd: FormData, k: string) => Number(texto(fd, k).replace(/\D/g, "")) || 0;
const id = (fd: FormData) => texto(fd, "id");
const rifa = (fd: FormData) => texto(fd, "rifa") as IdRifa;
const opcional = (fd: FormData, k: string) => texto(fd, k) || undefined;
/** «2026-12-04T10:30» (campo de fecha y hora) → con la zona de Bogotá. */
const deBogota = (v: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? `${v}:00-05:00` : v);

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const falta = (campo: string, mensaje: string): EstadoAccion => ({ ok: false, error: "estado_invalido", mensaje, campos: { [campo]: mensaje } });
const sinCasilla = (fd: FormData, nombre: string, mensaje: string) => (marcado(fd, nombre) ? null : falta(nombre, mensaje));

async function correr(fd: FormData, porOmision: string, fn: (repo: Repositorio, token: string) => Promise<Resultado<unknown>>): Promise<EstadoAccion> {
  const token = await leerToken();
  if (!token) redirect("/ingreso");
  const r = await fn(obtenerRepositorio(), token);
  if (!r.ok) return aEstado(r);
  if (r.mensaje) await avisar(r.mensaje);
  revalidatePath("/", "layout");
  const v = texto(fd, "volver");
  redirect(v.startsWith("/") && !v.startsWith("//") ? v : porOmision);
}

const MAXIMO_ARCHIVO = 10 * 1024 * 1024;
async function archivo(fd: FormData, k: string): Promise<ArchivoSubido | string> {
  const f = fd.get(k);
  if (!(f instanceof File) || f.size === 0) return "Elige el archivo.";
  if (f.size > MAXIMO_ARCHIVO) return "El archivo pesa más de 10 MB.";
  return { nombre: f.name, tipo: f.type || "application/octet-stream", bytes: new Uint8Array(await f.arrayBuffer()) };
}

// ───────────────────────────── Revisión automática ─────────────────────────────

const area = (fd: FormData): AreaRevision => AREAS_REVISION.find((a) => a === texto(fd, "area")) ?? "identidad";
const explicacion = (fd: FormData) => {
  const m = motivo(fd);
  return { codigo: m.codigo, explicacion: m.detalle ?? "" };
};

export async function apagarRevision(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/automatica", (r, t) => r.apagarRevision(t, area(fd), explicacion(fd)));
}

export async function pedirEncenderRevision(_: EstadoAccion, fd: FormData) {
  return (
    sinCasilla(fd, "revisado", "Marca que revisaste lo que falló.") ??
    correr(fd, "/automatica", (r, t) => r.pedirEncenderRevision(t, area(fd), texto(fd, "modo") === "observacion" ? "observacion" : "encendida", explicacion(fd)))
  );
}

export async function reintentarRevision(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/automatica", (r, t) => r.reintentarRevision(t, area(fd)));
}

/** `valor` viene como lo lee una persona («95»); `unidad` dice cómo lo guarda el servidor. */
export async function pedirCambioMinimo(_: EstadoAccion, fd: FormData) {
  const crudo = texto(fd, "valor");
  if (crudo === "si" || crudo === "no") return correr(fd, "/automatica", (r, t) => r.proponerParametro(t, texto(fd, "clave"), crudo === "si", motivo(fd)));
  const n = Number(crudo.replace(/\./g, "").replace(",", "."));
  if (!crudo || !Number.isFinite(n) || n < 0) return falta("valor", "Escribe un número.");
  return correr(fd, "/automatica", (r, t) => r.proponerParametro(t, texto(fd, "clave"), texto(fd, "unidad") === "pb" ? Math.round(n * 100) : n, motivo(fd)));
}

/** Una lotería: se envía solo lo que cambió. `era_*` trae cómo estaba. */
export async function pedirCambioLoteria(_: EstadoAccion, fd: FormData) {
  const nuevo = (k: string) => (texto(fd, k) !== texto(fd, `era_${k}`) ? texto(fd, k) : undefined);
  const [dia, hora, pagina, festivo] = ["dia", "hora", "pagina", "festivo"].map(nuevo);
  if (hora !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return falta("hora", "Escribe la hora como HH:MM.");
  if (pagina && !/^https:\/\/\S+$/.test(pagina)) return falta("pagina", "Escribe una dirección que empiece por https.");
  const lee = (k: string) => (fd.has(`era_${k}`) && fd.has(k) !== (texto(fd, `era_${k}`) === "si") ? fd.has(k) : undefined);
  const [oficial, segunda] = [lee("lee_oficial"), lee("lee_segunda")];
  const cambio: CambioLoteria = {
    ...(dia ? { dia: dia as DiaSemana } : {}),
    ...(hora ? { hora } : {}),
    ...(pagina !== undefined ? { pagina } : {}),
    ...(festivo ? { siguienteHabil: festivo === "siguiente" } : {}),
    ...(oficial !== undefined ? { leeOficial: oficial } : {}),
    ...(segunda !== undefined ? { leeSegunda: segunda } : {}),
  };
  if (Object.keys(cambio).length === 0) return falta("dia", "Cambia algo para poder pedirlo.");
  return correr(fd, "/configuracion?pestana=loterias", (r, t) => r.proponerCambioLoteria(t, id(fd), cambio, motivo(fd), texto(fd, "desde") || undefined));
}

/** «Probar»: qué habría pasado con otro mínimo. No cambia nada. */
export async function probarMinimo(deArea: string, clave: string, crudo: string): Promise<string> {
  const token = await leerToken();
  const a = AREAS_REVISION.find((x) => x === deArea);
  const n = Number(crudo.replace(",", "."));
  if (!token || !a || !crudo.trim() || !Number.isFinite(n) || n <= 0 || n > 100) return "Escribe un número entre 1 y 100.";
  const x = await obtenerRepositorio().simularMinimo(token, a, clave, Math.round(n * 100));
  if (!x.ok) return x.mensaje;
  const v = x.valor;
  if (v.revisadas === 0) return `En los últimos ${v.dias} días no se revisó nada: no hay con qué comparar.`;
  return `En los últimos ${v.dias} días habrían pasado ${v.masAUnaPersona} más a una persona y ${v.menosAUnaPersona} menos, de ${v.revisadas}.`;
}

export async function responderMuestra(_: EstadoAccion, fd: FormData) {
  const deAcuerdo = texto(fd, "respuesta") === "bien";
  const condicion = opcional(fd, "condicion");
  const nota = opcional(fd, "explicacion");
  if (!deAcuerdo && !nota) return falta("explicacion", "Cuenta en qué se equivocó.");
  return correr(fd, "/automatica?pestana=muestra", (r, t) => r.responderMuestra(t, id(fd), { deAcuerdo, ...(condicion ? { condicion } : {}), ...(nota ? { explicacion: nota } : {}) }));
}

// ───────────────────────────── Pedidos de dos personas ─────────────────────────────

export async function aprobarPedido(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/tablero", (r, t) => r.aprobarPedido(t, id(fd), opcional(fd, "nota")));
}

export async function rechazarPedido(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/tablero", (r, t) => r.rechazarPedido(t, id(fd), motivo(fd)));
}

// ───────────────────────────── A4 · Rifas ─────────────────────────────

/** Casillas `c_<clave>` y notas `n_<clave>`; `claves` trae la lista completa. */
function comprobaciones(fd: FormData): { lista: { clave: string; nota?: string }[]; falta: EstadoAccion | null } {
  const lista: { clave: string; nota?: string }[] = [];
  for (const clave of texto(fd, "claves").split(",").filter(Boolean)) {
    if (!marcado(fd, `c_${clave}`)) return { lista, falta: falta(`c_${clave}`, "Marca todo lo que comprobaste.") };
    const nota = opcional(fd, `n_${clave}`);
    const minimo = Number(texto(fd, `m_${clave}`)) || 0;
    if (minimo > 0 && (nota?.length ?? 0) < minimo) return { lista, falta: falta(`n_${clave}`, `Cuenta qué viste, con al menos ${minimo} letras.`) };
    lista.push({ clave, ...(nota ? { nota } : {}) });
  }
  return { lista, falta: null };
}

export async function aprobarRifaCon(_: EstadoAccion, fd: FormData) {
  const c = comprobaciones(fd);
  if (c.falta) return c.falta;
  const e = opcional(fd, "explicacion");
  return correr(fd, "/rifas", (r, t) => r.aprobarRifaCon(t, id(fd) as IdRifa, { comprobaciones: c.lista, ...(e ? { explicacion: e } : {}) }));
}

export async function aprobarPremio(_: EstadoAccion, fd: FormData) {
  const c = comprobaciones(fd);
  if (c.falta) return c.falta;
  const e = opcional(fd, "explicacion");
  return correr(fd, "/rifas", (r, t) => r.aprobarPremio(t, id(fd) as IdRifa, texto(fd, "premio"), { comprobaciones: c.lista, ...(e ? { explicacion: e } : {}) }));
}

export async function devolverPremio(_: EstadoAccion, fd: FormData) {
  const m = motivo(fd);
  return correr(fd, "/rifas", (r, t) => r.devolverPremios(t, id(fd) as IdRifa, [texto(fd, "premio")], [m.codigo], m.detalle ?? ""));
}

export async function pedirAceptarPapel(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/rifas", (r, t) => r.pedirAceptarPapel(t, id(fd) as IdRifa, texto(fd, "premio"), texto(fd, "regla"), motivo(fd)));
}

// ───────────────────────────── A7 · Pagos que salen solos ─────────────────────────────

export async function frenarPagoSolo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas?segmento=solos", (r, t) => r.frenarPagoSolo(t, rifa(fd), texto(fd, "texto")));
}

export async function apagarPagosSolos(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas?segmento=solos", (r, t) => r.apagarPagosSolos(t, texto(fd, "texto")));
}

// ───────────────────────────── A8 · Entregas ─────────────────────────────

export async function prorrogarEntrega(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/entregas", (r, t) => r.prorrogarEntrega(t, rifa(fd), motivo(fd), opcional(fd, "premio")));
}

export async function pausarEntrega(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/entregas", (r, t) => r.pausarEntrega(t, rifa(fd), texto(fd, "texto")));
}

export async function reanudarEntrega(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/entregas", (r, t) => r.reanudarEntrega(t, rifa(fd), texto(fd, "texto")));
}

export async function aprobarGanador(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/entregas", (r, t) => r.decidirGanador(t, rifa(fd), true, undefined, opcional(fd, "texto")));
}

export async function rechazarGanador(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/entregas", (r, t) => r.decidirGanador(t, rifa(fd), false, motivo(fd)));
}

// ───────────────────────────── Respaldo de Clover ─────────────────────────────

const LLAMADA: LlamadaRespaldo["resultado"][] = ["va_a_entregar", "no_va_a_entregar", "no_contesto"];

export async function registrarLlamada(_: EstadoAccion, fd: FormData) {
  const que = LLAMADA.find((x) => x === texto(fd, "resultado"));
  if (!que) return falta("resultado", "Elige qué pasó en la llamada.");
  return correr(fd, "/respaldos", (r, t) => r.llamarRifadorRespaldo(t, id(fd), que, opcional(fd, "texto")));
}

export async function subirCotizacion(_: EstadoAccion, fd: FormData) {
  const a = await archivo(fd, "archivo");
  if (typeof a === "string") return falta("archivo", a);
  const mismoPremio = texto(fd, "mismo") !== "no";
  const valorComercial = mismoPremio ? 0 : pesos(fd, "valor_comercial");
  if (!mismoPremio && !valorComercial) return falta("valor_comercial", "Escribe cuánto vale el equivalente en el mercado.");
  const porQue = mismoPremio ? undefined : opcional(fd, "por_que");
  if (!mismoPremio && (porQue ?? "").length < 10) return falta("por_que", "Cuenta por qué es equivalente, con 10 letras al menos.");
  return correr(fd, "/respaldos", (r, t) =>
    r.cotizarRespaldo(t, id(fd), {
      proveedor: texto(fd, "proveedor"), descripcion: texto(fd, "descripcion"), valor: pesos(fd, "valor"), mismoPremio, archivo: a, ...(porQue ? { porQue } : {}), ...(valorComercial ? { valorComercial } : {}),
    }),
  );
}

export async function aprobarCompra(_: EstadoAccion, fd: FormData) {
  const m = motivo(fd);
  return (
    sinCasilla(fd, "mismo", "Marca que es el mismo premio o uno equivalente.") ??
    sinCasilla(fd, "no_entrego", "Marca que comprobaste que el rifador no entregó.") ??
    correr(fd, "/respaldos", (r, t) => r.aprobarCompraRespaldo(t, id(fd), { mismoOEquivalente: true, rifadorNoEntrego: true, ...(m.codigo ? { motivo: m } : {}) }))
  );
}

export async function devolverCompra(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/respaldos", (r, t) => r.devolverCompraRespaldo(t, id(fd), texto(fd, "texto")));
}

export async function citarRespaldo(_: EstadoAccion, fd: FormData) {
  if (!texto(fd, "fecha")) return falta("fecha", "Elige el día.");
  return correr(fd, "/respaldos", (r, t) => r.citarRespaldo(t, id(fd), texto(fd, "fecha"), texto(fd, "franja")));
}

export async function entregarRespaldo(_: EstadoAccion, fd: FormData) {
  const acta = await archivo(fd, "acta");
  if (typeof acta === "string") return falta("acta", acta);
  const foto = await archivo(fd, "foto");
  if (typeof foto === "string") return falta("foto", foto);
  const papel = fd.has("declaracion") ? await archivo(fd, "declaracion") : undefined;
  if (typeof papel === "string") return falta("declaracion", papel);
  const serial = opcional(fd, "serial");
  const lugar = opcional(fd, "lugar");
  return correr(fd, "/respaldos", (r, t) => r.entregarRespaldo(t, id(fd), { acta, foto, ...(papel ? { declaracion: papel } : {}), ...(serial ? { serial } : {}), ...(lugar ? { lugar } : {}) }));
}

export async function rifadorEntrego(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/respaldos", (r, t) => r.rifadorEntregoRespaldo(t, id(fd)));
}

export async function cobrarRespaldo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/respaldos", (r, t) => r.cobrarRespaldo(t, id(fd), pesos(fd, "valor"), texto(fd, "referencia")));
}

export async function pedirTope(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/respaldos", (r, t) => r.pedirTopeRespaldo(t, id(fd), pesos(fd, "valor"), motivo(fd)));
}

export async function rechazarTope(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/respaldos", (r, t) => r.rechazarTopeRespaldo(t, id(fd), texto(fd, "texto")));
}

export async function aceptarPoliza(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/respaldos", (r, t) => r.revisarPolizaRespaldo(t, id(fd), true));
}

export async function rechazarPoliza(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/respaldos", (r, t) => r.revisarPolizaRespaldo(t, id(fd), false, texto(fd, "texto")));
}

export async function anularRespaldo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/respaldos", (r, t) => r.anularRespaldo(t, id(fd), motivo(fd)));
}

export async function aportarFondo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/respaldos?pestana=fondo", (r, t) => r.aportarFondoRespaldo(t, pesos(fd, "valor"), texto(fd, "referencia"), motivo(fd)));
}

// ───────────────────────────── Regalos ─────────────────────────────

const ganador = (fd: FormData) => texto(fd, "ganador");

export async function detenerRegalo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/regalos", (r, t) => r.detenerRegalo(t, id(fd), motivo(fd)));
}

export async function escribirRegalo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/regalos", (r, t) => r.escribirRegalo(t, id(fd), ganador(fd), texto(fd, "texto")));
}

export async function ultimoPlazoRegalo(_: EstadoAccion, fd: FormData) {
  if (!texto(fd, "hasta")) return falta("hasta", "Elige hasta cuándo.");
  return correr(fd, "/regalos", (r, t) => r.ultimoPlazoRegalo(t, id(fd), ganador(fd), deBogota(texto(fd, "hasta")), texto(fd, "texto")));
}

export async function resolverRegalo(_: EstadoAccion, fd: FormData) {
  const que = (["entregar_otra_vez", "si_se_entrego", "bono_mismo_valor"] as const).find((x) => x === texto(fd, "respuesta"));
  if (!que) return falta("respuesta", "Elige cómo se resuelve.");
  return correr(fd, "/regalos", (r, t) => r.resolverRegalo(t, id(fd), ganador(fd), que, texto(fd, "texto")));
}

export async function aceptarPruebaRegalo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/regalos", (r, t) => r.aceptarPruebaRegalo(t, id(fd), ganador(fd), motivo(fd)));
}

export async function pedirPruebaRegalo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/regalos", (r, t) => r.pedirPruebaRegalo(t, id(fd), ganador(fd), texto(fd, "texto")));
}

export async function sancionarRegalo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/regalos", (r, t) => r.sancionarRegalo(t, id(fd), ganador(fd), texto(fd, "tipo") === "suspension" ? "suspension" : "advertencia", motivo(fd)));
}

export async function levantarFrenoRegalo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/regalos", (r, t) => r.levantarFrenoRegalo(t, id(fd), ganador(fd), motivo(fd)));
}

// ───────────────────────────── A3 · Videollamadas ─────────────────────────────

export async function agendarVideollamada(_: EstadoAccion, fd: FormData) {
  if (!texto(fd, "cuando")) return falta("cuando", "Elige el día y la hora.");
  if (!/^https:\/\//.test(texto(fd, "enlace"))) return falta("enlace", "Pega un enlace que empiece por https.");
  return correr(fd, "/perfiles/videollamadas", (r, t) => r.agendarVideollamada(t, id(fd), deBogota(texto(fd, "cuando")), texto(fd, "enlace")));
}

export async function aprobarVideollamada(_: EstadoAccion, fd: FormData) {
  const nota = opcional(fd, "texto");
  return (
    sinCasilla(fd, "revisado", "Marca que comparaste la cara con el documento.") ??
    correr(fd, "/perfiles/videollamadas", (r, t) => r.resolverVideollamada(t, id(fd), { resultado: "aprobada", confirmaRevision: true, personasDistintas: marcado(fd, "personas_distintas"), ...(nota ? { nota } : {}) }))
  );
}

export async function rechazarVideollamada(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/perfiles/videollamadas", (r, t) => r.resolverVideollamada(t, id(fd), { resultado: "rechazada", motivo: motivo(fd), permitirNuevoIntento: marcado(fd, "nuevo_intento") }));
}

export async function noAsistioVideollamada(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/perfiles/videollamadas", (r, t) => r.resolverVideollamada(t, id(fd), { resultado: "no_asistio" }));
}

// ───────────────────────────── A3 · Certificados de empresa ─────────────────────────────

export async function aprobarCertificado(_: EstadoAccion, fd: FormData) {
  return (
    sinCasilla(fd, "revisado", "Marca que revisaste el certificado.") ??
    correr(fd, "/perfiles/certificados", (r, t) => r.decidirCertificado(t, id(fd), { aprobar: true }))
  );
}

export async function devolverCertificado(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/perfiles/certificados", (r, t) => r.decidirCertificado(t, id(fd), { aprobar: false, motivo: motivo(fd) }));
}

// ───────────────────────────── A7 · Cuentas bancarias y A13 · Fotos ─────────────────────────────

export async function confirmarCuentaBancaria(_: EstadoAccion, fd: FormData) {
  return (
    sinCasilla(fd, "revisado", "Marca que revisaste la certificación.") ??
    correr(fd, "/finanzas/cuentas", (r, t) => r.decidirCuentaBancaria(t, id(fd), { confirmar: true }))
  );
}

export async function devolverCuentaBancaria(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas/cuentas", (r, t) => r.decidirCuentaBancaria(t, id(fd), { confirmar: false, motivo: motivo(fd) }));
}

export async function publicarFoto(_: EstadoAccion, fd: FormData) {
  const explicacion = opcional(fd, "texto");
  return correr(fd, "/videos/fotos", (r, t) => r.decidirFoto(t, id(fd), { aprobar: true, ...(explicacion ? { explicacion } : {}) }));
}

export async function rechazarFoto(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/videos/fotos", (r, t) => r.decidirFoto(t, id(fd), { aprobar: false, motivo: motivo(fd) }));
}

// ───────────────────────────── Sorteo con número aleatorio ─────────────────────────────

export async function reprogramarAzar(_: EstadoAccion, fd: FormData) {
  if (!texto(fd, "fecha")) return falta("fecha", "Elige el día.");
  if (!texto(fd, "hora")) return falta("hora", "Pon la hora completa, con a. m. o p. m.");
  const acto = opcional(fd, "acto");
  const porque = opcional(fd, "texto");
  return correr(fd, "/sorteos", (r, t) =>
    r.reprogramarAzar(t, rifa(fd), { nuevaFecha: `${texto(fd, "fecha")}T${texto(fd, "hora")}:00-05:00`, ...(acto ? { acto } : {}), ...(porque ? { motivo: porque } : {}) }),
  );
}

export async function aprobarReprogramacionAzar(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/sorteos", (r, t) => r.aprobarReprogramacionAzar(t, rifa(fd), id(fd)));
}

// ───────────────────────────── Videos y Descubrir ─────────────────────────────

/** «0:12» o «12» → 12 segundos. */
const segundos = (v: string): number | null => {
  const m = /^(?:(\d{1,2}):)?(\d{1,3})$/.exec(v);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : null;
};

export async function corregirPremioVideo(_: EstadoAccion, fd: FormData) {
  const cambio = (k: "producto" | "marca") => {
    const v = cambioDe(texto(fd, k), texto(fd, `${k}_antes`), texto(fd, "confirma") === k);
    return v === undefined ? {} : { [k]: v };
  };
  const contenido = { ...cambio("producto"), ...cambio("marca") };
  const mandar = (e: CorreccionPremioVideo) =>
    correr(fd, "/videos", (r, t) => r.corregirPremioVideo(t, id(fd) as IdVideo, texto(fd, "premio"), { ...e, ...contenido }));
  if (texto(fd, "aparece") === "no") return mandar({ aparece: false });
  const desde = segundos(texto(fd, "desde"));
  const hasta = segundos(texto(fd, "hasta"));
  if (desde === null) return falta("desde", "Escribe el segundo en que empieza, por ejemplo 0:10.");
  if (hasta === null || hasta <= desde) return falta("hasta", "Tiene que ser después de que empieza.");
  return mandar({ aparece: true, desde, hasta });
}

/** Guardar es confirmarlo, aunque sea el mismo que ya estaba. */
export async function corregirTipoVideo(_: EstadoAccion, fd: FormData) {
  if (!texto(fd, "formato")) return falta("formato", "Elige el tipo de video.");
  return correr(fd, "/videos", (r, t) => r.corregirTipoVideo(t, id(fd) as IdVideo, texto(fd, "formato")));
}

export async function retirarVideo(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/videos", (r, t) => r.retirarVideo(t, id(fd) as IdVideo, motivo(fd)));
}

async function conPesosNuevos(fd: FormData, como: "proponerPesos" | "probarPesos") {
  const pesosNuevos = Object.fromEntries(CLAVES_PESO.map((k) => [k, Number(texto(fd, k)) || 0])) as Record<ClavePeso, number>;
  if (CLAVES_PESO.reduce((a, k) => a + pesosNuevos[k], 0) !== 100) return { ok: false, error: "estado_invalido", mensaje: "Los seis tienen que sumar 100." } satisfies EstadoAccion;
  return correr(fd, "/videos/descubrir", (r, t) => r[como](t, pesosNuevos, motivo(fd)));
}
export async function proponerPesos(_: EstadoAccion, fd: FormData) {
  return conPesosNuevos(fd, "proponerPesos");
}
export async function probarPesos(_: EstadoAccion, fd: FormData) {
  return conPesosNuevos(fd, "probarPesos");
}
export async function probarAprendido(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/videos/descubrir", (r, t) => r.probarAprendido(t, motivo(fd)));
}
export async function terminarPruebaPesos(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/videos/descubrir", (r, t) => r.terminarPruebaPesos(t));
}

// ───────────────────────────── Reportes, reclamos y perfiles ─────────────────────────────

export async function ocultarPregunta(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/reportes", (r, t) => r.ocultarPregunta(t, texto(fd, "pregunta"), motivo(fd)));
}

export async function mostrarPregunta(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/reportes", (r, t) => r.mostrarPregunta(t, texto(fd, "pregunta")));
}

export async function escribirEnCaso(_: EstadoAccion, fd: FormData) {
  if (!texto(fd, "texto")) return falta("texto", "Escribe el mensaje.");
  return correr(fd, "/reclamos", (r, t) => r.escribirEnCaso(t, id(fd) as IdCaso, { texto: texto(fd, "texto"), interno: texto(fd, "para") === "equipo", esperar: marcado(fd, "esperar") }));
}

export async function evaluarFraude(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/reclamos?pestana=alertas", (r, t) => r.evaluarFraude(t));
}

export async function liberarCorreo(_: EstadoAccion, fd: FormData) {
  if (!CORREO.test(texto(fd, "correo"))) return falta("correo", "Escribe un correo completo, por ejemplo nombre@correo.com.");
  return correr(fd, "/reclamos", (r, t) => r.liberarCorreo(t, texto(fd, "correo")));
}

export async function invitarPersona(_: EstadoAccion, fd: FormData) {
  const contacto = texto(fd, "contacto");
  const celular = contacto.replace(/[\s().-]/g, "").replace(/^(\+|00)?57(?=3\d{9}$)/, "");
  if (!CORREO.test(contacto) && !/^3\d{9}$/.test(celular)) return falta("contacto", "Escribe un correo completo o un celular de 10 cifras que empiece por 3.");
  const nota = opcional(fd, "nota");
  return correr(fd, "/perfiles/invitados", (r, t) => r.invitar(t, { contacto: CORREO.test(contacto) ? contacto : celular, ...(nota ? { nota } : {}) }));
}

export async function retirarInvitado(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/perfiles/invitados", (r, t) => r.retirarInvitado(t, texto(fd, "contacto")));
}

export async function bloquearCuenta(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/perfiles/bloqueos", (r, t) => r.bloquearCuenta(t, id(fd) as IdUsuario, motivo(fd)));
}

// ───────────────────────────── Territorio, dinero, transmisión y configuración ─────────────────────────────

/** Los municipios de un departamento, para elegirlos en el diálogo del territorio. */
export async function municipiosDe(departamento: string): Promise<{ codigo: string; nombre: string }[]> {
  const token = await leerToken();
  if (!token || !/^\d{2}$/.test(departamento)) return [];
  const x = await obtenerRepositorio().municipios(token, departamento);
  return x.ok ? x.valor : [];
}

export async function registrarTerritorio(_: EstadoAccion, fd: FormData) {
  const a = texto(fd, "alcance");
  const alcance: AlcanceTerritorio = a === "departamental" || a === "municipal" ? a : "nacional";
  const codigos = alcance === "nacional" ? [] : [...new Set(fd.getAll("lugar").map(String).filter((c) => (alcance === "municipal" ? /^\d{5}$/ : /^\d{2}$/).test(c)))];
  if (alcance !== "nacional" && codigos.length === 0) return falta("lugar", alcance === "municipal" ? "Agrega al menos un municipio." : "Agrega al menos un departamento.");
  if (!texto(fd, "fuente")) return falta("fuente", "Escribe de dónde sale, por ejemplo el número de la resolución.");
  return correr(fd, "/autorizaciones", (r, t) => r.registrarTerritorio(t, id(fd) as IdRifa, { alcance, codigos, fuente: texto(fd, "fuente") }));
}

export async function reintentarDevolucion(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas?pestana=devoluciones", (r, t) => r.reintentarDevolucion(t, id(fd) as IdMovimiento));
}

export async function revisarContracargo(_: EstadoAccion, fd: FormData) {
  const nota = texto(fd, "nota").trim();
  if (nota.length < 10) return falta("nota", "Escribe la nota con al menos 10 caracteres.");
  return correr(fd, "/finanzas?pestana=contracargos", (r, t) => r.revisarContracargo(t, id(fd) as IdMovimiento, nota));
}

/** El giro que ya se hizo en el banco: queda pedido hasta que otra persona lo apruebe. */
export async function registrarGiro(_: EstadoAccion, fd: FormData) {
  const valor = pesos(fd, "valor");
  if (!valor) return falta("valor", "Escribe cuánto se giró.");
  if (!texto(fd, "fecha")) return falta("fecha", "Elige el día del giro.");
  if (texto(fd, "referencia").length < 4) return falta("referencia", "Escribe la referencia que dio el banco, con 4 letras o números al menos.");
  const soporte = await archivo(fd, "soporte_ref");
  if (typeof soporte === "string") return falta("soporte_ref", soporte);
  const nota = opcional(fd, "nota");
  return correr(fd, "/finanzas?pestana=derechos", (r, t) =>
    r.registrarGiro(t, rifa(fd), { valor, fecha: texto(fd, "fecha"), referencia: texto(fd, "referencia"), soporte, ...(nota ? { nota } : {}) }),
  );
}

export async function leerCorte(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/finanzas/cortes", (r, t) => r.leerCorte(t, opcional(fd, "fecha") as Fecha | undefined));
}

export async function empezarTransmision(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/sorteos", (r, t) => r.empezarTransmision(t, id(fd) as IdRifa));
}

export async function terminarTransmision(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/sorteos", (r, t) => r.terminarTransmision(t, id(fd) as IdRifa));
}

export async function crearSenales(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/sorteos", (r, t) => r.crearSenales(t, id(fd) as IdRifa));
}

/** No cambia de pantalla: las claves vuelven solo a quien las pidió. */
export async function verClavesSenales(_: EstadoClaves, fd: FormData): Promise<EstadoClaves> {
  const token = await leerToken();
  if (!token) redirect("/ingreso");
  const r = await obtenerRepositorio().clavesSenales(token, id(fd) as IdRifa);
  return r.ok ? { ok: true, claves: r.valor } : aEstado(r);
}

/** El correo al que salen los avisos del sorteo. Vacío: los avisos esperan en el panel. */
export async function pedirCorreoAutoridad(_: EstadoAccion, fd: FormData) {
  if (texto(fd, "correo") && !CORREO.test(texto(fd, "correo"))) return falta("correo", "Escribe un correo completo, por ejemplo nombre@entidad.gov.co.");
  return correr(fd, "/configuracion?pestana=paises", (r, t) => r.proponerParametro(t, "correo_autoridad", texto(fd, "correo"), motivo(fd)));
}

/** Un texto legal: cada punto va aparte, con su título en el primer renglón. */
export async function cargarTextoPais(_: EstadoAccion, fd: FormData) {
  const corto = puntosEscritos(texto(fd, "corto"));
  const puntos = puntosEscritos(texto(fd, "puntos"));
  if (!corto) return falta("corto", COMO_ESCRIBIRLOS);
  if (!puntos) return falta("puntos", COMO_ESCRIBIRLOS);
  const desde = opcional(fd, "desde");
  const nuevo = { clave: texto(fd, "clave"), idioma: texto(fd, "idioma"), titulo: texto(fd, "titulo"), corto, puntos, ...(desde ? { desde } : {}) };
  return correr(fd, "/configuracion?pestana=paises", (r, t) => r.cargarTextoPais(t, texto(fd, "pais"), nuevo));
}

export async function revisarTextoPais(_: EstadoAccion, fd: FormData) {
  return correr(fd, "/configuracion?pestana=paises", (r, t) => r.revisarTextoPais(t, texto(fd, "pais"), id(fd), texto(fd, "abogado"), texto(fd, "tarjeta")));
}

/** Un país: solo se pide lo que cambió. */
export async function pedirCambioPais(_: EstadoAccion, fd: FormData) {
  const autoridad = texto(fd, "autoridad");
  if (autoridad.length < 3) return falta("autoridad", "Escribe el nombre de la autoridad.");
  const activo = texto(fd, "activo") || texto(fd, "activo_antes");
  const cambio = {
    ...(autoridad !== texto(fd, "autoridad_antes") ? { autoridad } : {}),
    ...(texto(fd, "idioma") !== texto(fd, "idioma_antes") ? { idiomaLegal: texto(fd, "idioma") } : {}),
    ...(activo !== texto(fd, "activo_antes") ? { activo: activo === "true" } : {}),
  };
  if (Object.keys(cambio).length === 0) return falta("autoridad", "Cambia algo antes de pedirlo.");
  return correr(fd, "/configuracion?pestana=paises", (r, t) => r.proponerPais(t, id(fd), cambio, motivo(fd)));
}
