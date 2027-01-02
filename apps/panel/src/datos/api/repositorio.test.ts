/**
 * Repositorio «api» (segunda ronda) con `fetch` simulado. Las respuestas siguen los
 * esquemas del contrato (están tipadas con `./contrato`). Nunca se llama a la API real.
 */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type * as C from "./contrato";
import { RUTAS_CONTRATO } from "./contrato";
import { crearRepositorioApi, type PaginaApi, type RepositorioApi } from "./index";
import { crearRepositorioEjemplo } from "../ejemplo";
import { PERMISOS_POR_ROL } from "../../reglas/permisos";
import { respuestaArchivo } from "../../locales/dinero/control/respuesta";

// ───────────────────────────── API simulada ─────────────────────────────

interface Llamada {
  metodo: string;
  ruta: string;
  consulta: Record<string, string>;
  cuerpo: unknown;
  token?: string;
}
type Manejador = (l: Llamada) => { estado?: number; cuerpo?: unknown; bytes?: Uint8Array<ArrayBuffer>; cabeceras?: Record<string, string> } | undefined;

const errorApi = (codigo: string, mensaje: string, detalles: Record<string, unknown> = {}) => ({ error: { codigo, mensaje, detalles } });

function pagina<T>(items: T[], l: Llamada): PaginaApi<T> {
  const p = Number(l.consulta.pagina ?? 1);
  const pp = Number(l.consulta.por_pagina ?? 20);
  return { items: items.slice((p - 1) * pp, p * pp), total: items.length, pagina: p, por_pagina: pp, paginas: Math.ceil(items.length / pp) };
}

/** La dirección entera: `consulta` solo guarda el último valor de un nombre repetido. */
let direcciones: string[] = [];

function apiFalsa() {
  direcciones = [];
  const llamadas: Llamada[] = [];
  const rutas = new Map<string, Manejador>();
  const fetchFalso: typeof fetch = async (entrada, init) => {
    const url = new URL(String(entrada));
    direcciones.push(url.pathname + url.search);
    const h = (init?.headers ?? {}) as Record<string, string>;
    const l: Llamada = {
      metodo: init?.method ?? "GET",
      ruta: url.pathname,
      consulta: Object.fromEntries(url.searchParams),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
      token: h.Authorization?.replace(/^Bearer /, ""),
    };
    llamadas.push(l);
    // Las rutas más específicas se registran después: se revisan de la última a la primera.
    for (const [patron, fn] of [...rutas].reverse()) {
      const [m, p] = patron.split(" ");
      const re = new RegExp(`^${(p ?? "").replace(/\{[^}]+\}/g, "[^/]+")}$`);
      if (m === l.metodo && re.test(l.ruta)) {
        const r = fn(l);
        if (!r) continue;
        if (r.bytes) return new Response(r.bytes, { status: r.estado ?? 200, headers: r.cabeceras });
        return new Response(r.cuerpo === undefined ? null : JSON.stringify(r.cuerpo), { status: r.estado ?? 200, headers: { "Content-Type": "application/json; charset=utf-8" } });
      }
    }
    return new Response(JSON.stringify(errorApi("NO_ENCONTRADO", "No encontramos lo que buscas.")), { status: 404 });
  };
  return {
    llamadas,
    fetch: fetchFalso,
    en(patron: string, fn: Manejador) {
      rutas.delete(patron);
      rutas.set(patron, fn);
    },
    escrituras: () => llamadas.filter((l) => l.metodo !== "GET" && !l.ruta.startsWith("/acceso/")),
  };
}

// ───────────────────────────── Datos del contrato ─────────────────────────────

const AHORA = "2026-12-04T10:42:00-05:00";

function usuarioPanel(clave: string, id: string, nombres: string, apellidos: string, rol: keyof typeof PERMISOS_POR_ROL): C.UsuarioPublico {
  return {
    id, codigo: `US-${id}`, correo: `${clave}@clover.example`, celular: null, alias: null, nombres, apellidos,
    nombre_publico: `${nombres} ${apellidos.charAt(0)}.`, tipo_documento: null, documento: null, roles: [rol], datos_completos: false,
    permisos: [...PERMISOS_POR_ROL[rol]], solo_lectura: rol === "fiscalizacion", usuario_panel: clave,
  };
}
const usuarios: Record<string, C.UsuarioPublico> = {
  agomez: usuarioPanel("agomez", "u-andrea", "Andrea", "Gómez", "operaciones"),
  jtorres: usuarioPanel("jtorres", "u-julian", "Julián", "Torres", "operaciones"),
  vortiz: usuarioPanel("vortiz", "u-valentina", "Valentina", "Ortiz", "cumplimiento"),
  smejia: usuarioPanel("smejia", "u-santiago", "Santiago", "Mejía", "moderacion"),
  dcardenas: usuarioPanel("dcardenas", "u-daniel", "Daniel", "Cárdenas", "superadministrador"),
  "fiscal.01": usuarioPanel("fiscal.01", "u-fiscal", "Fiscal", "Uno", "fiscalizacion"),
};

const entorno: C.InfoEntorno = {
  entorno: "ensayo", es_ensayo: true, banda: { visible: true, texto: "Entorno de ensayo · Ninguna compra es real" },
  modo_operador: "simulado", hora_servidor: AHORA, reloj_desplazado: false, version: "0.2.0", nivel_garantias_defecto: "verificada", hay_operador: false,
};

const tamanos: C.TamanoSalida[] = [
  { cantidad: 100, cifras: 2, ancho_numero: 4, primer_numero: "0000", ultimo_numero: "0099", regla: {}, regla_texto: "las 2 últimas cifras del número del premio mayor", estado: "habilitado", disponible_para_crear: true, fuente: "ley", referencia: "Decreto", descripcion: "" },
  { cantidad: 1000, cifras: 3, ancho_numero: 4, primer_numero: "0000", ultimo_numero: "0999", regla: {}, regla_texto: "las 3 últimas cifras del número del premio mayor", estado: "habilitado", disponible_para_crear: true, fuente: "ley", referencia: "Decreto", descripcion: "" },
];

const parametros: C.ParametrosSalida = {
  parametros: [
    { clave: "derechos_explotacion_pb", valor: 1400, unidad: "pb", texto: "14 %", fuente: "ley", referencia: "", descripcion: "Derechos de explotación" },
    { clave: "pasarela_pb", valor: 290, unidad: "pb", texto: "2,9 %", fuente: "supuesto", referencia: "", descripcion: "Costo de pasarela" },
    { clave: "umbral_doble_aprobacion", valor: 20_000_000, unidad: "pesos", texto: null, fuente: "supuesto", referencia: "", descripcion: "Umbral" },
  ],
  medios_que_se_cobran: ["tarjeta", "pse"],
  tamanos_rifa: tamanos,
};

const persona = (id: string, nombre: string): C.app__modulos__sorteos__esquemas__PersonaPanel => ({ id, nombre });
const ref = (clave: string, nombre: string): C.PersonaRef => ({ id: `u-${clave}`, codigo: "US-1", nombre, clave });

function aprobacion(extra: Partial<C.AprobacionSalida> = {}): C.AprobacionSalida {
  return {
    id: "ap-1", codigo: "DA-00001", accion: "rifa.reabrir", titulo: "Reabrir una rifa rechazada", objeto_tipo: "rifa", objeto_id: "RF-00160",
    rifa_codigo: "RF-00160", estado: "pendiente", motivo: { codigo: "rechazo_por_error", texto: "Se rechazó por error", detalle: "La factura sí estaba a nombre del rifador." },
    datos: {}, primera: { quien: ref("agomez", "Andrea Gómez"), cuando: AHORA }, segunda: null, rechazo: null, cancelada_en: null, resultado: null,
    puedes_aprobar: false, puedes_rechazar: false, puedes_cancelar: true, razon: "Tú pediste este cambio: la segunda aprobación la da otra persona del equipo.",
    ...extra,
  };
}

function verificacion(n: number, extra: Partial<C.VerificacionPanel> = {}): C.VerificacionPanel {
  return {
    id: `ver-${n}`, rifador_id: `rif-${n}`, usuario_codigo: `US-20010${n}`, nombre_titular: `Empresa ${n} S.A.S.`,
    representante_nombre: `Representante ${n}`, tipo_persona: "juridica", tipo_persona_visible: "Persona jurídica",
    documento: `C.C. terminada en 482${n}`, ciudad: "Cali", enviada_en: "2026-12-04T08:00:00-05:00", vence_en: "2026-12-07T18:00:00-05:00",
    resultado_proveedor: "revision_manual", resultado_proveedor_visible: "Revisión manual", modalidad: "revision_manual",
    biometria_autorizada: true, estado: "en_revision_manual", estado_visible: "En revisión manual", motivo_codigo: null,
    motivo: null, resuelta_en: null, riesgo: "alto", permitir_nuevo_intento: null, ...extra,
  };
}

function filaRifa(codigo: string, estado: string, extra: Partial<C.RifaPanelFila> = {}): C.RifaPanelFila {
  return {
    codigo, nombre: `Premio ${codigo}`, estado, rifador: "Motos del Valle S.A.S.", valor_premio: 3_450_000,
    total_emitido: 12_000_000, porcentaje_premio: "28,8 %", loteria: "Lotería de Bogotá",
    fecha_sorteo: "2027-01-15T23:00:00-05:00", enviada_en: "2026-12-03T10:00:00-05:00", reglas: "5 de 6 cumplen",
    rifador_codigo: "US-200005", loteria_codigo: "bogota", reglas_que_fallan: ["premio_minimo"], vendidos: 0, riesgo: "medio",
    vence: "2026-12-06T10:00:00-05:00", responsable: null, modo_operador: "simulado", nivel_garantias: "cinco_garantias", ...extra,
  };
}

