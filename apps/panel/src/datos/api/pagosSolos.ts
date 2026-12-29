/** A7 · los pagos que salen solos, y A3 · las videollamadas de quien no hizo la selfie. */
import type { IdRifa, IdUsuario } from "../tipos/comun";
import type { PagoSolo, RepositorioPagosSolos, RepositorioVideollamadas, Videollamada } from "../tipos/servidor";
import { falla, fechaHora, hecho, leido, lista, motivoApi, numero, obj, r, si, texto, type J, type Nucleo } from "./comun";

const ESTADO: Record<string, PagoSolo["estado"]> = { programado: "programado", frenado: "frenado", a_persona: "frenado", pagado: "pagado", salio: "pagado", devuelto: "devuelto", rechazado: "devuelto" };

export function pagoSoloDe(x: J): PagoSolo | null {
  const solo = obj(x.solo);
  if (!solo) return null;
  const rifa = obj(x.rifa) ?? {};
  const fr = obj(solo.frenado);
  return {
    movimiento: texto(x.movimiento) ?? "",
    rifa: { id: (texto(rifa.codigo) ?? "") as IdRifa, nombre: texto(rifa.nombre) ?? "", rifador: texto(rifa.rifador) ?? "", ...(rifa.moneda !== "COP" ? si("moneda", texto(rifa.moneda)) : {}) },
    valor: numero(x.valor) ?? 0,
    estado: ESTADO[texto(solo.estado) ?? ""] ?? "programado",
    texto: texto(solo.texto) ?? "",
    ...si("sale", fechaHora(solo.programado_para)),
    ...si("frenaHasta", fechaHora(solo.se_frena_hasta)),
    chequeos: lista(solo.chequeos).map((c) => ({ codigo: texto(c.codigo) ?? "", texto: texto(c.texto) ?? "", cumple: c.cumplido === true })),
    ...(fr ? { frenado: { ...si("quien", texto(obj(fr.quien)?.nombre) ?? texto(fr.quien)), ...si("cuando", fechaHora(fr.cuando ?? fr.en)), ...si("motivo", texto(fr.motivo)) } } : {}),
  };
}

export function operacionesPagosSolos(n: Nucleo): RepositorioPagosSolos {
  return {
    async pagosSolos(token) {
      const s = await n.lectura(token, "finanzas.ver");
      if (!s) return falla("sin_permiso", "Tu rol no puede ver los pagos.");
      return leido(async () => {
        const [x, filas] = await Promise.all([n.get(token, "/admin/finanzas/pagos-solos"), n.todas(token, "/admin/finanzas/desembolsos", { segmento: "solos" })]);
        return {
          encendido: x.encendido === true,
          tope: numero(x.tope) ?? 0,
          horaSalida: texto(x.hora_salida) ?? "",
          horaLimite: texto(x.hora_limite) ?? "",
          salenHoy: numero(x.salen_hoy) ?? 0,
          valorHoy: numero(x.valor_hoy) ?? 0,
          programados: numero(x.programados) ?? 0,
          salieronSolos: numero(x.salieron_solos) ?? 0,
          filas: filas.map(pagoSoloDe).filter((p): p is PagoSolo => p !== null),
          puedeFrenar: s.permisos.includes("finanzas.pedir") && !s.soloLectura,
        };
      });
    },
    frenarPagoSolo: (token, rifa, motivo) =>
      n.escribir(token, async () => hecho(undefined, await n.pedir("POST", `/admin/finanzas/desembolsos/${r(rifa)}/freno`, token, { cuerpo: { motivo } }), "Frenaste el pago. Ahora lo aprueba una persona.")),
    apagarPagosSolos: (token, motivo) =>
      n.escribir(token, async () => hecho(undefined, await n.pedir("POST", "/admin/finanzas/pagos-solos/apagado", token, { cuerpo: { motivo } }), "Apagaste los pagos que salen solos.")),
  };
}

function videollamada(x: J): Videollamada {
  const estado = texto(x.estado);
  return {
    id: texto(x.id) ?? "",
    ...si("usuario", texto(x.usuario_codigo) as IdUsuario | undefined),
    nombre: texto(x.nombre_titular) ?? "",
    ...si("representante", texto(x.representante_nombre)),
    estado: estado === "agendada" || estado === "resuelta" ? estado : "pedida",
    estadoTexto: texto(x.estado_visible) ?? "",
    pedida: fechaHora(x.pedida_en) ?? "",
    ...si("agendarAntesDe", fechaHora(x.agendar_antes_de)),
    ...si("agendadaPara", fechaHora(x.agendada_para)),
    ...si("enlace", texto(x.enlace)),
    inasistencias: numero(x.inasistencias) ?? 0,
  };
}

export function operacionesVideollamadas(n: Nucleo): RepositorioVideollamadas {
  return {
    async videollamadas(token) {
      const s = await n.lectura(token, "perfiles.ver");
      if (!s) return falla("sin_permiso", "Tu rol no puede ver los perfiles.");
      return leido(async () => ({ filas: (await n.todas(token, "/admin/videollamadas")).map(videollamada), puede: s.permisos.includes("perfiles.decidir") && !s.soloLectura }));
    },
    agendarVideollamada: (token, id, cuando, enlace) =>
      n.escribir(token, async () => hecho(undefined, await n.pedir("PUT", `/admin/videollamadas/${r(id)}/agenda`, token, { cuerpo: { cuando, enlace } }), "Agendaste la videollamada. Ya le avisamos.")),
    resolverVideollamada: (token, id, e) =>
      n.escribir(token, async () => {
        const x = await n.pedir("POST", `/admin/videollamadas/${r(id)}/resultado`, token, {
          cuerpo: {
            resultado: e.resultado,
            ...(e.motivo ? motivoApi(e.motivo) : {}),
            ...si("nota", e.nota?.trim() || undefined),
            ...(e.confirmaRevision ? { confirma_revision: true } : {}),
            ...(e.personasDistintas ? { personas_distintas: true } : {}),
            ...(e.permitirNuevoIntento !== undefined ? { permitir_nuevo_intento: e.permitirNuevoIntento } : {}),
          },
        });
        return hecho(undefined, x, e.resultado === "aprobada" ? "Aprobaste el perfil." : e.resultado === "rechazada" ? "Rechazaste el perfil." : "Quedó otra vez por agendar.");
      }),
  };
}
