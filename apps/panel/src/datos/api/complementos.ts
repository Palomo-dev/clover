/**
 * Lo que una pantalla ya aprobada necesitaba y solo tiene el servidor: premios y retiro de un video, preguntas,
 * la conversación reportada, escribir en un caso, bloqueos de cuentas, territorio autorizado, reintento de una
 * devolución, corte de la pasarela, premios entregados, inicio y fin de la transmisión, el orden de Descubrir,
 * correos bloqueados y la señal de riesgo del asistente.
 */
import { createHash } from "node:crypto";
import type { ClavePersona, Fecha, IdRifa, IdUsuario, Resultado, Riesgo } from "../tipos/comun";
import type {
  AlcanceTerritorio, AprendidoDeTodos, BloqueoCuenta, ClavePeso, ContenidoVideo, CuentaRegistrada, DatoContenido, EstadoPremioVideo, FilaLibroComisiones, FilaLibroDerechos, FiltroLibro, Invitado, LecturaMedida, LibroFinanzas, LugarElegible, OpcionContenido, PremioReportado, PremiosVideo, PruebaOrden, RepositorioComplementos, RifaLibro, RiesgoAsistente, VideoEjemplo,
} from "../tipos/servidor";
import { AVISO_TIPO_VIDEO, avisoCorreccion, CLAVES_PESO, NOMBRE_PESO } from "../tipos/servidor";
import { clavePersona, falla, fecha, fechaHora, hecho, leido, lista, motivoApi, numero, obj, r, si, texto, textos, type J, type Nucleo } from "./comun";
import { estadoRifa } from "./mapeo";
import { hiloDe } from "./moderacion";
import { giroDe, subir } from "./respaldos";
import { sugerenciaDe } from "./rifas";

const ESTADO_PREMIO: EstadoPremioVideo[] = ["reconocido", "por_confirmar", "confirmado", "no_aparece", "sin_analizar"];

const ORIGENES = ["declarado", "reconocido", "persona"] as const;
const opcionesDe = (v: unknown): OpcionContenido[] => lista(v).map((o) => ({ codigo: texto(o.codigo) ?? "", nombre: texto(o.nombre) ?? "" }));

const LECTURAS: LecturaMedida[] = ["mejor", "peor", "igual", "faltan_datos"];
const FINES = ["tiempo", "equipo", "cambio_de_pesos"] as const;

/** «día 9»: cuántos días completos lleva, más el de hoy. */
function diaDe(empezo: string | undefined): number | undefined {
  const ms = empezo ? Date.now() - Date.parse(empezo) : NaN;
  return ms >= 0 ? Math.floor(ms / 86_400_000) + 1 : undefined;
}

function aprendidoDe(x: J | null | undefined): AprendidoDeTodos | undefined {
  if (!x) return undefined;
  return {
    estado: (["sin_mejora", "listo"] as const).find((e) => e === x.estado) ?? "faltan_datos",
    personasAyer: numero(x.personas_ayer) ?? 0,
    minimo: numero(x.minimo_personas) ?? 0,
    noches: lista(x.noches).map((n) => ({ fecha: fechaHora(n.fecha) ?? "", hoyPb: numero(n.hoy_pb) ?? 0, aprendidoPb: numero(n.aprendido_pb) ?? 0, personas: numero(n.personas) ?? 0, gana: n.gana === true })),
  };
}

function pruebaOrdenDe(x: J | null | undefined): PruebaOrden | undefined {
  if (!x) return undefined;
  const pesosDe = (v: unknown) => Object.fromEntries(CLAVES_PESO.map((k) => [k, numero(obj(v)?.[k]) ?? 0])) as Record<ClavePeso, number>;
  return {
    activa: x.estado === "activa",
    ...(x.con_lo_aprendido === true ? { conLoAprendido: true } : {}),
    ...si("dia", diaDe(texto(x.empezo_en))),
    pesos: pesosDe(x.pesos),
    pesosDeHoy: pesosDe(x.pesos_de_hoy),
    partePb: numero(x.parte_pb) ?? 0,
    termina: fechaHora(x.termina_en) ?? "",
    ...si("termino", fechaHora(x.termino_en)),
    ...si("motivoFin", FINES.find((f) => f === x.motivo_fin)),
    personas: { hoy: numero(obj(x.personas)?.hoy) ?? 0, prueba: numero(obj(x.personas)?.prueba) ?? 0 },
    minimo: numero(x.minimo_personas) ?? 0,
    medidas: lista(x.medidas).map((m) => ({
      nombre: texto(m.nombre) ?? "",
      ...si("hoyPb", numero(m.hoy_pb)),
      ...si("pruebaPb", numero(m.prueba_pb)),
      lectura: LECTURAS.find((l) => l === m.lectura) ?? "faltan_datos",
    })),
  };
}

