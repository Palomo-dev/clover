import Link from "next/link";
import { Cifra } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import type { ResumenCola, SorteoDelDia } from "@/datos/tipos/operacion";
import { MOTIVOS_DESCARTE_ALERTA } from "@/datos/tipos/operacion";
import { descartarAlerta } from "@/acciones/operacion";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ListaAlertas } from "@/locales/Campana";
import { DetalleVacio } from "@/locales/estados";
import { cuando, diaSemana, fecha, fechaCorta, hora, NOMBRE_LOTERIA, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonEnlace, Pagina } from "@/locales/marco";
import { MiniPremio } from "@/locales/MiniPremio";
import { exigirPantalla } from "@/locales/sesion";
import { Etiq, EtiquetaEstado, NOMBRE_PERSONA, NOMBRE_PANTALLA, minuscula } from "@/locales/operacion/piezas";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";
import { AvisoVentasSuspendidas } from "@/locales/operacion/coljuegos";

export const metadata = { title: "Tablero" };

const GRUPOS = [
  { grupo: "operacion", nombre: "Operación" },
  { grupo: "dinero", nombre: "Dinero" },
  { grupo: "moderacion", nombre: "Moderación" },
] as const;

const HUECO = "—";

/** «Vencen hoy» con su barra: compara las colas de un vistazo. */
function VencenEnCola({ c, mayor }: { c: ResumenCola; mayor: number }) {
  if (!c.conAcceso) return <span className="pn-vencen">{HUECO}</span>;
  if (c.vencenHoy === null) {
    return (
      <span className="pn-vencen">
        <span aria-hidden="true">{HUECO}</span>
        <span className="cl-solo-lector">Esta cola no dice cuántos vencen hoy</span>
      </span>
    );
  }
  const cifra = (
    <>
      <b>{c.vencenHoy}</b>
      <span className="pn-barrita" aria-hidden="true">
        <i style={{ width: `${mayor > 0 ? (c.vencenHoy / mayor) * 100 : 0}%` }} />
      </span>
    </>
  );
  return c.vencenHoy > 0 ? (
    <Link href={`${c.ruta}?vence=hoy`} className="pn-vencen" aria-label={`Abrir ${c.nombre} por lo que vence hoy: ${c.vencenHoy}`}>
      {cifra}
    </Link>
  ) : (
    <span className="pn-vencen">{cifra}</span>
  );
}

function FilaDeCola({ c, mayor, ahora }: { c: ResumenCola; mayor: number; ahora: string }) {
  return (
    <tr className={c.conAcceso ? undefined : "pn-tenue"}>
      <td>
        {c.conAcceso ? (
          <Link href={c.ruta} className="pn-enlace-fila">
            {c.nombre}
          </Link>
        ) : (
          <>
            {c.nombre}
            <span className="cl-tabla__sub">Sin acceso</span>
          </>
        )}
      </td>
      <td>
        <VencenEnCola c={c} mayor={mayor} />
      </td>
      <td className="cl-tabla__num">
        <b>{(c.conAcceso ? c.pendientes : null) ?? HUECO}</b>
      </td>
      <td className="cl-tabla__num">
        {!c.conAcceso ? (
          HUECO
        ) : c.riesgoAlto === null ? (
          <>
            <span aria-hidden="true">{HUECO}</span>
            <span className="cl-solo-lector">Esta cola no tiene puntaje del asistente</span>
          </>
        ) : (
          <b>{c.riesgoAlto}</b>
        )}
      </td>
      <td className="cl-tabla__num pn-tenue">{c.conAcceso && c.masAntiguo ? cuando(c.masAntiguo, ahora) : HUECO}</td>
    </tr>
  );
}

/** Dónde está lo que vence hoy, cuando no se sabe a qué hora vence lo primero. */
function dondeVencen(colas: ResumenCola[]): string {
  const con = colas.filter((c) => c.conAcceso && c.vencenHoy);
  if (con.length === 0) return "Nada vence hoy";
  return con.length > 2 ? `En ${con.length} colas` : `En ${con.map((c) => c.nombre).join(" y ")}`;
}

