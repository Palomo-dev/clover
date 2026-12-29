/**
 * A9 · Reclamos y fraude contra `/admin/casos`: casos de soporte, alertas y bloqueos en chats, con la
 * asignación, el escalamiento, la resolución y la decisión del servidor.
 *
 * En la app no se emite un boleto ni se devuelve plata desde un caso: el servidor solo deja responder o
 * cerrar sin acción (las devoluciones van por Finanzas). La cuenta bloqueada se levanta desde la alerta.
 */
import type { ClavePersona, IdCaso, IdRifa, IdUsuario, Resultado, Riesgo } from "../tipos/comun";
import type {
  Bloqueo, ColaReclamos, CuentaAlerta, DatoEtiquetado, DetalleCaso, EstadoCaso, FilaCaso, MensajeChat, OrigenCaso, ParticipanteCaso, RepositorioDinero, RifaBreve,
  UsuarioBreve,
} from "../tipos/dinero";
import { clavePersona, eventos, falla, fecha, fechaHora, hecho, leido, lista, motivoApi, numero, obj, r, si, texto, textos, type J, type Nucleo, type SesionNucleo } from "./comun";

export type OperacionesCasos = Pick<
  RepositorioDinero,
  "colaReclamos" | "detalleCaso" | "resolverCaso" | "escalarCaso" | "reasignarCaso" | "decidirAlerta" | "resolverBloqueoChat" | "levantarBloqueoCuenta" | "abrirCaso"
>;

const PESTANA = { casos: "soporte", alertas: "alertas", bloqueos: "chats" } as const;
const ACCION_CERRADO: Record<string, string> = {
  descartar: "Alerta descartada", descartada: "Alerta descartada", bloquear: "Cuenta bloqueada", bloqueada: "Cuenta bloqueada",
  mantener_bloqueo: "Bloqueo mantenido", levantar_bloqueo: "Bloqueo levantado", escalar: "Escalada",
  sin_accion: "Cerrado sin acción", accion_tomada: "Resuelto con información",
};

function estadoDe(x: J): EstadoCaso {
  const estado = texto(x.estado) ?? "";
  if (/cerrad|resuelt|decidid|descartad/.test(estado)) return "cerrado";
  if (/escalad/.test(estado)) return x.area === "finanzas" ? "esperando_finanzas" : "escalado_cumplimiento";
  return "abierto";
}

const persona = (alias: string): ParticipanteCaso => ({ usuario: { id: "" as IdUsuario, alias } });
const usuarioDe = (x: J): UsuarioBreve => {
  const nombre = texto(x.nombre);
  return { id: (texto(x.codigo) ?? "") as IdUsuario, alias: texto(x.alias) ?? nombre ?? "", ...si("nombre", nombre) };
};
const rifaDe = (v: unknown, codigo?: unknown): RifaBreve | undefined => {
  const x = obj(v);
  const id = texto(x?.codigo) ?? texto(codigo);
  if (!id) return undefined;
  return {
    id: id as IdRifa,
    nombre: texto(x?.nombre) ?? id,
    rifadorId: "" as IdUsuario,
    rifador: "",
    loteria: "medellin",
    sorteo: fechaHora(x?.fecha_sorteo) ?? "",
    ...si("boletos", numero(x?.emitidos)),
  } as RifaBreve;
};
const riesgoDe = (v: unknown): { riesgo?: Riesgo } => (v === "alto" || v === "medio" || v === "bajo" ? { riesgo: v } : {});

