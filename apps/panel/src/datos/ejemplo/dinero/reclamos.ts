/**
 * A9 Reclamos y fraude: casos de soporte, alertas de fraude y bloqueos en chats.
 * Las alertas son sugerencias: nada se bloquea ni se sanciona hasta que una persona
 * decide, con motivo. Expulsar no se hace aquí (se propone en Sanciones, A15).
 */
import type { ClavePersona, IdCaso, IdRifa, IdUsuario, Motivo, Sesion } from "../../tipos/comun";
import type {
  Bloqueo, DetalleCaso, DetalleCasoBase, FilaCaso, FiltroReclamos, PestanaReclamos, RepositorioDinero, TipoCaso,
} from "../../tipos/dinero";
import { textoMotivo } from "../../tipos/dinero";
import { TEXTO_ERROR_MOTIVO, validarMotivo } from "../../../reglas/motivo";
import { boleto } from "../../../locales/formato";
import type { Contexto } from "../contexto";
import { EQUIPO } from "../equipo";
import type { CasoInterno, EstadoDinero } from "./estado";
import { emitirBoletoPagado } from "./finanzas";
import { DATOS_COMPRADORES } from "./datos";
import {
  bloqueoPorSesion, coincide, exigirMotivo, exito, falla, historialDe, ms, NO_ENCONTRADO, paginar, persona, registrar,
  rifaBreve, sumarHoras, usuarioBreve, type Falla,
} from "./util";

type Metodos = Pick<RepositorioDinero,
  | "colaReclamos" | "detalleCaso" | "resolverCaso" | "escalarCaso" | "reasignarCaso" | "decidirAlerta"
  | "resolverBloqueoChat" | "levantarBloqueoCuenta" | "abrirCaso">;

type CrearDevolucion = (s: Sesion, e: Parameters<RepositorioDinero["pedirDevolucion"]>[1]) => { id: string } | string;

const TIPO_DE_PESTANA: Record<PestanaReclamos, TipoCaso> = { casos: "soporte", alertas: "alerta", bloqueos: "bloqueo" };
const RANGO_RIESGO = { alto: 0, medio: 1, bajo: 2 } as const;

export function pendientesReclamos(est: EstadoDinero): number {
  return [...est.casos.values()].filter((c) => c.estado !== "cerrado").length;
}

/** Abre un caso nuevo (A9 «Abrir caso», A7 desde una partida, A8 incumplimiento). */
export function nuevoCaso(
  ctx: Contexto, est: EstadoDinero, s: Sesion,
  datos: { asunto: string; usuario: IdUsuario; papel?: "rifador" | "ganador" | "comprador"; rifa?: IdRifa; motivo: Motivo; pantalla: string; objetos?: string[] },
): CasoInterno {
  est.secuencia.cs += 1;
  const id = `CS-${String(est.secuencia.cs).padStart(4, "0")}` as IdCaso;
  const r = registrar(ctx, est.extras, {
    actor: persona(s.persona.clave), accion: "Abrió un caso", pantalla: datos.pantalla, rifa: datos.rifa, usuario: datos.usuario,
    detalle: `${id} · ${datos.asunto}`,
    extra: { tipo: "caso_alerta", motivo: textoMotivo(datos.motivo.codigo), objetos: [id, ...(datos.objetos ?? [])], historial: { "*": `Abrió el caso ${id}` } },
  });
  const c: CasoInterno = {
    id, tipo: "soporte", asunto: datos.asunto, estado: "abierto", origen: "persona", canal: "Panel",
    participantes: [datos.papel ? { usuario: datos.usuario, papel: datos.papel } : { usuario: datos.usuario }],
    recibido: r.cuando, vence: sumarHoras(r.cuando, 48), responsable: s.persona.clave,
    mensaje: { texto: `${textoMotivo(datos.motivo.codigo)}. ${datos.motivo.detalle.trim()}`, cuando: r.cuando },
    hallazgos: [], respuestaSugerida: "",
  };
  if (datos.rifa) c.rifa = datos.rifa;
  est.casos.set(id, c);
  return c;
}

/**
 * Enlace `ctx.enlaces.crearCaso`: el grupo de moderación (A14) pasa un reporte a
 * Reclamos y fraude y aquí se abre un caso de soporte de verdad, sin responsable.
 */
