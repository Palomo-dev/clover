/**
 * TA3 · detalle de un lote de sellado (marcado de diseno/sorteo/p/TA3a.html y TA3b.html).
 * Una sola ancla: Bitcoin con OpenTimestamps. Los tiempos de espera y el aviso salen del
 * dato (`esperaMinutos`, `avisoHoras`), nunca a mano. Lo que el rol no puede hacer no se muestra.
 */
import Link from "next/link";
import type { ClavePersona, Persona } from "@/datos/tipos/comun";
import { TEXTO_ANCLA, textoMotivo, type DetalleLote, type PasoLote } from "@/datos/tipos/dinero";
import type { Parametros } from "@/locales/cola";
import { urlCon } from "@/locales/cola";
import { boleto, fechaHora, hora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { nombrePersona } from "../piezas";
import { presentar } from "../a7/util";
import { franja, RUTA_SELLADO } from "./cola";

/** «01:00:02»: hora de Bogotá con segundos. */
export function horaSegundos(iso: string): string {
  const d = new Date(new Date(iso).getTime() - 5 * 3600_000);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}:${dos(d.getUTCSeconds())}`;
}

/** Raíz del árbol de Merkle en 8 grupos de 8 hexadecimales. */
export const raizEnGrupos = (raiz: string) => (raiz.match(/.{1,8}/g) ?? [raiz]).join(" ");

/** «Moto Yamaha MT-03 2027 · 0611, 0612 · iPhone 17 Pro · 0007, 0052». */
export function textoBoletosPorRifa(d: DetalleLote): string {
  return d.boletosPorRifa.map((b) => `${b.rifa.nombre} · ${b.numeros.map((n) => boleto(n, b.rifa.boletos)).join(", ")}`).join(" · ");
}

/** Texto de la fila «Bitcoin (OpenTimestamps)» del lote con falla. */
function estadoAncla(d: DetalleLote): string {
  const c = d.calendarios;
  if (d.estado === "sellado") return d.bloque !== undefined ? `Sellado · bloque ${numero(d.bloque)}` : "Sellado";
  if (d.estado === "esperando_bloque") return `Enviado · ${c.respondieron} de ${c.total} calendarios respondieron`;
  if (d.estado === "en_cola") return "En cola";
  return `Sin sello · ${c.respondieron} de ${c.total} calendarios respondieron`;
}

function Paso({ paso, numeroPaso, actual }: { paso: PasoLote; numeroPaso: number; actual: boolean }) {
  return (
    <div className={`px-ta3-paso${paso.hecho ? " is-hecho" : actual ? " is-actual" : ""}`}>
      <span className="px-ta3-paso__marca" aria-hidden="true">
        {paso.hecho ? <Icono nombre="check" tam={16} /> : numeroPaso}
      </span>
      <div>
        <p className={actual ? "cl-cuerpo-fuerte" : "cl-cuerpo"}>
          <span className="cl-oculto">{paso.hecho ? "Hecho: " : actual ? "En curso: " : "Pendiente: "}</span>
          {paso.texto}
        </p>
        {paso.hecho
          ? (paso.cuando || paso.detalle) && (
              <p className="cl-dato cl-texto-2">{[paso.cuando ? horaSegundos(paso.cuando) : "", paso.detalle ?? ""].filter(Boolean).join(" · ")}</p>
            )
          : paso.detalle && <p className="cl-pie cl-texto-2">{paso.detalle}</p>}
      </div>
    </div>
  );
}

export interface ContextoTa3 {
  yo: ClavePersona;
  equipo: Persona[];
  /** Parámetros de la URL con el `id` elegido. */
  p: Parametros;
}

/**
 * `servidor`: qué acciones del servidor existen (sin la acción, el botón no se muestra
 * porque no tendría a dónde enviar).
 */
export function DetalleLoteVista({
  d,
  c,
  servidor = { reintentar: true, marcarRevision: true },
}: {
  d: DetalleLote;
  c: ContextoTa3;
  servidor?: { reintentar: boolean; marcarRevision: boolean };
}) {
  const falla = d.estado === "falla";
  const reintentar = servidor.reintentar ? presentar(d.acciones.reintentar, c.yo, c.equipo) : { tipo: "nada" as const };
  const revisar = servidor.marcarRevision ? presentar(d.acciones.marcarRevision, c.yo, c.equipo) : { tipo: "nada" as const };
  const actual = d.pasos.findIndex((x) => !x.hecho);
  const href = (accion: string) => urlCon(RUTA_SELLADO, c.p, { accion });
  return (
    <>
      <div className="cl-detalle__cabeza">
        <span className="cl-rotulo">{falla ? "Lote con falla" : "Lote"}</span>
        <h2 className="cl-h3 cl-mono">
          {d.id} · {numero(d.boletos)} {d.boletos === 1 ? "boleto" : "boletos"}
        </h2>
        <p className="cl-dato cl-texto-2">
          {d.boletosPorRifa.length > 0
            ? textoBoletosPorRifa(d)
            : `${numero(d.rifas)} ${d.rifas === 1 ? "rifa" : "rifas"} · ${franja(d, " a ")}`}
        </p>
      </div>
      <div className="cl-detalle__cuerpo">
        {d.revision && (
          <div className="cl-aviso">
            <Icono nombre="reloj" />
            <p>
              {d.revision.quien === c.yo ? "Lo marcaste" : `Lo marcó ${nombrePersona(d.revision.quien, c.equipo)}`} para revisión el{" "}
              <span className="cl-dato">{fechaHora(d.revision.cuando)}</span>. Motivo: {textoMotivo(d.revision.motivo.codigo)}
              {d.revision.motivo.detalle ? ` · ${d.revision.motivo.detalle}` : ""}
            </p>
          </div>
        )}
        {falla ? (
          <>
            {d.listaIntentos.length > 0 && (
              <table className="px-ta3-tabla-mini">
                <caption className="cl-oculto">Intentos de sellado del lote {d.id}</caption>
                <thead>
                  <tr>
                    <th scope="col">Intento</th>
                    <th scope="col">Hora</th>
                    <th scope="col">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {d.listaIntentos.map((x) => (
                    <tr key={x.numero}>
                      <td className="px-ta3-num">{x.numero}</td>
                      <td className="px-ta3-num">{hora(x.cuando)}</td>
                      <td>
                        {x.resultado}
                        {x.quien ? ` · ${nombrePersona(x.quien, c.equipo)}` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="cl-aviso">
              <Icono nombre="info" />
              <div>
                <p className="cl-cuerpo-fuerte">
                  {d.boletosValidos === d.boletos
                    ? `Los ${numero(d.boletos)} boletos son válidos`
                    : `${numero(d.boletosValidos)} de ${numero(d.boletos)} boletos son válidos`}
                </p>
                <p className="cl-pie">Están en la base y en el operador. Sus huellas ya están guardadas; solo falta el sello público.</p>
              </div>
            </div>
            <dl className="px-ta3-datos">
              <div>
                <dt>Espera entre intentos</dt>
                <dd className="cl-dato">{d.esperaMinutos.join(", ")} min</dd>
              </div>
              {d.proximo && (
                <div>
                  <dt>Próximo intento</dt>
                  <dd className="cl-dato">{hora(d.proximo)}</dd>
                </div>
              )}
              <div>
                <dt>Si pasan {numero(d.avisoHoras)} horas</dt>
                <dd>Aviso al rifador y a la autoridad</dd>
              </div>
              <div>
                <dt>{TEXTO_ANCLA[d.ancla]}</dt>
                <dd>{estadoAncla(d)}</dd>
              </div>
            </dl>
          </>
        ) : (
          <>
            <div className="px-ta3-pila">
              <span className="cl-rotulo">Raíz del lote</span>
              <p className="px-ta3-huella">{raizEnGrupos(d.raiz)}</p>
            </div>
            <ol className="px-ta3-pasos" aria-label={`Pasos del sello en ${TEXTO_ANCLA[d.ancla]}`}>
              {d.pasos.map((x, i) => (
                <li key={i}>
                  <Paso paso={x} numeroPaso={i + 1} actual={i === actual} />
                </li>
              ))}
            </ol>
            <dl className="px-ta3-datos">
              {d.proximaRevision && (
                <div>
                  <dt>Próxima revisión</dt>
                  <dd className="cl-dato">{hora(d.proximaRevision)}</dd>
                </div>
              )}
              <div>
                <dt>Boletos ya válidos</dt>
                <dd className="cl-dato">
                  {numero(d.boletosValidos)} de {numero(d.boletos)}
                </dd>
              </div>
            </dl>
          </>
        )}
      </div>
      {(reintentar.tipo === "boton" || revisar.tipo === "boton") && (
        <div className="cl-acciones">
          <div className="cl-acciones__botones">
            {revisar.tipo === "boton" && (
              <Link className="cl-btn cl-btn--secundario" href={href("revision")} scroll={false}>
                Marcar para revisión
              </Link>
            )}
            {reintentar.tipo === "boton" && (
              <Link className="cl-btn" href={href("reintentar")} scroll={false}>
                Reintentar ahora
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}
