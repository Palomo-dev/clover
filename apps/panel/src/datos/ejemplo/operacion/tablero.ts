/**
 * A2 · Tablero: pendientes por cola, sorteos del día y alertas abiertas.
 * Las filas de A3–A6 salen de los datos del grupo. En las de Dinero y Moderación, los
 * pendientes son los vivos (`ctx.pendientesVivos()`); «vencen hoy», «más antiguo» y
 * «riesgo alto» vienen de la tabla del diseño.
 */
import type { Alerta, ResumenCola, SorteoDelDia, Tablero, RepositorioOperacion, GrupoCola } from "../../tipos/operacion";
import { MOTIVOS_DESCARTE_ALERTA } from "../../tipos/operacion";
import type { FechaHora, PantallaCola, Permiso } from "../../tipos/comun";
import type { Contexto } from "../contexto";
import type { EstadoOperacion, Sorteo } from "./estado";
import { resumenPerfilesTablero } from "./perfiles";
import { resumenRevisionTablero } from "./revision";
import { resumenAutorizacionesTablero } from "./autorizaciones";
import { coincidenFuentes, confirmarAntes, cierreVentas, reporteAntes, resumenSorteosTablero } from "./sorteos";
import { reglaTamano } from "./revision";
import { P, diaAnterior, diaSiguiente, exito, falla, fechaDe, ms, revisarMotivo } from "./utiles";

const T = (f: string, h: string) => `${f}T${h}:00-05:00`;

export const ALERTAS_SEMILLA: Alerta[] = [
  {
    id: "AL-0105", cuando: T("2026-12-04", "10:31"), origen: "A6", rifa: "RF-00163", estado: "abierta",
    texto: "Hoy juega la RF-00163 Televisor Samsung Neo QLED 65\": las ventas cerraron ayer a las 23:00. El reporte previo vence a las 22:00.",
    enlace: { texto: "Abrir en Sorteos", ruta: "/sorteos?id=RF-00163" },
  },
  {
    id: "AL-0104", cuando: T("2026-12-04", "09:48"), origen: "A6", rifa: "RF-00168", estado: "abierta",
    texto: "Una corrección de resultado espera la segunda aprobación: RF-00168 Generador eléctrico Honda EU22i.",
    enlace: { texto: "Abrir en Sorteos", ruta: "/sorteos?id=RF-00168" },
  },
  {
    id: "AL-0103", cuando: T("2026-12-04", "08:20"), origen: "A9", rifa: "RF-00151", estado: "abierta",
    texto: "4 cuentas nuevas compraron boletos de la RF-00151 iPhone 17 Pro con la misma tarjeta.",
    sugerencia: {
      accion: "Revisar las compras",
      motivo: "4 cuentas creadas esta semana pagaron con la misma tarjeta boletos de la misma rifa.",
      confianza: 86,
    },
    enlace: { texto: "Abrir en Reclamos y fraude", ruta: "/reclamos" },
  },
  {
    id: "AL-0102", cuando: T("2026-12-04", "07:55"), origen: "A5", rifa: "RF-00162", estado: "abierta",
    texto: "El radicado RAD-2026-00418 (RF-00162) lleva 11 de 15 días hábiles sin respuesta. Vence el 11/12/2026.",
    enlace: { texto: "Abrir en Autorizaciones", ruta: "/autorizaciones?id=RF-00162" },
  },
  {
    id: "AL-0101", cuando: T("2026-12-04", "06:10"), origen: "A7", estado: "abierta",
    texto: "2 pagos de ayer siguen sin conciliar: MV-104233 y MV-104251.",
    enlace: { texto: "Abrir en Finanzas", ruta: "/finanzas" },
  },
];

interface FilaFija {
  cola: PantallaCola;
  grupo: GrupoCola;
  nombre: string;
  ruta: string;
  permiso: Permiso;
  vencenHoy?: number;
  masAntiguo?: FechaHora;
  riesgoAlto: number | null;
}

