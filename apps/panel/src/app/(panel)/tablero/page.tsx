import Link from "next/link";
import type { CSSProperties } from "react";
import { obtenerRepositorio } from "@/datos";
import type { Alerta, ResumenCola, SorteoDelDia } from "@/datos/tipos/operacion";
import { MOTIVOS_DESCARTE_ALERTA } from "@/datos/tipos/operacion";
import { descartarAlerta } from "@/acciones/operacion";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { diaSemana, fecha, fechaHora, hora, NOMBRE_LOTERIA, numero, porcentaje } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { ConMono, Etiq, EtiquetaEstado, NOMBRE_PERSONA, NOMBRE_PANTALLA, minuscula } from "@/locales/operacion/piezas";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";
import { AvisoVentasSuspendidas } from "@/locales/operacion/coljuegos";

export const metadata = { title: "Tablero" };

const GRUPOS = [
  { grupo: "operacion", nombre: "Operación" },
  { grupo: "dinero", nombre: "Dinero" },
  { grupo: "moderacion", nombre: "Moderación" },
] as const;

function FilaCola({ c }: { c: ResumenCola }) {
  if (!c.conAcceso) {
    return (
      <tr className="px-sin-acceso">
        <td>{c.nombre}</td>
        <td className="cl-tabla__num cl-dato">{c.pendientes}</td>
        <td className="cl-tabla__num cl-dato">{c.vencenHoy}</td>
        <td className="cl-dato">{c.masAntiguo ? fechaHora(c.masAntiguo) : "—"}</td>
        <td className="cl-tabla__num cl-pie">Sin acceso</td>
      </tr>
    );
  }
  return (
    <tr>
      <td>
        <Link href={c.ruta}>
          {c.nombre}
          <Icono nombre="adelante" />
        </Link>
      </td>
      <td className="cl-tabla__num cl-dato">{c.pendientes}</td>
      <td className="cl-tabla__num">
        {c.vencenHoy > 0 ? (
          <Link href={`${c.ruta}?vence=hoy`} className="cl-dato px-fuerte" aria-label={`Abrir ${c.nombre} filtrada por vence hoy`}>
            {c.vencenHoy}
          </Link>
        ) : (
          <span className="cl-dato px-cero">0</span>
        )}
      </td>
      <td className="cl-dato">{c.masAntiguo ? fechaHora(c.masAntiguo) : "—"}</td>
      <td className="cl-tabla__num">
        {c.riesgoAlto === null ? (
          <span className="cl-dato cl-texto-2" title="Esta cola no tiene puntaje del asistente">
            <span aria-hidden="true">—</span>
            <span className="cl-oculto">Esta cola no tiene puntaje del asistente</span>
          </span>
        ) : (
          <span className="cl-dato">{c.riesgoAlto}</span>
        )}
      </td>
    </tr>
  );
}