function detalleRifa(codigo: string, estado: string, extra: Partial<C.RifaPanelDetalle> = {}): C.RifaPanelDetalle {
  return {
    codigo, estado, modo_operador: "simulado", nivel_garantias: "cinco_garantias",
    premio: { nombre: `Premio ${codigo}`, categoria: "Motos", descripcion: "Nueva", valor: 3_450_000, fotos: ["a.jpg"], portada: null, video: null },
    numeros: { cantidad: 100, precio: 90_000, total_emitido: 9_000_000, numeracion: null, ayuda: null, ayuda_precio: null, regla_40: null, compra_minima_detalle: {} as C.CompraMinimaSalida },
    sorteo: {
      lugar: {} as C.SorteoSalida["lugar"], loteria: { codigo: "bogota", nombre: "Lotería de Bogotá", juega: "jueves" }, fecha_sorteo: "2026-12-03T22:30:00-05:00",
      fecha_texto: null, cierre_texto: null, cierre_ventas_en: "2026-12-03T19:30:00-05:00", ganador: null, como_se_elige: null,
      ejemplo: null, rango: null, regla_no_vendido: null, siguiente_sorteo: null,
    },
    evidencias: [{ id: "e1", tipo: "factura", archivo_ref: "factura.pdf", datos: { numero_factura: "FE-1" }, orden: 1, creada_en: AHORA }],
    poliza: {
      modo: "aliada", aseguradora: "Aseguradora", numero: "21-45-1", valor_asegurado: 3_450_000, vigente_hasta: "2027-05-15",
      documento_ref: "poliza.pdf", tipo: null, prima: null, prima_texto: null, vigencia_minima: null, requisitos: [], texto: null,
    },
    pagos_previos: [], derechos_pagados: 1_260_000, comision_pagada: 720_000, poliza_pagada: 69_000, comprobante_derechos: "MV-1",
    rifador: { codigo_usuario: "US-200005", nombre: "Motos del Valle S.A.S.", tipo_persona: "juridica", nit: "900123456-7", ciudad: "Cali", verificado: true, verificado_en: AHORA, rifas_realizadas: 3, rifas_en_el_mes: 1 },
    chequeo: [{ clave: "premio_minimo", regla: "30 %", dato: "28,8 %", cumple: false }],
    chequeo_resumen: "0 de 1", observaciones: null, radicado: null, numero_autorizacion: null, autorizada_en: null,
    historial: [{ desde: "en_revision", hacia: "aprobada", actor: "Andrea Gómez", motivo: null, ocurrido_en: "2026-12-01T10:00:00-05:00" }],
    tramites: [],
    ...extra,
  } as C.RifaPanelDetalle;
}

function tramite(codigo: string, paso: C.FilaTramite["paso"], extra: Partial<C.FilaTramite> = {}): C.FilaTramite {
  return {
    rifa_codigo: codigo, nombre: `Premio ${codigo}`, rifador: "Tecno Pereira S.A.S.", rifador_codigo: "US-200068", estado: paso === "por_radicar" ? "aprobada" : "radicada",
    paso, modo: "simulado", loteria: "Lotería de Boyacá", loteria_codigo: "boyaca", fecha_sorteo: "2027-01-09T23:00:00-05:00",
    radicado: paso === "por_radicar" ? null : "RAD-SIM-1", radicado_en: paso === "por_radicar" ? null : "2026-12-02T10:00:00-05:00",
    recibido: "2026-12-01T07:07:00-05:00", vence: "2026-12-03T18:00:00-05:00", vencido: false, dias_habiles: { transcurridos: 1, total: 2 },
    respuesta: null, numero_autorizacion: null, responsable: null, ...extra,
  };
}

function sorteoDetalle(extra: Partial<C.SorteoDetalle> = {}): C.SorteoDetalle {
  return {
    id: "sor-1", rifa_codigo: "RF-00245", rifa_nombre: "Generador", rifa_estado: "ventas_cerradas", loteria: "Lotería de Bogotá",
    fecha_sorteo: "2026-11-26T23:00:00-05:00", intento: 1, cifras: 2, estado: "programado", resultado: null,
    fuentes_capturadas: 2, coinciden: true, vendidos: 30, emitidos: 100, correccion_pendiente: false, regla: "las 2 últimas cifras",
    capturas: [
      { fuente: 1, nombre_fuente: "Sitio oficial", numero_premio_mayor: "5290", serie: "531", evidencia_ref: "f1.pdf", capturado_por: persona("u-julian", "Julián Torres"), capturado_en: AHORA, numero_sorteo_loteria: "2871", fecha_sorteo_loteria: "2026-11-26", nueva_captura: null },
      { fuente: 2, nombre_fuente: "Boletín", numero_premio_mayor: "5290", serie: "531", evidencia_ref: "f2.pdf", capturado_por: persona("u-valentina", "Valentina Ortiz"), capturado_en: AHORA, numero_sorteo_loteria: "2871", fecha_sorteo_loteria: "2026-11-26", nueva_captura: null },
    ],
    diferencias: [], numero_premio_mayor: null, serie: null, numero_ganador: "0090",
    boleto_ganador: { numero: "0090", titular_nombre: "Diana Salazar", titular_nombre_publico: "Diana S.", estado: "vigente", comprador: { codigo: "US-200078", alias: "diana.s" }, comprado_en: "2026-11-21T23:00:00-05:00", valor: 150_000 },
    reporte: { emitidos: 100, vendidos: 30, no_vendidos: 70, anulados: 0, recaudo: 4_500_000, porcentaje_vendido: 30, radicado_operador: "RAD-1", enviado_al_operador: true, generado_en: AHORA },
    separacion: {
      aprobaron_la_rifa: [persona("u-andrea", "Andrea Gómez")], fuente_1: persona("u-julian", "Julián Torres"), fuente_2: persona("u-valentina", "Valentina Ortiz"),
      confirmo: null, puedes_capturar: true, puedes_confirmar: true, razon: null, puedes_pedir_nueva_captura: true, puedes_pedir_correccion: false, razon_correccion: "Solo se corrige un resultado confirmado.",
    },
    confirmado_en: null, siguiente_intento: null, mensaje: null, anteriores: [], correccion: null,
    ...extra,
  };
}

const resumenDe = (s: C.SorteoDetalle): C.SorteoResumen => ({
  id: s.id, rifa_codigo: s.rifa_codigo, rifa_nombre: s.rifa_nombre, rifa_estado: s.rifa_estado, loteria: s.loteria,
  fecha_sorteo: s.fecha_sorteo, intento: s.intento, cifras: s.cifras, estado: s.estado, resultado: s.resultado,
  fuentes_capturadas: s.fuentes_capturadas, coinciden: s.coinciden, vendidos: s.vendidos, emitidos: s.emitidos, correccion_pendiente: s.correccion_pendiente,
});

function evento(id: number, extra: Partial<C.EventoPanel> = {}): C.EventoPanel {
  return {
    id, ocurrido_en: AHORA, actor_id: "u-andrea", actor_rol: "operaciones", accion: "rifa.devuelta", entidad: "rifa", entidad_id: "x",
    datos: { motivo: "Premio bajo" }, huella: String(id).repeat(64).slice(0, 64), codigo: `BT-${String(id).padStart(7, "0")}`,
    actor: { id: "u-andrea", codigo: "US-200000", nombre: "Andrea Gómez", clave: "agomez", roles: ["operaciones"] }, rifa_codigo: "RF-00170",
    tipo: "rechazo_rifa", evento: null, origen: "persona", ...extra,
  };
}

// ───────────────────────────── Preparación ─────────────────────────────

let api: ReturnType<typeof apiFalsa>;
let repo: RepositorioApi;
let tokenPeticion: string | null;
const tokens = new Map<string, C.UsuarioPublico>();
const CONTRASENA_DE_PRUEBA = "x".repeat(12); // no es una credencial real: la API simulada solo pide que no esté vacía

function sembrarRutas() {
  api.en("GET /entorno", () => ({ cuerpo: entorno }));
  api.en("GET /tamanos-rifa", () => ({ cuerpo: tamanos }));
  api.en("GET /parametros", () => ({ cuerpo: parametros }));
  api.en("POST /acceso/panel/ingreso", (l) => {
    const c = l.cuerpo as C.IngresoPanel;
    const u = usuarios[c.usuario];
    if (!u || !c.contrasena) return { estado: 401, cuerpo: errorApi("CREDENCIALES_INVALIDAS", "", { intentos_restantes: 4 }) };
    const r: C.SegundoFactorEnviado = { intento: `int-${c.usuario}`, canal: "correo", destino: `${c.usuario.charAt(0)}•••@clover.example`, expira_en: AHORA, intentos_restantes: 3 };
    return { estado: 201, cuerpo: r };
  });
  api.en("POST /acceso/panel/segundo-factor", (l) => {
    const c = l.cuerpo as C.SegundoFactor;
    if (c.codigo !== "123456") return { estado: 400, cuerpo: errorApi("CODIGO_INCORRECTO", "El código no es correcto. Te quedan 2 intentos.") };
    const u = usuarios[c.intento.replace("int-", "")];
    if (!u) return { estado: 400, cuerpo: errorApi("INTENTO_INEXISTENTE", "Vuelve a escribir tu usuario y tu contraseña.") };
    const token = `tk-${u.id}`;
    tokens.set(token, u);
    const s: C.SesionPanel = { token, tipo: "bearer", expira_inactividad: AHORA, usuario: u };
    return { estado: 201, cuerpo: s };
  });
  api.en("DELETE /acceso/sesiones/actual", (l) => {
    if (l.token) tokens.delete(l.token);
    return { estado: 204 };
  });
  api.en("GET /usuarios/yo", (l) => {
    const u = l.token ? tokens.get(l.token) : undefined;
    return u ? { cuerpo: u } : { estado: 401, cuerpo: errorApi("NO_AUTENTICADO", "Ingresa de nuevo para seguir.") };
  });
}

