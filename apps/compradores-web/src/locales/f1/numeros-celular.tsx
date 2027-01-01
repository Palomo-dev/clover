'use client';

/** C4 · Elegir números en celular (menos de 768), como en la app: búsqueda fija, rangos, leyenda plegable y la barra siempre a la vista. */
import { useEffect, useRef, type ReactNode } from 'react';
import { MAXIMO_NUMEROS, enumerar, miles, numeroBoleto, pesos, type BloqueNumeros, type Rifa } from '@clover/datos-compradores';
import { Aviso, Boton, LeyendaNumeros, Notificacion, NumerosElegidos, useIdioma } from '@clover/ui-web';
import { Icono } from '@/locales';
import { Dialogo } from '@/locales/dialogo';
import { Confirma } from '@/locales/cuenta-celular/piezas';
import { ComoElegir, type ModoNumeros } from '@/locales/compra2026/numeros';
import type { EstadoVisibleNumero } from '@/locales/estados-numero';
import { BarraCompra } from './celular-piezas';

const conteo = (b: BloqueNumeros) => (b.disponibles <= 0 ? 'Sin libres' : b.disponibles === 1 ? '1 libre' : `${miles(b.disponibles)} libres`);

export function LeyendaCelular({ extra = [] }: { extra?: readonly ('no_vendido' | 'ganador')[] }) {
  const { t } = useIdioma();
  return (
    <LeyendaNumeros
      abierta
      className="ca-leyenda"
      items={[
        { estado: 'libre', texto: t('Libre') },
        { estado: 'seleccionado', texto: t('Elegido') },
        { estado: 'reservado', texto: t('Reservado') },
        { estado: 'vendido', texto: t('Vendido') },
        { estado: 'tuyo', texto: t('Tuyo') },
        ...(extra.includes('no_vendido') ? [{ estado: 'no-vendido' as const, texto: t('No vendido') }] : []),
        ...(extra.includes('ganador') ? [{ estado: 'ganador' as const, texto: t('Ganador') }] : []),
      ]}
    />
  );
}

/** Campo de búsqueda y «Al azar», pegados bajo la cabecera. Busca al dejar de escribir o con «Buscar» del teclado. */
export function BuscarCelular({ cifras, texto, apagado, sinAzar, alEscribir, alBuscar, alAzar, modo }: { cifras: number; texto: string; apagado: boolean; sinAzar: boolean; alEscribir: (v: string) => void; alBuscar: () => void; alAzar: () => void; /** Con compra mínima: volver a «Al azar». */ modo?: (m: ModoNumeros) => void }) {
  const { t } = useIdioma();
  const buscar = useRef(alBuscar);
  useEffect(() => {
    buscar.current = alBuscar;
  });
  useEffect(() => {
    if (!texto) return;
    const espera = window.setTimeout(() => buscar.current(), 600);
    return () => window.clearTimeout(espera);
  }, [texto]);
  return (
    <div className={`ca-num__fijo${modo ? ' is-doble' : ''}`}>
      {modo && <ComoElegir modo="mano" alCambiar={modo} />}
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          alBuscar();
        }}
      >
        <label className="cl-entrada cl-entrada--buscar">
          <Icono nombre="buscar" />
          <input
            type="text"
            inputMode="numeric"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={cifras}
            placeholder={t(`Número, ej.: ${numeroBoleto(427, cifras)}`)}
            aria-label={t('Busca un número')}
            value={texto}
            disabled={apagado}
            onChange={(e) => alEscribir(e.target.value.replace(/\D/g, ''))}
          />
        </label>
        <button type="button" className="cl-btn cl-btn--suave cl-btn--compacto" disabled={apagado || sinAzar} onClick={alAzar}>
          <Icono nombre="azar" />
          {t('Al azar')}
        </button>
      </form>
    </div>
  );
}

const QUE: Record<EstadoVisibleNumero, string> = {
  disponible: 'Está disponible',
  reservado: 'Está reservado',
  vendido: 'Ya se vendió',
  tuyo: 'Ya es tuyo',
  no_vendido: 'No se vendió',
  ganador: 'Es el número ganador',
};
const CLASE: Record<EstadoVisibleNumero, string> = { disponible: 'is-libre', reservado: 'is-reservado', vendido: 'is-vendido', tuyo: 'is-mio', no_vendido: 'is-no-vendido', ganador: 'is-ganador' };