export function casoDesdeEnlace(
  ctx: Contexto, est: EstadoDinero,
  d: { usuario: IdUsuario; titulo: string; origen: string; rifa?: IdRifa; detalle?: string; quien: ClavePersona },
): IdCaso {
  est.secuencia.cs += 1;
  const id = `CS-${String(est.secuencia.cs).padStart(4, "0")}` as IdCaso;
  const r = registrar(ctx, est.extras, {
    actor: persona(d.quien), accion: "Abrió un caso", pantalla: "A9", rifa: d.rifa, usuario: d.usuario,
    detalle: `${id} · ${d.titulo} · desde ${d.origen}`,
    extra: { tipo: "caso_alerta", objetos: [id], historial: { "*": `Abrió el caso desde ${d.origen}` } },
  });
  const c: CasoInterno = {
    id, tipo: "soporte", asunto: d.titulo, estado: "abierto", origen: "persona", canal: d.origen,
    participantes: [{ usuario: d.usuario }], recibido: r.cuando, vence: sumarHoras(r.cuando, 48),
    mensaje: { texto: d.detalle?.trim() || d.titulo, cuando: r.cuando }, hallazgos: [], respuestaSugerida: "",
  };
  if (d.rifa && ctx.rifas.has(d.rifa)) c.rifa = d.rifa;
  est.casos.set(id, c);
  return id;
}

/**
 * A-07 (RQ-215): al bloquearse un ingreso (códigos o contraseñas fallidos) soporte abre una
 * alerta de «Ingreso bloqueado» que aparece en las alertas de A9. Con datos de ejemplo se
 * llama por el enlace `ctx.enlaces.alertaIngresoBloqueado` (pedido a la sesión: llamarlo
 * desde `ingresar` al bloquear); con la API, la crea el módulo de soporte (`sop_alertas`).
 */
export function alertaIngresoBloqueado(
  ctx: Contexto, est: EstadoDinero,
  d: { usuario?: IdUsuario; persona?: ClavePersona; canal: "app" | "panel"; motivo: string; intentos?: number },
): IdCaso {
  est.secuencia.cs += 1;
  const id = `CS-${String(est.secuencia.cs).padStart(4, "0")}` as IdCaso;
  const quien = d.persona ? `${d.persona} (panel)` : d.usuario ? (ctx.usuarios.get(d.usuario)?.alias ?? d.usuario) : "desconocido";
  const r = registrar(ctx, est.extras, {
    actor: { tipo: "sistema" }, accion: "Abrió una alerta de ingreso bloqueado", pantalla: "A9", usuario: d.usuario,
    detalle: `${id} · ${quien} · ${d.motivo}`,
    extra: { area: "Soporte", tipo: "caso_alerta", objetos: [id], historial: { "*": "Abrió la alerta de ingreso bloqueado" } },
  });
  const c: CasoInterno = {
    id, tipo: "alerta", clase: "ingreso_bloqueado", asunto: "Ingreso bloqueado", estado: "abierto", origen: "sistema", riesgo: "medio",
    participantes: d.usuario ? [{ usuario: d.usuario }] : [], recibido: r.cuando, vence: sumarHoras(r.cuando, 72), canal: d.canal,
    ingreso: { canal: d.canal, motivo: d.motivo, cuando: r.cuando, ...(d.intentos !== undefined ? { intentos: d.intentos } : {}) },
    cuentas: [], relacionados: d.persona ? [{ etiqueta: "Persona del panel", valor: d.persona }] : [],
  };
  est.casos.set(id, c);
  return id;
}