/** Un sorteo de hoy o de anoche, con lo que falta por hacer. */
function FilaSorteo({ s, ahora, anoche = false }: { s: SorteoDelDia; ahora: string; anoche?: boolean }) {
  const cerradas = !!s.cierreVentas && new Date(s.cierreVentas).getTime() <= new Date(ahora).getTime();
  const fuentes = s.alAzar ? "Número al azar con prueba" : s.fuentesCapturadas === 2 && s.coinciden !== null ? `las 2 fuentes ${s.coinciden ? "coinciden" : "no coinciden"}` : `${s.fuentesCapturadas} de 2 fuentes capturadas`;
  return (
    <li>
      <MiniPremio nombre={s.nombre} rifa={s.rifa} />
      <div>
        <p className="pn-sorteo__cabeza">
          <span>
            {anoche ? "Anoche" : "Hoy"} {hora(s.sorteo)} · {NOMBRE_LOTERIA[s.loteria]}
          </span>
          {anoche && s.estado === "sorteo_por_confirmar" ? <Etiq texto={`Confirmar antes de ${hora(s.confirmarAntes)}`} tono="activa" /> : <EtiquetaEstado estado={s.estado} />}
        </p>
        <h3 className="cl-h3">{s.nombre}</h3>
        <p className="pn-tenue">
          {s.rifa} · {anoche ? fuentes : `${numero(s.vendidos)} de ${numero(s.boletos)} vendidos`}
        </p>
        <p className="pn-sorteo__pie">
          <span>
            {anoche ? (
              s.estado === "sorteo_por_confirmar" ? (
                s.duda ? "Hay una duda: decide una persona." : "Falta confirmar el resultado."
              ) : (
                s.tamano && `Gana con ${minuscula(s.tamano.regla)}.`
              )
            ) : (
              <>
                {s.cierreVentas && `${cerradas ? "Las ventas cerraron el" : "Las ventas cierran el"} ${fechaCorta(s.cierreVentas)}. `}
                {s.reportePrevioAntes && `Reporte previo antes de las ${hora(s.reportePrevioAntes)}. `}
                {s.capturan.length > 0 && `Capturan ${s.capturan.map((c) => NOMBRE_PERSONA[c]).join(" y ")}.`}
                {s.confirma && ` Confirma ${NOMBRE_PERSONA[s.confirma]}.`}
              </>
            )}
          </span>
          <BotonEnlace compacto href={s.ruta} aria-label={`Abrir en Sorteos: ${s.nombre}`}>
            Abrir
          </BotonEnlace>
        </p>
      </div>
    </li>
  );
}