/** Orden y datos de la tabla «Pendientes por cola» (Dinero y Moderación, del diseño). */
const COLAS: FilaFija[] = [
  { cola: "A3", grupo: "operacion", nombre: "Perfiles", ruta: "/perfiles", permiso: "perfiles.ver", riesgoAlto: 0 },
  { cola: "A4", grupo: "operacion", nombre: "Revisión de rifas", ruta: "/rifas", permiso: "rifas.ver", riesgoAlto: 0 },
  { cola: "A5", grupo: "operacion", nombre: "Autorizaciones", ruta: "/autorizaciones", permiso: "autorizaciones.ver", riesgoAlto: null },
  { cola: "A6", grupo: "operacion", nombre: "Sorteos", ruta: "/sorteos", permiso: "sorteos.ver", riesgoAlto: null },
  { cola: "A7", grupo: "dinero", nombre: "Finanzas", ruta: "/finanzas", permiso: "finanzas.ver", vencenHoy: 5, masAntiguo: T("2026-11-30", "14:12"), riesgoAlto: null },
  { cola: "A8", grupo: "dinero", nombre: "Entregas", ruta: "/entregas", permiso: "entregas.ver", vencenHoy: 1, masAntiguo: T("2026-11-25", "10:00"), riesgoAlto: null },
  { cola: "A9", grupo: "dinero", nombre: "Reclamos y fraude", ruta: "/reclamos", permiso: "reclamos.ver", vencenHoy: 3, masAntiguo: T("2026-12-01", "08:47"), riesgoAlto: 4 },
  { cola: "A13", grupo: "moderacion", nombre: "Videos", ruta: "/videos", permiso: "videos.ver", vencenHoy: 9, masAntiguo: T("2026-12-03", "19:02"), riesgoAlto: 7 },
  { cola: "A14", grupo: "moderacion", nombre: "Reportes", ruta: "/reportes", permiso: "reportes.ver", vencenHoy: 6, masAntiguo: T("2026-12-02", "21:33"), riesgoAlto: 5 },
  { cola: "A15", grupo: "moderacion", nombre: "Sanciones", ruta: "/sanciones", permiso: "sanciones.ver", vencenHoy: 1, masAntiguo: T("2026-11-28", "15:40"), riesgoAlto: null },
  { cola: "A16", grupo: "moderacion", nombre: "Calidad del asistente", ruta: "/asistente", permiso: "asistente.ver", vencenHoy: 0, masAntiguo: T("2026-11-30", "18:25"), riesgoAlto: 2 },
];

type MetodosTablero = Pick<RepositorioOperacion, "tablero" | "descartarAlerta" | "reabrirAlerta">;

