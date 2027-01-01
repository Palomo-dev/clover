'use client';

/**
 * R14 · Los números en celular, como en la app (`flujos/f6/numeros.tsx`): los tramos en dos columnas; cada tramo se abre
 * en su pantalla, con la cuadrícula de cinco o la lista, y cada número en una hoja. Los datos los trae `useMapa`.
 */
import Link from 'next/link';
import { useState, type FormEvent, type ReactNode } from 'react';
import { formatearCantidad, formatearFecha, formatearHora, formatearPesos, numeroBoleto, type BloqueNumeros, type Conversacion, type EstadoNumero, type ReglasRifa } from '@clover/datos-rifadores';
import { Boton, BotonIcono, Icono, Numero, useIdioma, type EstadoNumero as EstadoCelda } from '@clover/ui-web';
import { useDatos, type Carga } from '@/datos/proveedor';
import { contarEstados, errorBuscador, estadoNorma, etiquetaBloque, leerNumeroBuscado, rangoBloque, rangoEnTexto, type EstadoNorma } from '../mapa';
import { tramosDe } from '../mapa-datos';
import type { EstadoMapa } from '../mapa-numeros';
import { chatDe, numerosCortos, textoBoletos, type ClaveLeyenda } from '../panel-piezas';
import { EnlaceApp, FilasDatoApp, HojaApp } from './piezas';

const CELDA: Record<EstadoNorma, EstadoCelda> = { Vendido: 'vendido', Reservado: 'reservado', Disponible: 'libre', 'No vendido': 'no-vendido', Ganador: 'ganador' };
interface Conteo {
  vendidos: number;
  reservados: number;
  disponibles: number;
}

/** «Vendido 640 · Reservado 12 · Disponible 348», con el color de cada uno. */
function Leyenda({ conteo, m, conGanador }: { conteo: Conteo; m: EstadoMapa; conGanador: boolean }) {
  const { t } = useIdioma();
  const filas: [ClaveLeyenda, string, number][] = m.cierre.cerrada
    ? [...(conGanador ? [['ganador', 'Ganador', 1] as [ClaveLeyenda, string, number]] : []), ['vendido', 'Vendido', conteo.vendidos - (conGanador ? 1 : 0)], ['no-vendido', 'No vendido', conteo.disponibles + conteo.reservados]]
    : [['vendido', 'Vendido', conteo.vendidos], ['reservado', 'Reservado', conteo.reservados], ['libre', 'Disponible', conteo.disponibles]];
  return (
    <ul className="rwa-leyenda" aria-label={t('Qué significa cada color')}>
      {filas.map(([clave, texto, n]) => (
        <li key={clave} className="rwa-pief">
          <i className={`rwa-muestra is-${clave}`} aria-hidden="true" />
          {t(texto)} {formatearCantidad(n)}
        </li>
      ))}
    </ul>
  );
}

function Tramos({ m }: { m: EstadoMapa }) {
  const { t } = useIdioma();
  const carga = m.lista;
  if (carga.estado === 'error') return <NoCargo alReintentar={carga.recargar} />;
  if (carga.estado === 'cargando')
    return (
      <div className="rwa-tramos" role="status" aria-label={t('Cargando los números')}>
        {Array.from({ length: 10 }, (_, i) => <span key={i} className="cl-esqueleto" style={{ height: 87, borderRadius: 'var(--cl-esquina-tarjeta)' }} />)}
      </div>
    );
  return (
    <div className="rwa-tramos">
      {carga.datos.map((b: BloqueNumeros) => (
        <button key={b.desde} type="button" className="rwa-tarjeta rwa-tramo" aria-label={t(etiquetaBloque(b, m.cifras, m.cierre.cerrada))} onClick={() => m.abrir(b)}>
          <b className={m.cifras > 4 ? 'is-largo' : undefined}>{rangoBloque(b, m.cifras)}</b>
          <span className="rwa-pie is-2">{t(`${formatearCantidad(b.vendidos)} ${b.vendidos === 1 ? 'vendido' : 'vendidos'}`)}</span>
          <span className="rwa-tramo__barra"><i style={{ width: `${(b.vendidos * 100) / (b.hasta - b.desde + 1)}%` }} /></span>
        </button>
      ))}
    </div>
  );
}

function NoCargo({ alReintentar }: { alReintentar: () => void }) {
  const { t } = useIdioma();
  return (
    <div className="rwa-tarjeta rwa-nocargo" role="alert">
      <Icono nombre="sin-red" tamano={32} />
      <h2 className="rwa-h3">{t('No pudimos cargar estos números')}</h2>
      <p className="rwa-pie is-2">{t('Los demás bloques siguen abiertos.')}</p>
      <Boton variante="secundario" compacto onClick={alReintentar}>{t('Reintentar')}</Boton>
    </div>
  );
}

