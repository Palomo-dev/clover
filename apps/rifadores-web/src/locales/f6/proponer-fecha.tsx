'use client';

/** El número cayó en un boleto sin vender: proponer otra fecha (DiaSinVender) y la solicitud ya enviada (DiaSolicitud). */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { esFechaSorteoValida, formatearCantidad, formatearFecha, loteria, sumarDias, type IdLoteria, type ReglasRifa } from '@clover/datos-rifadores';
import { AreaTexto, Bloque, Boton, Calendario, Campo, Entrada, Icono } from '@clover/ui-web';
import { Acciones, Datos, fechaYHora, Fila, Filas } from './piezas-sorteo';

/** `8:05` o `08:05` → `08:05`; `null` si no es una hora del día. */
export function horaDeTexto(texto: string): string | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(texto);
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Hora en 24 horas mientras se escribe: «2230» → «22:30». */
export function normalizarHora(texto: string): string {
  const cifras = texto.replace(/\D/g, '').slice(0, 4);
  return cifras.length > 2 ? `${cifras.slice(0, 2)}:${cifras.slice(2)}` : cifras;
}

export interface Propuesta {
  fecha: string;
  hora: string;
}

export function ProponerFecha({
  numero,
  desde,
  inicial,
  reglas,
  idLoteria,
  siguen,
  motivo,
  alEnviar,
  alVolver,
}: {
  /** El número que salió, con sus ceros. */
  numero: string;
  /** Fecha del sorteo que no tuvo ganador. */
  desde: string;
  inicial?: { fecha?: string; hora?: string };
  reglas?: ReglasRifa | null;
  /** Con lotería, solo los días en que juega y a su hora. */
  idLoteria?: IdLoteria;
  /** Boletos que vuelven a participar. */
  siguen: number;
  motivo?: string;
  alEnviar: (p: Propuesta) => Promise<void>;
  alVolver?: () => void;
}) {
  const lot = idLoteria ? loteria(idLoteria) : undefined;
  const [fecha, setFecha] = useState(inicial?.fecha ?? '');
  const [hora, setHora] = useState(inicial?.hora ?? '');
  const [errores, setErrores] = useState<{ fecha?: string; hora?: string; envio?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const rango = reglas?.sorteoAleatorio;
  const [min, max] = [rango?.horaDesde ?? '00:00', rango?.horaHasta ?? '23:59'];
  const textoRango = `Entre las ${min} y las ${max}`;
  const primera = sumarDias(desde, 1);

  const enviar = async () => {
    const h = horaDeTexto(hora);
    const e: typeof errores = {};
    if (!fecha) e.fecha = 'Elige una fecha.';
    else if (fecha <= desde) e.fecha = `Elige una fecha después del ${formatearFecha(desde)}.`;
    if (!h) e.hora = 'Escribe la hora así: hh:mm.';
    else if (!lot && (h < min || h > max)) e.hora = `${textoRango}.`;
    setErrores(e);
    if (!h || e.fecha || e.hora) return;
    setEnviando(true);
    try {
      await alEnviar({ fecha, hora: h });
    } catch (err) {
      setErrores({ envio: err instanceof Error && err.message ? err.message : 'No pudimos enviar la solicitud. Inténtalo de nuevo.' });
      setEnviando(false);
    }
  };

  return (
    <form
      className="rw-angosta"
      noValidate
      aria-label="Proponer una nueva fecha"
      onSubmit={(e) => {
        e.preventDefault();
        void enviar();
      }}
    >
      <NumeroSuelto rotulo="Salió el número" numero={numero} titulo="Propón una nueva fecha">
        El {numero} no se vendió, así que no hay ganador en este intento. Clover revisa la fecha que propongas.
      </NumeroSuelto>
      <Calendario
        className="rw-aire-16"
        etiqueta="Nueva fecha del sorteo"
        {...(fecha ? { valor: fecha } : {})}
        minimo={primera}
        alElegir={(f) => {
          setFecha(f);
          setErrores((x) => ({ ...(x.hora ? { hora: x.hora } : {}) }));
        }}
        {...(lot ? { motivoNoDisponible: (f: string) => (esFechaSorteoValida(f, lot.id, desde, 1) ? null : `no juega la ${lot.nombre}`) } : {})}
      />
      {errores.fecha ? (
        <p className="rw-error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          {errores.fecha}
        </p>
      ) : null}
      <Campo className="rw-aire-16" etiqueta="Hora" ayuda={lot ? `La hora en que juega la ${lot.nombre}` : textoRango} {...(errores.hora ? { error: errores.hora } : {})}>
        <Entrada
          valor={hora}
          inputMode="numeric"
          placeholder="hh:mm"
          autoComplete="off"
          iconoFinal="reloj"
          readOnly={Boolean(lot)}
          alCambiar={(t) => {
            setHora(normalizarHora(t));
            setErrores((x) => ({ ...(x.fecha ? { fecha: x.fecha } : {}) }));
          }}
        />
      </Campo>
      <Campo className="rw-aire-16" etiqueta="Motivo">
        <AreaTexto valor={motivo ?? `El número ${numero} cayó en un boleto sin vender.`} filas={2} readOnly />
      </Campo>
      <p className="rw-nota rw-aire-12">Vuelven a participar los {formatearCantidad(siguen)} boletos vendidos. Clover puede proponerte otra fecha.</p>
      <p className="rw-aire-12">
        <Link className="cl-enlace" href="/historial?seccion=soporte">
          Hablar con soporte
        </Link>
      </p>
      {errores.envio ? (
        <p className="rw-error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          {errores.envio}
        </p>
      ) : null}
      <Acciones>
        {alVolver ? (
          <Boton variante="secundario" onClick={alVolver}>
            Atrás
          </Boton>
        ) : null}
        <Boton type="submit" variante="compra" cargando={enviando}>
          Enviar la solicitud
        </Boton>
      </Acciones>
    </form>
  );
}

/** El número en grande sobre la página, cuando no hay nada que celebrar todavía. */
export function NumeroSuelto({ rotulo, numero, titulo, children }: { rotulo: string; numero: string; titulo: string; children: ReactNode }) {
  return (
    <section className="rw-suelto" aria-label={rotulo}>
      <p>{rotulo}</p>
      <b className="rw-suelto__numero">{numero}</b>
      <h2>{titulo}</h2>
      <p className="rw-suelto__texto">{children}</p>
    </section>
  );
}

export function SolicitudEnviada({
  propuesta,
  motivo,
  soporte,
  siguen,
  enviada,
  canal,
  alVerComo,
}: {
  propuesta: Propuesta;
  motivo: string;
  soporte?: string | undefined;
  siguen: number;
  /** Instante del envío. */
  enviada: string;
  canal: string;
  alVerComo: () => void;
}) {
  return (
    <div className="rw-angosta">
      <Bloque tono="menta" role="status">
        <h2 className="rw-bloque-t">Clover está revisando tu fecha</h2>
        <p className="rw-bloque-p">Te avisamos aquí cuando responda.</p>
      </Bloque>
      <Datos
        className="rw-filas rw-aire-12"
        filas={[
          { concepto: 'Fecha propuesta', valor: `${formatearFecha(propuesta.fecha)} · ${propuesta.hora}` },
          { concepto: 'Motivo', valor: motivo },
          ...(soporte ? [{ concepto: 'Soporte', valor: soporte }] : []),
          { concepto: 'Vuelven a participar', valor: `${formatearCantidad(siguen)} boletos` },
          { concepto: 'Enviada', valor: fechaYHora(enviada) },
        ]}
      />
      <Filas className="rw-aire-12">
        <Fila icono="info" titulo="Cómo se elige al ganador" alPresionar={alVerComo} />
        <Fila icono="canal" titulo="Escribir en el canal" detalle="Les llega a todos tus compradores" href={canal} />
      </Filas>
    </div>
  );
}