async function ingresar(clave: string): Promise<string> {
  const p1 = await repo.ingresar(clave, CONTRASENA_DE_PRUEBA);
  if (!p1.ok) throw new Error(p1.mensaje);
  const p2 = await repo.verificarCodigo(p1.valor.intento, "123456");
  if (!p2.ok) throw new Error(p2.mensaje);
  tokenPeticion = p2.valor.token;
  return p2.valor.token;
}

beforeEach(() => {
  api = apiFalsa();
  tokens.clear();
  tokenPeticion = null;
  sembrarRutas();
  repo = crearRepositorioApi("ensayo", { base: "http://api.prueba", fetch: api.fetch, tokenDeLaPeticion: async () => tokenPeticion, cacheSegundos: 0 });
});

function enContrato(metodo: string, ruta: string): boolean {
  return RUTAS_CONTRATO.some((r) => {
    const [m, p] = r.split(" ");
    return m === metodo && new RegExp(`^${(p ?? "").replace(/\{[^}]+\}/g, "[^/]+")}$`).test(ruta);
  });
}

// ───────────────────────────── A1 ─────────────────────────────

describe("A1 · usuario y contraseña, y código del segundo paso", () => {
  it("paso 1 manda usuario y contraseña; paso 2 el código; la sesión trae los permisos del servidor", async () => {
    const p1 = await repo.ingresar("agomez", CONTRASENA_DE_PRUEBA);
    expect(p1).toMatchObject({ ok: true, valor: { intento: "int-agomez", destino: "al correo a•••@clover.example", intentosRestantes: 3 } });
    expect(api.llamadas[0]).toMatchObject({ metodo: "POST", ruta: "/acceso/panel/ingreso", cuerpo: { usuario: "agomez" } });
    const p2 = await repo.verificarCodigo("int-agomez", "123456");
    expect(p2.ok).toBe(true);
    expect(api.llamadas.at(-1)).toMatchObject({ ruta: "/acceso/panel/segundo-factor", cuerpo: { intento: "int-agomez", codigo: "123456" } });
    if (!p2.ok) return;
    const s = await repo.sesion(p2.valor.token);
    expect(s?.persona).toMatchObject({ clave: "agomez", nombre: "Andrea Gómez", rol: "operaciones", rolTexto: "Operaciones" });
    expect(s?.permisos).toEqual(usuarios.agomez?.permisos);
    expect(s?.entorno).toBe("ensayo");
    expect(s?.operador).toBe("simulado");
  });

  it("401 CREDENCIALES_INVALIDAS → «credenciales» con los intentos que quedan; 423 → cuenta bloqueada", async () => {
    const r = await repo.ingresar("agomez", "");
    expect(r).toEqual({ ok: false, error: "credenciales", mensaje: "El usuario o la contraseña no coinciden. Te quedan 4 intentos." });
    api.en("POST /acceso/panel/ingreso", () => ({ estado: 423, cuerpo: errorApi("CUENTA_BLOQUEADA", "Bloqueamos el ingreso por 30 minutos después de 5 intentos fallidos.") }));
    expect(await repo.ingresar("agomez", CONTRASENA_DE_PRUEBA)).toMatchObject({ ok: false, error: "cuenta_bloqueada", mensaje: "Bloqueamos el ingreso por 30 minutos después de 5 intentos fallidos." });
  });

  it("código incorrecto o intento vencido → codigo_invalido con el mensaje del backend", async () => {
    expect(await repo.verificarCodigo("int-agomez", "000000")).toEqual({ ok: false, error: "codigo_invalido", mensaje: "El código no es correcto. Te quedan 2 intentos." });
    expect(await repo.verificarCodigo("int-nadie", "123456")).toMatchObject({ ok: false, error: "codigo_invalido", mensaje: "Vuelve a escribir tu usuario y tu contraseña." });
  });

  it("401 por inactividad: la sesión ya no sirve y motivoCierre dice «inactividad»", async () => {
    const t = await ingresar("agomez");
    expect(await repo.motivoCierre(t)).toBeNull();
    api.en("GET /usuarios/yo", () => ({ estado: 401, cuerpo: errorApi("NO_AUTENTICADO", "Cerramos tu sesión porque no hubo actividad.", { motivo: "inactividad" }) }));
    expect(await repo.sesion(t)).toBeNull();
    expect(await repo.motivoCierre(t)).toBe("inactividad");
  });

  it("una escritura que recibe el 401 por inactividad también cierra la sesión", async () => {
    const t = await ingresar("agomez");
    api.en("GET /admin/verificaciones", () => ({ estado: 401, cuerpo: errorApi("NO_AUTENTICADO", "Cerramos tu sesión porque no hubo actividad. Ingresa de nuevo para seguir.", { motivo: "inactividad" }) }));
    const r = await repo.aprobarPerfil(t, "US-200101");
    expect(r).toMatchObject({ ok: false, error: "sin_permiso", mensaje: "Cerramos tu sesión porque no hubo actividad. Ingresa de nuevo para seguir." });
    expect(await repo.motivoCierre(t)).toBe("inactividad");
  });

  it("salir cierra la sesión en la API", async () => {
    const t = await ingresar("agomez");
    await repo.salir(t);
    expect(api.llamadas.at(-1)).toMatchObject({ metodo: "DELETE", ruta: "/acceso/sesiones/actual", token: t });
    expect(await repo.sesion(t)).toBeNull();
  });

  it("el ejemplo no cierra sesiones por inactividad", async () => {
    expect(await crearRepositorioEjemplo("ensayo").motivoCierre("cualquiera")).toBeNull();
  });
});

// ───────────────────────────── Permisos, pendientes y equipo ─────────────────────────────

describe("permisos del servidor, pendientes y equipo", () => {
  it("403 SOLO_LECTURA y 403 SIN_PERMISO llegan con su mensaje", async () => {
    const tf = await ingresar("fiscal.01");
    api.en("GET /admin/verificaciones", (l) => ({ cuerpo: pagina([verificacion(1)], l) }));
    api.en("POST /admin/verificaciones/{id}/decision", (l) =>
      l.token === tf
        ? { estado: 403, cuerpo: errorApi("SOLO_LECTURA", "Tu rol es de solo lectura: no puedes cambiar nada.") }
        : { estado: 403, cuerpo: errorApi("SIN_PERMISO", "Tu rol no tiene el permiso perfiles.decidir.", { permiso: "perfiles.decidir" }) },
    );
    expect(await repo.aprobarPerfil(tf, "US-200101", { revisionConfirmada: true, nota: "x".repeat(25) })).toEqual({
      ok: false, error: "solo_lectura", mensaje: "Tu rol es de solo lectura: no puedes cambiar nada.",
    });
    const tc = await ingresar("vortiz");
    expect(await repo.aprobarPerfil(tc, "US-200101")).toEqual({ ok: false, error: "sin_permiso", mensaje: "Tu rol no tiene el permiso perfiles.decidir." });
    const s = await repo.sesion(tf);
    expect(s?.persona.rol).toBe("fiscalizacion");
  });

  it("menú y A2 salen de GET /admin/pendientes, sin pedir otras colas", async () => {
    await ingresar("agomez");
    const p: C.Pendientes = {
      A3: { pendientes: 2, vencen_hoy: 1, vencidos: 0, mas_antiguo: "2026-12-04T09:00:00-05:00" },
      A4: { pendientes: 3, vencen_hoy: null, vencidos: null, mas_antiguo: null },
      A5: { pendientes: 2, vencen_hoy: null, vencidos: null, mas_antiguo: null },
      A6: { pendientes: 4, vencen_hoy: 0, vencidos: 4, mas_antiguo: null },
      A7: { pendientes: 9, vencen_hoy: 0, vencidos: 0, mas_antiguo: null },
      aprobaciones: { pendientes: 1, vencen_hoy: null, vencidos: null, mas_antiguo: null },
      segunda_aprobacion: { personas: 2, falta: false, texto: null },
      calculado_en: AHORA,
    };
    api.en("GET /admin/pendientes", () => ({ cuerpo: p }));
    expect(await repo.pendientes()).toMatchObject({ A3: 2, A4: 3, A5: 2, A6: 4, A7: 9, A13: 0 });
    expect(api.llamadas.map((l) => l.ruta)).not.toContain("/admin/finanzas/resumen");
    expect(api.llamadas.map((l) => l.ruta)).not.toContain("/admin/tramites");
    const t = await repo.tablero(tokenPeticion as string);
    expect(t?.colas.find((c) => c.cola === "A3")).toMatchObject({ pendientes: 2, vencenHoy: 1, masAntiguo: "2026-12-04T09:00:00-05:00", riesgoAlto: null });
    expect(api.llamadas.filter((l) => l.consulta.por_pagina === "1").map((l) => l.ruta)).not.toContain("/admin/verificaciones");
  });

  it("una cola que el rol no puede ver queda sin cifra, no en cero", async () => {
    const t = await ingresar("smejia");
    const c = (await repo.tablero(t))?.colas.find((x) => x.cola === "A7");
    expect(c).toMatchObject({ conAcceso: false, pendientes: null });
  });

  it("el equipo sale de GET /admin/equipo", async () => {
    await ingresar("agomez");
    const e: C.PersonaEquipo[] = [
      { id: "u-daniel", codigo: "US-200064", usuario_panel: "dcardenas", clave: "dcardenas", nombre: "Daniel Cárdenas", correo: null, roles: ["superadministrador"], rol: "superadministrador", activo: true, ultimo_ingreso: null, segundo_factor: "activo", bloqueado_hasta: null },
    ];
    api.en("GET /admin/equipo", () => ({ cuerpo: e }));
    expect(await repo.equipo()).toEqual([{ clave: "dcardenas", nombre: "Daniel Cárdenas", iniciales: "DC", rol: "superadministrador", rolTexto: "Superadministrador" }]);
  });
});

// ───────────────────────────── A3 ─────────────────────────────