/** Todas las celdas se tocan, también las vendidas y reservadas: abren su detalle. */
function Reja({ m, estados }: { m: EstadoMapa; estados: readonly EstadoNumero[] }) {
  const { t } = useIdioma();
  const desde = m.desde ?? 0;
  return (
    <div className="rwa-reja" role="group" aria-label={t(`Números ${rangoEnTexto({ desde, hasta: desde + estados.length - 1 }, m.cifras)}`)}>
      {estados.map((e, i) => {
        const n = desde + i;
        const norma = estadoNorma(e, n, m.cierre);
        const numero = numeroBoleto(n, m.cifras);
        const elegido = n === (m.detalle ?? m.buscado);
        return (
          <Numero
            key={n}
            numero={numero}
            estado={elegido && norma !== 'Ganador' ? 'seleccionado' : CELDA[norma]}
            aria-disabled={undefined}
            aria-pressed={undefined}
            aria-haspopup="dialog"
            aria-label={`${t('Número')} ${numero}, ${t(norma).toLowerCase()}`}
            {...(elegido ? { 'aria-current': 'true' as const } : {})}
            onClick={() => m.setDetalle(n)}
          />
        );
      })}
    </div>
  );
}

function ListaNumeros({ m, estados }: { m: EstadoMapa; estados: readonly EstadoNumero[] }) {
  const { t } = useIdioma();
  const desde = m.desde ?? 0;
  const grupos: [ClaveLeyenda, string, EstadoNorma][] = m.cierre.cerrada
    ? [['ganador', 'Ganador', 'Ganador'], ['no-vendido', 'No vendidos', 'No vendido'], ['vendido', 'Vendidos', 'Vendido']]
    : [['reservado', 'Reservados', 'Reservado'], ['libre', 'Disponibles', 'Disponible'], ['vendido', 'Vendidos', 'Vendido']];
  return (
    <div className="rwa-tarjeta rwa-porestado">
      {grupos.map(([clave, titulo, estado]) => {
        const numeros = estados.flatMap((e, i) => (estadoNorma(e, desde + i, m.cierre) === estado ? [desde + i] : []));
        return numeros.length ? (
          <section key={clave}>
            <h2 className="rwa-h3">
              <i className={`rwa-muestra is-${clave}`} aria-hidden="true" />
              {t(titulo)} <span className="is-gris">{formatearCantidad(numeros.length)}</span>
            </h2>
            <p>{tramosDe(numeros, m.cifras)}</p>
          </section>
        ) : null;
      })}
    </div>
  );
}

function Celdas({ m, lista }: { m: EstadoMapa; lista: boolean }) {
  const { t } = useIdioma();
  const carga: Carga<{ estados: EstadoNumero[] } | null> = m.tramo;
  if (carga.estado === 'error') return <NoCargo alReintentar={carga.recargar} />;
  const estados = carga.estado === 'listo' ? carga.datos?.estados : undefined;
  if (!estados)
    return (
      <div className="rwa-reja" role="status" aria-label={t('Cargando los números')}>
        {Array.from({ length: 30 }, (_, i) => <span key={i} className="cl-esqueleto" style={{ height: 52, borderRadius: 'var(--cl-esquina-celda)' }} />)}
      </div>
    );
  return lista ? <ListaNumeros m={m} estados={estados} /> : <Reja m={m} estados={estados} />;
}

/** La pestaña: buscar, la cuenta de cada estado y los tramos. Con 100 boletos o menos, la cuadrícula va directa. */
export function NumerosCelular({ m, totales, alBuscar }: { m: EstadoMapa; totales: Conteo; alBuscar: () => void }) {
  const { t } = useIdioma();
  return (
    <div className="rwa-numeros">
      <h2 className="cl-solo-lector">{t('Números de la rifa')}</h2>
      <button type="button" className="rwa-buscar" onClick={alBuscar}>
        <Icono nombre="buscar" tamano={20} />
        {t('Buscar un número')}
      </button>
      <Leyenda conteo={totales} m={m} conGanador={m.cierre.ganador !== null} />
      {m.niveles.length === 0 ? <Celdas m={m} lista={false} /> : <Tramos m={m} />}
    </div>
  );
}