export function filaCaso(x: J, bloqueo: boolean): FilaCaso {
  const alerta = x.tipo_item === "alerta";
  const rifa = rifaDe(x.rifa, x.rifa_codigo);
  const responsable = x.responsable ? clavePersona(x.responsable) : undefined;
  return {
    id: (texto(x.codigo) ?? "") as IdCaso,
    tipo: alerta ? (bloqueo ? "bloqueo" : "alerta") : "soporte",
    ...(alerta && !bloqueo ? { clase: "fraude" as const } : {}),
    asunto: texto(x.asunto) ?? texto(x.titulo) ?? "",
    estado: estadoDe(x),
    participantes: (texto(x.usuario) ?? "").split(/ y |, /).filter(Boolean).map(persona),
    ...(rifa ? { rifa } : {}),
    recibido: fechaHora(x.recibido_en ?? x.recibida_en) ?? "",
    vence: fechaHora(x.vence_en) ?? "",
    ...si("respuestaAntes", fechaHora(x.respuesta_antes_de)),
    ...(responsable ? { responsable } : {}),
    ...riesgoDe(x.nivel),
    ...si("confianza", numero(x.confianza)),
    origen: alerta ? "regla" : "usuario",
    ...si("cerrado", fechaHora(x.cerrado_en ?? x.decidida_en) ?? (estadoDe(x) === "cerrado" ? fechaHora(x.vence_en) : undefined)),
  };
}

const ORIGEN: Record<string, OrigenCaso> = { asistente: "asistente", regla: "regla", mensajes: "sistema", sistema: "sistema", persona: "persona", equipo: "persona" };

function cuenta(x: J): CuentaAlerta {
  return {
    usuario: usuarioDe(x),
    documento: texto(x.documento) ?? "Sin registrar",
    creada: fecha(x.creada_en) ?? "",
    ...si("identidadVerificada", fecha(x.identidad_verificada_en)),
    boletos: numero(x.boletos) ?? 0,
    contracargos: numero(x.contracargos) ?? 0,
    bloqueada: x.bloqueada === true,
  };
}

function hallazgos(v: unknown): DatoEtiquetado[] {
  const x = obj(v) ?? {};
  const salida: DatoEtiquetado[] = [];
  for (const p of lista(x.pagos)) salida.push({ etiqueta: "Pago", valor: [texto(p.codigo) ?? texto(p.referencia), texto(p.estado_texto) ?? texto(p.estado), fechaHora(p.creado_en)?.slice(0, 10)].filter(Boolean).join(" · ") });
  for (const p of lista(x.reservas)) salida.push({ etiqueta: "Reserva", valor: [texto(p.codigo), texto(p.estado_texto) ?? texto(p.estado)].filter(Boolean).join(" · ") });
  const boletos = numero(x.boletos);
  if (boletos) salida.push({ etiqueta: "Boletos en esta rifa", valor: String(boletos) });
  const rifa = obj(x.rifa);
  if (rifa && numero(rifa.emitidos)) {
    salida.push({ etiqueta: "Boletos vendidos", valor: `${numero(rifa.vendidos) ?? 0} de ${numero(rifa.emitidos)}`, enlace: { texto: "Ver la rifa", ruta: `/rifas?id=${texto(rifa.codigo)}` } });
  }
  return salida;
}

/** El historial del servidor trae el detalle aparte de la acción. */
const historia = (v: unknown) => {
  const crudas = lista(v);
  return eventos(v).map((e, i) => ({ ...e, ...si("detalle", texto(crudas[i]?.detalle)) }));
};