describe("A3 · perfiles", () => {
  let t: string;
  beforeEach(async () => {
    t = await ingresar("agomez");
    api.en("GET /admin/verificaciones", (l) => ({ cuerpo: pagina([verificacion(1), verificacion(2, { estado: "aprobada", riesgo: "bajo" })], l) }));
    api.en("GET /admin/bitacora/eventos", (l) => ({ cuerpo: pagina([evento(9, { accion: "verificacion.aprobada", entidad: "verificacion_identidad", entidad_id: "ver-2", rifa_codigo: null })], l) }));
    api.en("POST /admin/verificaciones/{id}/decision", (l) => {
      const c = l.cuerpo as C.app__modulos__rifadores__esquemas__DecisionVerificacion;
      if (c.motivo_codigo === "menor_de_edad" && c.permitir_nuevo_intento) {
        return { estado: 422, cuerpo: errorApi("NUEVO_INTENTO_NO_PERMITIDO", "Con este motivo no se puede permitir un nuevo intento.") };
      }
      const r: C.DecisionRespuesta = { mensaje: c.decision === "aprobar" ? "Perfil aprobado." : "Perfil rechazado.", verificacion: verificacion(1, { estado: c.decision === "aprobar" ? "aprobada" : "rechazada" }) };
      return { cuerpo: r };
    });
  });

  it("cola: el riesgo viene de la API; una sola consulta", async () => {
    const antes = api.llamadas.length;
    const c = await repo.colaPerfiles(t, {});
    expect(api.llamadas.slice(antes).filter((l) => l.ruta === "/admin/verificaciones")).toHaveLength(1);
    expect(c.pestanas).toEqual({ por_revisar: 1, aprobados: 1, rechazados: 0, todos: 2 });
    expect(c.elementos[0]).toMatchObject({ id: "US-200101", riesgo: "alto", vence: "2026-12-07T18:00:00-05:00" });
  });

  it("aprobar manda la nota y confirma_revision: true", async () => {
    const r = await repo.aprobarPerfil(t, "US-200101", { revisionConfirmada: true, nota: "Revisé la cédula y la selfie a mano." });
    expect(r).toMatchObject({ ok: true, mensaje: "Perfil aprobado.", valor: { estado: "aprobado" } });
    expect(api.escrituras().at(-1)).toMatchObject({ ruta: "/admin/verificaciones/ver-1/decision", cuerpo: { decision: "aprobar", nota: "Revisé la cédula y la selfie a mano.", confirma_revision: true } });
  });

  it("con una cara parecida, aprobar manda que son personas distintas; el detalle trae la otra cuenta", async () => {
    api.en("GET /admin/verificaciones/{id}", () => ({
      cuerpo: {
        ...verificacion(1),
        repetidas: [{
          rifador_id: "r-9", usuario_codigo: "US-200109", nombre_titular: "Marta Ruiz", tipo: "rifador", documento: "terminada en 4050", ciudad: null, creada_en: "2026-12-01T10:00:00-05:00",
          verificacion_id: "ver-9", estado: "aprobada", estado_visible: "Verificada", rifas: 1, bloqueada: false, sancionada: false, coincide: ["cara"], cara: "misma", distintas: null,
          imagenes: [{ codigo: "selfie", estado: "disponible", referencia: "ARC-9", tomada: null }],
        }],
      },
    }));
    const d = await repo.detallePerfil(t, "US-200101");
    expect(d?.repetidas).toMatchObject([{ id: "US-200109", nombre: "Marta Ruiz", coincide: ["cara"], conPerfil: true }]);
    expect(d?.repetidas?.[0]?.distintas).toBeUndefined();
    expect(d?.repetidas?.[0]?.imagenes.find((x) => x.codigo === "selfie")).toMatchObject({ disponible: true, archivo: "ARC-9" });
    await repo.aprobarPerfil(t, "US-200101", { revisionConfirmada: true, personasDistintas: true, nota: "Los llamamos: son gemelos." });
    expect(api.escrituras().at(-1)?.cuerpo).toMatchObject({ decision: "aprobar", personas_distintas: true });
  });

  it("sin las fotos no se puede aprobar y dice por qué; rechazar sigue abierto", async () => {
    const fotos = (estados: string[]) =>
      ["cedula_frente", "cedula_reverso", "selfie"].map((codigo, i) => ({ codigo, estado: estados[i], referencia: estados[i] === "disponible" ? `ARC-${i}` : null, tomada: null }));
    const razon = (detalle: string) => ({
      codigo: "RA-1", color: "amarillo", texto: "Hay una duda", accion: "pendiente", puntajes: [], razones: [{ clave: "rostro", titulo: "Rostro", color: "amarillo", detalle }],
    });
    const ver = async (estados: string[]) => {
      api.en("GET /admin/verificaciones/{id}", () => ({
        cuerpo: { ...verificacion(1), imagenes: fotos(estados), revision_automatica: razon("No quedó guardado cuando la envió: compara las fotos.") },
      }));
      return repo.detallePerfil(t, "US-200101");
    };
    const nada = await ver(["sin_foto", "sin_foto", "sin_foto"]);
    expect(nada?.acciones.find((a) => a.accion === "aprobar")?.bloqueo?.texto).toBe(
      "No puedes aprobarlo: no mandó las fotos. Si pidió videollamada, atiéndelo en Videollamadas. Si no, recházalo para que las envíe.",
    );
    expect(nada?.acciones.find((a) => a.accion === "rechazar")?.bloqueo).toBeUndefined();
    // Con «No mandó fotos» al lado, no puede pedir que las compare.
    expect(nada?.revision?.razones[0]?.detalle).toBe("No quedó guardado cuando la envió.");
    const una = await ver(["disponible", "disponible", "sin_foto"]);
    expect(una?.acciones.find((a) => a.accion === "aprobar")?.bloqueo?.texto).toMatch(/^No puedes aprobarlo: falta una foto\./);
    const todas = await ver(["disponible", "disponible", "disponible"]);
    expect(todas?.acciones.find((a) => a.accion === "aprobar")?.bloqueo).toBeUndefined();
    expect(todas?.revision?.razones[0]?.detalle).toContain("compara las fotos");
  });

  it("rechazar manda el código del panel, el detalle y permitir_nuevo_intento; el 422 llega con su mensaje", async () => {
    const r = await repo.rechazarPerfil(t, "US-200101", { codigo: "cedula_alterada", detalle: "El número de la cédula está retocado." }, { permitirNuevoIntento: false });
    expect(r.ok).toBe(true);
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ decision: "rechazar", motivo_codigo: "cedula_alterada", motivo_detalle: "El número de la cédula está retocado.", permitir_nuevo_intento: false });
    const no = await repo.rechazarPerfil(t, "US-200101", { codigo: "menor_de_edad", detalle: "La fecha de nacimiento da 17 años." }, { permitirNuevoIntento: true });
    expect(no).toEqual({ ok: false, error: "dato_invalido", mensaje: "Con este motivo no se puede permitir un nuevo intento." });
  });

  it("detalle: historial desde /admin/bitacora/eventos, sin las consultas", async () => {
    api.en("GET /admin/verificaciones/{id}", () => ({ cuerpo: { ...verificacion(1), responsable: { ...persona("u-valentina", "Valentina Ortiz"), clave: "vortiz" } } }));
    api.en("GET /admin/bitacora/eventos", (l) => ({ cuerpo: pagina([evento(10, { accion: "panel.verificacion_consultada" }), evento(9, { accion: "verificacion.aprobada" })], l) }));
    const d = await repo.detallePerfil(t, "US-200101");
    expect(d?.historial[0]).toMatchObject({ quien: "Andrea Gómez", actor: { tipo: "persona", clave: "agomez" } });
    expect(d?.historial).toHaveLength(1);
    expect(d?.responsable).toBe("vortiz");
    expect(api.llamadas.some((l) => l.ruta === "/admin/bitacora/eventos" && l.consulta.entidad_id === "ver-1")).toBe(true);
  });

  it("pasar el caso manda a quién y el motivo; el documento completo pide motivo y no lleva el número en la dirección", async () => {
    api.en("POST /admin/verificaciones/{id}/asignacion", () => ({ cuerpo: { mensaje: "Le pasaste el caso a Valentina Ortiz." } }));
    api.en("POST /admin/verificaciones/{id}/documento", () => ({ cuerpo: { tipo: "C.C.", numero: "7374448599", terminado_en: "8599", visto_en: AHORA } }));
    const m = { codigo: "fin_de_turno", detalle: "" };
    expect(await repo.pasarAOtraPersona(t, { pantalla: "A3", id: "US-200101" }, "vortiz", m)).toMatchObject({ ok: true, mensaje: "Le pasaste el caso a Valentina Ortiz." });
    expect(api.escrituras().at(-1)).toMatchObject({ ruta: "/admin/verificaciones/ver-1/asignacion", cuerpo: { responsable: "vortiz", motivo_codigo: "fin_de_turno" } });
    const ver = await repo.verDocumento(t, "US-200101", undefined as never, { codigo: "comprobar_identidad", detalle: "Comparo la foto." });
    expect(ver).toMatchObject({ ok: true, valor: { documento: "C.C. 7374448599" } });
    expect(api.escrituras().at(-1)).toMatchObject({ metodo: "POST", ruta: "/admin/verificaciones/ver-1/documento", cuerpo: { motivo_codigo: "comprobar_identidad", motivo_detalle: "Comparo la foto." } });
    expect(JSON.stringify(api.llamadas.map((l) => [l.ruta, l.consulta]))).not.toContain("7374448599");
  });

  it("pasar una rifa o un trámite va a su propia ruta", async () => {
    api.en("POST /admin/rifas/{codigo}/asignacion", () => ({ cuerpo: {} }));
    api.en("POST /admin/tramites/{codigo}/asignacion", () => ({ estado: 409, cuerpo: errorApi("YA_ES_RESPONSABLE", "Ese trámite ya lo tiene esa persona.") }));
    expect(await repo.pasarAOtraPersona(t, { pantalla: "A4", id: "RF-00170" }, "vortiz")).toMatchObject({ ok: true });
    expect(await repo.pasarAOtraPersona(t, { pantalla: "A5", id: "RF-00170" }, "vortiz")).toMatchObject({ ok: false, mensaje: "Ese trámite ya lo tiene esa persona." });
  });
});