/** Buscar: con todas las cifras se abre solo; con menos, al tocar «Buscar». */
export function BuscarNumero({ m, alEncontrar }: { m: EstadoMapa; alEncontrar: () => void }) {
  const { t } = useIdioma();
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const leido = texto ? leerNumeroBuscado(texto, m.total, m.cifras) : null;
  const buscar = (valor: string, enviar: boolean) => {
    const limpio = valor.replace(/\D/g, '').slice(0, m.cifras);
    setTexto(limpio);
    if (!enviar && limpio.length < m.cifras) return setError(null);
    const n = leerNumeroBuscado(limpio, m.total, m.cifras);
    if (n === null) return setError(errorBuscador(m.total, m.cifras));
    setError(null);
    m.hallar(n);
    alEncontrar();
  };
  return (
    <form
      className="rwa-busca"
      role="search"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        buscar(texto, true);
      }}
    >
      <div className={`cl-entrada${error ? ' is-error' : ''}`}>
        <Icono nombre="buscar" tamano={20} />
        <input autoFocus inputMode="numeric" enterKeyHint="search" autoComplete="off" maxLength={m.cifras} placeholder={t('Buscar un número')} aria-label={t('Buscar un número')} aria-invalid={Boolean(error)} aria-describedby="rwa-busca-ayuda" value={texto} onChange={(e) => buscar(e.target.value, false)} />
        <Boton compacto type="submit">{t('Buscar')}</Boton>
      </div>
      {error ? (
        <p id="rwa-busca-ayuda" className="rwa-falta rwa-pief" role="alert">
          <Icono nombre="alerta" tamano={16} />
          {t(error)}
        </p>
      ) : (
        <p id="rwa-busca-ayuda" className="rwa-pie is-2" aria-live="polite">
          {t(leido !== null ? `Te mostramos el ${numeroBoleto(leido, m.cifras)}.` : `Del ${numeroBoleto(0, m.cifras)} al ${numeroBoleto(m.total - 1, m.cifras)}.`)}
        </p>
      )}
    </form>
  );
}

/** «Ver como lista»: solo cuando ya se ve número a número. */
export function VerComoLista({ m }: { m: EstadoMapa }) {
  return m.enTramo ? <EnlaceApp alTocar={() => m.setVista(m.vista === 'lista' ? 'tablero' : 'lista')}>{m.vista === 'lista' ? 'Ver cuadrícula' : 'Ver como lista'}</EnlaceApp> : null;
}

/** Un tramo abierto: su rango con las flechas, la cuenta y, dentro, otros tramos o cada número. */
export function TramoCelular({ m }: { m: EstadoMapa }) {
  const { t } = useIdioma();
  const { camino, niveles, cifras, total, cierre } = m;
  const i = camino.length - 1;
  const desde = camino[i] as number;
  const tamano = niveles[i] as number;
  const hasta = Math.min(total - 1, desde + tamano - 1);
  const minimo = i > 0 ? (camino[i - 1] as number) : 0;
  const maximo = i > 0 ? Math.min(total - 1, minimo + (niveles[i - 1] as number) - 1) : total - 1;
  const conteo: Conteo | null = m.enTramo
    ? m.tramo.estado === 'listo' && m.tramo.datos ? contarEstados(m.tramo.datos.estados) : null
    : m.lista.estado === 'listo' ? m.lista.datos.reduce((s, b) => ({ vendidos: s.vendidos + b.vendidos, reservados: s.reservados + b.reservados, disponibles: s.disponibles + b.disponibles }), { vendidos: 0, reservados: 0, disponibles: 0 }) : null;
  const conGanador = cierre.ganador !== null && cierre.ganador >= desde && cierre.ganador <= hasta;
  const lista = m.enTramo && m.vista === 'lista';
  return (
    <>
      {i > 0 ? (
        <nav className="rwa-migas" aria-label={t('Ruta de los números')}>
          <div>
            <EnlaceApp alTocar={() => m.irNivel(0)}>Todos</EnlaceApp>
            {camino.slice(0, -1).map((d, j) => {
              const b = { desde: d, hasta: Math.min(total - 1, d + (niveles[j] as number) - 1) };
              return (
                <span key={d}>
                  <Icono nombre="adelante" tamano={16} />
                  <EnlaceApp alTocar={() => m.irNivel(j + 1)} etiqueta={`Volver a ${rangoEnTexto(b, cifras)}`}>{rangoBloque(b, cifras)}</EnlaceApp>
                </span>
              );
            })}
          </div>
          <p className="rwa-pie is-2">{t('Toca un tramo para volver')}</p>
        </nav>
      ) : null}
      <div className="rwa-paso">
        <BotonIcono icono="atras" etiqueta={t('Bloque anterior')} variante="relleno" deshabilitado={desde - tamano < minimo} onClick={() => m.mover(desde - tamano)} />
        <div>
          <h2 aria-label={t(`Números ${rangoEnTexto({ desde, hasta }, cifras)}`)}>{rangoBloque({ desde, hasta }, cifras).replace('–', ' – ')}</h2>
          <p className="rwa-pie is-2" role="status">{cierre.cerrada ? t('Ventas cerradas') : conteo ? t(`${formatearCantidad(conteo.vendidos)} vendidos`) : '\u00a0'}</p>
        </div>
        <BotonIcono icono="adelante" etiqueta={t('Bloque siguiente')} variante="relleno" deshabilitado={desde + tamano > maximo} onClick={() => m.mover(desde + tamano)} />
      </div>
      {conteo && !lista ? <Leyenda conteo={conteo} m={m} conGanador={conGanador} /> : null}
      {m.enTramo ? <Celdas m={m} lista={lista} /> : <Tramos m={m} />}
    </>
  );
}

