"use client";

import { useEffect, useId, useRef, useState, type HTMLAttributes, type KeyboardEvent } from "react";
import { Icono } from "../base/Icono";
import { cx } from "../utilidades/cx";
import {
  DIAS_CORTOS,
  DIAS_SEMANA,
  MESES,
  comparar,
  diaSemana,
  diasDelMes,
  escribirFecha,
  fechaEnPalabras,
  fechaVisible,
  hoy,
  igual,
  leerFecha,
  sumarDias,
  sumarMeses,
  type DiaCalendario,
} from "./fechas";

export interface CalendarioProps extends Omit<HTMLAttributes<HTMLDivElement>, "onChange"> {
  /** Fecha elegida, «AAAA-MM-DD» (por ejemplo «2027-01-15»). */
  valor?: string;
  /** Primera fecha que se puede elegir, «AAAA-MM-DD». */
  minimo?: string;
  /** Última fecha que se puede elegir, «AAAA-MM-DD». */
  maximo?: string;
  /** Se llama con «AAAA-MM-DD» al elegir un día disponible. */
  alElegir: (fecha: string) => void;
  /**
   * Dice por qué un día no se puede elegir (o nada si sí se puede). El motivo se lee en voz alta:
   * `(f) => esViernes(f) ? null : "no juega la Lotería de Medellín"`.
   */
  motivoNoDisponible?: (fecha: string) => string | null | undefined;
  /** Muestra el campo de hora debajo de los días. */
  conHora?: boolean;
  /** Hora elegida, «HH:MM» en 24 horas («23:00»). */
  hora?: string;
  /** Sin `alElegirHora`, la hora es de solo lectura (la fija la lotería). */
  alElegirHora?: (hora: string) => void;
  /** Nombre del calendario. Por defecto «Fecha del sorteo». */
  etiqueta?: string;
  /** Nombre del campo de hora. Por defecto «Hora del sorteo». */
  etiquetaHora?: string;
  /** Muestra la leyenda Disponible / Elegida / No disponible. Por defecto, sí. */
  leyenda?: boolean;
}

/** Hora en 24 horas mientras se escribe: «2230» → «22:30». No usa el control nativo, que en es-CO muestra «p. m.». */
export function normalizarHora(texto: string): string {
  const cifras = texto.replace(/\D/g, "").slice(0, 4);
  return cifras.length > 2 ? `${cifras.slice(0, 2)}:${cifras.slice(2)}` : cifras;
}

/**
 * Calendario de fechas válidas (patrón «grid» de fecha de ARIA).
 * Teclado: flechas día y semana, Inicio/Fin de la semana, RePág/AvPág mes (con Mayús, año), Enter o Espacio elige.
 */