function SorteoHoy({ s, ahora }: { s: SorteoDelDia; ahora: string }) {
  const pct = s.boletos > 0 ? (s.vendidos / s.boletos) * 100 : 0;
  return (
    <div className="px-sorteo-dia">
      <span className="cl-rotulo">
        Hoy · {hora(s.sorteo)} · {NOMBRE_LOTERIA[s.loteria]}
      </span>
      <div className="px-tarjeta__cabeza">
        <p className="cl-cuerpo-fuerte">{s.nombre}</p>
        <EtiquetaEstado estado={s.estado} />
      </div>
      <p className="px-meta">
        {s.rifa} · {s.rifador}
      </p>
      <div className="cl-progreso cl-progreso--fina">
        <div
          className="cl-progreso__barra"
          role="progressbar"
          aria-valuenow={Math.round(pct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Boletos vendidos"
        >
          <span style={{ "--valor": `${pct}%` } as CSSProperties} />
        </div>
        <div className="cl-progreso__texto">
          <span>
            <b>
              {numero(s.vendidos)} de {numero(s.boletos)}
            </b>{" "}
            vendidos
          </span>
          <span>{porcentaje(pct)}</span>
        </div>
      </div>
      <p className="px-texto-12">
        {new Date(s.cierreVentas).getTime() <= new Date(ahora).getTime() ? "Ventas cerradas el" : "Cierre de ventas"}{" "}
        <span className="cl-mono">{fechaHora(s.cierreVentas)}</span> · Reporte previo antes de{" "}
        <span className="cl-mono">{hora(s.reportePrevioAntes)}</span>
        <br />
        <span className="cl-texto-2">Capturan</span> {s.capturan.map((c) => NOMBRE_PERSONA[c]).join(" y ")}
        {s.confirma && (
          <>
            <br />
            <span className="cl-texto-2">Confirma</span> {NOMBRE_PERSONA[s.confirma]}
          </>
        )}
      </p>
      <div className="px-tarjeta__cabeza">
        <span className="px-meta">Gana con {minuscula(s.tamano.regla).replace(" del premio mayor", "")}</span>
        <Link className="px-enlace-pie" href={s.ruta}>
          Abrir en Sorteos
        </Link>
      </div>
    </div>
  );
}

function SorteoAnoche({ s }: { s: SorteoDelDia }) {
  return (
    <div className="px-sorteo-dia">
      <span className="cl-rotulo">
        Anoche · {hora(s.sorteo)} · {NOMBRE_LOTERIA[s.loteria]}
      </span>
      <div className="px-tarjeta__cabeza">
        <p className="cl-cuerpo-fuerte">{s.nombre}</p>
        <EtiquetaEstado estado={s.estado} />
      </div>
      <p className="px-meta">
        {s.rifa} · {s.rifador}
      </p>
      <div className="px-tarjeta__cabeza">
        <p className="px-texto-12">
          Fuentes capturadas · <span className="cl-mono">{s.fuentesCapturadas} de 2</span>
          {s.coinciden !== null && ` · ${s.coinciden ? "coinciden" : "no coinciden"}`}
          {s.estado === "sorteo_por_confirmar" && (
            <>
              <br />
              Confirmar antes de <span className="cl-mono">{hora(s.confirmarAntes)}</span>
            </>
          )}
        </p>
        <Link className="px-enlace-pie" href={s.ruta}>
          Abrir en Sorteos
        </Link>
      </div>
    </div>
  );
}

function AlertaFila({ a, hrefDescartar }: { a: Alerta; hrefDescartar: string }) {
  return (
    <li className="px-alerta">
      <time className="cl-pie cl-mono cl-texto-2" dateTime={a.cuando}>
        {hora(a.cuando)}
      </time>
      <div className="px-alerta__cuerpo">
        <p className="cl-cuerpo">
          <ConMono texto={a.texto} />
        </p>
        <div className="px-alerta__pie">
          {a.sugerencia ? (
            <span className="px-asistente-mini">
              <Icono nombre="asistente" />
              Detectado por el asistente · confianza <span className="cl-mono">{a.sugerencia.confianza}&nbsp;%</span>
            </span>
          ) : (
            <Etiq texto={NOMBRE_PANTALLA[a.origen] ?? a.origen} tono="base" />
          )}
          <Link className="px-enlace-pie" href={a.enlace.ruta}>
            {a.enlace.texto}
          </Link>
          <Link className="px-enlace-pie" href={hrefDescartar} scroll={false} aria-label={`Descartar la alerta de las ${hora(a.cuando)}`}>
            Descartar
          </Link>
        </div>
      </div>
    </li>
  );
}

/** A2 · Tablero. Estados: /tablero · /tablero?accion=descartar&alerta=AL-0101 (A02-1) · cargando: loading.tsx (A02-2). */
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

  return (
    <div className="px-tablero">
      <AvisoVentasSuspendidas parametros={parametros} />
      <div className="px-tablero__cabecera">
        <div className="px-titulo-cola">
          <h1 className="cl-h2">Tablero</h1>
          <span className="cl-dato cl-texto-2">
            {dia.charAt(0).toUpperCase() + dia.slice(1)} {fecha(t.ahora)} · {hora(t.ahora)} · {c.pendientes} pendientes en {c.colas} colas ·{" "}
            {c.vencenHoy} vencen hoy
          </span>
        </div>
        <div className="cl-fila">
          <span className="cl-pie cl-mono cl-texto-2">Actualizado a las {hora(t.ahora)}</span>
          <Link className="cl-btn cl-btn--texto" href="/tablero">
            Actualizar
          </Link>
        </div>
      </div>

      <div className="px-tablero__cifras">
        <div className="cl-cifra">
          <span className="cl-cifra__valor">{c.pendientes}</span>
          <span className="cl-cifra__nombre">Pendientes</span>
          <span className="px-meta">en {c.colas} colas</span>
        </div>
        <div className="cl-cifra">
          <span className="cl-cifra__valor">{c.vencenHoy}</span>
          <span className="cl-cifra__nombre">Vencen hoy</span>
          <span className="px-meta">
            {primero ? `el primero a las ${hora(primero.vence)}, en ${NOMBRE_PANTALLA[primero.cola] ?? primero.cola}` : "ninguno por vencer"}
          </span>
        </div>
        <div className="cl-cifra">
          <span className="cl-cifra__valor">{c.sorteosHoy}</span>
          <span className="cl-cifra__nombre">Sorteos de hoy</span>
          <span className="px-meta">{c.loteriaHoy ? `${NOMBRE_LOTERIA[c.loteriaHoy.loteria]} · ${hora(c.loteriaHoy.hora)}` : "ninguno"}</span>
        </div>
        <div className="cl-cifra">
          <span className="cl-cifra__valor">{c.alertasAbiertas}</span>
          <span className="cl-cifra__nombre">Alertas abiertas</span>
          <span className="px-meta">
            {c.alertasDelAsistente} {c.alertasDelAsistente === 1 ? "detectada" : "detectadas"} por el asistente
          </span>
        </div>
      </div>

      <div className="px-tablero__cols">
        <section className="px-tarjeta" aria-labelledby="t-colas">
          <div className="px-tarjeta__cabeza">
            <h2 className="cl-h3" id="t-colas">
              Pendientes por cola
            </h2>
            <p className="cl-pie cl-texto-2">Lo más urgente de cada cola. Toca una fila para abrirla.</p>
          </div>
          {c.pendientes === 0 ? (
            <div className="cl-estado" role="status">
              <span className="cl-icono-caja cl-icono-caja--l">
                <Icono nombre="verificado" tam={32} />
              </span>
              <p className="cl-estado__titulo">No hay pendientes en ninguna cola.</p>
              <p className="cl-estado__texto">Lo nuevo aparece aquí apenas llegue.</p>
            </div>
          ) : (
            <table className="px-tabla-colas">
              <caption className="cl-oculto">Pendientes por cola</caption>
              <thead>
                <tr>
                  <th scope="col">Cola</th>
                  <th scope="col" className="cl-tabla__num">
                    Pendientes
                  </th>
                  <th scope="col" className="cl-tabla__num">
                    Vencen hoy
                  </th>
                  <th scope="col">Más antiguo</th>
                  <th scope="col" className="cl-tabla__num">
                    Riesgo alto
                  </th>
                </tr>
              </thead>
              <tbody>
                {GRUPOS.flatMap((g) => [
                  <tr className="px-grupo" key={g.grupo}>
                    <td colSpan={5}>{g.nombre}</td>
                  </tr>,
                  ...t.colas.filter((x) => x.grupo === g.grupo).map((x) => <FilaCola key={x.cola} c={x} />),
                ])}
                <tr className="px-total">
                  <td>Total</td>
                  <td className="cl-tabla__num cl-dato">{c.pendientes}</td>
                  <td className="cl-tabla__num cl-dato">{c.vencenHoy}</td>
                  <td></td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          )}
        </section>

        <div className="px-tablero__lado">
          <section className="px-tarjeta" aria-labelledby="t-sorteos">
            <div className="px-tarjeta__cabeza">
              <h2 className="cl-h3" id="t-sorteos">
                Sorteos del día
              </h2>
              <span className="cl-dato cl-texto-2">{fecha(t.ahora)}</span>
            </div>
            {hoy.length === 0 && (
              <p className="cl-cuerpo">
                {manana
                  ? `Hoy no hay sorteos. El próximo es el ${diaSemana(manana.hora)} ${fecha(manana.hora)} con la ${NOMBRE_LOTERIA[manana.loteria]} a las ${hora(manana.hora)}.`
                  : "Hoy no hay sorteos."}
              </p>
            )}
            {hoy.map((s) => (
              <SorteoHoy key={s.rifa} s={s} ahora={t.ahora} />
            ))}
            {anoche.map((s) => (
              <div key={s.rifa} className="px-bloque">
                <hr className="cl-separador" />
                <SorteoAnoche s={s} />
              </div>
            ))}
          </section>
          <section className="px-tarjeta px-tarjeta--alertas" aria-labelledby="t-alertas">
            <div className="px-tarjeta__cabeza">
              <h2 className="cl-h3" id="t-alertas">
                Alertas
              </h2>
              <span className="cl-dato cl-texto-2">
                {c.alertasAbiertas} {c.alertasAbiertas === 1 ? "abierta" : "abiertas"}
              </span>
            </div>
            {t.alertas.length === 0 ? (
              <div>
                <p className="cl-cuerpo">No hay alertas abiertas.</p>
                <p className="cl-pie cl-texto-2">Te avisamos aquí y en la campana.</p>
              </div>
            ) : (
              <ul className="px-alertas">
                {t.alertas.map((a) => (
                  <AlertaFila key={a.id} a={a} hrefDescartar={urlCon("/tablero", p, { accion: "descartar", alerta: a.id })} />
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <DialogoAccion
        titulo="¿Descartar esta alerta?"
        abierto={!!alerta}
        hrefCerrar={volver}
        accion={descartarAlerta}
        ocultos={{ id: alerta?.id ?? "" }}
        textoBoton="Descartar"
        motivo={{
          opciones: MOTIVOS_DESCARTE_ALERTA,
          etiquetaLista: "Motivo (obligatorio)",
          etiquetaDetalle: "Detalle (opcional)",
          ayuda: "Si eliges «Otro motivo», descríbelo aquí.",
          detalleOpcional: true,
          filas: 3,
        }}
      >
        {alerta && (
          <>
            <div className="px-vista-previa">
              <span className="cl-pie cl-mono cl-texto-2">
                {hora(alerta.cuando)} · {NOMBRE_PANTALLA[alerta.origen] ?? alerta.origen}
              </span>
              <p className="cl-cuerpo">
                <ConMono texto={alerta.texto} />
              </p>
            </div>
            <p className="cl-cuerpo cl-texto-2">Deja de aparecer en el tablero y en la campana para todo el equipo. Queda en la bitácora.</p>
          </>
        )}
      </DialogoAccion>
    </div>
  );
}