/** El detalle de un número: su estado, quién lo compró y qué se puede hacer. */
export function HojaNumero({ m, reglas, conversaciones, alCerrar, alCompartir }: { m: EstadoMapa; reglas: ReglasRifa; conversaciones: readonly Conversacion[]; alCerrar: () => void; alCompartir?: (() => void) | undefined }) {
  const { t } = useIdioma();
  const n = m.detalle;
  const carga = useDatos(async (r) => (n === null ? null : r.obtenerNumero(m.rifa.id, n)), [m.rifa.id, n]);
  if (n === null) return null;
  const numero = numeroBoleto(n, m.cifras);
  const datos = carga.estado === 'listo' ? carga.datos : null;
  const estado = datos ? estadoNorma(datos.estado, n, m.cierre) : null;
  const venta = m.ventasPorNumero.get(n);
  const alias = venta?.comprador.alias ?? datos?.comprador;
  const vendido = estado === 'Vendido' || estado === 'Ganador';
  const chat = vendido && alias ? chatDe(conversaciones, alias) : null;
  const instante = venta?.instante ?? datos?.comprado;
  const min = reglas.reservaMinutos;
  const linea: Record<EstadoNorma, string | undefined> = {
    Disponible: 'Todavía está a la venta',
    'No vendido': 'No participa en el sorteo',
    Reservado: 'Lo están pagando',
    Vendido: instante ? `${formatearFecha(instante)} · ${formatearHora(instante)}` : alias ? undefined : 'Participa en el sorteo',
    Ganador: 'Salió en el sorteo',
  };
  const apoyo = carga.estado === 'error' ? 'Revisa tu conexión e intenta de nuevo.' : estado ? linea[estado] : 'Cargando…';
  let accion: ReactNode;
  if (carga.estado === 'error') accion = <Boton onClick={carga.recargar}>{t('Reintentar')}</Boton>;
  else if (estado === 'Disponible' && alCompartir) accion = <Boton variante="compra" icono="compartir" onClick={alCompartir}>{t('Compartir la rifa')}</Boton>;
  else if (chat) accion = <Link className="cl-btn cl-btn--secundario" href={chat} aria-label={`${t('Escribirle')}: ${alias}`}><Icono nombre="mensajes" tamano={20} />{t('Escribirle')}</Link>;
  return (
    <HojaApp titulo={`${t('Número')} ${numero}`} alCerrar={alCerrar} acciones={accion}>
      <div className="rwa-ficha">
        <span className={`is-${estado ? CELDA[estado] : 'libre'}`}>{numero}</span>
        <div>
          <h3 className="rwa-h2">{t(carga.estado === 'error' ? 'No pudimos cargarlo' : (estado ?? 'Un momento'))}</h3>
          {apoyo ? <p className="rwa-pie is-2">{t(apoyo)}</p> : null}
        </div>
      </div>
      {vendido && alias ? (
        <FilasDatoApp
          filas={[
            { concepto: 'Comprador', valor: alias },
            ...(venta ? [{ concepto: 'Pagó', valor: formatearPesos(venta.total) }] : []),
            ...(venta && venta.boletos.length > 1 ? [{ concepto: 'En la misma compra', valor: textoBoletos(venta.boletos.length), detalle: numerosCortos(venta.boletos, m.cifras, 9) }] : []),
          ]}
        />
      ) : null}
      {estado === 'Reservado' ? <p className="rwa-cuerpo">{t(min === undefined ? 'Se libera si no se paga a tiempo.' : `Se libera si no se paga en ${min} ${min === 1 ? 'minuto' : 'minutos'}.`)}</p> : null}
    </HojaApp>
  );
}