// ───────────────────────────── A4 ─────────────────────────────

describe("A4 · revisión de rifas", () => {
  let t: string;
  beforeEach(async () => {
    t = await ingresar("agomez");
    api.en("GET /admin/rifas", (l) => ({
      cuerpo: pagina(
        [
          filaRifa("RF-00170", "en_revision"),
          filaRifa("RF-00177", "en_revision", { reglas_que_fallan: [], riesgo: "bajo" }),
          filaRifa("RF-00142", "en_venta"),
          filaRifa("RF-00160", "rechazada"),
        ],
        l,
      ),
    }));
    api.en("GET /admin/rifas/{codigo}", (l) => ({ cuerpo: detalleRifa(l.ruta.split("/").at(-1) ?? "", l.ruta.endsWith("RF-00160") ? "rechazada" : "en_revision") }));
    api.en("GET /admin/aprobaciones", (l) => ({ cuerpo: pagina([aprobacion()], l) }));
  });

  it("cola: una sola consulta con los filtros de la API y sin pedir el detalle de cada rifa", async () => {
    const antes = api.llamadas.length;
    const c = await repo.colaRevision(t, { busqueda: "Premio", loteria: "bogota", riesgo: "medio" });
    const pedidos = api.llamadas.slice(antes).filter((l) => l.ruta.startsWith("/admin/rifas"));
    expect(pedidos.map((l) => l.ruta)).toEqual(["/admin/rifas"]);
    expect(pedidos[0]?.consulta).toMatchObject({ q: "Premio", loteria: "bogota", riesgo: "medio", orden: "riesgo_y_vencimiento" });
    expect(c.pestanas).toEqual({ borradores: 0, en_venta: 1, por_revisar: 2, devueltas: 0, aprobadas: 1, rechazadas: 1 });
    expect(c.elementos[0]).toMatchObject({ id: "RF-00170", riesgo: "medio", reglasQueFallan: ["premio_minimo"], rifadorId: "US-200005", vence: "2026-12-06T10:00:00-05:00" });
    expect((await repo.colaRevision(t, { pestana: "en_venta" })).elementos.map((f) => f.id)).toEqual(["RF-00142"]);
    const rech = await repo.colaRevision(t, { pestana: "rechazadas" });
    expect(rech.elementos[0]?.reapertura).toMatchObject({ accion: "reabrir_rifa", primera: { quien: "agomez" } });
  });

  it("decidir manda los códigos de motivo", async () => {
    api.en("POST /admin/rifas/{codigo}/decision", () => ({ cuerpo: { codigo: "RF-00170", estado: "devuelta", mensaje: "Rifa devuelta. Queda en la bitácora.", motivo_codigos: ["premio_menor_40"] } satisfies C.AccionPanelSalida }));
    expect(await repo.devolverRifa(t, "RF-00170", { motivos: ["premio_menor_40", "falta_factura"], mensaje: "Sube el premio y adjunta la factura." })).toMatchObject({ ok: true, mensaje: "Rifa devuelta. Queda en la bitácora." });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ decision: "devolver", motivos: ["premio_menor_40", "falta_factura"], motivo_detalle: "Sube el premio y adjunta la factura.", observaciones: "Sube el premio y adjunta la factura." });
    await repo.rechazarRifa(t, "RF-00170", { codigo: "documentos_falsos", detalle: "La factura está alterada." });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ decision: "rechazar", motivo_codigo: "documentos_falsos", motivo_detalle: "La factura está alterada." });
  });

  it("reapertura: pedir (doble aprobación) y quien pide no aprueba (409 MISMA_PERSONA)", async () => {
    api.en("POST /admin/rifas/{codigo}/reapertura", () => ({ estado: 201, cuerpo: aprobacion() }));
    api.en("POST /admin/rifas/{codigo}/reapertura/aprobacion", () => ({ estado: 409, cuerpo: errorApi("MISMA_PERSONA", "Tú pediste este cambio: la segunda aprobación la da otra persona del equipo.") }));
    const p = await repo.pedirReapertura(t, "RF-00160", { codigo: "rechazo_por_error", detalle: "La factura sí estaba a nombre del rifador." });
    expect(p).toMatchObject({ ok: true, valor: { accion: "reabrir_rifa", motivo: { codigo: "rechazo_por_error" }, primera: { quien: "agomez" } } });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ motivo_codigo: "rechazo_por_error", motivo_detalle: "La factura sí estaba a nombre del rifador." });
    expect(await repo.aprobarReapertura(t, "RF-00160", "Revisé la apelación.")).toEqual({
      ok: false, error: "misma_persona", mensaje: "Tú pediste este cambio: la segunda aprobación la da otra persona del equipo.",
    });
    const d = await repo.detalleRevision(t, "RF-00160");
    expect(d?.acciones.find((a) => a.accion === "aprobar_reapertura")?.bloqueo?.razon).toBe("misma_persona");
    expect(d?.modo).toBe("simulado");
  });
});

// ───────────────────────────── A5 ─────────────────────────────

describe("A5 · autorizaciones", () => {
  let t: string;
  beforeEach(async () => {
    t = await ingresar("agomez");
    api.en("GET /admin/tramites", (l) => ({
      cuerpo: pagina(
        // Como la API: sin `paso`, solo los pendientes; con `paso`, ese paso.
        [tramite("RF-00241", "por_radicar", { autoriza: { clave: "loteria_bogota", nombre: "Lotería de Bogotá", texto: "la Lotería de Bogotá" } }), tramite("RF-00242", "por_registrar", { respuesta: { tipo: "autorizada", simulada: true } }), tramite("RF-00142", "autorizada")].filter(
          (x) => (l.consulta.paso ? x.paso === l.consulta.paso : x.paso !== "autorizada" && x.paso !== "negada") && (!l.consulta.q || x.rifa_codigo === l.consulta.q),
        ),
        l,
      ),
    }));
    api.en("GET /admin/rifas/{codigo}", (l) => ({ cuerpo: detalleRifa(l.ruta.split("/").at(-1) ?? "", "aprobada") }));
  });

  it("cola desde GET /admin/tramites, agrupada por paso", async () => {
    const c = await repo.colaAutorizaciones(t, { modo: "simulado" });
    expect(c.pestanas).toEqual({ pendientes: 2, por_registrar: 1, por_radicar: 1, esperando: 0, autorizadas: 1, negadas: 0 });
    expect(api.llamadas.filter((l) => l.ruta === "/admin/tramites").at(-1)?.consulta).toMatchObject({ modo: "simulado" });
    expect(c.elementos.map((f) => [f.id, f.paso])).toEqual([["RF-00241", "por_radicar"], ["RF-00242", "respuesta_por_registrar"]]);
    expect(c.elementos.map((f) => f.autoriza)).toEqual([{ clave: "loteria_bogota", nombre: "Lotería de Bogotá" }, undefined]);
    const aut = await repo.colaAutorizaciones(t, { pestana: "autorizadas" });
    expect(aut.elementos.map((f) => [f.id, f.paso])).toEqual([["RF-00142", "autorizada"]]);
    expect(api.llamadas.some((l) => l.ruta === "/admin/tramites" && l.consulta.paso === "autorizada" && l.consulta.por_pagina === "100")).toBe(true);
    const d = await repo.detalleTramite(t, "RF-00242");
    expect(d?.acciones.map((a) => a.accion)).toContain("registrar_respuesta");
    expect(d?.respuesta).toMatchObject({ tipo: "autorizada", simulada: true });
  });

  it("cada documento guardado lleva su referencia para abrirlo; un nombre suelto no", async () => {
    const base = detalleRifa("RF-00241", "aprobada");
    api.en("GET /admin/rifas/{codigo}", () => ({
      cuerpo: {
        ...base,
        evidencias: base.evidencias.map((e) => ({ ...e, archivo_ref: "ARC-FACTURA" })),
        rifador: { ...base.rifador, certificado_ref: "ARC-CERTIFICADO" },
      },
    }));
    const d = await repo.detalleTramite(t, "RF-00241");
    const archivoDe = (codigo: string) => d?.documentos.find((x) => x.codigo === codigo)?.archivo;
    expect([archivoDe("factura"), archivoDe("certificado"), archivoDe("poliza")]).toEqual(["ARC-FACTURA", "ARC-CERTIFICADO", undefined]);
  });

  it("radicar en ensayo espera la respuesta; registrar la respuesta, simular y desistir", async () => {
    api.en("POST /admin/rifas/{codigo}/radicacion", () => ({ cuerpo: { codigo: "RF-00241", estado: "radicada", mensaje: "Rifa radicada.", radicado: "RAD-SIM-2" } satisfies C.AccionPanelSalida }));
    api.en("POST /admin/rifas/{codigo}/respuesta-operador", () => ({ cuerpo: { codigo: "RF-00242", estado: "autorizada", mensaje: "Respuesta registrada: autorizada.", tramite: tramite("RF-00242", "autorizada") } satisfies C.AccionTramiteSalida }));
    api.en("POST /ensayo/operador/{codigo}/respuesta", () => ({ cuerpo: { codigo: "RF-00241", estado: "radicada", mensaje: "Respuesta simulada.", tramite: tramite("RF-00241", "por_registrar") } satisfies C.AccionTramiteSalida }));
    api.en("POST /admin/rifas/{codigo}/desistimiento", () => ({ cuerpo: { codigo: "RF-00241", estado: "devuelta", mensaje: "Desististe del trámite." } satisfies C.AccionPanelSalida }));
    const r = await repo.radicar(t, "RF-00241");
    expect(r).toMatchObject({ ok: true, mensaje: "Rifa radicada." });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ esperar_respuesta: true });
    const propio = await repo.radicar(t, "RF-00241", { radicado: "RAD-2026-00001", fecha: "2026-12-04T09:00:00-05:00", comprobante: { nombre: "comprobante.pdf", peso: "" } });
    expect(propio.ok).toBe(true);
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ radicado: "RAD-2026-00001", fecha: "2026-12-04T09:00:00-05:00", comprobante_ref: "comprobante.pdf" });
    const reg = await repo.registrarRespuesta(t, "RF-00242", { tipo: "autorizada", numero: "Res. 0001 de 2026", fechaResolucion: "2026-12-04", vigenteHasta: "2027-03-31" });
    expect(reg).toMatchObject({ ok: true, valor: { paso: "autorizada" } });
    expect(api.escrituras().at(-1)?.cuerpo).toMatchObject({ tipo: "autorizada", numero: "Res. 0001 de 2026", fecha_resolucion: "2026-12-04", vigente_hasta: "2027-03-31" });
    await repo.registrarRespuesta(t, "RF-00242", { tipo: "con_observaciones", observacion: "Falta el reglamento.", motivo: { codigo: "reglamento", detalle: "El reglamento no está firmado." } });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ tipo: "con_observaciones", observacion: "Falta el reglamento.", motivo_codigo: "reglamento", motivo_detalle: "El reglamento no está firmado." });
    const sim = await repo.simularRespuesta(t, "RF-00241", { tipo: "autorizada", demoraDias: 5 });
    expect(sim).toMatchObject({ ok: true, valor: { paso: "respuesta_por_registrar" } });
    expect(api.escrituras().at(-1)).toMatchObject({ ruta: "/ensayo/operador/RF-00241/respuesta", cuerpo: { tipo: "autorizada", demora_dias: 5, registrar: false } });
    const des = await repo.desistirTramite(t, "RF-00241", { codigo: "rifador_retiro", detalle: "El rifador retiró la rifa por escrito." });
    expect(des).toMatchObject({ ok: true, mensaje: "Desististe del trámite." });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ motivo_codigo: "rifador_retiro", motivo_detalle: "El rifador retiró la rifa por escrito." });
  });
});