/** Lo que salió al buscar y, si no está libre, los tres más parecidos. */
export function EncontradoCelular({ numero, estado, elegido, parecidos, cerrada, alElegir, alPagar }: { numero: string; estado: EstadoVisibleNumero; elegido: boolean; parecidos: string[]; cerrada: boolean; alElegir: (n: string) => void; /** Está guardado para la persona y falta pagarlo. */ alPagar?: () => void }) {
  const { t } = useIdioma();
  const libre = elegido || estado === 'disponible';
  const cerca = libre ? [] : [...parecidos].sort((a, b) => Math.abs(Number(a) - Number(numero)) - Math.abs(Number(b) - Number(numero))).slice(0, 3).sort();
  return (
    <div className="ca-tarjeta ca-hallado">
      <div role="status">
        <span className={`cl-numero ${elegido ? 'is-seleccionado' : CLASE[estado]}`}>{numero}</span>
        <p>
          <b>{t(elegido ? 'Ya lo elegiste' : alPagar ? 'Guardado para ti, falta pagarlo' : QUE[estado])}</b>
          {cerca.length > 0 && t('Estos son los más parecidos')}
        </p>
        {libre && !elegido && !cerrada ? (
          <button type="button" className="cl-btn cl-btn--compacto" aria-label={t(`Elegir el ${numero}`)} onClick={() => alElegir(numero)}>
            {t('Elegir')}
          </button>
        ) : (
          alPagar &&
          !elegido && (
            <button type="button" className="cl-btn cl-btn--compacto" onClick={alPagar}>
              {t('Ir a pagar')}
            </button>
          )
        )}
      </div>
      {cerca.length > 0 && !cerrada && (
        <div className="ca-hallado__cerca">
          {cerca.map((n) => (
            <button key={n} type="button" className="cl-numero is-libre" aria-label={t(`Elegir el ${n}`)} onClick={() => alElegir(n)}>
              {n}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** «0000 al 0999 · Cambiar bloque», en una rifa de más de mil. */
export function CambiarBloque({ rango, alCambiar }: { rango: string; alCambiar: () => void }) {
  const { t } = useIdioma();
  return (
    <button type="button" className="ca-num__bloque" onClick={alCambiar}>
      <Icono nombre="atras" />
      <b>{t(rango)}</b>
      <span>{t('Cambiar bloque')}</span>
    </button>
  );
}

/** Los rangos de cien, que se quedan arriba al bajar. El abierto queda al centro. */
export function TiraRangos({ bloques, activo, alElegir }: { bloques: BloqueNumeros[] | null; activo: number; alElegir: (i: number) => void }) {
  const { t } = useIdioma();
  const caja = useRef<HTMLDivElement>(null);
  const hay = bloques !== null;
  useEffect(() => {
    const c = caja.current;
    const el = c?.children[activo] as HTMLElement | undefined;
    if (c && el) c.scrollTo?.({ left: el.offsetLeft - (c.clientWidth - el.clientWidth) / 2, behavior: 'smooth' });
  }, [activo, hay]);
  return (
    <div className="ca-tira" ref={caja} role="group" aria-label={t('Rangos de números')}>
      {bloques
        ? bloques.map((b, i) => (
            <button key={b.desde} type="button" className={b.desde.length > 4 ? 'is-larga' : undefined} aria-pressed={i === activo} onClick={() => alElegir(i)}>
              <b>
                {b.desde}–{b.hasta}
              </b>
              <span>{t(conteo(b))}</span>
            </button>
          ))
        : Array.from({ length: 4 }, (_, i) => <span key={i} className="cl-esqueleto" aria-hidden="true" />)}
    </div>
  );
}

/** Los bloques de mil de una rifa grande. */
export function ListaBloques({ bloques, disponibles, alElegir }: { bloques: BloqueNumeros[] | null; disponibles: number; alElegir: (i: number) => void }) {
  const { t } = useIdioma();
  return (
    <section className="ca-miles" aria-labelledby="ca-miles">
      <h2 id="ca-miles">{t(`${miles(disponibles)} disponibles`)}</h2>
      <p>{t('Escribe tu número o entra a un bloque.')}</p>
      <div>
        {bloques
          ? bloques.map((b, i) => (
              <button key={b.desde} type="button" aria-label={t(`Bloque ${b.desde} a ${b.hasta}, ${conteo(b)}${b.tuyos > 0 ? `, ${b.tuyos} tuyos` : ''}`)} onClick={() => alElegir(i)}>
                <b>{b.desde}</b>
                <span>{t(`al ${b.hasta}`)}</span>
                <small>{t(conteo(b))}</small>
              </button>
            ))
          : Array.from({ length: 8 }, (_, i) => <span key={i} className="cl-esqueleto" aria-hidden="true" />)}
      </div>
    </section>
  );
}

/** «Sin conexión…» con «Reintentar». */
export function SinRedCelular({ texto = 'Sin conexión. Los números pueden haber cambiado.', alReintentar }: { texto?: string; alReintentar: () => void }) {
  const { t } = useIdioma();
  return (
    <Aviso
      tono="alerta"
      className="ca-sinred"
      accion={
        <button type="button" className="ca-enlace" onClick={alReintentar}>
          {t('Reintentar')}
        </button>
      }
    >
      {t(texto)}
    </Aviso>
  );
}

/** El aviso negro que flota sobre la barra. */
export function FlotaCelular({ children, accion }: { children: string; accion?: { texto: string; alTocar: () => void } }) {
  const { t } = useIdioma();
  return (
    <div className="ca-flota">
      <Notificacion
        icono="info"
        accion={
          accion && (
            <button type="button" className="cl-btn cl-btn--texto cl-btn--compacto" onClick={accion.alTocar}>
              {t(accion.texto)}
            </button>
          )
        }
      >
        {t(children)}
      </Notificacion>
    </div>
  );
}

/** La barra al elegir a mano: fichas o puestos, qué falta y «Reservar» con el total. */
export function BarraNumeros({
  rifa,
  elegidos,
  minimo,
  eligeBloque,
  minutos,
  sinConexion,
  pausada,
  puede,
  reservando,
  encima,
  alQuitar,
  alCompletar,
  alReservar,
}: {
  rifa: Rifa;
  elegidos: string[];
  minimo: number;
  /** Todavía no ha entrado a un bloque. */
  eligeBloque: boolean;
  minutos: number | undefined;
  sinConexion: boolean;
  pausada: boolean;
  puede: boolean;
  reservando: boolean;
  encima: ReactNode;
  alQuitar: (n: string) => void;
  alCompletar: () => void;
  alReservar: () => void;
}) {
  const { t } = useIdioma();
  const n = elegidos.length;
  const faltan = Math.max(0, minimo - n);
  // Hasta diez puestos caben a la vista en la barra; con más, van en fichas.
  const conPuestos = minimo > 1 && minimo <= 10 && (n > 0 || !eligeBloque) && n <= 10;
  const total = pesos(rifa.precioBoleto * n, rifa.moneda);
  const nota = pausada
    ? 'Las ventas están en pausa: no se puede reservar por ahora.'
    : sinConexion
      ? 'Necesitas conexión para reservar.'
      : conPuestos
        ? undefined
        : n === 0
          ? minimo > 1
            ? `Toca al menos ${minimo} números`
            : 'Toca los números que quieras'
          : faltan > 0
            ? `Llevas ${n} de ${minimo}`
            : minutos
              ? `Guardamos ${minutos} min`
              : undefined;
  const ordenados = [...elegidos].sort();
  return (
    <BarraCompra
      className={`ca-dock-uno ca-dock-num${conPuestos ? ' is-puestos' : ''}`}
      {...(conPuestos ? {} : { fichas: ordenados.map((x) => ({ clave: x, texto: x, etiqueta: t(`Quitar el ${x}`) })), alQuitarFicha: alQuitar })}
      {...(nota ? { nota: t(nota) } : {})}
      encima={encima}
    >
      {conPuestos && <NumerosElegidos numeros={ordenados} minimo={minimo} alQuitar={alQuitar} />}
      {faltan > 0 && minimo > 1 ? (
        <Boton bloque icono="azar" deshabilitado={sinConexion || pausada} aria-label={t(n === 0 ? `Dame ${minimo} números al azar` : `Completar al azar los ${faltan} que faltan`)} onClick={alCompletar}>
          {t(n === 0 ? `Dame ${minimo} al azar` : 'Completar al azar')}
        </Boton>
      ) : (
        <Boton
          bloque
          variante="compra"
          deshabilitado={!puede && !reservando}
          cargando={reservando}
          {...(n > 0 ? { dato: total } : {})}
          aria-label={t(n > 0 ? `Reservar ${n} ${n === 1 ? 'número' : 'números'} por ${total}` : 'Reservar. Elige al menos un número')}
          onClick={alReservar}
        >
          {t(n > 0 ? `Reservar ${n}` : 'Reservar')}
        </Boton>
      )}
    </BarraCompra>
  );
}

export function HojaComoFunciona({ abierta, alCerrar, minutos, extra }: { abierta: boolean; alCerrar: () => void; minutos: number | undefined; extra: readonly ('no_vendido' | 'ganador')[] }) {
  const { t } = useIdioma();
  return (
    <Dialogo
      abierto={abierta}
      alCerrar={alCerrar}
      titulo={t('Cómo funciona')}
      className="ca-como"
      pie={
        <button type="button" className="cl-btn" onClick={alCerrar}>
          {t('Entendido')}
        </button>
      }
    >
      <p>{t(`Toca los números que quieras, hasta ${MAXIMO_NUMEROS}.`)}</p>
      <p>{t(minutos ? `Al reservar, los guardamos ${minutos} minutos mientras pagas.` : 'Al reservar, los guardamos mientras pagas.')}</p>
      <p>{t('Si no pagas a tiempo, vuelven a estar disponibles para otras personas.')}</p>
      <LeyendaCelular extra={extra} />
    </Dialogo>
  );
}

/** Lo que dice el diálogo cuando otra persona reservó antes: con mínimo se completa; sin él, se siguen los que quedan. */
export function textosConflicto(ocupados: string[], quedan: string[], minimo: number) {
  const faltan = minimo - quedan.length;
  const uno = ocupados.length === 1;
  const primero = ocupados[0] ?? '';
  if (minimo > 1 && faltan > 0)
    return {
      titulo: uno ? `El ${primero} se nos fue` : `Se nos fueron ${ocupados.length} números`,
      texto: `${uno ? 'Otra persona lo reservó' : `Otras personas reservaron el ${enumerar(ocupados)}`} mientras elegías. ${
        quedan.length === 0 ? `Elige otros ${minimo}.` : `Guardamos ${quedan.length === 1 ? 'el otro' : `los otros ${quedan.length}`} y te ${faltan === 1 ? 'falta 1' : `faltan ${faltan}`} para completar ${minimo}.`
      }`,
      hacer: 'completar' as const,
      confirmar: uno ? 'Cambiarlo al azar' : 'Cambiarlos al azar',
      cancelar: uno ? 'Elegir otro' : 'Elegir otros',
    };
  const titulo = uno ? 'Un número ya no está disponible' : 'Unos números ya no están disponibles';
  if (quedan.length === 0) return { titulo, texto: 'Tus números ya no están disponibles. Elige otros.', hacer: 'cerrar' as const, confirmar: 'Elegir otros' };
  return {
    titulo,
    texto:
      quedan.length > 6
        ? `${uno ? `El ${primero} lo reservó otra persona` : `El ${enumerar(ocupados)} los reservaron otras personas`} mientras elegías. ¿Quieres reservar los otros ${quedan.length}?`
        : `El ${enumerar(ocupados)} ${uno ? 'lo reservó otra persona' : 'los reservaron otras personas'} mientras elegías. ¿Quieres reservar solo el ${enumerar(quedan)}?`,
    hacer: 'reservar' as const,
    confirmar: quedan.length === 1 ? `Reservar ${quedan[0]}` : `Reservar ${quedan.length} números`,
    cancelar: 'Elegir otro',
  };
}

export function ConflictoCelular({ ocupados, quedan, minimo, alReservar, alCompletar, alCerrar }: { ocupados: string[]; quedan: string[]; minimo: number; alReservar: () => void; alCompletar: () => void; alCerrar: () => void }) {
  const d = textosConflicto(ocupados, quedan, minimo);
  return (
    <Confirma
      titulo={d.titulo}
      texto={d.texto}
      alCerrar={alCerrar}
      confirmar={{ texto: d.confirmar, alTocar: d.hacer === 'completar' ? alCompletar : d.hacer === 'reservar' ? alReservar : alCerrar }}
      {...(d.cancelar ? { cancelar: { texto: d.cancelar } } : {})}
    />
  );
}
