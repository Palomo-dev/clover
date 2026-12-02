import Link from "next/link";
import { ConducirSorteo } from "@/locales/operacion/ConducirSorteo";
import type { MomentoSorteoAleatorio } from "@/datos/tipos/operacion";
import type { IdRifa } from "@/datos/tipos/comun";
import { Boleteria, BloqueReprogramacion, FilasVenta, NumerosRifa } from "@/locales/operacion/coljuegos";
import type { CSSProperties } from "react";
import { obtenerRepositorio } from "@/datos";
import type { ClavePersona, Loteria, Persona } from "@/datos/tipos/comun";
import type {
  CalendarioSorteos, CapturaFuente, DetalleSorteo, FaltaSorteo, FilaComparacion, FilaSorteo, PestanaSorteos,
} from "@/datos/tipos/operacion";
import { MOTIVOS_CORRECCION, MOTIVOS_RECHAZO_CORRECCION } from "@/datos/tipos/operacion";
import {
  aprobarCorreccionResultado, capturarFuente, confirmarResultado, enviarReportePrevio, pedirConfirmacion, pedirCorreccionResultado,
  pedirNuevaCaptura, rechazarCorreccionResultado,
} from "@/acciones/operacion";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { BloqueDobleAprobacion, ColaVacia } from "@/locales/bloques";
import { boleto, fecha, fechaHora, hora, NOMBRE_LOTERIA, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { exigirPantalla } from "@/locales/sesion";
import { PERMISOS_POR_ROL } from "@/reglas/permisos";
import {
  Bloqueado, BotonAccion, ConMono, Etiq, EtiquetaEstado, HistorialG1, NOMBRE_PERSONA, Pasos, PestanasCola, PieCola, RazonBloqueo,
  esHoy, minuscula,
} from "@/locales/operacion/piezas";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";

export const metadata = { title: "Sorteos" };

const RUTA = "/sorteos";
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const ROL: Record<string, string> = {
  operaciones: "Operaciones", cumplimiento: "Cumplimiento", superadministrador: "Superadministrador", finanzas: "Finanzas", moderacion: "Moderación",
};
const LOT_CORTA = (l: Loteria) => NOMBRE_LOTERIA[l].replace("Lotería de ", "");

const MOMENTO_ALEATORIO: Record<MomentoSorteoAleatorio, string> = {
  por_armar: "por armar", armado_1: "armado 1 de 2", armado: "armado", esperando: "esperando el número",
  resultado: "resultado y acta", falla: "falla · sin respuesta", suspendido: "suspendido", detenido: "detenido",
};

function textoFalta(f: FaltaSorteo, ahora: string): string {
  switch (f.tipo) {
    case "confirmar":
      return `Confirmar antes de ${esHoy(f.antes, ahora) ? "" : `${fecha(f.antes)} `}${hora(f.antes)}`;
    case "reporte_previo":
      return `Reporte previo antes de ${hora(f.antes)}`;
    case "cierre_ventas":
      return `Ventas cierran ${fecha(f.a)} ${hora(f.a)}`;
    case "sorteo":
      return `Sorteo a las ${hora(f.a)}`;
    case "capturar_fuentes":
      return `Falta capturar la fuente ${f.faltan.join(" y la ")}`;
    case "correccion":
      return `Corrección: aprobación ${f.aprobacion} de 2`;
    case "reprogramar":
      return f.respuesta === "esperando" ? "Reprogramación: esperando al operador" : f.respuesta === "aprobada" ? "Reprogramación aprobada" : "Reprogramación negada";
    case "nada":
      return "Confirmado";
  }
}

function mesSiguiente(mes: string, delta: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a ?? 2026, (m ?? 1) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function Calendario({ cal, p, dia, delSorteo }: { cal: CalendarioSorteos; p: Parametros; dia?: string; delSorteo?: string }) {
  const [a, m] = cal.mes.split("-");
  const hoyF = cal.semanas.flat().find((x) => x.esHoy)?.fecha ?? "";
  return (
    <div className="px-calendario-caja">
      <div className="px-calendario__cabeza">
        <h2 className="cl-cuerpo-fuerte" id="cal-titulo">
          {MESES[Number(m) - 1]} de {a}
        </h2>
        <div className="cl-fila" style={{ gap: 4 }}>
          <Link className="cl-btn-icono" href={urlCon(RUTA, p, { mes: mesSiguiente(cal.mes, -1), dia: undefined })} aria-label="Mes anterior" scroll={false}>
            <Icono nombre="atras" />
          </Link>
          <Link className="cl-btn-icono" href={urlCon(RUTA, p, { mes: mesSiguiente(cal.mes, 1), dia: undefined })} aria-label="Mes siguiente" scroll={false}>
            <Icono nombre="adelante" />
          </Link>
        </div>
      </div>
      <div className="px-calendario__dias" aria-hidden="true">
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="px-calendario" role="group" aria-labelledby="cal-titulo">
        {cal.semanas.flat().map((d) => {
          const num = d.fecha.slice(8);
          const etiqueta = `${Number(num)} de ${MESES[Number(d.fecha.slice(5, 7)) - 1]?.toLowerCase()}${d.sorteos ? `, ${d.sorteos} ${d.sorteos === 1 ? "sorteo" : "sorteos"}` : ""}${d.porConfirmar ? ", por confirmar" : ""}${d.esHoy ? ", hoy" : ""}`;
          const clase = `px-dia${!d.delMes ? " is-fuera" : ""}${d.esHoy ? " is-hoy" : ""}${(dia ?? delSorteo) === d.fecha ? " is-elegido" : ""}${d.delMes && !d.sorteos && d.fecha < hoyF ? " is-pasado" : ""}`;
          return d.delMes ? (
            <Link
              key={d.fecha}
              className={clase}
              href={urlCon(RUTA, p, { dia: dia === d.fecha ? undefined : d.fecha, id: undefined, accion: undefined, pagina: undefined })}
              aria-label={etiqueta}
              aria-pressed={dia === d.fecha}
              scroll={false}
            >
              <span className="px-dia__num">{num}</span>
              {d.sorteos > 0 && <span className="px-dia__cuenta">{d.sorteos}</span>}
              {d.porConfirmar && <span className="px-dia__punto" />}
            </Link>
          ) : (
            <span key={d.fecha} className={clase} aria-hidden="true">
              <span className="px-dia__num">{num}</span>
            </span>
          );
        })}
      </div>
      <p className="px-calendario__leyenda">
        <span>
          <i className="px-leyenda-punto" />
          por confirmar
        </span>
        <span>
          <i className="px-leyenda-hoy" />
          hoy
        </span>
        <span>
          <span className="px-dia__cuenta" style={{ position: "static" }}>
            2
          </span>
          sorteos del día
        </span>
      </p>
    </div>
  );
}

function Fuente({ f, falla, rifaBoletos }: { f: CapturaFuente; falla: boolean; rifaBoletos: number }) {
  const video = f.evidencia.nombre.endsWith(".mp4");
  void rifaBoletos;
  return (
    <article className={`px-fuente${falla ? " is-falla" : ""}`} aria-label={`Fuente ${f.fuente}`}>
      <span className="cl-rotulo">Fuente {f.fuente}</span>
      <p className="px-texto-12 cl-texto-2">{f.tipo}</p>
      <p className="px-fuente__numero">{f.premio.numero}</p>
      <dl className="px-lista-mini">
        <div>
          <dt>Serie</dt>
          <dd className="cl-mono">{f.premio.serie}</dd>
        </div>
        <div>
          <dt>Sorteo</dt>
          <dd className="cl-mono">
            N.º {f.numeroSorteo} · {fecha(`${f.fechaSorteo}T12:00:00-05:00`)}
          </dd>
        </div>
        <div>
          <dt>Capturó</dt>
          <dd>{NOMBRE_PERSONA[f.quien]}</dd>
        </div>
        <div>
          <dt>Hora</dt>
          <dd className="cl-mono">{fechaHora(f.cuando)}</dd>
        </div>
      </dl>
      <div className="cl-archivo">
        <Icono nombre={video ? "video" : "documento"} />
        <span className="px-archivo__texto">
          <span className="cl-pie cl-mono px-una-linea">{f.evidencia.nombre}</span>
          <span className="cl-pie cl-mono cl-texto-2">{[f.evidencia.peso, f.evidencia.nota].filter(Boolean).join(" · ")}</span>
          <a className="px-enlace-pie" href="#">
            {video ? "Ver el video" : f.evidencia.nombre.endsWith(".png") ? "Ver la publicación" : "Ver"}
          </a>
        </span>
      </div>
    </article>
  );
}

function TablaComparacion({ filas }: { filas: FilaComparacion[] }) {
  const nombre = { numero: "Premio mayor", serie: "Serie", sorteo: "Sorteo", fecha: "Fecha" };
  return (
    <table className="px-tabla-detalle">
      <caption className="cl-oculto">Comparación de las dos fuentes</caption>
      <thead>
        <tr>
          <th scope="col">Campo</th>
          <th scope="col" className="cl-tabla__num">
            Fuente 1
          </th>
          <th scope="col" className="cl-tabla__num">
            Fuente 2
          </th>
          <th scope="col">Resultado</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.campo} className={f.coinciden ? undefined : "is-falla"}>
            <td>{nombre[f.campo]}</td>
            <td className="cl-tabla__num cl-dato">{f.fuente1}</td>
            <td className="cl-tabla__num cl-dato">{f.fuente2}</td>
            <td>
              <span className={`px-estado-prueba${f.coinciden ? "" : " is-falla"}`}>
                <Icono nombre={f.coinciden ? "check" : "error-circulo"} className={f.coinciden ? "px-check" : undefined} />
                {f.coinciden ? "Coinciden" : "No coinciden"}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function cifrasTexto(n: number): string {
  return ["", "La última cifra", "Las dos últimas cifras", "Las tres últimas cifras", "Las cuatro cifras", "Las cinco cifras"][n] ?? `${n} cifras`;
}

function Comparador({ d }: { d: DetalleSorteo }) {
  const f1 = d.fuentes[1];
  const f2 = d.fuentes[2];
  if (!f1 && !f2) return null;
  const falla = d.coinciden === false;
  const premioFalla = d.comparacion.find((c) => c.campo === "numero" && !c.coinciden);
  const tabla = d.comparacion.length > 0 && <TablaComparacion filas={d.comparacion} />;
  return (
    <section className="px-bloque" aria-labelledby="s-fuentes">
      <div className="px-bloque__titulo">
        <h3 className="cl-cuerpo-fuerte" id="s-fuentes">
          Resultado en dos fuentes
        </h3>
        {d.coinciden === true && <Etiq texto="Coinciden" tono="exito" icono="check" />}
        {falla && <Etiq texto="No coinciden" tono="alerta" icono="error-circulo" />}
      </div>
      {falla && tabla}
      <div className="px-comparar">
        {f1 && <Fuente f={f1} falla={false} rifaBoletos={d.boletos} />}
        {f2 && <Fuente f={f2} falla={falla} rifaBoletos={d.boletos} />}
      </div>
      <div className="px-resultado">
        {d.resultado ? (
          <>
            <span className="cl-cuerpo">
              {d.tamano.cifras <= 4 ? `${cifrasTexto(d.tamano.cifras)} del premio mayor: ` : "Última cifra de la serie y las cuatro del premio mayor: "}
              <span className="cl-mono">
                {d.tamano.cifras <= 4 ? d.resultado.premio.numero : `${d.resultado.premio.serie} · ${d.resultado.premio.numero}`} →
              </span>
            </span>
            <span className="px-resultado__cifra">{boleto(d.resultado.numero, d.boletos)}</span>
          </>
        ) : (
          <span className="cl-cuerpo">{falla ? "No hay boleto ganador hasta que las fuentes coincidan." : "Falta una fuente para calcular el boleto ganador."}</span>
        )}
      </div>
      {!falla && tabla}
      {premioFalla && <span className="cl-oculto">El premio mayor no coincide.</span>}
      <p className="cl-pie cl-texto-2">Una fuente capturada no se edita: se reemplaza con una nueva captura y la anterior queda en el historial.</p>
    </section>
  );
}

function Separacion({ d, equipo }: { d: DetalleSorteo; equipo: Persona[] }) {
  const s = d.separacion;
  const rol = (c: ClavePersona) => ROL[equipo.find((x) => x.clave === c)?.rol ?? ""] ?? "";
  return (
    <section className="px-bloque" aria-labelledby="s-separacion">
      <h3 className="cl-cuerpo-fuerte" id="s-separacion">
        Separación de funciones
      </h3>
      <ul className="px-separacion">
        <li className="is-bloqueo">
          <Icono nombre="candado" />
          <span>
            Aprobó la rifa · {NOMBRE_PERSONA[s.aprobo.quien]} · <span className="cl-mono">{fechaHora(s.aprobo.cuando)}</span>
            <small>No puede capturar ni confirmar este sorteo</small>
          </span>
        </li>
        {[1, 2].map((n) => {
          const quien = n === 1 ? (s.fuente1 ?? s.asignados.fuente1) : (s.fuente2 ?? s.asignados.fuente2);
          const hecho = n === 1 ? s.fuente1 : s.fuente2;
          return quien ? (
            <li key={n}>
              <Icono nombre="usuarios" />
              <span>
                {hecho ? `Capturó la fuente ${n}` : `Fuente ${n}`} · {NOMBRE_PERSONA[quien]}
              </span>
            </li>
          ) : null;
        })}
        {s.confirmo ? (
          <li>
            <Icono nombre="check-circulo" />
            <span>
              Confirmó · {NOMBRE_PERSONA[s.confirmo.quien]} · <span className="cl-mono">{fechaHora(s.confirmo.cuando)}</span>
            </span>
          </li>
        ) : (
          <li>
            <Icono nombre="check-circulo" />
            <span>
              Puede confirmar · {s.puedenConfirmar.map((c) => `${NOMBRE_PERSONA[c]} (${rol(c)})`).join(", ") || "otra persona del equipo que no haya aprobado la rifa"}
            </span>
          </li>
        )}
      </ul>
    </section>
  );
}

function Correccion({ d, equipo }: { d: DetalleSorteo; equipo: Persona[] }) {
  const c = d.correccion;
  if (!c) return null;
  const abierta = !c.doble.segunda && !c.doble.rechazo;
  const aprobo = d.separacion.aprobo.quien;
  const motivoTexto = MOTIVOS_CORRECCION.find((m) => m.codigo === c.doble.motivo.codigo)?.texto ?? c.doble.motivo.codigo;
  const nombreCifras = cifrasTexto(d.tamano.cifras).replace("Las ", "").replace("La ", "");
  return (
    <>
      <section className="px-bloque" aria-label="Doble aprobación">
        <BloqueDobleAprobacion doble={c.doble} equipo={equipo} />
        {abierta && (
          <p className="cl-pie cl-texto-2">
            La segunda la da alguien de Operaciones, Cumplimiento o Superadministrador que no sea {NOMBRE_PERSONA[c.doble.primera.quien]} ni {NOMBRE_PERSONA[aprobo]} (aprobó
            la rifa).
          </p>
        )}
      </section>
      <section className="px-bloque" aria-label="Motivo">
        <dl className="cl-datos cl-datos--una">
          <div>
            <dt>Motivo</dt>
            <dd className="px-fuerte">{motivoTexto}</dd>
          </div>
          <div>
            <dt>Explicación de {NOMBRE_PERSONA[c.doble.primera.quien]}</dt>
            <dd>
              <ConMono texto={c.doble.motivo.detalle} />
            </dd>
          </div>
        </dl>
      </section>
      <section className="px-bloque" aria-labelledby="s-antes">
        <h3 className="cl-cuerpo-fuerte" id="s-antes">
          Antes y después
        </h3>
        <table className="px-tabla-detalle">
          <caption className="cl-oculto">Resultado antes y después de la corrección</caption>
          <thead>
            <tr>
              <th scope="col">Campo</th>
              <th scope="col">Antes</th>
              <th scope="col">Después</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Premio mayor</td>
              <td className="cl-dato">
                {c.antes.premio.numero} · serie {c.antes.premio.serie}
              </td>
              <td className="cl-dato px-fuerte">
                {c.despues.premio.numero} · serie {c.despues.premio.serie}
              </td>
            </tr>
            <tr>
              <td>{nombreCifras.charAt(0).toUpperCase() + nombreCifras.slice(1)}</td>
              <td className="cl-dato">{c.antes.numero}</td>
              <td className="cl-dato px-fuerte">{c.despues.numero}</td>
            </tr>
            <tr className="is-destacada">
              <td>Boleto ganador</td>
              <td>
                <span className="cl-mono">N.º {boleto(c.antes.numero, d.boletos)}</span>
                {c.antes.ganador && (
                  <span className="cl-tabla__sub">
                    {c.antes.ganador.nombre} ({c.antes.ganador.alias})
                  </span>
                )}
              </td>
              <td>
                <span className="cl-mono px-fuerte">N.º {boleto(c.despues.numero, d.boletos)}</span>
                {c.despues.ganador && (
                  <span className="cl-tabla__sub">
                    {c.despues.ganador.nombre} ({c.despues.ganador.alias})
                  </span>
                )}
              </td>
            </tr>
            <tr>
              <td>Confirmó</td>
              <td>
                {c.antes.confirmo ? NOMBRE_PERSONA[c.antes.confirmo.quien] : "—"}
                {c.antes.confirmo && <span className="cl-tabla__sub cl-mono">{fechaHora(c.antes.confirmo.cuando)}</span>}
              </td>
              <td className="cl-dato">{c.doble.segunda ? NOMBRE_PERSONA[c.doble.segunda.quien] : "—"}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <section className="px-bloque" aria-labelledby="s-nuevas">
        <div className="px-bloque__titulo">
          <h3 className="cl-cuerpo-fuerte" id="s-nuevas">
            Nuevas fuentes
          </h3>
          {c.coinciden ? <Etiq texto="Coinciden" tono="exito" icono="check" /> : <Etiq texto="No coinciden" tono="alerta" icono="error-circulo" />}
        </div>
        <div className="px-comparar">
          {c.fuentes.map((f) => (
            <Fuente key={f.fuente} f={f} falla={false} rifaBoletos={d.boletos} />
          ))}
        </div>
      </section>
      {abierta && (
        <div className="cl-aviso" role="note">
          <Icono nombre="pausa" />
          <p>
            La entrega del premio está en pausa desde <span className="cl-mono">{fechaHora(c.pausaEntregaDesde)}</span>.
            {c.antes.ganador && c.despues.ganador
              ? ` Si se aprueba: avisamos a ${c.antes.ganador.nombre} y a ${c.despues.ganador.nombre} y la entrega se reinicia con ${c.despues.ganador.nombre}. ${c.antes.ganador.nombre?.split(" ")[0]} recibe una explicación y el contacto de soporte.`
              : " Si se aprueba, avisamos a los compradores y la entrega se reinicia con el nuevo ganador."}
          </p>
        </div>
      )}
    </>
  );
}

function Boleto({ d }: { d: DetalleSorteo }) {
  const g = d.ganador;
  if (!g) return null;
  return (
    <section className="px-bloque" aria-labelledby="s-boleto">
      <h3 className="cl-cuerpo-fuerte" id="s-boleto">
        {g.confirmado ? "Boleto ganador" : "Boleto ganador según las fuentes"}
      </h3>
      <div className="px-boleto">
        <span className="cl-icono-caja cl-icono-caja--l">
          <Icono nombre="boleto" tam={32} />
        </span>
        <div>
          <p className="px-fuente__numero">Boleto N.º {boleto(g.numero, d.boletos)}</p>
          {g.comprador ? (
            <p className="cl-cuerpo">
              {g.comprador.nombre ?? g.comprador.alias} ·{" "}
              <span className="cl-mono">
                {g.comprador.alias} · {g.comprador.id}
              </span>
            </p>
          ) : g.vendido === false ? (
            <p className="cl-cuerpo">Este número no se vendió: no hay ganador.</p>
          ) : (
            <p className="cl-cuerpo">Comprador por consultar en Finanzas</p>
          )}
          {g.comprado && (
            <p className="cl-pie cl-texto-2">
              Comprado el <span className="cl-mono">{fecha(g.comprado)}</span> a las <span className="cl-mono">{hora(g.comprado)}</span>
              {g.movimiento && (
                <>
                  {" "}
                  · <span className="cl-mono">{g.movimiento}{g.valor ? ` · ${pesos(g.valor)}` : ""}</span>
                </>
              )}
            </p>
          )}
        </div>
        {g.vendido === false ? (
          <span className="cl-etiqueta cl-etiqueta--pendiente" style={{ alignSelf: "start" }}>
            {g.confirmado ? "Próximo a reprogramar" : "No vendido"}
          </span>
        ) : g.confirmado ? (
          <span className="cl-etiqueta cl-etiqueta--ganador" style={{ alignSelf: "start" }}>
            Ganador
          </span>
        ) : (
          <span className="cl-etiqueta cl-etiqueta--pendiente" style={{ alignSelf: "start" }}>
            Ganador por confirmar
          </span>
        )}
      </div>
    </section>
  );
}

/** Campos de una captura (número de 4 cifras y serie de 3) para los diálogos. */
function CamposCaptura({ pre = "", d, quienes }: { pre?: string; d: DetalleSorteo; quienes?: ClavePersona[] }) {
  return (
    <fieldset className="px-formulario" style={{ border: 0, padding: 0, margin: 0 }}>
      {pre && <legend className="cl-cuerpo-fuerte">{pre === "f1_" ? "Nueva fuente 1" : "Nueva fuente 2"}</legend>}
      {quienes && (
        <div className="cl-campo">
          <label className="cl-campo__etiqueta" htmlFor={`${pre}quien`}>
            Capturó
          </label>
          <span className="cl-entrada">
            <select id={`${pre}quien`} name={`${pre}quien`} defaultValue="" required>
              <option value="" disabled>
                Elige una persona
              </option>
              {quienes.map((c) => (
                <option key={c} value={c}>
                  {NOMBRE_PERSONA[c]}
                </option>
              ))}
            </select>
          </span>
        </div>
      )}
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor={`${pre}tipo`}>
          Fuente
        </label>
        <span className="cl-entrada">
          <input id={`${pre}tipo`} name={`${pre}tipo`} required placeholder="Publicación oficial de la lotería" />
        </span>
      </div>
      <div className="px-campos-2">
        <div className="cl-campo">
          <label className="cl-campo__etiqueta" htmlFor={`${pre}numero`}>
            Premio mayor (4 cifras)
          </label>
          <span className="cl-entrada cl-entrada--mono">
            <input id={`${pre}numero`} name={`${pre}numero`} inputMode="numeric" pattern="\d{4}" maxLength={4} required />
          </span>
        </div>
        <div className="cl-campo">
          <label className="cl-campo__etiqueta" htmlFor={`${pre}serie`}>
            Serie (3 cifras)
          </label>
          <span className="cl-entrada cl-entrada--mono">
            <input id={`${pre}serie`} name={`${pre}serie`} inputMode="numeric" pattern="\d{3}" maxLength={3} required />
          </span>
        </div>
      </div>
      <div className="px-campos-2">
        <div className="cl-campo">
          <label className="cl-campo__etiqueta" htmlFor={`${pre}sorteo`}>
            Sorteo N.º
          </label>
          <span className="cl-entrada cl-entrada--mono">
            <input id={`${pre}sorteo`} name={`${pre}sorteo`} defaultValue={d.numeroSorteo ?? ""} required />
          </span>
        </div>
        <div className="cl-campo">
          <label className="cl-campo__etiqueta" htmlFor={`${pre}fecha`}>
            Fecha del sorteo
          </label>
          <span className="cl-entrada cl-entrada--mono">
            <input id={`${pre}fecha`} name={`${pre}fecha`} type="date" defaultValue={d.sorteo.slice(0, 10)} required />
          </span>
        </div>
      </div>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor={`${pre}evidencia`}>
          Evidencia (archivo)
        </label>
        <span className="cl-entrada">
          <input id={`${pre}evidencia`} name={`${pre}evidencia`} placeholder="publicacion.png o transmision.mp4" required />
        </span>
      </div>
    </fieldset>
  );
}

/**
 * A6 · Sorteos. Estados: ?id=RF-00139 (A06; con sesión de dcardenas, la vista que confirma) · escenario a6-no-coinciden (A06-1) ·
 * ?id=RF-00168 (A06-2) · ?id=RF-00163 (sorteo de hoy) · ?accion=confirmar | pedir-confirmacion | nueva-captura | capturar-1 | capturar-2 |
 * reporte-previo | pedir-correccion | aprobar-correccion | rechazar-correccion.
 */
export default async function Sorteos({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A6", "sorteos.ver");
  const repo = obtenerRepositorio();
  const parametros = await repo.parametros();
  const ahora = sesion.ahora;
  // TA1: una rifa con sorteo por número aleatorio se conduce en su propia vista (sin cola).
  const idPedido = param(p, "id");
  if (idPedido && /^RF-\d{5}$/.test(idPedido)) {
    const aleatorio = await repo.detalleSorteoAleatorio(token, idPedido as IdRifa);
    if (aleatorio) {
      const equipoTA = await repo.equipo();
      const accionTA = param(p, "accion");
      return (
        <ConducirSorteo
          d={aleatorio}
          ahora={ahora}
          persona={sesion.persona}
          ruta={`${RUTA}?id=${aleatorio.id}`}
          roles={Object.fromEntries(equipoTA.map((x) => [x.clave, x.rol]))}
          {...(accionTA ? { accion: accionTA } : {})}
        />
      );
    }
  }
  const aleatorios = await repo.sorteosAleatorios(token);
  const pestana = (param(p, "pestana") ?? "pendientes") as PestanaSorteos;
  const mes = param(p, "mes") ?? ahora.slice(0, 7);
  const dia = param(p, "dia");
  const filtroBase = {
    ...(param(p, "q") ? { busqueda: param(p, "q") } : {}),
    ...(param(p, "loteria") ? { loteria: param(p, "loteria") as Loteria } : {}),
  };
  const cola = await repo.colaSorteos(token, { ...filtroBase, pestana, pagina: Number(param(p, "pagina") ?? 1) });
  let filas: FilaSorteo[] = cola.elementos;
  if (dia) {
    const todas = await Promise.all(
      (["pendientes", "proximos", "confirmados"] as const).map((x) => repo.colaSorteos(token, { ...filtroBase, pestana: x, porPagina: 200 })),
    );
    const vistos = new Set<string>();
    filas = todas
      .flatMap((c) => c.elementos)
      .filter((f) => f.sorteo.startsWith(dia) && !vistos.has(f.id) && vistos.add(f.id));
  }
  const cal = await repo.calendarioSorteos(token, mes);
  const id = param(p, "id") ?? filas[0]?.id;
  /** Sin día elegido, el calendario marca el día del sorteo de la fila abierta (A06). */
  const delSorteoElegido = filas.find((f) => f.id === id)?.sorteo.slice(0, 10);
  const d = id ? await repo.detalleSorteo(token, id as `RF-${string}`) : null;
  const accion = param(p, "accion");
  const volver = urlCon(RUTA, p, { accion: undefined });
  const r = cola.resumen;
  const equipo = await repo.equipo();
  const capturan = equipo.filter((x) => PERMISOS_POR_ROL[x.rol].includes("sorteos.capturar")).map((x) => x.clave);
  const ofrece = (a: string) => d?.acciones.find((x) => x.accion === a);
  const confirmar = ofrece("confirmar");
  const pedirConf = ofrece("pedir_confirmacion");
  const nueva = ofrece("pedir_nueva_captura");
  const reporte = ofrece("enviar_reporte_previo");
  const pedirCorr = ofrece("pedir_correccion");
  const aprobarCorr = ofrece("aprobar_correccion");
  const rechazarCorr = ofrece("rechazar_correccion");
  const cap1 = ofrece("capturar_fuente_1");
  const cap2 = ofrece("capturar_fuente_2");
  const quienConfirma = d?.separacion.puedenConfirmar[0];
  const fuenteFalla = 2;
  const correcciones = filas.filter((f) => f.enCorreccion).length;

  return (
    <div className="cl-panel-area" style={{ "--cl-detalle-ancho": "640px" } as CSSProperties}>
      <section className="cl-panel-cola" aria-label="Cola de sorteos">
        <div className="cl-panel-cabecera">
          <div className="px-titulo-cola">
            <span className="cl-rotulo">Cola</span>
            <h1 className="cl-h2">Sorteos</h1>
            <span className="cl-dato cl-texto-2">
              {r.pendientes} pendientes · {r.porConfirmar} por confirmar · {r.hoy} {r.hoy === 1 ? "sorteo" : "sorteos"} hoy
              <br />
              {r.correcciones} {r.correcciones === 1 ? "corrección" : "correcciones"} en doble aprobación
            </span>
          </div>
        </div>
        <PestanasCola
          etiqueta="Sorteos por estado"
          ruta={RUTA}
          parametros={{ ...p, dia: undefined }}
          actual={dia ? "" : pestana}
          pestanas={[
            { codigo: "pendientes", texto: "Pendientes", conteo: cola.pestanas.pendientes },
            { codigo: "hoy", texto: "Hoy", conteo: cola.pestanas.hoy },
            { codigo: "proximos", texto: "Próximos" },
            { codigo: "confirmados", texto: "Confirmados" },
          ]}
        />
        {cal && <Calendario cal={cal} p={p} {...(dia ? { dia } : {})} {...(delSorteoElegido ? { delSorteo: delSorteoElegido } : {})} />}
        {pestana === "hoy" && !dia && aleatorios.length > 0 && (
          <section className="px-ta-hoy" aria-labelledby="a6-aleatorio">
            <h2 className="cl-cuerpo-fuerte" id="a6-aleatorio">
              Con número aleatorio
            </h2>
            <ul>
              {aleatorios.map((x) => (
                <li key={x.id}>
                  <Link href={`${RUTA}?id=${x.id}`}>
                    {x.nombre} · <span className="cl-mono">{x.id}</span>
                  </Link>
                  <span className="cl-dato cl-texto-2">
                    {hora(x.sorteo)} · {MOMENTO_ALEATORIO[x.momento]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {filas.length === 0 ? (
          <ColaVacia titulo={dia ? "Ese día no hay sorteos en la cola." : "No hay sorteos por atender."} />
        ) : (
          <div className="cl-tabla-envoltura">
            <table className="cl-tabla px-tabla">
              <caption className="cl-oculto">Sorteos{dia ? ` del ${fecha(`${dia}T12:00:00-05:00`)}` : ""}</caption>
              <thead>
                <tr>
                  <th scope="col">Rifa y sorteo</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.id} className="px-fila-tabla" aria-selected={f.id === id}>
                    <td>
                      <Link className="px-fila-enlace" href={urlCon(RUTA, p, { id: f.id, accion: undefined })} scroll={false}>
                        <span className="cl-tabla__principal px-una-linea" style={{ maxWidth: 250 }}>
                          {f.nombre}
                        </span>
                      </Link>
                      <span className="cl-tabla__sub px-nowrap">
                        <span className="cl-mono">{f.id}</span> · {LOT_CORTA(f.loteria)} · <span className="cl-mono">{fechaHora(f.sorteo)}</span>
                      </span>
                    </td>
                    <td>
                      {f.falta.tipo === "reprogramar" ? <Etiq texto="Próximo a reprogramar" tono="pendiente" /> : <EtiquetaEstado estado={f.estado} />}
                      <span className="cl-tabla__sub px-nowrap">
                        <ConMono texto={textoFalta(f.falta, ahora)} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PieCola
          mostrados={filas.length}
          total={dia ? filas.length : cola.total}
          pagina={dia ? 1 : cola.pagina}
          porPagina={dia ? Math.max(1, filas.length) : cola.porPagina}
          ruta={RUTA}
          parametros={p}
          {...(correcciones > 0 ? { nota: `${correcciones} ${correcciones === 1 ? "corrección incluida" : "correcciones incluidas"}` } : {})}
        />
      </section>

      {d ? (
        <aside className="cl-detalle" aria-label={`Detalle del sorteo de la ${d.id}`}>
          <div className="cl-detalle__cabeza">
            <div className="px-etiquetas">
              {d.reprogramacion ? <Etiq texto="Próximo a reprogramar" tono="pendiente" /> : <EtiquetaEstado estado={d.estado} />}
              {d.enCorreccion && <Etiq texto="Corrección 1 de 2" tono="pendiente" />}
            </div>
            <h2 className="cl-h3">{d.nombre}</h2>
            <p className="px-meta">
              {d.id} · {d.rifador} · {NOMBRE_LOTERIA[d.loteria]} · {fechaHora(d.sorteo)}
              {d.falta.tipo !== "nada" && d.falta.tipo !== "correccion" && (
                <>
                  <br />
                  {d.falta.tipo === "confirmar" ? `Confirmar antes de ${esHoy(d.falta.antes, ahora) ? "hoy " : `${fecha(d.falta.antes)} `}${hora(d.falta.antes)}` : textoFalta(d.falta, ahora)}
                </>
              )}
            </p>
          </div>
          <div className="cl-detalle__cuerpo">
            {d.coinciden === false && d.fuentes[1] && d.fuentes[2] && (
              <div className="cl-aviso cl-aviso--alerta" role="alert">
                <Icono nombre="error-circulo" />
                <p>
                  {d.comparacion.find((c) => c.campo === "numero" && !c.coinciden) ? (
                    <>
                      Las fuentes no coinciden en el premio mayor: <span className="cl-mono">{d.fuentes[1].premio.numero}</span> y{" "}
                      <span className="cl-mono">{d.fuentes[2].premio.numero}</span>.
                    </>
                  ) : (
                    <>
                      Las fuentes no coinciden en la serie: <span className="cl-mono">{d.fuentes[1].premio.serie}</span> y{" "}
                      <span className="cl-mono">{d.fuentes[2].premio.serie}</span>.
                    </>
                  )}{" "}
                  Nadie puede confirmar hasta que coincidan.
                </p>
              </div>
            )}
            {d.correccion ? (
              <Correccion d={d} equipo={equipo} />
            ) : (
              <>
                {d.coinciden !== false && (
                  <div className="cl-aviso" role="note">
                    <Icono nombre="sorteo" />
                    <p>
                      {numero(d.boletos)} boletos, del <span className="cl-mono">{boleto(0, d.boletos)}</span> al{" "}
                      <span className="cl-mono">{boleto(d.boletos - 1, d.boletos)}</span>. Gana el boleto que coincide con {minuscula(d.tamano.regla)} de la{" "}
                      {NOMBRE_LOTERIA[d.loteria]} del <span className="cl-mono">{fecha(d.sorteo)}</span>.
                      {d.tamano.porValidar ? " Este tamaño está por validar con la autoridad." : ""}
                    </p>
                  </div>
                )}
                <Comparador d={d} />
                <Boleto d={d} />
                {d.reprogramacion && d.ganador && <BloqueReprogramacion r={d.reprogramacion} numeroGanador={boleto(d.ganador.numero, d.boletos)} />}
                {d.venta && (
                  <section className="px-bloque" aria-labelledby="s-venta">
                    <h3 className="cl-cuerpo-fuerte" id="s-venta">
                      Venta
                    </h3>
                    <dl className="cl-datos">
                      <FilasVenta venta={d.venta} parametros={parametros} />
                    </dl>
                  </section>
                )}
                <NumerosRifa {...(d.numeros ? { conteo: d.numeros } : {})} total={d.boletos} />
                {d.boleteria && <Boleteria reporte={d.boleteria} href={`${RUTA}/${d.id}/boleteria`} />}
                <Separacion d={d} equipo={equipo} />
                <section className="px-bloque" aria-labelledby="s-tiempo">
                  <h3 className="cl-cuerpo-fuerte" id="s-tiempo">
                    Línea de tiempo
                  </h3>
                  <Pasos pasos={d.pasos} etiqueta="Línea de tiempo del sorteo" />
                </section>
              </>
            )}
            <HistorialG1 eventos={d.historial} hrefBitacora={`/bitacora?rifa=${d.id}`} />
          </div>
          {d.acciones.length > 0 && (
            <div className="cl-acciones">
              {(aprobarCorr || rechazarCorr) && (
                <>
                  {aprobarCorr?.bloqueo ? (
                    <RazonBloqueo bloqueo={aprobarCorr.bloqueo} id="s-corr" />
                  ) : (
                    <p className="px-responsable">Puedes dar la segunda aprobación: no aprobaste esta rifa ni pediste la corrección.</p>
                  )}
                  <div className="px-acciones-fila">
                    {rechazarCorr?.bloqueo ? (
                      <Bloqueado texto="Rechazar la corrección" id="s-corr" />
                    ) : (
                      <BotonAccion href={urlCon(RUTA, p, { accion: "rechazar-correccion" })} texto="Rechazar la corrección" variante="secundario" />
                    )}
                    {aprobarCorr?.bloqueo ? (
                      <Bloqueado texto="Dar la segunda aprobación" id="s-corr" />
                    ) : (
                      <BotonAccion href={urlCon(RUTA, p, { accion: "aprobar-correccion" })} texto="Dar la segunda aprobación" />
                    )}
                  </div>
                  <p className="px-razon">
                    <Icono nombre="info" tam={16} />
                    <span>Las dos opciones piden motivo y tu nota. Quedan en la bitácora.</span>
                  </p>
                </>
              )}
              {pedirCorr && (
                <>
                  {pedirCorr.bloqueo ? (
                    <>
                      <Bloqueado texto="Pedir una corrección" id="s-pedir-corr" ancho />
                      <RazonBloqueo bloqueo={pedirCorr.bloqueo} id="s-pedir-corr" />
                    </>
                  ) : (
                    <>
                      <BotonAccion href={urlCon(RUTA, p, { accion: "pedir-correccion" })} texto="Pedir una corrección" variante="texto" />
                      <p className="px-responsable">Corregir este resultado pide doble aprobación y motivo.</p>
                    </>
                  )}
                </>
              )}
              {reporte && (
                <div className="px-acciones-apiladas">
                  {reporte.bloqueo ? (
                    <>
                      <Bloqueado texto="Enviar el reporte previo" id="s-reporte" ancho />
                      <RazonBloqueo bloqueo={reporte.bloqueo} id="s-reporte" />
                    </>
                  ) : (
                    <BotonAccion href={urlCon(RUTA, p, { accion: "reporte-previo" })} texto="Enviar el reporte previo" bloque />
                  )}
                </div>
              )}
              {(cap1 || cap2) && !confirmar && (
                <div className="px-acciones-fila">
                  {[cap1, cap2].map((c, i) =>
                    c ? (
                      c.bloqueo ? (
                        <Bloqueado key={i} texto={`Capturar la fuente ${i + 1}`} id={`s-cap${i + 1}`} />
                      ) : (
                        <BotonAccion key={i} href={urlCon(RUTA, p, { accion: `capturar-${i + 1}` })} texto={`Capturar la fuente ${i + 1}`} variante={i === 0 ? "secundario" : "principal"} />
                      )
                    ) : null,
                  )}
                </div>
              )}
              {confirmar && (
                <div className="px-acciones-apiladas">
                  {confirmar.bloqueo ? (
                    <>
                      <Bloqueado texto="Confirmar el resultado" id="s-confirmar" ancho />
                      <RazonBloqueo bloqueo={confirmar.bloqueo} id="s-confirmar" />
                    </>
                  ) : (
                    <BotonAccion href={urlCon(RUTA, p, { accion: "confirmar" })} texto="Confirmar el resultado" bloque />
                  )}
                  {pedirConf && quienConfirma && (
                    <BotonAccion
                      href={urlCon(RUTA, p, { accion: "pedir-confirmacion" })}
                      texto={`Pedirle a ${NOMBRE_PERSONA[quienConfirma]} que confirme`}
                      variante="secundario"
                      bloque
                    />
                  )}
                  {nueva && (
                    <BotonAccion href={urlCon(RUTA, p, { accion: "nueva-captura" })} texto={`Pedir nueva captura de la fuente ${fuenteFalla}`} variante="secundario" bloque />
                  )}
                  {(cap1 || cap2) &&
                    [cap1, cap2].map((c, i) =>
                      c && !c.bloqueo ? (
                        <BotonAccion key={i} href={urlCon(RUTA, p, { accion: `capturar-${i + 1}` })} texto={`Capturar de nuevo la fuente ${i + 1}`} variante="secundario" bloque />
                      ) : null,
                    )}
                </div>
              )}
            </div>
          )}
        </aside>
      ) : (
        <aside className="cl-detalle" aria-label="Detalle">
          <div className="cl-detalle__cuerpo">
            <p className="cl-cuerpo cl-texto-2">Elige un sorteo de la cola o un día del calendario.</p>
          </div>
        </aside>
      )}

      {d && (
        <>
          <DialogoAccion
            titulo="¿Confirmar el resultado del sorteo?"
            abierto={accion === "confirmar" && !!confirmar && !confirmar.bloqueo}
            hrefCerrar={volver}
            accion={confirmarResultado}
            ocultos={{ id: d.id }}
            textoBoton="Confirmar el resultado"
          >
            <p className="cl-cuerpo cl-texto-2">
              {d.ganador?.vendido === false
                ? `El boleto N.º ${boleto(d.ganador.numero, d.boletos)} no se vendió: no hay ganador. La ${d.nombre} queda próxima a reprogramar y pedimos al operador una nueva fecha de sorteo. Avisamos a los compradores. Después, corregirlo pide doble aprobación y motivo.`
                : d.ganador
                ? `El boleto N.º ${boleto(d.ganador.numero, d.boletos)}${d.ganador.comprador ? ` de ${d.ganador.comprador.nombre ?? d.ganador.comprador.alias}` : ""} queda como ganador de la ${d.nombre}. Avisamos a quien ganó y a todos los compradores, y la entrega pasa a Entregas. Después, corregirlo pide doble aprobación y motivo.`
                : "Confirma el resultado capturado en las dos fuentes."}
            </p>
            {d.fuentes[1] && (
              <label className="cl-casilla" style={{ paddingBlock: 4, minHeight: 0 }}>
                <input type="checkbox" name="revise" required />
                <span className="cl-casilla__texto">
                  Revisé las dos evidencias: premio mayor <span className="cl-mono">{d.fuentes[1].premio.numero}</span>, serie{" "}
                  <span className="cl-mono">{d.fuentes[1].premio.serie}</span>, sorteo N.º <span className="cl-mono">{d.fuentes[1].numeroSorteo}</span>.
                </span>
              </label>
            )}
          </DialogoAccion>
          {quienConfirma && (
            <DialogoAccion
              titulo={`¿Pedirle a ${NOMBRE_PERSONA[quienConfirma]} que confirme?`}
              abierto={accion === "pedir-confirmacion" && !!pedirConf}
              hrefCerrar={volver}
              accion={pedirConfirmacion}
              ocultos={{ id: d.id, a: quienConfirma }}
              textoBoton="Enviar el aviso"
            >
              <p className="cl-cuerpo cl-texto-2">Le llega un aviso interno con el enlace a este sorteo. Queda en la bitácora.</p>
            </DialogoAccion>
          )}
          <DialogoAccion
            titulo={`¿Pedir una nueva captura de la fuente ${fuenteFalla}?`}
            abierto={accion === "nueva-captura" && !!nueva}
            hrefCerrar={volver}
            accion={pedirNuevaCaptura}
            ocultos={{ id: d.id, fuente: String(fuenteFalla) }}
            textoBoton="Pedir nueva captura"
          >
            <p className="cl-cuerpo cl-texto-2">
              {d.fuentes[2] ? NOMBRE_PERSONA[d.fuentes[2].quien] : "Quien capturó"} recibe el aviso. Su captura actual queda en el historial. Quien capture de nuevo no puede ser
              quien capturó la fuente 1 ni quien aprobó la rifa.
            </p>
            <div className="cl-campo">
              <label className="cl-campo__etiqueta" htmlFor="s-revisar">
                Qué debe revisar (obligatorio)
              </label>
              <span className="cl-entrada">
                <textarea id="s-revisar" name="motivo_detalle" rows={3} required minLength={10} />
              </span>
            </div>
          </DialogoAccion>
          {[cap1, cap2].map((c, i) =>
            c && !c.bloqueo ? (
              <DialogoAccion
                key={i}
                titulo={`Capturar la fuente ${i + 1}`}
                abierto={accion === `capturar-${i + 1}`}
                hrefCerrar={volver}
                accion={capturarFuente}
                ocultos={{ id: d.id, fuente: String(i + 1) }}
                textoBoton="Guardar la captura"
                ancho
              >
                <p className="cl-cuerpo cl-texto-2">Escribe el premio mayor tal como aparece en la evidencia. Una captura no se edita después: se reemplaza.</p>
                <CamposCaptura d={d} />
              </DialogoAccion>
            ) : null,
          )}
          <DialogoAccion
            titulo="¿Enviar el reporte previo?"
            abierto={accion === "reporte-previo" && !!reporte && !reporte.bloqueo}
            hrefCerrar={volver}
            accion={enviarReportePrevio}
            ocultos={{ id: d.id }}
            textoBoton="Enviar el reporte previo"
          >
            <p className="cl-cuerpo cl-texto-2">
              Enviamos al operador la lista de los {numero(d.vendidos)} boletos vendidos y sus compradores. El operador devuelve un acuse.
            </p>
          </DialogoAccion>
          <DialogoAccion
            titulo="¿Pedir una corrección del resultado?"
            abierto={accion === "pedir-correccion" && !!pedirCorr && !pedirCorr.bloqueo}
            hrefCerrar={volver}
            accion={pedirCorreccionResultado}
            ocultos={{ id: d.id }}
            textoBoton="Pedir la corrección"
            ancho
            motivo={{ opciones: MOTIVOS_CORRECCION, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Explícalo (obligatorio)" }}
            despues={
              <>
                <CamposCaptura pre="f1_" d={d} quienes={capturan.filter((c) => c !== d.separacion.aprobo.quien)} />
                <CamposCaptura pre="f2_" d={d} quienes={capturan.filter((c) => c !== d.separacion.aprobo.quien)} />
              </>
            }
          >
            <p className="cl-cuerpo cl-texto-2">
              Necesita dos aprobaciones de personas distintas que no aprobaron la rifa. Mientras tanto, la entrega queda en pausa y nadie recibe avisos.
            </p>
          </DialogoAccion>
          {d.correccion && (
            <>
              <DialogoAccion
                titulo="¿Dar la segunda aprobación a la corrección?"
                abierto={accion === "aprobar-correccion" && !!aprobarCorr && !aprobarCorr.bloqueo}
                hrefCerrar={volver}
                accion={aprobarCorreccionResultado}
                ocultos={{ id: d.id }}
                textoBoton="Aprobar la corrección"
              >
                <p className="cl-cuerpo cl-texto-2">
                  El ganador de la <span className="cl-mono">{d.id}</span> pasa del boleto N.º{" "}
                  <span className="cl-mono">{boleto(d.correccion.antes.numero, d.boletos)}</span>
                  {d.correccion.antes.ganador ? ` (${d.correccion.antes.ganador.nombre})` : ""} al N.º{" "}
                  <span className="cl-mono">{boleto(d.correccion.despues.numero, d.boletos)}</span>
                  {d.correccion.despues.ganador ? ` (${d.correccion.despues.ganador.nombre})` : ""}. Avisamos a los dos y a todos los compradores, y la entrega se reinicia. Esto no se
                  deshace sin otra corrección.
                </p>
                <dl className="cl-datos cl-datos--una">
                  <div>
                    <dt>Motivo de la solicitud</dt>
                    <dd>{MOTIVOS_CORRECCION.find((m) => m.codigo === d.correccion?.doble.motivo.codigo)?.texto}</dd>
                  </div>
                </dl>
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor="s-nota">
                    Tu nota (obligatoria)
                  </label>
                  <span className="cl-entrada">
                    <textarea id="s-nota" name="motivo_detalle" rows={3} required minLength={10} />
                  </span>
                </div>
                <label className="cl-casilla" style={{ paddingBlock: 4, minHeight: 0 }}>
                  <input type="checkbox" name="revise" required />
                  <span className="cl-casilla__texto">Revisé las dos nuevas evidencias.</span>
                </label>
              </DialogoAccion>
              <DialogoAccion
                titulo="¿Rechazar esta corrección?"
                abierto={accion === "rechazar-correccion" && !!rechazarCorr && !rechazarCorr.bloqueo}
                hrefCerrar={volver}
                accion={rechazarCorreccionResultado}
                ocultos={{ id: d.id }}
                textoBoton="Rechazar la corrección"
                motivo={{ opciones: MOTIVOS_RECHAZO_CORRECCION, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Tu nota (obligatoria)" }}
              >
                <p className="cl-cuerpo cl-texto-2">
                  El resultado confirmado se mantiene y la entrega sale de la pausa. {NOMBRE_PERSONA[d.correccion.doble.primera.quien]} recibe tu motivo.
                </p>
              </DialogoAccion>
            </>
          )}
        </>
      )}
    </div>
  );
}