// ───────────────────────────── A6 ─────────────────────────────

describe("A6 · sorteos", () => {
  let t: string;
  let sorteo: C.SorteoDetalle;
  beforeEach(async () => {
    t = await ingresar("dcardenas");
    sorteo = sorteoDetalle();
    api.en("GET /admin/sorteos", (l) => ({ cuerpo: pagina([resumenDe(sorteo)], l) }));
    api.en("GET /admin/sorteos/{id}", () => ({ cuerpo: sorteo }));
    api.en("GET /admin/rifas", (l) => ({ cuerpo: pagina([], l) }));
    api.en("GET /admin/rifas/{codigo}", () => ({ cuerpo: detalleRifa("RF-00245", "ventas_cerradas") }));
  });

  it("calendario desde GET /admin/sorteos/calendario", async () => {
    const dias: C.DiaCalendario[] = [{ fecha: "2026-11-26", sorteos: 1, por_confirmar: 1, por_capturar: 0, rifas_en_venta: 1 }];
    api.en("GET /admin/sorteos/calendario", () => ({ cuerpo: dias }));
    const cal = await repo.calendarioSorteos(t, "2026-11");
    expect(cal?.semanas.flat().find((d) => d.fecha === "2026-11-26")).toMatchObject({ sorteos: 2, porConfirmar: true, delMes: true });
    expect(api.llamadas.find((l) => l.ruta === "/admin/sorteos/calendario")?.consulta).toEqual({ mes: "2026-11" });
  });

  it("detalle: número y fecha del sorteo de la lotería, comprador con su código y vendidos", async () => {
    const d = await repo.detalleSorteo(t, "RF-00245");
    expect(d?.fuentes[1]).toMatchObject({ numeroSorteo: "2871", fechaSorteo: "2026-11-26", quien: "jtorres" });
    expect(d?.ganador).toMatchObject({ numero: "0090", comprador: { id: "US-200078", alias: "diana.s" }, valor: 150_000 });
    expect(d?.resultado).toEqual({ premio: { numero: "5290", serie: "531" }, cifras: 2, numero: "0090" });
    expect(d?.vendidos).toBe(30);
    expect(d?.acciones.map((a) => a.accion)).toEqual(expect.arrayContaining(["confirmar", "pedir_nueva_captura"]));
  });

  it("capturar manda número, serie, número y fecha del sorteo; pedir nueva captura", async () => {
    api.en("POST /admin/sorteos/{id}/capturas", () => ({ cuerpo: sorteo }));
    api.en("POST /admin/sorteos/{id}/pedidos-captura", () => ({ cuerpo: { ...sorteo, mensaje: "Pediste una nueva captura de la fuente 2." } }));
    const r = await repo.capturarFuente(t, "RF-00245", 1, { tipo: "Sitio oficial", premio: { numero: "5290", serie: "531" }, numeroSorteo: "2871", fechaSorteo: "2026-11-26", evidencia: { nombre: "f1.pdf", peso: "" } });
    expect(r).toMatchObject({ ok: true, valor: { fuente: 1, numeroSorteo: "2871" } });
    expect(api.escrituras().at(-1)).toMatchObject({
      ruta: "/admin/sorteos/sor-1/capturas",
      cuerpo: { fuente: 1, nombre_fuente: "Sitio oficial", numero_premio_mayor: "5290", serie: "531", evidencia_ref: "f1.pdf", numero_sorteo_loteria: "2871", fecha_sorteo_loteria: "2026-11-26" },
    });
    const n = await repo.pedirNuevaCaptura(t, "RF-00245", 2, "La serie del boletín no se lee bien.");
    expect(n).toEqual({ ok: true, valor: undefined, mensaje: "Pediste una nueva captura de la fuente 2." });
    expect(api.escrituras().at(-1)).toMatchObject({ ruta: "/admin/sorteos/sor-1/pedidos-captura", cuerpo: { fuente: 2, nota: "La serie del boletín no se lee bien." } });
  });

  it("pedir la confirmación: se elige a otra persona y el sorteo sigue sin confirmar", async () => {
    const pueden = [persona("u-daniel", "Daniel Cárdenas"), persona("u-sofia", "Sofía Lara")];
    sorteo = { ...sorteo, pueden_confirmar: pueden } as C.SorteoDetalle;
    const antes = await repo.detalleSorteo(t, "RF-00245");
    // Nadie se lo pide a sí mismo.
    expect(antes?.aQuienPedir).toEqual([{ id: "u-sofia", nombre: "Sofía Lara" }]);
    expect(antes?.acciones.map((a) => a.accion)).toContain("pedir_confirmacion");
    api.en("POST /admin/sorteos/{id}/pedidos-confirmacion", () => {
      sorteo = { ...sorteo, pedido_confirmacion: { responsable: pueden[1], pedido_por: persona("u-julian", "Julián Torres"), pedido_en: AHORA, nota: "Antes de las 6." } } as C.SorteoDetalle;
      return { cuerpo: sorteo };
    });
    expect(await repo.pedirConfirmacion(t, "RF-00245", "u-sofia", " Antes de las 6. ")).toMatchObject({ ok: true, mensaje: "Le pedimos a Sofía Lara que confirme. El sorteo sigue sin confirmar." });
    expect(api.escrituras().at(-1)).toMatchObject({ ruta: "/admin/sorteos/sor-1/pedidos-confirmacion", cuerpo: { responsable: "u-sofia", nota: "Antes de las 6." } });
    const d = await repo.detalleSorteo(t, "RF-00245");
    expect(d?.pedidoConfirmacion).toBeDefined();
    expect(d?.separacion.confirmo).toBeUndefined();
  });

  it("corrección con doble aprobación: pedir, quien pide no aprueba, aprobar y rechazar", async () => {
    sorteo = sorteoDetalle({ estado: "confirmado", rifa_estado: "sorteada", separacion: { ...sorteoDetalle().separacion, confirmo: persona("u-daniel", "Daniel Cárdenas"), puedes_pedir_correccion: true, razon_correccion: null } });
    const ap = aprobacion({ codigo: "DA-00002", accion: "sorteo.corregir", objeto_tipo: "sorteo", objeto_id: "sor-1", rifa_codigo: "RF-00245", datos: { fuentes: [{ fuente: 1, nombre_fuente: "Fe de erratas", numero_premio_mayor: "5291", serie: "531", evidencia_ref: "e1.pdf" }, { fuente: 2, nombre_fuente: "Boletín corregido", numero_premio_mayor: "5291", serie: "531", evidencia_ref: "e2.pdf" }], antes: { numero_premio_mayor: "5290", serie: "531", numero_ganador: "0090" }, despues: { numero_premio_mayor: "5291", serie: "531", numero_ganador: "0091" } } });
    api.en("POST /admin/sorteos/{id}/correccion", () => ({ estado: 201, cuerpo: ap }));
    api.en("POST /admin/sorteos/{id}/correccion/aprobacion", (l) =>
      l.token === t ? { estado: 409, cuerpo: errorApi("MISMA_PERSONA", "Tú pediste este cambio: la segunda aprobación la da otra persona del equipo.") } : { cuerpo: { ...ap, estado: "aprobada" } },
    );
    api.en("POST /admin/sorteos/{id}/correccion/rechazo", () => ({ cuerpo: { ...ap, estado: "rechazada" } }));
    api.en("GET /admin/aprobaciones/{id}", () => ({ cuerpo: ap }));
    const fuente = (n: string, tipo: string) => ({ tipo, premio: { numero: n, serie: "531" }, numeroSorteo: "", fechaSorteo: "", evidencia: { nombre: `${tipo}.pdf`, peso: "" }, quien: "jtorres" as const });
    const p = await repo.pedirCorreccionResultado(t, "RF-00245", { codigo: "fe_de_erratas", detalle: "La lotería publicó una fe de erratas." }, [fuente("5291", "Fe de erratas"), fuente("5291", "Boletín corregido")]);
    expect(p).toMatchObject({ ok: true, valor: { accion: "corregir_resultado" } });
    expect(api.escrituras().at(-1)?.cuerpo).toMatchObject({ motivo_codigo: "fe_de_erratas", fuentes: [{ fuente: 1, numero_premio_mayor: "5291" }, { fuente: 2, nombre_fuente: "Boletín corregido" }] });
    expect(await repo.aprobarCorreccionResultado(t, "RF-00245", { nota: "Revisado.", revisoEvidencias: true })).toMatchObject({ ok: false, error: "misma_persona" });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ nota: "Revisado.", reviso_evidencias: true });
    const otra = await ingresar("vortiz");
    expect(await repo.aprobarCorreccionResultado(otra, "RF-00245", { nota: "Revisé la fe de erratas.", revisoEvidencias: true })).toMatchObject({ ok: true });
    expect(await repo.rechazarCorreccionResultado(otra, "RF-00245", { codigo: "evidencia_no_muestra", detalle: "La evidencia no muestra el cambio." })).toMatchObject({ ok: true });
    // Detalle con la corrección pendiente: la segunda aprobación queda bloqueada para quien la pidió.
    sorteo = { ...sorteo, correccion_pendiente: true, correccion: { id: "ap-1", codigo: "DA-00002", estado: "pendiente", pedida_por: persona("u-daniel", "Daniel Cárdenas"), pedida_en: AHORA, motivo_codigo: "fe_de_erratas", motivo_detalle: "La lotería publicó una fe de erratas." } };
    const d = await repo.detalleSorteo(t, "RF-00245");
    expect(d?.correccion?.despues).toMatchObject({ numero: "0091", premio: { numero: "5291" } });
    expect(d?.acciones.find((a) => a.accion === "aprobar_correccion")?.bloqueo?.razon).toBe("misma_persona");
    expect(d?.falta).toEqual({ tipo: "correccion", aprobacion: 1 });
  });
});