export function crearTablero(ctx: Contexto, est: EstadoOperacion): MetodosTablero {
  function sorteoDelDia(s: Sorteo): SorteoDelDia | null {
    const rifa = ctx.rifas.get(s.id);
    if (!rifa) return null;
    return {
      rifa: s.id, nombre: rifa.nombre, rifador: rifa.rifador, loteria: rifa.loteria, sorteo: rifa.sorteo, estado: rifa.estado,
      boletos: rifa.boletos, vendidos: rifa.vendidos, tamano: reglaTamano(rifa), cierreVentas: cierreVentas(rifa),
      reportePrevioAntes: reporteAntes(rifa),
      capturan: [s.fuentes[1]?.quien ?? s.asignados.fuente1, s.fuentes[2]?.quien ?? s.asignados.fuente2].filter(
        (c): c is NonNullable<typeof c> => !!c,
      ),
      ...(s.confirmacion ? { confirma: s.confirmacion.quien } : s.asignados.confirma ? { confirma: s.asignados.confirma } : {}),
      fuentesCapturadas: (s.fuentes[1] ? 1 : 0) + (s.fuentes[2] ? 1 : 0),
      coinciden: coincidenFuentes(s),
      confirmarAntes: confirmarAntes(rifa),
      ruta: `/sorteos?id=${s.id}`,
    };
  }

  return {
    async tablero(token) {
      const s = ctx.exigir(token, "tablero.ver", false);
      if (!s.ok) return null;
      const ahora = ctx.ahora();
      const hoy = fechaDe(ahora);
      const propios = {
        A3: resumenPerfilesTablero(est, ahora),
        A4: resumenRevisionTablero(est, ahora),
        A5: resumenAutorizacionesTablero(ctx, est),
        A6: resumenSorteosTablero(ctx, est),
      };
      const vivos = ctx.pendientesVivos();
      const colas: ResumenCola[] = COLAS.map((c) => {
        const vivo = c.cola === "A3" || c.cola === "A4" || c.cola === "A5" || c.cola === "A6" ? propios[c.cola] : undefined;
        const masAntiguo = vivo ? vivo.masAntiguo : c.masAntiguo;
        return {
          cola: c.cola, grupo: c.grupo, nombre: c.nombre, ruta: c.ruta,
          pendientes: vivo?.pendientes ?? vivos[c.cola],
          vencenHoy: vivo?.vencenHoy ?? c.vencenHoy ?? 0,
          ...(masAntiguo ? { masAntiguo } : {}),
          riesgoAlto: vivo && "riesgoAlto" in vivo ? (vivo.riesgoAlto as number) : c.riesgoAlto,
          conAcceso: s.sesion.permisos.includes(c.permiso),
        };
      });
      const vencesHoy = Object.entries(propios)
        .flatMap(([cola, r]) => r.vences.map((v) => ({ vence: v, cola: cola as PantallaCola })))
        .filter((v) => fechaDe(v.vence) === hoy && ms(v.vence) >= ms(ahora))
        .sort((a, b) => ms(a.vence) - ms(b.vence));
      const sorteos = [...est.sorteos.values()];
      const delDia = (f: string) =>
        sorteos
          .filter((x) => {
            const r = ctx.rifas.get(x.id);
            return r && fechaDe(r.sorteo) === f;
          })
          .map(sorteoDelDia)
          .filter((x): x is SorteoDelDia => !!x);
      const hoyLista = delDia(hoy);
      const manana = delDia(diaSiguiente(hoy));
      const primeroManana = manana[0];
      const alertas = [...est.alertas.values()].filter((a) => a.estado === "abierta").sort((a, b) => ms(b.cuando) - ms(a.cuando));
      const primerHoy = hoyLista[0];
      const t: Tablero = {
        ahora,
        cifras: {
          pendientes: colas.reduce((n, c) => n + (c.pendientes ?? 0), 0),
          colas: colas.length,
          vencenHoy: colas.reduce((n, c) => n + (c.vencenHoy ?? 0), 0),
          ...(vencesHoy[0] ? { primeroQueVence: vencesHoy[0] } : {}),
          sorteosHoy: hoyLista.length,
          ...(primerHoy ? { loteriaHoy: { loteria: primerHoy.loteria, hora: primerHoy.sorteo } } : {}),
          alertasAbiertas: alertas.length,
          alertasDelAsistente: alertas.filter((a) => a.sugerencia).length,
        },
        colas,
        sorteosDelDia: {
          fecha: hoy,
          hoy: hoyLista,
          anoche: delDia(diaAnterior(hoy)),
          ...(primeroManana
            ? { manana: { fecha: diaSiguiente(hoy), loteria: primeroManana.loteria, hora: primeroManana.sorteo, cantidad: manana.length } }
            : {}),
        },
        alertas,
      };
      return t;
    },

    async descartarAlerta(token, id, motivo) {
      const s = ctx.exigir(token, "tablero.ver");
      if (!s.ok) return s;
      const a = est.alertas.get(id);
      if (!a) return falla("no_encontrado", "No encontramos esa alerta.");
      if (a.estado !== "abierta") return falla("estado_invalido", "Esta alerta ya se descartó.");
      if (!motivo?.codigo || !MOTIVOS_DESCARTE_ALERTA.some((o) => o.codigo === motivo.codigo)) {
        return falla("motivo_requerido", "Elige un motivo de la lista.");
      }
      // El detalle es opcional (g1.md), salvo con «Otro motivo (descríbelo)».
      if (motivo.codigo === "otro") {
        const e = revisarMotivo(motivo, MOTIVOS_DESCARTE_ALERTA);
        if (e) return e;
      }
      const quien = s.sesion.persona.clave;
      a.estado = "descartada";
      a.descarte = { quien, cuando: ctx.ahora(), motivo };
      ctx.registrar({
        actor: P(quien), accion: "Descartó una alerta", pantalla: "A2", ...(a.rifa ? { rifa: a.rifa } : {}),
        detalle: `${MOTIVOS_DESCARTE_ALERTA.find((o) => o.codigo === motivo.codigo)?.texto ?? motivo.codigo}${motivo.detalle?.trim() ? `: ${motivo.detalle.trim()}` : ""} · ${a.texto}`,
      });
      return exito(a, "Alerta descartada. Queda en la bitácora.");
    },

    async reabrirAlerta(token, id) {
      const s = ctx.exigir(token, "tablero.ver");
      if (!s.ok) return s;
      const a = est.alertas.get(id);
      if (!a) return falla("no_encontrado", "No encontramos esa alerta.");
      if (a.estado !== "descartada") return falla("estado_invalido", "Esta alerta está abierta.");
      a.estado = "abierta";
      delete a.descarte;
      ctx.registrar({ actor: P(s.sesion.persona.clave), accion: "Deshizo el descarte de una alerta", pantalla: "A2", ...(a.rifa ? { rifa: a.rifa } : {}), detalle: a.texto });
      return exito(a, "Alerta abierta de nuevo. Queda en la bitácora.");
    },
  };
}
