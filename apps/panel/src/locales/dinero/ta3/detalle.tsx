/**
 * TA3 · detalle de un lote de sellado. Una sola ancla: Bitcoin con OpenTimestamps. Los tiempos
 * de espera y el aviso salen del dato (`esperaMinutos`, `avisoHoras`), nunca a mano. Lo que el
 * rol no puede hacer no se muestra.
 */
import type { ReactNode } from "react";
import { Cifra, Datos, Detalle, SeccionDetalle, type FilaDatos } from "@clover/ui-web";
import type { ClavePersona, Persona } from "@/datos/tipos/comun";
import { TEXTO_ANCLA, textoMotivo, type DetalleLote } from "@/datos/tipos/dinero";
import { urlCon, type Parametros } from "@/locales/cola";
import { boleto, fechaHora, hora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BarraDecision, BotonEnlace } from "@/locales/marco";
import { Linea, type PasoLinea } from "@/locales/operacion/documentos";
import { Etiq } from "@/locales/operacion/piezas";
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

const enLista = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(", ")} y ${x.at(-1)}` : (x[0] ?? ""));

/** «0611 y 0612 de Moto Yamaha MT-03 2027, 0007 y 0052 de iPhone 17 Pro». */
export function textoBoletosPorRifa(d: DetalleLote): string {
  return d.boletosPorRifa.map((b) => `${enLista(b.numeros.map((n) => boleto(n, b.rifa.boletos)))} de ${b.rifa.nombre}`).join(", ");
}

/** Texto de la fila «Bitcoin (OpenTimestamps)» del lote con falla. */
function estadoAncla(d: DetalleLote): string {
  const c = d.calendarios;
  return `Sin sello · ${c.respondieron} de ${c.total} calendarios respondieron`;
}

export interface ContextoTa3 {
  yo: ClavePersona;
  equipo: Persona[];
  /** Parámetros de la URL con el `id` elegido. */
  p: Parametros;
}

function pasosDe(d: DetalleLote): PasoLinea[] {
  const actual = d.pasos.findIndex((x) => !x.hecho);
  return d.pasos.map((x, i) => {
    const detalle = [x.hecho && x.cuando ? horaSegundos(x.cuando) : "", x.detalle ?? ""].filter(Boolean).join(" · ");
    return { titulo: x.texto, estado: x.hecho ? "hecho" : i === actual ? "ahora" : "falta", ...(detalle ? { detalle } : {}) };
  });
}

function cabeza(d: DetalleLote): { estado: ReactNode; vence?: { etiqueta: string; valor: string } } {
  const revision = d.revision && <Etiq texto="En revisión" tono="neutra" />;
  switch (d.estado) {
    case "falla":
      return {
        estado: (
          <>
            <Etiq texto="Con falla" tono="alerta" icono="cerrar" />
            <Etiq texto={`Intento ${d.intentos} de ${d.maxIntentos}`} />
            {revision}
          </>
        ),
        ...(d.proximo ? { vence: { etiqueta: "Próximo intento", valor: hora(d.proximo) } } : {}),
      };
    case "sellado": {
      const fin = d.pasos.filter((x) => x.hecho && x.cuando).at(-1)?.cuando;
      return {
        estado: (
          <>
            <Etiq texto="Sellado" tono="exito" icono="check" />
            {revision}
          </>
        ),
        ...(fin ? { vence: { etiqueta: "Sellado", valor: hora(fin) } } : {}),
      };
    }
    default:
      return {
        estado: (
          <>
            <Etiq texto={d.estado === "en_cola" ? "En cola" : "Esperando el bloque"} />
            {revision}
          </>
        ),
        ...(d.proximaRevision ? { vence: { etiqueta: "Próxima revisión", valor: hora(d.proximaRevision) } } : {}),
      };
  }
}

function LoteConFalla({ d, equipo }: { d: DetalleLote; equipo: Persona[] }) {
  const c = d.comprobados;
  const todos = !!c && c.validos === c.boletos;
  const sigue: FilaDatos[] = [
    { etiqueta: "Espera entre intentos", valor: `${enLista(d.esperaMinutos.map(String))} min` },
    { etiqueta: `Si pasan ${numero(d.avisoHoras)} horas`, valor: "Aviso al rifador y a la autoridad" },
    { etiqueta: TEXTO_ANCLA[d.ancla], valor: estadoAncla(d) },
  ];
  return (
    <>
      <SeccionDetalle>
        <p className={`pn-nota${todos ? " is-bien" : ""}`}>
          <Icono nombre={todos ? "check" : c ? "alerta" : "info"} />
          <span>
            <b>
              {!c
                ? "Todavía no comprobamos los boletos de este lote."
                : todos
                  ? `Los ${numero(c.boletos)} boletos son válidos.`
                  : `${numero(c.validos)} de ${numero(c.boletos)} boletos son válidos.`}
            </b>{" "}
            Sus huellas ya están guardadas; solo falta el sello público.{d.boletosPorRifa.length > 0 ? ` Son ${textoBoletosPorRifa(d)}.` : ""}
          </span>
        </p>
      </SeccionDetalle>
      {d.listaIntentos.length > 0 && (
        <SeccionDetalle titulo="Intentos">
          <table className="cl-tabla cl-tabla--estatica pn-tabla pn-intentos">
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
                  <td>{x.numero}</td>
                  <td>{hora(x.cuando)}</td>
                  <td>
                    {x.resultado}
                    {x.quien ? ` · ${nombrePersona(x.quien, equipo)}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </SeccionDetalle>
      )}
      <SeccionDetalle titulo="Qué sigue">
        <Datos columnas={2} filas={sigue} />
      </SeccionDetalle>
    </>
  );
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
  const reintentar = servidor.reintentar && presentar(d.acciones.reintentar, c.yo, c.equipo).tipo === "boton";
  const revisar = servidor.marcarRevision && presentar(d.acciones.marcarRevision, c.yo, c.equipo).tipo === "boton";
  const href = (accion: string) => urlCon(RUTA_SELLADO, c.p, { accion });
  const { estado, vence } = cabeza(d);
  const raiz = raizEnGrupos(d.raiz).split(" ");
  const proceso = d.estado === "sellado" ? "Cualquiera puede comprobarlo sin entrar a Clover." : d.estado === "falla" ? undefined : "Nadie toca este proceso: corre solo.";
  return (
    <Detalle
      estado={estado}
      titulo={`Lote ${d.id}`}
      referencia={
        d.boletosPorRifa.length > 0
          ? d.boletosPorRifa.map((b) => b.rifa.nombre).join(" · ")
          : `${numero(d.rifas)} ${d.rifas === 1 ? "rifa" : "rifas"} · de ${franja(d)}`
      }
      {...(vence ? { vence } : {})}
      acciones={
        (reintentar || revisar || d.estado === "sellado") && (
          <BarraDecision responsable={proceso}>
            {revisar && <BotonEnlace href={href("revision")}>Marcar para revisión</BotonEnlace>}
            {reintentar && (
              <BotonEnlace tono="negro" href={href("reintentar")}>
                Reintentar ahora
              </BotonEnlace>
            )}
          </BarraDecision>
        )
      }
    >
      {d.revision && (
        <SeccionDetalle>
          <p className="pn-nota">
            <Icono nombre="reloj" />
            <span>
              {d.revision.quien === c.yo ? "Lo marcaste" : `Lo marcó ${nombrePersona(d.revision.quien, c.equipo)}`} para revisión el {fechaHora(d.revision.cuando)}. Motivo:{" "}
              {textoMotivo(d.revision.motivo.codigo)}
              {d.revision.motivo.detalle ? ` · ${d.revision.motivo.detalle}` : ""}
            </span>
          </p>
        </SeccionDetalle>
      )}
      {d.estado === "falla" ? (
        <LoteConFalla d={d} equipo={c.equipo} />
      ) : (
        <>
          <SeccionDetalle>
            {d.estado === "sellado" && d.bloque !== undefined ? (
              <Cifra etiqueta="Bloque de Bitcoin" valor={numero(d.bloque)} detalle={d.comprobados ? `${numero(d.comprobados.validos)} de ${numero(d.comprobados.boletos)} boletos comprobados` : `${numero(d.boletos)} en el lote`} />
            ) : (
              <Cifra
                etiqueta={d.comprobados ? "Boletos ya válidos" : "En el lote"}
                valor={d.comprobados ? `${numero(d.comprobados.validos)} de ${numero(d.comprobados.boletos)}` : numero(d.boletos)}
                detalle="El sello público es una prueba más: los boletos valen desde el pago"
              />
            )}
          </SeccionDetalle>
          <SeccionDetalle titulo="Raíz del lote">
            <p className="pn-caja-gris pn-huella">
              {raiz.slice(0, 4).join(" ")}
              <br />
              {raiz.slice(4).join(" ")}
            </p>
          </SeccionDetalle>
          <SeccionDetalle titulo="Sellado">
            <Linea etiqueta={`Pasos del sello en ${TEXTO_ANCLA[d.ancla]}`} pasos={pasosDe(d)} />
          </SeccionDetalle>
        </>
      )}
    </Detalle>
  );
}