export function invitadoDe(x: J): Invitado {
  const contacto = texto(x.contacto) ?? "";
  const celular = /^\+57(\d{3})(\d{3})(\d{4})$/.exec(contacto);
  return {
    id: createHash("sha256").update(contacto).digest("hex").slice(0, 12),
    contacto: celular ? celular.slice(1).join(" ") : contacto,
    medio: celular ? "celular" : "correo",
    ...si("nota", texto(x.nota)),
    invitado: fechaHora(x.invitado_en) ?? "",
    ...si("retirado", fechaHora(x.retirado_en)),
    tieneCuenta: x.tiene_cuenta === true,
    aceptoDatos: x.consentimiento_vigente === true,
  };
}

/** `producto`, `marca` o `formato` con su `_nombre`, `_origen` y `_pb`. */
function datoDe(x: J, clave: "producto" | "marca" | "formato"): DatoContenido {
  const codigo = texto(x[clave]);
  const origen = ORIGENES.find((o) => o === x[`${clave}_origen`]);
  return {
    ...si("codigo", codigo),
    ...si("nombre", texto(x[`${clave}_nombre`]) ?? codigo),
    ...si("origen", origen),
    ...(origen === "reconocido" ? si("seguridadPb", numero(x[`${clave}_pb`])) : {}),
  };
}

function contenidoDe(x: J): ContenidoVideo {
  const formatos = opcionesDe(x.formatos);
  const parece = texto(x.formato_parece);
  return {
    estado: x.estado === "listo" || x.estado === "fallo" ? x.estado : "sin_analizar",
    formato: datoDe(x, "formato"),
    ...(parece ? { parece: { codigo: parece, nombre: formatos.find((f) => f.codigo === parece)?.nombre ?? parece, ...si("seguridadPb", numero(x.formato_pb)) } } : {}),
    tambien: lista(x.tambien_se_ve).map((o) => ({
      codigo: texto(o.codigo) ?? "",
      nombre: texto(o.nombre) ?? "",
      segundos: (Array.isArray(o.segundos) ? o.segundos : []).flatMap((s: unknown) => numero(s) ?? []),
    })),
    formatos,
  };
}

export function premiosVideoDe(x: J, puede: boolean): PremiosVideo {
  return {
    duracion: numero(x.duracion_segundos) ?? 0,
    faltan: numero(x.faltan) ?? 0,
    texto: texto(x.texto) ?? "",
    puede,
    contenido: contenidoDe(obj(x.contenido) ?? {}),
    premios: lista(x.premios).map((p) => {
      const s = obj(p.sugerido);
      return {
        id: texto(p.premio_id) ?? "",
        nombre: texto(p.nombre) ?? "",
        ...si("desde", numero(p.desde)),
        ...si("hasta", numero(p.hasta)),
        ...si("seguridadPb", numero(p.seguridad_pb)),
        estado: ESTADO_PREMIO.find((e) => e === p.estado) ?? "sin_analizar",
        ...(typeof p.dice_el_rifador === "boolean" ? { diceElRifador: p.dice_el_rifador } : {}),
        producto: datoDe(p, "producto"),
        marca: datoDe(p, "marca"),
        ...(s ? { sugerido: { codigo: texto(s.producto) ?? "", nombre: texto(s.producto_nombre) ?? "", seguridadPb: numero(s.seguridad_pb) ?? 0, contradice: s.contradice === true } } : {}),
        productos: opcionesDe(p.productos),
        marcas: opcionesDe(p.marcas),
      };
    }),
  };
}

export function riesgoAsistenteDe(x: J): RiesgoAsistente {
  const nivel: Riesgo = x.nivel === "alto" || x.nivel === "medio" ? x.nivel : "bajo";
  return {
    nivel,
    puntaje: numero(x.puntaje) ?? 0,
    senales: lista(x.senales).map((s) => ({ texto: texto(s.texto) ?? "", peso: numero(s.peso) ?? 0 })),
    ...si("sugerencia", sugerenciaDe(x.sugerencia)),
  };
}

const ESTADOS_CUENTA = ["sin_enviar", "en_revision_manual", "aprobada", "rechazada"] as const;