export function Calendario({
  valor,
  minimo,
  maximo,
  alElegir,
  motivoNoDisponible,
  conHora = false,
  hora,
  alElegirHora,
  etiqueta = "Fecha del sorteo",
  etiquetaHora = "Hora del sorteo",
  leyenda = true,
  className,
  ...resto
}: CalendarioProps) {
  const id = useId();
  const elegida = leerFecha(valor);
  const min = leerFecha(minimo);
  const max = leerFecha(maximo);

  const limitar = (d: DiaCalendario): DiaCalendario => {
    if (min && comparar(d, min) < 0) return min;
    if (max && comparar(d, max) > 0) return max;
    return d;
  };

  const [foco, setFoco] = useState<DiaCalendario>(() => limitar(elegida ?? min ?? hoy()));
  const moverFoco = useRef(false);
  const celdas = useRef(new Map<number, HTMLTableCellElement>());

  useEffect(() => {
    if (!moverFoco.current) return;
    moverFoco.current = false;
    celdas.current.get(foco.dia)?.focus();
  }, [foco]);

  const motivo = (d: DiaCalendario): string | null => {
    if (min && comparar(d, min) < 0) return "antes de la primera fecha posible";
    if (max && comparar(d, max) > 0) return "después de la última fecha posible";
    return motivoNoDisponible?.(escribirFecha(d)) ?? null;
  };

  const ir = (d: DiaCalendario) => {
    moverFoco.current = true;
    setFoco(limitar(d));
  };

  const elegir = (d: DiaCalendario) => {
    if (motivo(d)) return;
    setFoco(d);
    alElegir(escribirFecha(d));
  };

  const teclado = (e: KeyboardEvent<HTMLTableElement>) => {
    const s = diaSemana(foco);
    const mapa: Record<string, () => DiaCalendario> = {
      ArrowLeft: () => sumarDias(foco, -1),
      ArrowRight: () => sumarDias(foco, 1),
      ArrowUp: () => sumarDias(foco, -7),
      ArrowDown: () => sumarDias(foco, 7),
      Home: () => sumarDias(foco, -s),
      End: () => sumarDias(foco, 6 - s),
      PageUp: () => sumarMeses(foco, e.shiftKey ? -12 : -1),
      PageDown: () => sumarMeses(foco, e.shiftKey ? 12 : 1),
    };
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      elegir(foco);
      return;
    }
    const destino = mapa[e.key];
    if (!destino) return;
    e.preventDefault();
    ir(destino());
  };

  // Semanas del mes visible (lunes primero).
  const { anio, mes } = foco;
  const nombreMes = MESES[mes] ?? "";
  const total = diasDelMes(anio, mes);
  const inicio = diaSemana({ anio, mes, dia: 1 });
  const casillas: (number | null)[] = [
    ...Array.from({ length: inicio }, () => null),
    ...Array.from({ length: total }, (_, i) => i + 1),
  ];
  while (casillas.length % 7) casillas.push(null);
  const semanas = Array.from({ length: casillas.length / 7 }, (_, i) => casillas.slice(i * 7, i * 7 + 7));

  const primeroDelMes = { anio, mes, dia: 1 };
  const ultimoDelMes = { anio, mes, dia: total };
  const hayAnterior = !min || comparar(sumarDias(primeroDelMes, -1), min) >= 0;
  const haySiguiente = !max || comparar(sumarDias(ultimoDelMes, 1), max) <= 0;
  const cambiarMes = (n: number) => setFoco(limitar(sumarMeses(foco, n)));

  const idEtiqueta = `${id}-etiqueta`;
  const idMes = `${id}-mes`;
  const idHora = `${id}-hora`;

  return (
    <div className={cx("cl-calendario", className)} {...resto}>
      <p id={idEtiqueta} className="cl-campo__etiqueta">
        {etiqueta}
      </p>
      <div className="cl-calendario__cabeza">
        <button type="button" className="cl-btn-icono" aria-label="Mes anterior" disabled={!hayAnterior} onClick={() => cambiarMes(-1)}>
          <Icono nombre="atras" />
        </button>
        <p id={idMes} className="cl-calendario__mes" aria-live="polite">
          {nombreMes.charAt(0).toLocaleUpperCase("es-CO") + nombreMes.slice(1)} <span className="cl-mono">{anio}</span>
        </p>
        <button type="button" className="cl-btn-icono" aria-label="Mes siguiente" disabled={!haySiguiente} onClick={() => cambiarMes(1)}>
          <Icono nombre="adelante" />
        </button>
      </div>

      <table role="grid" className="cl-calendario__dias" aria-labelledby={`${idEtiqueta} ${idMes}`} onKeyDown={teclado}>
        <thead>
          <tr>
            {DIAS_CORTOS.map((corto, i) => (
              <th key={corto} scope="col" abbr={DIAS_SEMANA[i]}>
                {corto}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {semanas.map((semana, s) => (
            <tr key={s}>
              {semana.map((dia, c) => {
                if (dia === null) return <td key={`v${c}`} role="gridcell" className="cl-calendario__vacio" />;
                const d = { anio, mes, dia };
                const porque = motivo(d);
                const esElegida = igual(d, elegida);
                const enfocada = igual(d, foco);
                const nombre =
                  fechaEnPalabras(d) + (esElegida ? ", elegida" : "") + (porque ? `, no disponible: ${porque}` : "");
                return (
                  <td
                    key={dia}
                    role="gridcell"
                    ref={(el) => {
                      if (el) celdas.current.set(dia, el);
                      else celdas.current.delete(dia);
                    }}
                    tabIndex={enfocada ? 0 : -1}
                    aria-label={nombre}
                    aria-selected={esElegida}
                    aria-disabled={porque ? true : undefined}
                    className={cx("cl-calendario__dia", esElegida && "is-elegida", porque ? "is-no-disponible" : "is-disponible")}
                    onClick={() => elegir(d)}
                    onFocus={() => {
                      if (!enfocada) setFoco(d);
                    }}
                  >
                    <span aria-hidden="true">{String(dia).padStart(2, "0")}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {leyenda && (
        <ul className="cl-calendario__leyenda" aria-label="Leyenda">
          <li>
            <span className="cl-calendario__muestra is-disponible" aria-hidden="true">
              08
            </span>
            Disponible
          </li>
          <li>
            <span className="cl-calendario__muestra is-elegida" aria-hidden="true">
              15
            </span>
            Elegida
          </li>
          <li>
            <span className="cl-calendario__muestra is-no-disponible" aria-hidden="true">
              14
            </span>
            No disponible
          </li>
        </ul>
      )}

      {conHora && (
        <div className="cl-campo cl-calendario__hora">
          <label className="cl-campo__etiqueta" htmlFor={idHora}>
            {etiquetaHora}
          </label>
          <span className={cx("cl-entrada cl-entrada--mono", !alElegirHora && "is-solo-lectura")}>
            <Icono nombre="reloj" tamano={20} />
            <input
              id={idHora}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="23:00"
              maxLength={5}
              pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
              value={hora ?? ""}
              readOnly={!alElegirHora}
              aria-describedby={`${idHora}-ayuda`}
              onChange={(e) => alElegirHora?.(normalizarHora(e.target.value))}
            />
          </span>
          <span id={`${idHora}-ayuda`} className="cl-campo__ayuda">
            {alElegirHora ? "En 24 horas, por ejemplo 23:00." : "La fija la lotería."}
          </span>
        </div>
      )}

      <p className="cl-calendario__resultado" aria-live="polite">
        {elegida ? (
          <>
            Elegiste el <span className="cl-dato">{fechaVisible(elegida)}</span>
            {conHora && hora && (
              <>
                {" "}a las <span className="cl-dato">{hora}</span>
              </>
            )}
          </>
        ) : (
          "Todavía no eliges una fecha."
        )}
      </p>
    </div>
  );
}