// ───────────────────────────── A7, A10, A11 ─────────────────────────────

describe("A10 bitácora · A11 configuración", () => {
  it("A10: /eventos paginado con filtros, detalle por id y exportación CSV", async () => {
    const t = await ingresar("agomez");
    api.en("GET /admin/bitacora/eventos", (l) => ({ cuerpo: pagina([evento(3), evento(2), evento(1, { actor: null, actor_id: null, actor_rol: "sistema", accion: "semilla.cargada", rifa_codigo: null })], l) }));
    api.en("GET /admin/bitacora/eventos/{id}", () => ({ cuerpo: { ...evento(2), huella_anterior: "a".repeat(64) } satisfies C.EventoDetalle }));
    api.en("POST /admin/bitacora/exportaciones", () => ({
      bytes: new TextEncoder().encode("\ufeffcodigo,ocurrido_en\r\nBT-0000003,x\r\nBT-0000002,x\r\n"),
      cabeceras: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="clover-bitacora-2026-12-04.csv"', "X-Filas": "2" },
    }));
    const r = await repo.bitacoraTabla(t, { rifa: "RF-00170", quien: "agomez", desde: "2026-12-01", pagina: 1, porPagina: 2 });
    if (!r.ok) throw new Error(r.mensaje);
    expect(api.llamadas.filter((l) => l.ruta === "/admin/bitacora/eventos").at(-1)?.consulta).toMatchObject({ rifa_codigo: "RF-00170", quien: "agomez", desde: "2026-12-01T00:00:00-05:00", pagina: "1", por_pagina: "2" });
    expect(r.valor.filas.total).toBe(3);
    expect(r.valor.filas.elementos[0]).toMatchObject({ id: "BT-0000003", responsable: "Andrea Gómez", responsableDetalle: "Operaciones", accion: "Devolvió la rifa al rifador", rifa: { id: "RF-00170" }, origen: "persona" });
    // Los filtros van al servidor, y cada uno admite varios valores (el nombre se repite).
    await repo.bitacoraTabla(t, { tipos: ["entrega", "sorteo"], origenes: ["persona"] });
    expect(direcciones.at(-1)).toContain("tipo=entrega&tipo=sorteo");
    expect(direcciones.at(-1)).toContain("origen=persona");
    const reg = await repo.registroBitacora(t, "BT-0000002");
    expect(reg).toMatchObject({ ok: true, valor: { id: "BT-0000002", anterior: "BT-0000001", actor: { tipo: "persona", clave: "agomez" }, usuario: "US-200000" } });
    expect(api.llamadas.at(-1)?.ruta).toBe("/admin/bitacora/eventos/2");
    const x = await repo.exportarBitacora(t, { formato: "csv", desde: "2026-12-01", hasta: "2026-12-04", filtros: { rifa: "RF-00170" } });
    expect(x).toMatchObject({ ok: true, valor: { registros: 2, pidio: "agomez", tipoContenido: "text/csv; charset=utf-8" } });
    expect(api.escrituras().at(-1)?.cuerpo).toMatchObject({ formato: "csv", desde: "2026-12-01T00:00:00-05:00", hasta: "2026-12-04T23:59:59-05:00", filtros: { rifa_codigo: "RF-00170" } });
  });

  /** `GET /admin/configuracion`: lo que el panel lee de ahí. */
  const conf = (extra: Record<string, unknown> = {}) => ({
    vigente_desde: "2026-12-01T00:00:00-05:00", pendientes: [], programados: [], tamanos: [], categorias: [], categorias_prohibidas: [], equipo: [],
    loterias: [{ codigo: "bogota", dia_semana: 3, hora_sorteo: "23:00", habilitada: true, rifas_abiertas: 2, resultados_url: "https://loteria.example/resultados" }],
    parametros: [
      { clave: "pasarela_pb", unidad: "pb", valor: 290, descripcion: "Pasarela.", pendiente: { codigo: "DA-00009" } },
      { clave: "piso_pb", unidad: "pb", valor: 3000, descripcion: "Piso del premio." },
    ],
    matriz: { ...PERMISOS_POR_ROL, finanzas: ["configuracion.proponer", "bitacora.ver"] },
    puedes: { proponer: true, editar: true, aprobar: true },
    ...extra,
  });
  const cambio = (codigo: string, datos: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
    codigo, accion: `configuracion.${String(datos.seccion)}`, estado: "pendiente", motivo: { codigo: "tarifa_proveedor", detalle: "La pasarela subió la tarifa." }, datos,
    primera: { quien: { clave: "crios", nombre: "Camila Ríos" }, cuando: AHORA }, segunda: null, puedes_aprobar: true, puedes_rechazar: true, razon: null, ...extra,
  });
  const historial = () => {
    api.en("GET /admin/configuracion/historial", (l) => ({ cuerpo: pagina([], l) }));
    api.en("GET /admin/ventas/suspension", () => ({ cuerpo: { suspendidas: false, reanudacion: null, puedes_suspender: true, puedes_reanudar: true } }));
  };

  it("A11: proponer un cambio va a /admin/configuracion/cambios (en puntos básicos); aprobar y rechazar", async () => {
    const t = await ingresar("dcardenas");
    const ap = cambio("DA-00009", { seccion: "parametro", objeto: "pasarela_pb", antes: 290, valor: 310 });
    api.en("GET /admin/configuracion", () => ({ cuerpo: conf() }));
    api.en("POST /admin/configuracion/cambios", () => ({ estado: 201, cuerpo: ap }));
    api.en("POST /admin/aprobaciones/{id}/aprobacion", () => ({ cuerpo: { ...ap, estado: "aprobada" } }));
    api.en("POST /admin/aprobaciones/{id}/rechazo", () => ({ cuerpo: { ...ap, estado: "rechazada" } }));
    const r = await repo.proponerCambioConfiguracion(t, { objeto: { tipo: "ajuste", clave: "pasarela" }, nuevo: 3.1, vigenteDesde: "2027-01-01", motivo: { codigo: "tarifa_proveedor", detalle: "La pasarela subió la tarifa." } });
    expect(r).toMatchObject({ ok: true, valor: { id: "DA-00009", objeto: { tipo: "ajuste", clave: "pasarela" }, nuevo: 3.1, anterior: 2.9, estado: "pendiente" } });
    expect(api.escrituras().at(-1)?.cuerpo).toMatchObject({ seccion: "parametro", objeto: "pasarela_pb", cambio: { valor: 310 }, motivo_codigo: "tarifa_proveedor", motivo_detalle: "La pasarela subió la tarifa." });
    expect(await repo.aprobarCambioConfiguracion(t, "DA-00009" as never, { leido: true })).toMatchObject({ ok: true, valor: { estado: "aprobado" } });
    expect(await repo.rechazarCambioConfiguracion(t, "DA-00009" as never, { codigo: "otro", detalle: "No hay comunicado todavía." })).toMatchObject({ ok: true, valor: { estado: "rechazado" } });
  });

  it("A11: matriz, loterías y cambios pendientes salen de GET /admin/configuracion", async () => {
    const t = await ingresar("dcardenas");
    historial();
    api.en("GET /admin/configuracion", () => ({
      cuerpo: conf({
        pendientes: [
          cambio("DA-00009", { seccion: "parametro", objeto: "pasarela_pb", antes: 290, valor: 310 }),
          cambio("DA-00010", { seccion: "parametro", objeto: "piso_pb", antes: 3000, valor: 2550 }, { puedes_aprobar: false, puedes_rechazar: false, razon: "Tú pediste este cambio: la segunda aprobación la da otra persona del equipo." }),
          cambio("DA-00011", { seccion: "loteria", objeto: "bogota", antes: { resultados_url: null }, cambio: { resultados_url: "https://loteria.example/r" } }),
        ],
      }),
    }));
    const c = await repo.configuracion(t);
    if (!c.ok) throw new Error(c.mensaje);
    expect(c.valor.matriz.find((f) => f.codigo === "porcentajes")?.valores).toMatchObject({ finanzas: "proponer", superadministrador: "si", operaciones: "no" });
    expect(c.valor.ajustes.find((a) => a.clave === "pasarela")).toMatchObject({ valor: 2.9, pendiente: "DA-00009" });
    expect(c.valor.loterias[0]).toMatchObject({ loteria: "bogota", dia: "jueves", cuantasAbiertas: 2, paginaResultados: "https://loteria.example/resultados" });
    expect(c.valor.acciones.proponer).toBe(true);
    expect(c.valor.acciones.cambios["DA-00009" as never]).toEqual({ aprobar: true, rechazar: true });
    expect(c.valor.acciones.cambios["DA-00010" as never]).toEqual({ aprobar: { razon: "propusiste_el_cambio" }, rechazar: { razon: "propusiste_el_cambio" } });
    expect(c.valor.cambios.find((x) => x.id === "DA-00010")).toMatchObject({ nombre: "Piso del premio", anterior: "30 %", nuevo: "25,5 %" });
    expect(c.valor.cambios.find((x) => x.id === "DA-00011")).toMatchObject({ nombre: "Lotería de Bogotá · Página de resultados", anterior: "Sin página", nuevo: "https://loteria.example/r" });
  });

  it("A11: la página de resultados de una lotería se pide con su enlace", async () => {
    const t = await ingresar("dcardenas");
    api.en("POST /admin/configuracion/cambios", () => ({ estado: 201, cuerpo: cambio("DA-00012", {}) }));
    expect(await repo.proponerCambioLoteria(t, "bogota", { pagina: "https://loteria.example/r" }, { codigo: "otro", detalle: "Es la página oficial." })).toMatchObject({ ok: true });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ seccion: "loteria", objeto: "bogota", cambio: { resultados_url: "https://loteria.example/r" }, motivo_codigo: "otro", motivo_detalle: "Es la página oficial." });
  });
});