export function cuentaRegistradaDe(x: J): CuentaRegistrada {
  const correo = texto(x.correo);
  const celular = texto(x.celular);
  return {
    id: (texto(x.usuario_codigo) ?? "") as IdUsuario,
    ...si("nombre", texto(x.nombre)),
    tipo: x.tipo === "rifador" ? "rifador" : "comprador",
    estado: ESTADOS_CUENTA.find((e) => e === x.estado) ?? "comprador",
    estadoTexto: texto(x.estado_visible) ?? "",
    conDocumentos: x.con_documentos === true,
    ...(correo ? { correo: { texto: correo, confirmado: x.correo_confirmado === true } } : {}),
    ...(celular ? { celular: { texto: celular, confirmado: x.celular_confirmado === true } } : {}),
    ...si("ciudad", texto(x.ciudad)),
    creada: fechaHora(x.creada_en) ?? "",
    ...si("ultimoIngreso", fechaHora(x.ultimo_ingreso)),
    boletos: numero(x.boletos) ?? 0,
    rifas: numero(x.rifas) ?? 0,
    borradores: numero(x.rifas_en_borrador) ?? 0,
    bloqueada: x.bloqueada === true,
  };
}

export function bloqueoDe(x: J): BloqueoCuenta {
  const u = obj(x.usuario) ?? {};
  return {
    id: texto(x.id) ?? "",
    usuario: { id: (texto(u.codigo) ?? "") as IdUsuario, nombre: texto(u.alias) ?? texto(u.nombre) ?? texto(u.codigo) ?? "" },
    vigente: x.estado === "vigente",
    motivo: texto(x.motivo_codigo) ?? "",
    detalle: texto(x.motivo_detalle) ?? "",
    bloqueo: { quien: clavePersona(x.bloqueado_por), cuando: fechaHora(x.bloqueado_en) ?? "" },
    ...(x.levantado_en
      ? {
          levantamiento: {
            quien: clavePersona(x.levantado_por),
            cuando: fechaHora(x.levantado_en) ?? "",
            motivo: texto(x.levantamiento_motivo_codigo) ?? "",
            detalle: texto(x.levantamiento_motivo_detalle) ?? "",
          },
        }
      : {}),
  };
}

export function premioReportadoDe(x: J): PremioReportado {
  return {
    rifa: (texto(x.rifa_codigo) ?? "") as IdRifa,
    intento: numero(x.intento) ?? 1,
    loteria: texto(x.loteria) ?? "",
    ...si("sorteo", fechaHora(x.fecha_sorteo)),
    ...si("numeroSorteo", texto(x.numero_sorteo) ?? numero(x.numero_sorteo)?.toString()),
    ...si("venta", fechaHora(x.fecha_venta)),
    ...si("huellaVenta", texto(x.codigo_hash_venta)),
    ganador: texto(x.combinacion_ganadora) ?? "",
    premio: texto(x.premio) ?? "",
    valor: numero(x.valor_premio) ?? 0,
    estado: texto(x.estado_premio) ?? "",
    ...si("pagado", fechaHora(x.fecha_pago)),
    ...si("plazo", fechaHora(x.plazo_reclamo)),
  };
}

/** El catálogo del DANE viene en mayúsculas: «ANTIOQUIA» → «Antioquia», «BOGOTÁ, D.C.» → «Bogotá, D. C.». */
export function nombreLugar(v: string): string {
  const menores = new Set(["de", "del", "la", "las", "los", "el", "y"]);
  return v
    .toLocaleLowerCase("es")
    .split(" ")
    .map((p, i) => (i > 0 && menores.has(p) ? p : p.replace(/^\(?\p{L}/u, (c) => c.toLocaleUpperCase("es"))))
    .join(" ")
    .replace(/d\.\s?c\.$/i, "D. C.");
}

export const codigoCategoria = (nombre: string) =>
  nombre.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, "-");

const lugarDe = (x: J): LugarElegible => ({ codigo: texto(x.codigo) ?? "", nombre: nombreLugar(texto(x.nombre) ?? "") });

const videoEjemploDe = (x: J): VideoEjemplo => ({
  codigo: texto(x.codigo) ?? "",
  rifa: (texto(x.rifa_codigo) ?? "") as IdRifa,
  premio: texto(x.nombre_premio) ?? "",
  puntaje: numero(x.puntaje) ?? 0,
  partes: Object.fromEntries(Object.entries(obj(x.partes) ?? {}).map(([k, v]) => [k, numero(v) ?? 0])) as Record<ClavePeso, number>,
  distinto: x.algo_distinto === true,
});

/** A una rifa que ya terminó no hay nada que revisarle primero. */
const TERMINADAS = new Set(["borrador", "devuelta", "rechazada", "cancelada", "expirada", "sorteada", "ganador_no_vendido", "premio_entregado", "liquidada"]);

const consultaLibro = (f: FiltroLibro) => ({ segmento: f.segmento, q: f.busqueda, loteria: f.loteria, rifador: f.rifador, desde: f.desde, hasta: f.hasta });