export function crearReclamos(ctx: Contexto, est: EstadoDinero, crearDevolucion: CrearDevolucion): Metodos & { filaCaso(c: CasoInterno): FilaCaso } {
  const reg = (n: Parameters<typeof registrar>[2]) => registrar(ctx, est.extras, n);
  const alias = (id: IdUsuario) => ctx.usuarios.get(id)?.alias ?? id;

  function filaCaso(c: CasoInterno): FilaCaso {
    const f: FilaCaso = {
      id: c.id, tipo: c.tipo, asunto: c.asunto, estado: c.estado,
      participantes: c.participantes.map((p) => (p.papel ? { usuario: usuarioBreve(ctx, p.usuario), papel: p.papel } : { usuario: usuarioBreve(ctx, p.usuario) })),
      recibido: c.recibido, vence: c.vence, origen: c.origen,
    };
    if (c.rifa) f.rifa = rifaBreve(ctx, c.rifa);
    if (c.responsable) f.responsable = c.responsable;
    if (c.riesgo) f.riesgo = c.riesgo;
    if (c.confianza !== undefined) f.confianza = c.confianza;
    if (c.cierre) f.cerrado = c.cierre.cuando;
    if (c.tipo === "alerta") f.clase = c.clase ?? "fraude";
    if (c.ingreso) f.ingreso = { ...c.ingreso };
    return f;
  }

  const abierto = (id: IdCaso, tipo?: TipoCaso): CasoInterno | Falla => {
    const c = est.casos.get(id);
    if (!c || (tipo && c.tipo !== tipo)) return NO_ENCONTRADO("el caso");
    if (c.estado === "cerrado") return falla("estado_invalido", "Este caso ya está cerrado.");
    return c;
  };
  const esFalla = (x: CasoInterno | Falla): x is Falla => "ok" in x;

  const cerrar = (c: CasoInterno, quien: ClavePersona, cuando: string, resultado: string, motivo?: Motivo, respuesta?: string) => {
    c.estado = "cerrado";
    c.cierre = { quien, cuando, resultado };
    if (motivo) c.cierre.motivo = { ...motivo };
    if (respuesta) c.cierre.respuesta = respuesta;
  };

  return {
    filaCaso,

    async colaReclamos(token, f: FiltroReclamos) {
      const s = ctx.exigir(token, "reclamos.ver", false);
      if (!s.ok) return s;
      const yo = s.sesion.persona.clave;
      const pestana = f.pestana ?? "casos";
      const segmento = f.segmento ?? "abiertos";
      const todos = [...est.casos.values()];
      const abiertos = todos.filter((c) => c.estado !== "cerrado");
      const filas = todos
        .filter((c) => c.tipo === TIPO_DE_PESTANA[pestana])
        .filter((c) => (segmento === "abiertos" ? c.estado !== "cerrado" : c.estado === "cerrado"))
        .filter((c) => !f.asignadosAMi || c.responsable === yo)
        .filter((c) => !f.rifa || c.rifa === f.rifa)
        .filter((c) => !f.responsable || c.responsable === f.responsable)
        .filter((c) => coincide(`${c.id} ${c.asunto} ${c.rifa ?? ""} ${c.participantes.map((p) => alias(p.usuario)).join(" ")}`, f.busqueda))
        .sort((a, b) => {
          if (segmento === "cerrados") return ms(b.cierre?.cuando ?? b.recibido) - ms(a.cierre?.cuando ?? a.recibido);
          if (a.tipo === "soporte") return ms(a.vence) - ms(b.vence);
          return RANGO_RIESGO[a.riesgo ?? "bajo"] - RANGO_RIESGO[b.riesgo ?? "bajo"] || (b.confianza ?? 0) - (a.confianza ?? 0);
        })
        .map(filaCaso);
      const cuenta = (t: TipoCaso) => abiertos.filter((c) => c.tipo === t).length;
      return exito({
        resumen: {
          pendientes: abiertos.length,
          pestanas: { casos: cuenta("soporte"), alertas: cuenta("alerta"), bloqueos: cuenta("bloqueo") },
          asignadosAMi: abiertos.filter((c) => c.responsable === yo).length,
        },
        filas: paginar(filas, f.pagina, f.porPagina),
      });
    },

    async detalleCaso(token, id) {
      const s = ctx.exigir(token, "reclamos.ver", false);
      if (!s.ok) return s;
      const c = est.casos.get(id);
      if (!c) return NO_ENCONTRADO("el caso");
      const permiso = c.tipo === "soporte" ? "reclamos.resolver" : "reclamos.bloquear";
      const cerrado: Bloqueo | null = c.estado === "cerrado" ? { razon: "estado" } : null;
      const fila = filaCaso(c);
      // A-05: registro del jugador de cada participante (documento con 4 dígitos, sin dirección).
      fila.participantes = fila.participantes.map((p) => {
        const datos = DATOS_COMPRADORES[p.usuario.id];
        return datos ? { ...p, datos: { ...datos } } : p;
      });
      const base: DetalleCasoBase = {
        ...fila,
        historial: historialDe(ctx, est.extras, [c.id]),
        acciones: {
          resolver: bloqueoPorSesion(s.sesion, permiso) ?? cerrado ?? true,
          escalar: bloqueoPorSesion(s.sesion, "reclamos.resolver") ?? cerrado ?? true,
          reasignar: bloqueoPorSesion(s.sesion, "reclamos.resolver") ?? cerrado ?? true,
        },
      };
      if (c.canal) base.canal = c.canal;
      if (c.sugerencia && c.estado !== "cerrado") base.sugerencia = c.sugerencia;
      if (c.cierre) base.cierre = c.cierre;
      let det: DetalleCaso;
      if (c.tipo === "soporte") {
        const rifa = c.boleto ? ctx.rifas.get(c.boleto.rifa) : undefined;
        det = {
          ...base, tipo: "soporte",
          mensaje: c.mensaje ?? { texto: c.asunto, cuando: c.recibido },
          hallazgos: (c.hallazgos ?? []).map((x) => ({ ...x })),
          resoluciones: [
            { codigo: "emitir_boleto", disponible: !!c.boleto && !!rifa && rifa.estado === "en_venta" },
            { codigo: "devolver", disponible: !!c.pago },
            { codigo: "responder", disponible: true },
            { codigo: "cerrar_sin_accion", disponible: true },
          ],
          respuestaSugerida: c.respuestaSugerida ?? "",
        };
        if (c.boleto) det.boleto = { ...c.boleto, alternativas: [...c.boleto.alternativas] };
        if (c.pago) det.pago = { ...c.pago };
        if (c.resolucionSugerida) det.resolucionSugerida = c.resolucionSugerida;
      } else if (c.tipo === "alerta") {
        det = {
          ...base, tipo: "alerta",
          cuentas: (c.cuentas ?? []).map((x) => {
            const cuenta = {
              usuario: usuarioBreve(ctx, x.usuario), documento: x.documento, creada: x.creada, boletos: x.boletos, contracargos: x.contracargos,
              bloqueada: est.bloqueadas.has(x.usuario) || ctx.usuarios.get(x.usuario)?.estado === "suspendido",
            };
            return x.identidadVerificada ? { ...cuenta, identidadVerificada: x.identidadVerificada } : cuenta;
          }),
          relacionados: (c.relacionados ?? []).map((x) => ({ ...x })),
        };
        if (c.entregaPausable) det.entregaPausable = c.entregaPausable;
        if (c.ingreso) det.ingreso = { ...c.ingreso };
        if (c.decisionSugerida && c.estado !== "cerrado") det.decisionSugerida = { ...c.decisionSugerida };
      } else {
        det = {
          ...base, tipo: "bloqueo", dato: c.dato ?? "enlace_pago", conversacion: c.conversacion ?? [],
          mensajeSugerido: c.mensajeSugerido ?? "", bloqueoVigente: c.bloqueoVigente ?? true,
        };
      }
      return exito(det);
    },

    async resolverCaso(token, id, e) {
      const s = ctx.exigir(token, "reclamos.resolver");
      if (!s.ok) return s;
      const c = abierto(id, "soporte");
      if (esFalla(c)) return c;
      const quien = s.sesion.persona.clave;
      if (!e.respuesta?.trim() && e.resolucion !== "devolver") return falla("estado_invalido", "Escribe la respuesta para el usuario.");
      const usuario = c.participantes[0]?.usuario;
      switch (e.resolucion) {
        case "emitir_boleto": {
          if (!c.boleto || !c.pago) return falla("estado_invalido", "Este caso no tiene un boleto para emitir.");
          const rifa = ctx.rifas.get(c.boleto.rifa);
          if (!rifa || rifa.estado !== "en_venta") return falla("estado_invalido", "La rifa ya no está en venta. Devuelve el dinero.");
          const numero = e.boleto ?? c.boleto.numero;
          if (numero === c.boleto.numero && !c.boleto.libre) {
            return falla("estado_invalido", `El boleto N.º ${boleto(numero, rifa.boletos)} ya no está libre. Elige otro número libre o devuelve el dinero.`);
          }
          const r = reg({
            actor: persona(quien), accion: "Resolvió un caso", pantalla: "A9", rifa: rifa.id, usuario,
            detalle: `${c.id} · Emitió el boleto N.º ${boleto(numero, rifa.boletos)} a ${alias(usuario ?? "US-100214")}`,
            extra: { tipo: "caso_alerta", objetos: [c.id, `conciliacion:${rifa.id}`], historial: { "*": "Resolvió el caso: emitió el boleto", [`conciliacion:${rifa.id}`]: `Emitió el boleto de ${alias(usuario ?? "US-100214")} (${c.id})` } },
          });
          emitirBoletoPagado(ctx, est, rifa.id, c.pago.movimiento);
          c.boleto.libre = numero !== c.boleto.numero ? c.boleto.libre : false;
          cerrar(c, quien, r.cuando, `Boleto N.º ${boleto(numero, rifa.boletos)} emitido`, undefined, e.respuesta);
          return exito(filaCaso(c), "Caso resuelto. Queda en la bitácora.");
        }
        case "devolver": {
          const m = exigirMotivo(e.motivo, "devolucion");
          if (m || !e.motivo) return m ?? falla("motivo_requerido", TEXTO_ERROR_MOTIVO.sin_opcion);
          if (!c.pago || !c.rifa || !usuario) return falla("estado_invalido", "Este caso no tiene un pago para devolver.");
          const d = crearDevolucion(s.sesion, { rifa: c.rifa, destinatarios: [{ usuario, valor: c.pago.valor }], motivo: e.motivo, partida: c.pago.movimiento, caso: c.id });
          if (typeof d === "string") return falla("estado_invalido", d);
          c.estado = "esperando_finanzas";
          c.responsable = "crios";
          return exito(filaCaso(c), `Devolución ${d.id} pedida a Finanzas. La aprueban dos personas. Queda en la bitácora.`);
        }
        case "responder":
        case "cerrar_sin_accion": {
          if (e.resolucion === "cerrar_sin_accion") {
            const m = exigirMotivo(e.motivo, "cerrar_sin_accion");
            if (m) return m;
          }
          const r = reg({
            actor: persona(quien), accion: "Cerró un caso", pantalla: "A9", rifa: c.rifa, usuario,
            detalle: `${c.id} · ${e.resolucion === "responder" ? "Respuesta enviada al usuario" : "Cerrado sin acción"}`,
            extra: { tipo: "caso_alerta", motivo: e.motivo ? textoMotivo(e.motivo.codigo) : "Resuelto con información", objetos: [c.id], historial: { "*": "Cerró el caso" } },
          });
          cerrar(c, quien, r.cuando, e.resolucion === "responder" ? "Resuelto con información" : "Cerrado sin acción", e.motivo, e.respuesta);
          return exito(filaCaso(c), "Caso resuelto. Queda en la bitácora.");
        }
      }
    },

    async escalarCaso(token, id, a, nota) {
      const s = ctx.exigir(token, "reclamos.resolver");
      if (!s.ok) return s;
      const c = abierto(id);
      if (esFalla(c)) return c;
      reg({
        actor: persona(s.sesion.persona.clave), accion: a === "finanzas" ? "Escaló un caso a Finanzas" : "Escaló un caso a Cumplimiento", pantalla: "A9",
        rifa: c.rifa, detalle: `${c.id}${nota?.trim() ? ` · ${nota.trim()}` : ""}`,
        extra: { tipo: "caso_alerta", objetos: [c.id], historial: { "*": a === "finanzas" ? "Escaló a Finanzas" : "Escaló a Cumplimiento" } },
      });
      c.estado = a === "finanzas" ? "esperando_finanzas" : "escalado_cumplimiento";
      c.responsable = a === "finanzas" ? "crios" : "vortiz";
      return exito(filaCaso(c), `Caso escalado a ${a === "finanzas" ? "Finanzas" : "Cumplimiento"}. Queda en la bitácora.`);
    },

    async reasignarCaso(token, id, a) {
      const s = ctx.exigir(token, "reclamos.resolver");
      if (!s.ok) return s;
      const c = abierto(id);
      if (esFalla(c)) return c;
      const p = EQUIPO.find((x) => x.clave === a);
      if (!p || p.rol === "fiscalizacion") return falla("estado_invalido", "Elige una persona del equipo.");
      reg({
        actor: persona(s.sesion.persona.clave), accion: "Reasignó un caso", pantalla: "A9", rifa: c.rifa, detalle: `${c.id} · a ${p.nombre}`,
        extra: { tipo: "caso_alerta", objetos: [c.id], historial: { "*": `Reasignó a ${p.nombre}` } },
      });
      c.responsable = a;
      return exito(filaCaso(c), `Caso reasignado a ${p.nombre}. Queda en la bitácora.`);
    },

    async decidirAlerta(token, id, e) {
      const s = ctx.exigir(token, e.decision === "descartar" ? "reclamos.resolver" : "reclamos.bloquear");
      if (!s.ok) return s;
      const c = abierto(id, "alerta");
      if (esFalla(c)) return c;
      const quien = s.sesion.persona.clave;
      if (e.decision === "descartar") {
        const m = exigirMotivo(e.motivo, "descartar_alerta");
        if (m) return m;
        const r = reg({
          actor: persona(quien), accion: "Descartó una alerta de fraude", pantalla: "A9", rifa: c.rifa, detalle: `${c.id} · ${c.asunto}`,
          extra: { tipo: "caso_alerta", motivo: textoMotivo(e.motivo.codigo), objetos: [c.id], historial: { "*": "Descartó la alerta" } },
        });
        cerrar(c, quien, r.cuando, "Alerta descartada", e.motivo);
        return exito(filaCaso(c), "Alerta descartada. Queda en la bitácora.");
      }
      const m = exigirMotivo(e.motivo, "bloquear_cuenta");
      if (m) return m;
      const cuentas = (c.cuentas ?? []).map((x) => x.usuario);
      const aBloquear = e.decision === "bloquear_todas" ? cuentas : e.cuenta && cuentas.includes(e.cuenta) ? [e.cuenta] : [];
      if (aBloquear.length === 0) return falla("estado_invalido", "Elige la cuenta que se bloquea.");
      if (e.pausarEntrega && e.pausarEntrega !== c.entregaPausable) return falla("estado_invalido", "Esa entrega no está ligada a la alerta.");
      let ultimo = "";
      for (const u of aBloquear) {
        const r = reg({
          actor: persona(quien), accion: "Bloqueó una cuenta", pantalla: "A9", usuario: u, rifa: c.rifa, detalle: `${alias(u)} · ${c.id}`,
          extra: { tipo: "bloqueo_sancion", motivo: textoMotivo(e.motivo.codigo), objetos: [c.id], historial: { "*": `Bloqueó la cuenta ${alias(u)}` }, antes: "Estado: Activo", despues: "Estado: Bloqueada" },
        });
        ultimo = r.cuando;
        est.bloqueadas.add(u);
        const usuario = ctx.usuarios.get(u);
        if (usuario) usuario.estado = "suspendido";
      }
      if (e.pausarEntrega) {
        const en = est.entregas.get(e.pausarEntrega);
        if (en) {
          en.pausada = true;
          const r = reg({
            actor: persona(quien), accion: "Pausó una entrega", pantalla: "A9", rifa: e.pausarEntrega, detalle: `${e.pausarEntrega} · por la alerta ${c.id}`,
            extra: { tipo: "entrega", motivo: textoMotivo(e.motivo.codigo), objetos: [c.id, `entrega:${e.pausarEntrega}`], historial: { "*": "Pausó la entrega" } },
          });
          ultimo = r.cuando;
        }
      }
      cerrar(c, quien, ultimo, `Cuenta bloqueada: ${aBloquear.map(alias).join(" y ")}`, e.motivo);
      return exito(filaCaso(c), aBloquear.length > 1 ? "Cuentas bloqueadas. Queda en la bitácora." : "Cuenta bloqueada. Queda en la bitácora.");
    },

    async resolverBloqueoChat(token, id, e) {
      const s = ctx.exigir(token, "reclamos.bloquear");
      if (!s.ok) return s;
      const c = abierto(id, "bloqueo");
      if (esFalla(c)) return c;
      const quien = s.sesion.persona.clave;
      if (e.levantar) {
        const m = exigirMotivo(e.motivo, "levantar_bloqueo_chat");
        if (m) return m;
      }
      const otro = c.participantes.find((p) => p.papel !== "rifador")?.usuario;
      const rifador = c.participantes.find((p) => p.papel === "rifador")?.usuario;
      if (e.mensajeGanador?.trim() && otro) {
        reg({
          actor: persona(quien), accion: "Escribió a un usuario", pantalla: "A9", rifa: c.rifa, usuario: otro, detalle: `${c.id} · a ${alias(otro)}`,
          extra: { tipo: "caso_alerta", objetos: [c.id], historial: { "*": `Escribió a ${alias(otro)}` } },
        });
      }
      if (e.proponerAdvertencia && rifador) {
        reg({
          actor: persona(quien), accion: "Propuso una advertencia", pantalla: "A9", rifa: c.rifa, usuario: rifador,
          detalle: `${alias(rifador)} · ${c.id} · se decide en Sanciones`,
          extra: { tipo: "bloqueo_sancion", objetos: [c.id], historial: { "*": "Propuso una advertencia al rifador" } },
        });
      }
      const r = reg({
        actor: persona(quien), accion: e.levantar ? "Levantó un bloqueo en un chat" : "Mantuvo un bloqueo en un chat", pantalla: "A9", rifa: c.rifa, usuario: rifador,
        detalle: `${c.id} · ${c.dato === "telefono" ? "teléfono" : "enlace de pago"}`,
        extra: { tipo: "bloqueo_sancion", motivo: e.motivo ? textoMotivo(e.motivo.codigo) : undefined, objetos: [c.id], historial: { "*": e.levantar ? "Levantó el bloqueo" : "Mantuvo el bloqueo" } },
      });
      c.bloqueoVigente = !e.levantar;
      cerrar(c, quien, r.cuando, e.levantar ? "Bloqueo levantado" : "Bloqueo mantenido", e.motivo, e.mensajeGanador?.trim() || undefined);
      return exito(filaCaso(c), "Bloqueo resuelto. Queda en la bitácora.");
    },

    async levantarBloqueoCuenta(token, usuario, motivo) {
      const s = ctx.exigir(token, "reclamos.bloquear");
      if (!s.ok) return s;
      if (!est.bloqueadas.has(usuario)) return falla("estado_invalido", "Esta cuenta no la bloqueó una decisión de Reclamos y fraude.");
      const m = exigirMotivo(motivo, "levantar_bloqueo_cuenta");
      if (m) return m;
      reg({
        actor: persona(s.sesion.persona.clave), accion: "Levantó el bloqueo de una cuenta", pantalla: "A9", usuario, detalle: alias(usuario),
        extra: { tipo: "bloqueo_sancion", motivo: textoMotivo(motivo.codigo), antes: "Estado: Bloqueada", despues: "Estado: Activo" },
      });
      est.bloqueadas.delete(usuario);
      const u = ctx.usuarios.get(usuario);
      if (u) u.estado = "activo";
      return exito(undefined, "Bloqueo levantado. Queda en la bitácora.");
    },

    async abrirCaso(token, e) {
      const sr = ctx.exigir(token, "reclamos.resolver");
      const s = sr.ok ? sr : ctx.exigir(token, "finanzas.aprobar");
      if (!s.ok) return s;
      const error = validarMotivo(e.motivo);
      if (error) return falla("motivo_requerido", TEXTO_ERROR_MOTIVO[error]);
      if (!e.asunto?.trim() || !ctx.usuarios.has(e.usuario)) return falla("estado_invalido", "Escribe el asunto y elige al usuario.");
      if (e.rifa && !ctx.rifas.has(e.rifa)) return NO_ENCONTRADO("la rifa");
      const c = nuevoCaso(ctx, est, s.sesion, {
        asunto: e.asunto.trim(), usuario: e.usuario, motivo: e.motivo, pantalla: e.partida ? "A7" : "A9",
        ...(e.rifa ? { rifa: e.rifa } : {}), objetos: e.rifa && e.partida ? [`conciliacion:${e.rifa}`] : [],
      });
      if (e.partida && e.rifa) {
        const p = est.conciliaciones.get(e.rifa)?.partidas.find((x) => x.id === e.partida);
        if (p) p.caso = c.id;
      }
      return exito(filaCaso(c), `Caso ${c.id} abierto. Queda en la bitácora.`);
    },
  };
}