export function detalleCasoDe(x: J, s: SesionNucleo): DetalleCaso {
  const alerta = x.tipo_item === "alerta";
  const chat = alerta && x.clase === "chat";
  const base = filaCaso(x, chat);
  const estado = base.estado;
  const puede: true | Bloqueo = x.puedes_resolver === true ? true : { razon: s.soloLectura ? "solo_lectura" : "sin_permiso" };
  const resultado = texto(x.resultado) ?? texto(x.decision);
  const motivoCodigo = texto(x.motivo_codigo);
  const respuesta = texto(x.respuesta_final) ?? texto(obj(x.decision_datos)?.mensaje_al_usuario);
  const historial = historia(x.historial);
  const quienCierra = x.decidida_por ?? lista(x.historial).at(-1)?.quien;
  const comun = {
    historial,
    ...(estado === "cerrado"
      ? {
          cierre: {
            quien: clavePersona(quienCierra),
            cuando: fechaHora(x.cerrado_en ?? x.decidida_en) ?? historial.at(-1)?.cuando ?? "",
            resultado: ACCION_CERRADO[resultado ?? ""] ?? "Resuelto",
            ...(motivoCodigo ? { motivo: { codigo: motivoCodigo, detalle: texto(x.motivo_detalle) ?? "" } } : {}),
            ...si("respuesta", respuesta),
          },
        }
      : {}),
    acciones: { resolver: puede, escalar: puede, reasignar: puede },
  };
  if (!alerta) {
    const u = usuarioDe(obj(x.usuario) ?? {});
    const canal = texto(x.canal);
    return {
      ...base,
      ...comun,
      tipo: "soporte",
      participantes: u.id || u.alias ? [{ usuario: u, papel: x.perfil === "rifador" ? "rifador" : "comprador" }] : [],
      ...si("canal", [canal === "app_rifadores" ? "App de rifadores" : canal === "app_compradores" ? "App de compradores" : canal === "panel" ? "Panel" : canal, texto(x.numero_publico)].filter(Boolean).join(" · ") || undefined),
      mensaje: { texto: texto(x.descripcion) ?? "", cuando: base.recibido },
      // El primero es la descripción del caso, que ya va arriba.
      conversacion: lista(x.mensajes).filter((m, i) => i > 0 || texto(m.texto) !== texto(x.descripcion)).map((m) => ({
        id: texto(m.id) ?? "",
        autor: texto(obj(m.autor)?.nombre) ?? texto(m.autor) ?? "",
        delEquipo: m.autor_tipo === "equipo",
        interna: m.interno === true,
        texto: texto(m.texto) ?? "",
        cuando: fechaHora(m.creado_en) ?? "",
      })),
      puedeEscribir: puede === true && estado !== "cerrado",
      hallazgos: hallazgos(x.lo_que_encontramos),
      resoluciones: [
        { codigo: "responder", disponible: true },
        { codigo: "cerrar_sin_accion", disponible: true },
      ],
      respuestaSugerida: "",
    };
  }
  const cuentas = lista(x.cuentas);
  const evidencia = obj(x.evidencia) ?? {};
  const explicacion = texto(x.explicacion);
  const confianza = numero(x.confianza);
  if (chat) {
    const emisor = texto(evidencia.emisor) ?? "";
    const dato = /tel/.test(texto(evidencia.tipo) ?? "") ? "telefono" : "enlace_pago";
    const extracto = texto(evidencia.extracto) ?? "";
    const partes = extracto.split(/(\[[^\]]*bloquead[^\]]*\])/).filter(Boolean);
    const conversacion: MensajeChat[] = extracto
      ? [
          {
            autor: { tipo: "usuario", usuario: { id: "" as IdUsuario, alias: emisor, nombre: emisor }, papel: "rifador" },
            cuando: base.recibido,
            partes: partes.map((p) => (/^\[/.test(p) ? { tipo: "bloqueado", dato } : { tipo: "texto", texto: p })),
          },
        ]
      : [];
    return {
      ...base,
      ...comun,
      tipo: "bloqueo",
      origen: ORIGEN[texto(x.origen) ?? ""] ?? "sistema",
      participantes: cuentas.map((c, i) => ({ usuario: usuarioDe(c), papel: i === 0 ? ("rifador" as const) : ("comprador" as const) })),
      ...(explicacion && confianza !== undefined ? { sugerencia: { accion: "Mantener el bloqueo", motivo: explicacion, confianza } } : {}),
      dato,
      conversacion,
      mensajeSugerido: "",
      bloqueoVigente: textos(x.decisiones).includes("levantar_bloqueo") || estado !== "cerrado",
    };
  }
  return {
    ...base,
    ...comun,
    tipo: "alerta",
    origen: ORIGEN[texto(x.origen) ?? ""] ?? "regla",
    participantes: cuentas.map((c) => ({ usuario: usuarioDe(c) })),
    ...(explicacion && confianza !== undefined ? { sugerencia: { accion: texto(x.titulo) ?? "Revisar", motivo: explicacion, confianza } } : {}),
    cuentas: cuentas.map(cuenta),
    relacionados: lista(x.relacionados).map((q) => {
      const codigo = texto(q.codigo) ?? "";
      return {
        etiqueta: texto(q.titulo) ?? texto(q.asunto) ?? texto(q.tipo) ?? "",
        valor: codigo,
        ...(codigo.startsWith("CS-") ? { enlace: { texto: "Ver", ruta: `/reclamos?id=${codigo}` } } : {}),
      };
    }),
    ...(base.rifa ? { entregaPausable: base.rifa.id } : {}),
  };
}