// ───────────────────────────── Lo que no cubre la API ─────────────────────────────

describe("archivos con la marca (docs/documentos.md)", () => {
  /** Todos los valores de byte: si algo los lee como texto, los mayores de 127 se dañan. */
  const conFirma = (firma: string) => new Uint8Array([...new TextEncoder().encode(firma), ...Array.from({ length: 256 }, (_, i) => i)]);
  const rango = { desde: "2026-10-01", hasta: "2026-12-04" };
  const EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  it("bitácora en PDF: bytes intactos hasta la respuesta, nombre de la cabecera y huella de los bytes", async () => {
    const t = await ingresar("agomez");
    const pdf = conFirma("%PDF-1.7");
    api.en("POST /admin/bitacora/exportaciones", () => ({
      bytes: pdf, cabeceras: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="clover-bitacora-2026-12-04.pdf"', "X-Filas": "57" },
    }));
    const x = await repo.exportarBitacora(t, { formato: "pdf", ...rango });
    if (!x.ok) throw new Error(x.mensaje);
    expect(x.valor).toMatchObject({ nombre: "clover-bitacora-2026-12-04.pdf", tipoContenido: "application/pdf", registros: 57, huella: createHash("sha256").update(pdf).digest("hex") });
    expect(api.escrituras().at(-1)?.cuerpo).toMatchObject({ formato: "pdf" });
    const res = respuestaArchivo(x.valor);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(pdf);
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="clover-bitacora-2026-12-04.pdf"');
  });

  it("reporte de A12 en Excel por POST /fiscalizacion/exportaciones, con X-Huella, X-Filas y X-Exportacion", async () => {
    const t = await ingresar("fiscal.01");
    const xlsx = conFirma("PK");
    api.en("POST /fiscalizacion/exportaciones", () => ({
      bytes: xlsx,
      cabeceras: {
        "Content-Type": EXCEL, "Content-Disposition": 'attachment; filename="clover-reporte-rifas-2026-10-01-2026-12-04.xlsx"',
        "X-Huella": "e".repeat(64), "X-Filas": "13", "X-Exportacion": "EX-00012",
      },
    }));
    const x = await repo.exportarFiscalizacion(t, { reporte: "rifas", formato: "xlsx", ...rango, filtros: { loteria: "boyaca", busqueda: "moto" } });
    expect(x).toMatchObject({ ok: true, valor: { nombre: "clover-reporte-rifas-2026-10-01-2026-12-04.xlsx", tipoContenido: EXCEL, contenido: xlsx, registros: 13, huella: "e".repeat(64), exportacion: "EX-00012" } });
    expect(api.escrituras().at(-1)?.cuerpo).toEqual({ reporte: "rifas", formato: "xlsx", ...rango, loteria: "boyaca", q: "moto" });
  });

  it("PDF_MUY_LARGO llega con el mensaje del servidor", async () => {
    const t = await ingresar("fiscal.01");
    const mensaje = "Son 3.120 registros y en PDF caben 2.000. Expórtalo en Excel o acota las fechas.";
    api.en("POST /fiscalizacion/exportaciones", () => ({ estado: 422, cuerpo: errorApi("PDF_MUY_LARGO", mensaje) }));
    expect(await repo.exportarFiscalizacion(t, { reporte: "ventas", formato: "pdf", ...rango })).toMatchObject({ ok: false, mensaje });
  });

  it("el acta y los demás comprobantes bajan del archivo que da la ficha", async () => {
    const t = await ingresar("fiscal.01");
    const pdf = conFirma("%PDF-1.7");
    api.en("GET /fiscalizacion/rifas/{codigo}/acta.pdf", () => ({
      bytes: pdf, cabeceras: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="clover-acta-resultado-rf-00144.pdf"' },
    }));
    const ACTA = { tipo: "acta_resultado", nombre: "Acta", fecha: "2026-10-08T11:20:00-05:00", disponible: true, referencia: "AC-1", archivo: "/fiscalizacion/rifas/RF-00144/acta.pdf" };
    api.en("GET /fiscalizacion/rifas/{codigo}", () => ({ cuerpo: { comprobantes: [ACTA] } }));
    expect(await repo.descargarComprobante(t, "RF-00144", "acta_resultado")).toMatchObject({ ok: true, valor: { nombre: "clover-acta-resultado-rf-00144.pdf", contenido: pdf } });
    api.en("GET /fiscalizacion/rifas/{codigo}", () => ({ cuerpo: { comprobantes: [{ tipo: "pago_derechos", nombre: "Pago", fecha: "2026-10-08T11:20:00-05:00", disponible: true, referencia: "MV-1", archivo: null }] } }));
    expect(await repo.comprobanteFiscal(t, "RF-00144", "pago_derechos")).toMatchObject({ ok: true, valor: { disponible: true, fecha: "2026-10-08" } });
    // Sin archivo en el servidor: se dice, y no se arma uno.
    expect(await repo.descargarComprobante(t, "RF-00144", "pago_derechos")).toMatchObject({ ok: false });
    expect(await repo.descargarComprobante(t, "RF-00144", "acta_entrega")).toMatchObject({ ok: false, error: "no_encontrado" });
  });

  it("lo que el servidor no entrega lo dice; no sale un archivo de ejemplo", async () => {
    const t = await ingresar("agomez");
    const noEsta = { ok: false, error: "no_encontrado" };
    expect(await repo.descargarCortePasarela(t)).toMatchObject(noEsta);
    expect(await repo.exportarPartidas(t, "RF-00151")).toMatchObject(noEsta);
  });
});

describe("con la API nunca se mezclan datos de ejemplo", () => {
  it("lo que no tiene ruta dice que no está disponible y no llama al servidor", async () => {
    const t = await ingresar("agomez");
    const antes = api.llamadas.length;
    expect(await repo.pedirSaldoDerechos(t, {} as never, {} as never)).toMatchObject({ ok: false });
    expect(api.llamadas.slice(antes)).toHaveLength(0);
  });

  it("si el servidor no responde la cola, no salen filas inventadas", async () => {
    const t = await ingresar("agomez");
    await expect(Promise.resolve(repo.colaVideos(t, {})).then((x) => x.elementos)).rejects.toBeTruthy();
  });

  it("todas las rutas que llama el repositorio están en el contrato", async () => {
    const t = await ingresar("agomez");
    api.en("GET /admin/pendientes", () => ({ cuerpo: { A3: { pendientes: 0, vencen_hoy: 0, mas_antiguo: null }, A4: { pendientes: 0, vencen_hoy: 0, mas_antiguo: null }, A5: { pendientes: 0, vencen_hoy: 0, mas_antiguo: null }, A6: { pendientes: 0, vencen_hoy: 0, mas_antiguo: null }, A7: { pendientes: 0, vencen_hoy: 0, mas_antiguo: null }, aprobaciones: { pendientes: 0, vencen_hoy: 0, mas_antiguo: null }, segunda_aprobacion: { personas: 2, falta: false, texto: null }, calculado_en: AHORA } satisfies C.Pendientes }));
    for (const ruta of ["/admin/verificaciones", "/admin/rifas", "/admin/sorteos", "/admin/tramites", "/admin/bitacora/eventos", "/admin/aprobaciones"]) {
      api.en(`GET ${ruta}`, (l) => ({ cuerpo: pagina([], l) }));
    }
    api.en("GET /admin/sorteos/calendario", () => ({ cuerpo: [] }));
    await repo.pendientes();
    await repo.colaPerfiles(t, {});
    await repo.colaRevision(t, { pestana: "rechazadas" });
    await repo.colaAutorizaciones(t, {});
    await repo.colaSorteos(t, {});
    await repo.calendarioSorteos(t, "2026-12");
    await repo.bitacoraTabla(t, {});
    await repo.salir(t);
    const fuera = api.llamadas.filter((l) => !enContrato(l.metodo, l.ruta)).map((l) => `${l.metodo} ${l.ruta}`);
    expect(fuera).toEqual([]);
  });
});