const rifaLibro = (v: unknown): RifaLibro => {
  const x = obj(v) ?? {};
  return {
    id: (texto(x.codigo) ?? "") as IdRifa,
    nombre: texto(x.nombre) ?? "",
    rifador: texto(x.rifador) ?? "",
    rifadorId: (texto(x.rifador_codigo) ?? "") as IdUsuario,
    ...si("loteria", texto(x.loteria)),
    ...si("sorteo", fechaHora(x.sorteo)),
  };
};
const numeros = (v: unknown): Record<string, number> => Object.fromEntries(Object.entries(obj(v) ?? {}).map(([k, q]) => [k, numero(q) ?? 0]));

export function operacionesComplementos(n: Nucleo): RepositorioComplementos {
  async function libro<F>(token: string, cual: "derechos" | "comisiones", f: FiltroLibro, fila: (x: J) => F): Promise<Resultado<LibroFinanzas<F>>> {
    if (!(await n.lectura(token, "finanzas.ver"))) return falla("sin_permiso", "Tu rol no puede ver Finanzas.");
    return leido(async () => {
      const porPagina = f.porPagina ?? 20;
      const x = await n.get<J>(token, `/admin/finanzas/${cual}`, { ...consultaLibro(f), pagina: f.pagina ?? 1, por_pagina: porPagina });
      const res = obj(x.resumen) ?? {};
      return { conteos: numeros(res.conteos), totales: numeros(res.totales), filas: { elementos: lista(x.items).map(fila), total: numero(x.total) ?? 0, pagina: numero(x.pagina) ?? 1, porPagina } };
    });
  }
  const mandar = (token: string, metodo: "POST" | "PUT" | "DELETE", ruta: string, cuerpo: unknown, mensaje: string) =>
    n.escribir(token, async () => hecho(undefined, await n.pedir(metodo, ruta, token, cuerpo === undefined ? {} : { cuerpo }), mensaje));
  const sinPermiso = (que: string) => falla("sin_permiso", `Tu rol no puede ver ${que}.`);
  return {
    // ───── Videos ─────
    async premiosVideo(token, id) {
      const s = await n.lectura(token, "videos.ver");
      if (!s) return sinPermiso("los videos");
      return leido(async () => premiosVideoDe(await n.get(token, `/admin/videos/${r(id)}/premios`), s.permisos.includes("videos.decidir") && !s.soloLectura));
    },
    corregirPremioVideo: (token, id, premio, e) =>
      mandar(
        token,
        "PUT",
        `/admin/videos/${r(id)}/premios`,
        {
          premios: [{
            premio_id: premio,
            aparece: e.aparece,
            ...(e.aparece ? { desde: e.desde, hasta: e.hasta } : {}),
            ...(e.producto !== undefined ? { producto: e.producto } : {}),
            ...(e.marca !== undefined ? { marca: e.marca } : {}),
          }],
        },
        avisoCorreccion(e),
      ),
    corregirTipoVideo: (token, id, formato) => mandar(token, "PUT", `/admin/videos/${r(id)}/premios`, { premios: [], formato }, AVISO_TIPO_VIDEO),
    retirarVideo: (token, id, m) => mandar(token, "POST", `/admin/videos/${r(id)}/retiro`, motivoApi(m), "Retiraste el video. Ya no sale en Descubrir."),
    riesgoContenido: (token, e) =>
      leido(async () =>
        riesgoAsistenteDe(
          await n.pedir<J>("POST", "/admin/asistente/riesgo/contenido", token, { cuerpo: { texto: e.texto.slice(0, 5000), subtitulos: e.subtitulos, ...si("rifa_codigo", e.rifa) } }),
        ),
      ),

    // ───── Reportes y reclamos ─────
    async conversacionReportada(token, id, antes) {
      if (!(await n.lectura(token, "reportes.ver"))) return sinPermiso("las conversaciones");
      return leido(async () => {
        const x = await n.get<J>(token, `/admin/reportes/${r(id)}/conversacion`, { limite: 50, antes });
        const hilo = hiloDe(x, undefined);
        return { nombre: texto(obj(x.conversacion)?.nombre) ?? "", ...si("hilo", hilo), ...(x.hay_mas === true ? si("anteriores", texto(x.cursor_antes)) : {}) };
      });
    },
    ocultarPregunta: (token, codigo, m) => mandar(token, "POST", `/admin/preguntas/${r(codigo)}/ocultamiento`, motivoApi(m), "Ocultaste la pregunta. Ya no se ve en la rifa."),
    mostrarPregunta: (token, codigo) => mandar(token, "DELETE", `/admin/preguntas/${r(codigo)}/ocultamiento`, undefined, "La pregunta se vuelve a ver en la rifa."),
    escribirEnCaso: (token, caso, e) =>
      mandar(token, "POST", `/admin/casos/${r(caso)}/mensajes`, { texto: e.texto, interno: e.interno, esperar_usuario: !e.interno && e.esperar }, e.interno ? "Guardaste la nota. Solo la ve el equipo." : "Enviaste el mensaje."),
    evaluarFraude: (token) =>
      n.escribir(token, async () => {
        const x = await n.pedir<J>("POST", "/admin/fraude/evaluaciones", token, {});
        const nuevas = numero(x.alertas_nuevas) ?? 0;
        return { ok: true, valor: undefined, mensaje: nuevas === 0 ? "Revisamos todo y no hay alertas nuevas." : `Revisamos todo: ${nuevas} ${nuevas === 1 ? "alerta nueva" : "alertas nuevas"}.` };
      }),
    liberarCorreo: (token, correo) => mandar(token, "POST", "/admin/avisos/correos-bloqueados/liberacion", { correo }, "Liberaste el correo. Vuelve a recibir mensajes de Clover."),

    // ───── Perfiles ─────
    async cuentasRegistradas(token, { tipo, busqueda, pagina = 1 }) {
      if (!(await n.lectura(token, "perfiles.ver"))) return sinPermiso("las cuentas");
      return leido(async () => {
        const x = await n.get<J>(token, "/admin/cuentas", { tipo, q: busqueda, pagina, por_pagina: 8 });
        return { elementos: lista(x.items).map(cuentaRegistradaDe), total: numero(x.total) ?? 0, pagina, porPagina: 8 };
      });
    },
    async invitados(token, estado, pagina = 1) {
      const s = await n.lectura(token, "piloto.ver");
      if (!s) return sinPermiso("los invitados");
      return leido(async () => {
        // El servidor manda la lista completa; aquí se parte en páginas.
        const todos = lista(await n.get(token, "/admin/piloto/invitados", { retirados: estado === "retirado" })).map(invitadoDe);
        const suyos = todos.filter((q) => (estado === "retirado" ? q.retirado : !q.retirado));
        return {
          elementos: suyos.slice((pagina - 1) * 8, pagina * 8), total: suyos.length, pagina, porPagina: 8,
          puede: s.permisos.includes("piloto.invitar") && !s.soloLectura,
        };
      });
    },
    invitar: (token, { contacto, nota }) =>
      mandar(token, "POST", "/admin/piloto/invitados", { contacto, ...(nota ? { nota } : {}) }, `Listo, ya puede entrar. Avísale que use ese ${contacto.includes("@") ? "correo" : "celular"}.`),
    retirarInvitado: (token, contacto) => mandar(token, "POST", "/admin/piloto/invitados/retiro", { contacto }, "Le quitaste la invitación. Ya no puede entrar."),
    async bloqueosCuentas(token, estado, pagina = 1) {
      const s = await n.lectura(token, "reclamos.ver");
      if (!s) return sinPermiso("los bloqueos");
      return leido(async () => {
        const x = await n.get<J>(token, "/admin/bloqueos", { estado, pagina, por_pagina: 8 });
        return {
          elementos: lista(x.items).map(bloqueoDe), total: numero(x.total) ?? 0, pagina, porPagina: 8,
          puede: s.permisos.includes("reclamos.bloquear") && !s.soloLectura,
        };
      });
    },
    async bloqueoVigente(token, usuario) {
      if (!(await n.lectura(token, "reclamos.ver"))) return sinPermiso("los bloqueos");
      return leido(async () => (await n.todas(token, "/admin/bloqueos", { estado: "vigente" })).map(bloqueoDe).find((b) => b.usuario.id === usuario) ?? null);
    },
    bloquearCuenta: (token, usuario, m) => mandar(token, "POST", `/admin/usuarios/${r(usuario)}/bloqueo`, motivoApi(m), "Bloqueaste la cuenta. Ya le avisamos."),

    // ───── Territorio ─────
    async territorio(token, id) {
      const s = await n.lectura(token, "videos.ver", "autorizaciones.ver");
      if (!s) return sinPermiso("el territorio");
      return leido(async () => {
        const x = await n.get<J>(token, `/admin/rifas/${r(id)}/territorio`);
        const alcance: AlcanceTerritorio = x.alcance === "departamental" || x.alcance === "municipal" ? x.alcance : "nacional";
        return {
          alcance,
          lugar: texto(obj(x.lugar)?.texto) ?? "",
          codigos: alcance === "municipal" ? textos(x.municipios) : alcance === "departamental" ? textos(x.departamentos) : [],
          lugares: textos(obj(x.lugar)?.lugares).length ? textos(obj(x.lugar)?.lugares) : lista(obj(x.lugar)?.lugares).map((l) => texto(l.nombre) ?? ""),
          ...si("fuente", texto(x.fuente)),
          puede: x.editable === true && s.permisos.includes("autorizaciones.tramitar") && !s.soloLectura,
          congelado: x.editable !== true,
        };
      });
    },
    registrarTerritorio: (token, id, e) =>
      mandar(
        token,
        "PUT",
        `/admin/rifas/${r(id)}/territorio`,
        {
          alcance: e.alcance,
          departamentos: e.alcance === "departamental" ? e.codigos : e.alcance === "municipal" ? [...new Set(e.codigos.map((c) => c.slice(0, 2)))] : [],
          municipios: e.alcance === "municipal" ? e.codigos : [],
          fuente: e.fuente,
        },
        "Guardaste dónde se puede vender.",
      ),
    departamentos: (token) => leido(async () => (await n.todas(token, "/municipios/departamentos")).map(lugarDe)),
    municipios: (token, departamento) => leido(async () => (await n.todas(token, "/municipios", { departamento })).map(lugarDe)),

    // ───── Finanzas y entregas ─────
    reintentarDevolucion: (token, id) => mandar(token, "POST", `/admin/finanzas/devoluciones/${r(id)}/reintento`, undefined, "Enviamos la devolución otra vez a la pasarela."),
    leerCorte: (token, dia) => mandar(token, "POST", "/admin/finanzas/cortes", dia ? { fecha: dia } : {}, "Leímos el corte de la pasarela."),
    revisarContracargo: (token, id, nota) =>
      mandar(token, "POST", `/admin/finanzas/contracargos/${encodeURIComponent(id)}/revision`, { nota }, "Contracargo revisado. Queda en la bitácora."),
    async porRevisarFinanzas(token, f = {}) {
      if (!(await n.lectura(token, "finanzas.ver"))) return sinPermiso("lo que está por revisar");
      return leido(async () => {
        const [pp, pd] = [f.paginaPagos ?? 1, f.paginaDeudas ?? 1];
        const [pagos, deudas, resumen] = await Promise.all([
          n.get<J>(token, "/admin/finanzas/pagos-por-revisar", { pagina: pp, por_pagina: 15 }),
          n.get<J>(token, "/admin/finanzas/deudas-rifadores", { pendientes: true, pagina: pd, por_pagina: 15 }),
          n.get<J>(token, "/admin/finanzas/resumen"),
        ]);
        const quien = (u: unknown) => texto(obj(u)?.nombre) ?? texto(obj(u)?.alias) ?? "";
        return {
          pagos: {
            elementos: lista(pagos.items).map((x) => ({
              referencia: texto(x.referencia) ?? "",
              ...si("referenciaPasarela", texto(x.referencia_pasarela)),
              valor: numero(x.valor) ?? 0,
              ...si("rifa", texto(x.rifa) as IdRifa | undefined),
              usuario: quien(x.usuario),
              desde: fechaHora(x.desde) ?? "",
              motivo: texto(obj(x.motivo)?.texto) ?? "",
            })),
            total: numero(pagos.total) ?? 0,
            pagina: pp,
            porPagina: 15,
          },
          deudas: {
            elementos: lista(deudas.items).map((x) => ({
              id: texto(x.id) ?? "",
              rifador: quien(x.rifador),
              rifa: (texto(x.rifa) ?? "") as IdRifa,
              concepto: texto(x.concepto) ?? "",
              valor: numero(x.valor) ?? 0,
              saldo: numero(x.saldo) ?? 0,
              desde: fechaHora(x.desde) ?? "",
            })),
            total: numero(deudas.total) ?? 0,
            pagina: pd,
            porPagina: 15,
          },
          saldoDeudas: numero(obj(resumen.deudas_rifadores)?.saldo) ?? 0,
          ordenesSinSalir: numero(resumen.ordenes_sin_salir) ?? 0,
        };
      });
    },
    async cortesLeidos(token, f = {}) {
      if (!(await n.lectura(token, "finanzas.ver"))) return sinPermiso("los cortes");
      return leido(async () => {
        const pagina = f.pagina ?? 1;
        const x = await n.get<J>(token, "/admin/finanzas/cortes", { desde: f.desde, hasta: f.hasta, pagina, por_pagina: 15 });
        const suma = (v: unknown) => ({ cantidad: numero(obj(v)?.cantidad) ?? 0, valor: numero(obj(v)?.valor) ?? 0 });
        return {
          elementos: lista(x.items).map((c) => ({
            fecha: fecha(c.fecha) ?? ("" as Fecha),
            ...si("hasta", fechaHora(c.corte_en)),
            leido: fechaHora(c.leido_en) ?? "",
            ...si("quien", texto(obj(c.leido_por)?.nombre)),
            rifas: numero(c.rifas) ?? 0,
            cobros: suma(c.cobros),
            devoluciones: suma(c.devoluciones),
            contracargos: suma(c.contracargos),
            neto: numero(c.neto) ?? 0,
          })),
          total: numero(x.total) ?? 0,
          pagina,
          porPagina: 15,
        };
      });
    },
    registrarGiro: (token, rifa, e) =>
      n.escribir(token, async () => {
        const soporte_ref = await subir(n, token, "soporte_giro", e.soporte);
        const x = await n.pedir("POST", `/admin/finanzas/derechos/${r(rifa)}/giro`, token, {
          cuerpo: { valor: e.valor, fecha: e.fecha, referencia: e.referencia, soporte_ref, ...si("nota", e.nota?.trim() || undefined) },
        });
        return hecho(undefined, x, "Registraste el giro. Falta que otra persona lo apruebe.");
      }),
    derechosFinanzas: (token, f) =>
      libro(token, "derechos", f, (x): FilaLibroDerechos => ({
        rifa: rifaLibro(x.rifa),
        estado: texto(x.estado) ?? "",
        estadoTexto: texto(x.estado_texto) ?? "",
        totalEmitido: numero(x.total_emitido) ?? 0,
        tarifa: texto(x.tarifa) ?? "",
        pagado: numero(x.pagado) ?? 0,
        ...si("causado", numero(x.causado)),
        ...si("porDevolver", numero(x.por_devolver)),
        porGirar: numero(x.por_girar) ?? 0,
        ...si("recibido", fechaHora(x.recibido_en)),
        ...si("comprobante", texto(x.comprobante)),
        ...si("giro", giroDe(obj(x.giro))),
        ...(texto(obj(x.giro_pedido)?.codigo) ? { giroPedido: { codigo: texto(obj(x.giro_pedido)?.codigo) ?? "", cuando: fechaHora(obj(x.giro_pedido)?.en) ?? "" } } : {}),
      })),
    comisionesFinanzas: (token, f) =>
      libro(token, "comisiones", f, (x): FilaLibroComisiones => ({
        rifa: rifaLibro(x.rifa),
        verificada: x.verificada === true,
        estado: texto(x.estado) ?? "",
        estadoTexto: texto(x.estado_texto) ?? "",
        vendido: numero(x.vendido) ?? 0,
        tarifa: texto(x.tarifa) ?? "",
        ...si("comision", numero(x.comision)),
        ...si("pasarela", numero(x.pasarela)),
        ...si("neto", numero(x.neto)),
        ...si("liquidada", fechaHora(x.liquidada_en)),
      })),
    bajarLibro: (token, cual, formato, f) =>
      n.escribir(token, async () => ({
        ok: true,
        valor: await n.bajar(token, "GET", `/admin/finanzas/${cual}.${formato}`, `${[cual, f.desde, f.hasta].filter(Boolean).join("-")}.${formato}`, {
          consulta: cual === "compradores" ? { desde: f.desde, hasta: f.hasta } : consultaLibro(f),
        }),
        mensaje: "",
      })),
    async reportePremios(token, f) {
      if (!(await n.lectura(token, "entregas.ver"))) return sinPermiso("las entregas");
      return leido(async () => {
        const pagina = f.pagina ?? 1;
        const x = await n.get<J>(token, "/admin/entregas/reporte-premios", { desde: f.desde, hasta: f.hasta, pagina, por_pagina: 20 });
        return { elementos: lista(x.items).map(premioReportadoDe), total: numero(x.total) ?? 0, pagina, porPagina: 20 };
      });
    },

    // ───── Transmisión y sellado ─────
    empezarTransmision: (token, id) => mandar(token, "POST", `/admin/transparencia/transmisiones/${r(id)}/inicio`, undefined, "La transmisión está al aire."),
    terminarTransmision: (token, id) => mandar(token, "POST", `/admin/transparencia/transmisiones/${r(id)}/fin`, undefined, "Terminó la transmisión."),
    crearSenales: (token, id) => mandar(token, "POST", `/admin/transparencia/transmisiones/${r(id)}/senales`, undefined, "Las dos señales están listas para recibir video."),
    clavesSenales: (token, id) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `/admin/transparencia/transmisiones/${r(id)}/claves`, token);
        const una = (v: unknown) => ({ servidor: texto(obj(v)?.servidor) ?? "", clave: texto(obj(v)?.clave) ?? "" });
        return { ok: true, valor: { principal: una(x.principal), alterna: una(x.alterna) }, mensaje: "" };
      }),
    bajarBoletosSellados: (token, rifa) =>
      n.escribir(token, async () => ({
        ok: true,
        valor: await n.bajar(token, "GET", "/admin/transparencia/autoridad/boletos-blockchain.csv", rifa ? `boletos-sellados-${rifa}.csv` : "boletos-sellados.csv", { consulta: { rifa } }),
        mensaje: "",
      })),

    // ───── Descubrir ─────
    async descubrir(token) {
      const s = await n.lectura(token, "descubrir.ver");
      if (!s) return sinPermiso("Descubrir");
      return leido(async () => {
        const x = await n.get<J>(token, "/admin/descubrir");
        const u = obj(x.ultimos_7_dias) ?? {};
        return {
          pesos: CLAVES_PESO.map((clave) => ({ clave, nombre: NOMBRE_PESO[clave], valor: numero(lista(x.pesos).find((p) => p.clave === clave)?.valor) ?? 0 })),
          semana: {
            vistas: numero(u.vistas) ?? 0,
            ...si("hastaElFinalPb", numero(u.hasta_el_final_pb)),
            pasadosRapido: numero(u.pasados_rapido) ?? 0,
            guardados: numero(u.guardados) ?? 0,
            compartidos: numero(u.compartidos) ?? 0,
            noMeInteresa: numero(u.no_me_interesa) ?? 0,
          },
          sinAprender: numero(x.no_quieren_que_aprenda) ?? 0,
          porConfirmar: numero(x.premios_por_confirmar) ?? 0,
          reglas: textos(x.reglas),
          puede: s.permisos.includes("descubrir.proponer") && !s.soloLectura,
          paraProbar: { partePb: numero(obj(x.para_probar)?.parte_pb) ?? 0, dias: numero(obj(x.para_probar)?.dias) ?? 0 },
          ...si("prueba", pruebaOrdenDe(obj(x.prueba))),
          ...si("aprendido", aprendidoDe(obj(x.aprendido))),
        };
      });
    },
    ejemploDescubrir: (token, e) =>
      leido(async () => {
        const x = await n.pedir<J>("POST", "/admin/descubrir/ejemplo", token, { cuerpo: { categorias: e.categorias, ...si("departamento", e.departamento) } });
        return lista(x.videos).map(videoEjemploDe);
      }),
    // El catálogo solo trae los nombres; el servidor recibe «computadores-y-tecnologia».
    categoriasPremio: (token) => leido(async () => textos(await n.get<unknown>(token, "/categorias")).map((nombre) => ({ codigo: codigoCategoria(nombre), nombre }))),
    proponerPesos: (token, pesos, m) => mandar(token, "POST", "/admin/descubrir/pesos", { ...pesos, ...motivoApi(m) }, "Pediste el cambio. Falta que otra persona lo apruebe."),
    probarPesos: (token, pesos, m) => mandar(token, "POST", "/admin/descubrir/prueba", { ...pesos, ...motivoApi(m) }, "Pediste la prueba. Empieza cuando otra persona la apruebe."),
    probarAprendido: (token, m) => mandar(token, "POST", "/admin/descubrir/aprendido", motivoApi(m), "Pediste la prueba. Empieza cuando otra persona la apruebe."),
    terminarPruebaPesos: (token) => mandar(token, "POST", "/admin/descubrir/prueba/fin", undefined, "Terminaste la prueba. A todos les sale el orden de hoy."),

    // ───── Asistente y configuración ─────
    async riesgoRifas(token) {
      if (!(await n.lectura(token, "rifas.ver"))) return sinPermiso("las rifas");
      return leido(async () => {
        const rifas = (await n.todas(token, "/admin/rifas"))
          .filter((x) => !TERMINADAS.has(texto(x.estado) ?? ""))
          .map((x) => ({ id: (texto(x.codigo) ?? "") as IdRifa, nombre: texto(x.nombre) ?? "", rifador: texto(x.rifador) ?? "", estado: estadoRifa(texto(x.estado) ?? "") }));
        if (rifas.length === 0) return [];
        const x = lista(await n.get(token, "/admin/asistente/riesgo/rifas", { codigos: rifas.slice(0, 100).map((f) => f.id).join(",") }));
        return x.flatMap((q) => {
          const rifa = rifas.find((f) => f.id === q.codigo);
          return rifa ? [{ rifa, ...riesgoAsistenteDe(q) }] : [];
        });
      });
    },
    personasDelCaso: (token, tipo) =>
      leido(async () => lista((await n.get<J>(token, "/admin/asignaciones/personas", { tipo })).personas).map((p) => ({ clave: (texto(p.clave) ?? texto(p.codigo) ?? "") as ClavePersona, nombre: texto(p.nombre) ?? "" }))),
    async correoAutoridad(token) {
      const s = await n.lectura(token, "configuracion.ver");
      if (!s) return sinPermiso("la configuración");
      return leido(async () => {
        const x = await n.get<J>(token, "/admin/configuracion");
        const p = lista(x.parametros).find((q) => q.clave === "correo_autoridad");
        return { ...si("correo", texto(p?.valor)), puede: (s.permisos.includes("configuracion.proponer") || s.permisos.includes("configuracion.editar")) && !s.soloLectura };
      });
    },
  };
}