const VACIA: ColaReclamos = {
  resumen: { pendientes: 0, pestanas: { casos: 0, alertas: 0, bloqueos: 0 }, asignadosAMi: 0 },
  filas: { elementos: [], total: 0, pagina: 1, porPagina: 8 },
};

export function operacionesCasos(n: Nucleo): OperacionesCasos {
  const fila = (x: J) => filaCaso(x, x.clase === "chat");
  /** Escribe y devuelve la fila tal como quedó (todas las rutas responden el detalle). */
  const mover = (token: string, ruta: string, cuerpo: unknown, mensaje: string): Promise<Resultado<FilaCaso>> =>
    n.escribir(token, async () => {
      const x = await n.pedir("POST", ruta, token, { cuerpo });
      return hecho(fila(x), x, mensaje);
    });
  return {
    async colaReclamos(token, f) {
      if (!(await n.lectura(token, "reclamos.ver"))) return falla("sin_permiso", "Tu rol no puede ver los reclamos.");
      return leido(async () => {
        const pestana = f.pestana ?? "casos";
        const porPagina = f.porPagina ?? 8;
        const [re, x] = await Promise.all([
          n.get(token, "/admin/casos/resumen"),
          n.get(token, "/admin/casos", {
            pestana: PESTANA[pestana],
            segmento: f.segmento ?? "abiertos",
            mios: f.asignadosAMi ? true : undefined,
            rifa: f.rifa,
            responsable: f.responsable,
            q: f.busqueda,
            pagina: f.pagina ?? 1,
            por_pagina: porPagina,
          }),
        ]);
        const c = (k: string) => numero(re[k]) ?? 0;
        return {
          ...VACIA,
          resumen: { pendientes: c("pendientes"), pestanas: { casos: c("soporte"), alertas: c("alertas"), bloqueos: c("chats") }, asignadosAMi: c("asignados_a_mi") },
          filas: { elementos: lista(x.items).map((q) => filaCaso(q, pestana === "bloqueos")), total: numero(x.total) ?? 0, pagina: numero(x.pagina) ?? 1, porPagina },
        };
      });
    },
    async detalleCaso(token, id) {
      const s = await n.lectura(token, "reclamos.ver");
      if (!s) return falla("sin_permiso", "Tu rol no puede ver los reclamos.");
      return leido(async () => detalleCasoDe(await n.get(token, `/admin/casos/${r(id)}`), s));
    },
    resolverCaso(token, id, e) {
      if (e.resolucion !== "responder" && e.resolucion !== "cerrar_sin_accion") {
        return Promise.resolve(falla("estado_invalido", "Desde un caso solo se responde o se cierra. Las devoluciones se piden en Finanzas."));
      }
      const sinAccion = e.resolucion === "cerrar_sin_accion";
      return mover(
        token,
        `/admin/casos/${r(id)}/resolucion`,
        {
          resultado: sinAccion ? "sin_accion" : "accion_tomada",
          ...(e.respuesta.trim() ? { respuesta: e.respuesta.trim() } : {}),
          ...(sinAccion ? {} : { accion: "respuesta" }),
          ...(e.motivo ? motivoApi(e.motivo) : {}),
        },
        sinAccion ? "Cerraste el caso." : "Le respondiste y cerraste el caso.",
      );
    },
    escalarCaso: (token, id, a, nota) =>
      mover(
        token,
        `/admin/casos/${r(id)}/escalamiento`,
        { area: a, motivo_codigo: a === "finanzas" ? "requiere_finanzas" : "requiere_cumplimiento", motivo_detalle: nota?.trim() ?? "" },
        `Escalaste el caso a ${a === "finanzas" ? "Finanzas" : "Cumplimiento"}.`,
      ),
    reasignarCaso: (token, id, a: ClavePersona) =>
      n.escribir(token, async (s) => {
        const x = await n.pedir("POST", `/admin/casos/${r(id)}/asignacion`, token, { cuerpo: a === s.persona.clave ? {} : { responsable: a } });
        return hecho(fila(x), x, a === s.persona.clave ? "El caso quedó a tu nombre." : "Le pasaste el caso.");
      }),
    decidirAlerta: (token, id, e) =>
      n.escribir(token, async () => {
        const cuentas = e.decision === "bloquear_una" ? [e.cuenta] : e.decision === "bloquear_todas" ? lista((await n.get(token, `/admin/casos/${r(id)}`)).cuentas).filter((c) => c.bloqueada !== true).map((c) => texto(c.codigo)) : [];
        const x = await n.pedir("POST", `/admin/casos/${r(id)}/decision`, token, {
          cuerpo: {
            decision: e.decision === "descartar" ? "descartar" : "bloquear",
            usuarios: cuentas.filter(Boolean),
            ...motivoApi(e.motivo),
            ...si("pausar_entrega_rifa", e.pausarEntrega),
          },
        });
        return hecho(fila(x), x, e.decision === "descartar" ? "Descartaste la alerta." : "Bloqueaste la cuenta. Ya le avisamos.");
      }),
    resolverBloqueoChat: (token, id, e) =>
      n.escribir(token, async () => {
        const mensaje = e.mensajeGanador?.trim();
        const receptor = mensaje ? texto(lista((await n.get(token, `/admin/casos/${r(id)}`)).cuentas)[1]?.codigo) : undefined;
        const x = await n.pedir("POST", `/admin/casos/${r(id)}/decision`, token, {
          cuerpo: {
            decision: e.levantar ? "levantar_bloqueo" : "mantener_bloqueo",
            ...(e.motivo ? motivoApi(e.motivo) : {}),
            ...(mensaje ? { mensaje_al_usuario: mensaje, ...si("mensaje_para", receptor) } : {}),
            proponer_advertencia: e.proponerAdvertencia,
          },
        });
        const base = texto(x.mensaje) ?? (e.levantar ? "Levantaste el bloqueo." : "El bloqueo sigue.");
        const advertencia = e.proponerAdvertencia ? texto(obj(x.decision_datos)?.advertencia) : undefined;
        return hecho(fila(x), {}, advertencia ? `${base} La advertencia ${advertencia} espera en Sanciones.` : base);
      }),
    levantarBloqueoCuenta: (token, usuario, m) =>
      n.escribir(token, async () => hecho(undefined, await n.pedir("POST", `/admin/usuarios/${r(usuario)}/bloqueo/levantamiento`, token, { cuerpo: motivoApi(m) }), "Levantaste el bloqueo de la cuenta.")),
    abrirCaso: (token, e) =>
      mover(
        token,
        "/admin/casos",
        { asunto: e.asunto, descripcion: e.motivo.detalle.trim(), usuario_codigo: e.usuario, ...si("rifa_codigo", e.rifa), ...si("referencia", e.partida), ...motivoApi(e.motivo) },
        "Abriste el caso.",
      ),
  };
}