/** A2 · Tablero. Estados: /tablero · ?accion=descartar&alerta=AL-0101 · cargando: loading.tsx. */
export default async function Tablero({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token } = await exigirPantalla("A2", "tablero.ver");
  const repo = obtenerRepositorio();
  const [t, parametros] = await Promise.all([repo.tablero(token), repo.parametros()]);
  if (!t) return null;
  const accion = param(p, "accion");
  const alerta = accion === "descartar" ? t.alertas.find((a) => a.id === param(p, "alerta")) : undefined;
  const volver = urlCon("/tablero", p, { accion: undefined, alerta: undefined });
  const dia = diaSemana(t.ahora);
  const c = t.cifras;
  const primero = c.primeroQueVence;
  const { hoy, anoche, manana } = t.sorteosDelDia;
  const mayor = Math.max(0, ...t.colas.map((x) => x.vencenHoy ?? 0));

  return (
    <Pagina
      titulo="Tablero"
      descripcion={`${dia.charAt(0).toUpperCase() + dia.slice(1)} ${fecha(t.ahora)} · Actualizado a las ${hora(t.ahora)}`}
      acciones={
        // Recarga la página completa a propósito: trae de nuevo todas las cifras.
        // eslint-disable-next-line @next/next/no-html-link-for-pages
        <a className="cl-btn cl-btn--secundario" href="/tablero">
          Actualizar
        </a>
      }
      franja={<AvisoVentasSuspendidas parametros={parametros} />}
    >
      <div className="pn-tablero">
        <div className="pn-cifras">
          <Cifra
            className="is-negra"
            etiqueta="Vencen hoy"
            valor={numero(c.vencenHoy)}
            detalle={primero ? `El primero a las ${hora(primero.vence)}, en ${NOMBRE_PANTALLA[primero.cola] ?? primero.cola}` : dondeVencen(t.colas)}
          />
          <Cifra etiqueta="Pendientes" valor={numero(c.pendientes)} detalle={`en ${c.colas} colas`} />
          <Cifra
            etiqueta="Sorteos de hoy"
            valor={numero(c.sorteosHoy)}
            detalle={c.loteriaHoy ? `${NOMBRE_LOTERIA[c.loteriaHoy.loteria]} · ${hora(c.loteriaHoy.hora)}` : "Ninguno"}
          />
          <Cifra
            etiqueta="Alertas abiertas"
            valor={numero(c.alertasAbiertas)}
            detalle={
              c.alertasAbiertas === 0
                ? "Ninguna"
                : c.alertasDelAsistente === 0
                  ? "Ninguna del asistente"
                  : `${c.alertasDelAsistente} ${c.alertasDelAsistente === 1 ? "la detectó" : "las detectó"} el asistente`
            }
          />
        </div>

        <div className="pn-tablero__columnas">
          {c.pendientes === 0 ? (
            <DetalleVacio titulo="Quedaste al día" texto="No hay nada pendiente en ninguna cola. Te avisamos aquí y en la campana." />
          ) : (
            <section className="pn-tarjeta" aria-labelledby="t-colas">
              <div className="pn-tarjeta__cabeza">
                <h2 className="cl-h3" id="t-colas">
                  Pendientes por cola
                </h2>
                <span>{c.pendientes} en total</span>
              </div>
              <table className="cl-tabla cl-tabla--estatica pn-tabla-colas">
                <caption className="cl-solo-lector">Pendientes por cola</caption>
                <thead>
                  <tr>
                    <th scope="col">Cola</th>
                    <th scope="col">Vencen hoy</th>
                    <th scope="col" className="cl-tabla__num">
                      Pendientes
                    </th>
                    <th scope="col" className="cl-tabla__num">
                      Riesgo alto
                    </th>
                    <th scope="col" className="cl-tabla__num">
                      Más antiguo
                    </th>
                  </tr>
                </thead>
                {GRUPOS.map((g) => (
                  <tbody key={g.grupo}>
                    <tr className="pn-grupo">
                      <th scope="colgroup" colSpan={5}>
                        {g.nombre}
                      </th>
                    </tr>
                    {t.colas
                      .filter((x) => x.grupo === g.grupo)
                      .map((x) => (
                        <FilaDeCola key={x.cola} c={x} mayor={mayor} ahora={t.ahora} />
                      ))}
                  </tbody>
                ))}
              </table>
            </section>
          )}

          <div className="pn-tablero__lado">
            <section className="pn-tarjeta" aria-labelledby="t-sorteos">
              <div className="pn-tarjeta__cabeza">
                <h2 className="cl-h3" id="t-sorteos">
                  Sorteos del día
                </h2>
                <span>{fecha(t.ahora)}</span>
              </div>
              {hoy.length === 0 && (
                <p className="pn-tarjeta__texto">
                  {manana
                    ? `Hoy no hay sorteos. El próximo es el ${diaSemana(manana.hora)} ${fecha(manana.hora)} con ${/^Lotería/.test(NOMBRE_LOTERIA[manana.loteria]) ? "la " : ""}${NOMBRE_LOTERIA[manana.loteria].replace(/^Número/, "número")} a las ${hora(manana.hora)}.`
                    : "Hoy no hay sorteos."}
                </p>
              )}
              <ul className="pn-sorteos">
                {hoy.map((s) => (
                  <FilaSorteo key={s.rifa} s={s} ahora={t.ahora} />
                ))}
                {anoche.map((s) => (
                  <FilaSorteo key={s.rifa} s={s} ahora={t.ahora} anoche />
                ))}
              </ul>
            </section>
            <section className="pn-tarjeta" aria-labelledby="t-alertas">
              <div className="pn-tarjeta__cabeza">
                <h2 className="cl-h3" id="t-alertas">
                  Alertas
                </h2>
                <span>
                  {c.alertasAbiertas} {c.alertasAbiertas === 1 ? "abierta" : "abiertas"}
                </span>
              </div>
              {t.alertas.length === 0 ? (
                <p className="pn-tarjeta__texto">No hay alertas abiertas. Te avisamos aquí y en la campana.</p>
              ) : (
                <ListaAlertas alertas={t.alertas.map((a) => ({ ...a, descartar: urlCon("/tablero", p, { accion: "descartar", alerta: a.id }) }))} />
              )}
            </section>
          </div>
        </div>
      </div>

      <DialogoAccion
        titulo="¿Descartar esta alerta?"
        detalle="Deja de aparecer en el tablero y en la campana para todo el equipo."
        abierto={!!alerta}
        hrefCerrar={volver}
        accion={descartarAlerta}
        ocultos={{ id: alerta?.id ?? "" }}
        textoBoton="Descartar"
        motivo={{
          opciones: MOTIVOS_DESCARTE_ALERTA,
          etiquetaLista: "Motivo (obligatorio)",
          etiquetaDetalle: "Detalle (opcional)",
          ayuda: "Queda en la bitácora. Si eliges «Otro motivo», descríbelo aquí.",
          detalleOpcional: true,
          filas: 3,
        }}
      >
        {alerta && (
          <div className="pn-nota">
            <Icono nombre="notificaciones" />
            <div>
              <p>{alerta.texto}</p>
              <p className="pn-tenue pn-pequeno">
                {hora(alerta.cuando)} · {NOMBRE_PANTALLA[alerta.origen] ?? alerta.origen}
              </p>
            </div>
          </div>
        )}
      </DialogoAccion>
    </Pagina>
  );
}
