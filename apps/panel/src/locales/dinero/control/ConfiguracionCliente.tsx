"use client";
/**
 * A11 · piezas con interacción. Las categorías sin guardar viven en la URL (`cat=`): el
 * interruptor solo navega y el servidor recalcula la barra. Los porcentajes se escriben en la
 * tabla y abren «¿Guardar y pedir la segunda aprobación?», de a un cambio.
 */
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BarraLote } from "@clover/ui-web";
import { Icono } from "@/locales/Icono";

/** Interruptor que navega al cambiar (categorías: cambio sin guardar; loterías: abre el diálogo de proponer). */
export function InterruptorUrl({
  marcado,
  href,
  etiqueta,
  deshabilitado = false,
  reemplazar = true,
  descrito,
}: {
  marcado: boolean;
  /** URL a la que ir al cambiar. */
  href: string;
  etiqueta: string;
  deshabilitado?: boolean;
  /** `replace` (cambios sin guardar) o `push` (abrir un diálogo). */
  reemplazar?: boolean;
  descrito?: string;
}) {
  const router = useRouter();
  const [valor, setValor] = useState(marcado);
  const [previo, setPrevio] = useState(marcado);
  if (previo !== marcado) {
    setPrevio(marcado);
    setValor(marcado);
  }
  return (
    <input
      className="cl-interruptor"
      type="checkbox"
      role="switch"
      checked={valor}
      disabled={deshabilitado}
      aria-label={etiqueta}
      aria-describedby={descrito}
      onChange={() => {
        if (reemplazar) {
          setValor((v) => !v);
          router.replace(href, { scroll: false });
        } else router.push(href, { scroll: false });
      }}
    />
  );
}

export interface FilaAjuste {
  clave: string;
  nombre: string;
  ayuda: string;
  /** «Cambio pendiente: 3,1 % desde el 01/01/2027». */
  nota?: string;
  /** Valor de hoy en texto: «2,9 %». */
  hoy: string;
  /** Valor de hoy como se escribe: «2,9», «20.000.000». */
  escrito: string;
  sufijo: string;
  /** Se elige entre dos: «1» encendido, «0» apagado. */
  siNo?: boolean;
  /** Dirección del diálogo, sin el valor nuevo. Sin ella, esta persona no lo puede cambiar. */
  href?: string;
}

/** Tarjeta «Porcentajes y límites»: al escribir otro valor sale, debajo, la barra «1 cambio sin guardar». */
export function TarjetaPorcentajes({ filas, cabeza, pie }: { filas: FilaAjuste[]; cabeza: ReactNode; pie: ReactNode }) {
  const router = useRouter();
  const [valores, setValores] = useState<Record<string, string>>({});
  const cambiados = filas.filter((f) => {
    const v = valores[f.clave]?.trim();
    return f.href && v && v !== f.escrito;
  });
  const editable = filas.some((f) => f.href);
  const revisar = (f: FilaAjuste | undefined) => {
    if (!f?.href) return;
    const nuevo = (valores[f.clave] ?? "").trim().replace(/\./g, "");
    router.push(`${f.href}${f.href.includes("?") ? "&" : "?"}${new URLSearchParams({ nuevo }).toString()}`, { scroll: false });
  };
  return (
    <>
      <section className="pn-tarjeta" aria-label="Porcentajes y límites">
        {cabeza}
        <table className="cl-tabla cl-tabla--estatica pn-ct-ajustes">
          <caption className="cl-oculto">Porcentajes y límites</caption>
          <thead>
            <tr>
              <th scope="col">Regla</th>
              <th scope="col">Hoy</th>
              {editable && <th scope="col">Nuevo valor</th>}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const valor = f.href ? (valores[f.clave] ?? f.escrito) : f.escrito;
              return (
                <tr key={f.clave}>
                  <td>
                    <span className="cl-tabla__principal">{f.nombre}</span>
                    <span className="cl-tabla__sub" id={`nota-${f.clave}`}>
                      {f.ayuda}
                      {f.nota && ` ${f.nota}`}
                    </span>
                  </td>
                  <td className="pn-fuerte">{f.hoy}</td>
                  {editable && (
                    <td>
                      {f.href && f.siNo ? (
                        <span className={`cl-entrada${cambiados.includes(f) ? " is-cambiado" : ""}`}>
                          <select
                            id={`ajuste-${f.clave}`}
                            value={valor}
                            aria-label={`Nuevo valor de ${f.nombre}`}
                            aria-describedby={`nota-${f.clave}`}
                            onChange={(e) => setValores((x) => ({ ...x, [f.clave]: e.target.value }))}
                          >
                            <option value="1">Encendido</option>
                            <option value="0">Apagado</option>
                          </select>
                          <Icono nombre="abajo" tam={16} />
                        </span>
                      ) : f.href ? (
                        <span className={`cl-entrada${cambiados.includes(f) ? " is-cambiado" : ""}`}>
                          <input
                            id={`ajuste-${f.clave}`}
                            value={valor}
                            inputMode="decimal"
                            autoComplete="off"
                            aria-label={`Nuevo valor de ${f.nombre}`}
                            aria-describedby={`nota-${f.clave}`}
                            onChange={(e) => setValores((x) => ({ ...x, [f.clave]: e.target.value }))}
                            onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                              if (e.key !== "Enter") return;
                              e.preventDefault();
                              if (cambiados.includes(f)) revisar(f);
                            }}
                          />
                          <span className="pn-tenue">{f.sufijo}</span>
                        </span>
                      ) : (
                        <span className="pn-tenue">{f.nota ? "Con un cambio en curso" : "—"}</span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {pie}
      </section>
      {cambiados.length > 0 && (
        <BarraLote
          className="pn-ct-barra"
          texto={cambiados.length === 1 ? "1 cambio sin guardar" : `${cambiados.length} cambios sin guardar. Se piden de a uno, empezando por «${cambiados[0]?.nombre}».`}
        >
          <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setValores({})}>
            Descartar
          </button>
          <button type="button" className="cl-btn cl-btn--compra" onClick={() => revisar(cambiados[0])}>
            Revisar y pedir aprobación
          </button>
        </BarraLote>
      )}
    </>
  );
}
