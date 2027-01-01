'use client';

/**
 * El buscador: lo que buscaste antes y, al escribir, rifadores y rifas en el mismo sitio. Un rifador verificado sale
 * aunque hoy no tenga rifas. Sin conexión busca en lo último que cargó.
 * Desde 768 px se abre debajo de la caja; en celular ocupa la pantalla, como en la app.
 */
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CATEGORIAS, crearBusqueda, esCodigoRifa, sePuedeBuscar, type Busqueda, type EstadoBusqueda, type Hallazgo } from '@clover/datos-compradores';
import { Buscador, useIdioma } from '@clover/ui-web';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Icono, type NombreIcono } from '../basicos';
import { useLugar } from '../compra2026/ciudad';
import { FilaRifa, FilaRifador, GrupoBuscar, Huesos, Lista, NotaBuscar, NotaCorregido, NotaSinConexion, PreguntarAsistente, RifadorSinRifas, RifaPorCodigo } from './piezas';
import { borrarBusquedas, quitarBusqueda, recordarBusqueda, useRecientes } from './recientes';

export const hrefResultados = (q: string, tal = false) => `/rifas?q=${encodeURIComponent(q)}${tal ? '&tal=1' : ''}`;

/** El Asistente pide cuenta: sin ella pasa por ingresar y vuelve ahí. */
export function useHrefAsistente(): string {
  const { comprador } = useSesion();
  return comprador ? '/mensajes/asistente' : `/ingresar?volver=${encodeURIComponent('/mensajes/asistente')}`;
}

export interface PropsBuscadorVivo {
  className?: string;
  /** Lo que se está buscando en la página. */
  q: string;
  /** Con Enter. */
  alBuscar: (q: string) => void;
  /** Borró lo que se estaba buscando en la página. */
  alBorrar: () => void;
  /** Ocupa toda la pantalla al abrirse. */
  celular?: boolean;
  filtros?: number;
  alFiltrar?: () => void;
  /** En la página de resultados del celular, la flecha también sale con el buscador cerrado. */
  alVolver?: () => void;
}

export function BuscadorVivo({ className = '', q, alBuscar, alBorrar, celular = false, filtros = 0, alFiltrar, alVolver }: PropsBuscadorVivo) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const { paraBuscar } = useLugar();
  const municipio = paraBuscar?.municipio;
  const [valor, setValor] = useState(q);
  /** Lo que se acaba de escribir, aunque la caja todavía no se haya vuelto a pintar. */
  const escrito = useRef<string | null>(null);
  const [previo, setPrevio] = useState(q);
  if (q !== previo) {
    setPrevio(q);
    setValor(q);
  }
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState<EstadoBusqueda>({ paso: 'vacio' });
  const busqueda = useMemo(() => {
    const b: Busqueda = crearBusqueda(repo, () => setEstado(b.estado()), { municipio: () => municipio });
    return b;
  }, [repo, municipio]);
  useEffect(() => () => busqueda.cerrar(), [busqueda]);

  const caja = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  /** Al devolver el foco a la caja no se vuelve a abrir. */
  const callado = useRef(false);
  const id = useId();
  const campo = () => caja.current?.querySelector('input');

  const abrir = () => {
    if (callado.current) return;
    setAbierto(true);
    busqueda.escribir(escrito.current ?? valor);
  };
  const cerrar = () => {
    setAbierto(false);
    campo()?.blur();
  };
  /** Sin elegir nada: la caja vuelve a decir lo que muestra la página. */
  const volver = () => {
    setValor(q);
    cerrar();
  };
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => !caja.current?.contains(e.target as Node) && setAbierto(false);
    document.addEventListener('mousedown', fuera);
    if (celular) document.documentElement.classList.add('cw-sin-bajar');
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.documentElement.classList.remove('cw-sin-bajar');
    };
  }, [abierto, celular]);

  const poner = (nuevo: string, yaMismo: boolean) => {
    setValor(nuevo);
    if (yaMismo) busqueda.elegir(nuevo);
    else busqueda.escribir(nuevo);
    campo()?.focus();
  };

  const conTeclas = (e: KeyboardEvent) => {
    if (!abierto) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      setAbierto(false);
      callado.current = true;
      campo()?.focus();
      callado.current = false;
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const paradas = [...(panel.current?.querySelectorAll<HTMLElement>('a, button') ?? [])];
    const aqui = paradas.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1);
    if (!paradas.length || aqui < -1) return;
    e.preventDefault();
    (aqui < 0 ? campo() : paradas[Math.min(aqui, paradas.length - 1)])?.focus();
  };

  const unaColumna = estado.paso === 'sin_conexion' || estado.paso === 'fallo';
  return (
    <div
      ref={caja}
      className={`cw-bq${celular ? ' cw-bq--celular' : ''}${abierto ? ' is-abierto' : ''} ${className}`}
      onKeyDown={conTeclas}
      onFocus={(e) => e.target.tagName === 'INPUT' && abrir()}
      onBlur={(e) => e.relatedTarget && !caja.current?.contains(e.relatedTarget) && setAbierto(false)}
    >
      <div className="cw-bq__arriba">
        {celular && (abierto || alVolver) && (
          <button type="button" className="cl-btn-icono" aria-label={t('Volver a Rifas')} onClick={abierto ? volver : alVolver}>
            <Icono nombre="atras" />
          </button>
        )}
        <div className="cw-bq__caja" onClick={(e) => (e.target as HTMLElement).tagName === 'INPUT' && !abierto && abrir()}>
          <Buscador
            etiqueta={t('Busca un premio o un rifador')}
            {...(celular ? { ayuda: t('Busca premio o rifador') } : {})}
            valor={valor}
            alCambiar={(v) => {
              setValor(v);
              escrito.current = v;
              queueMicrotask(() => (escrito.current = null));
              setAbierto(true);
              busqueda.escribir(v);
              if (v === '' && q) alBorrar();
            }}
            alBuscar={(v) => {
              recordarBusqueda(v);
              // En celular lo hallado ya está debajo: solo se guarda el teclado, como en la app.
              if (celular) return campo()?.blur();
              cerrar();
              alBuscar(v.trim());
            }}
            filtros={filtros}
            {...(alFiltrar && !abierto ? { alFiltrar } : {})}
          />
        </div>
      </div>
      {abierto && (
        <div ref={panel} id={id} className={`cw-bq__panel${unaColumna ? ' is-una' : ''}`} role="region" aria-label={t('Resultados')}>
          {estado.paso === 'vacio' ? <Comienzo alPoner={poner} alCerrar={cerrar} conCategorias={celular} /> : <Resultado estado={estado} busqueda={busqueda} alCerrar={cerrar} celular={celular} />}
        </div>
      )}
    </div>
  );
}

function FilaTexto({ icono, texto, detalle, alTocar, alQuitar }: { icono: NombreIcono; texto: string; detalle?: string; alTocar: () => void; alQuitar?: () => void }) {
  const { t } = useIdioma();
  return (
    <li className="cw-bq-texto">
      <button type="button" className="cw-bq-texto__ir" onClick={alTocar}>
        <Icono nombre={icono} tam={20} />
        <span>
          {texto}
          {detalle && <small>{t(detalle)}</small>}
        </span>
      </button>
      {alQuitar && (
        <button type="button" className="cl-btn-icono" aria-label={`${t('Quitar')} ${texto}`} onClick={alQuitar}>
          <Icono nombre="cerrar" tam={16} />
        </button>
      )}
    </li>
  );
}

/** Nada escrito: lo que buscó y qué más se puede buscar. */
function Comienzo({ alPoner, alCerrar, conCategorias }: { alPoner: (q: string, yaMismo: boolean) => void; alCerrar: () => void; conCategorias: boolean }) {
  const { t } = useIdioma();
  const recientes = useRecientes();
  const { ciudad } = useLugar();
  const lugar = ciudad?.nombre ?? 'Cali';
  const categorias = conCategorias && (
    <GrupoBuscar titulo={t('Por categoría')}>
      <div className="cw-bq-categorias">
        {[...CATEGORIAS, 'Combos'].map((c) => (
          <Link key={c} className="cl-chip" href={c === 'Combos' ? '/rifas?grupo=combos' : `/rifas?categoria=${encodeURIComponent(c)}`} onClick={alCerrar}>
            {t(c)}
          </Link>
        ))}
      </div>
    </GrupoBuscar>
  );
  return (
    <>
      <div className="cw-bq__dos">
        {recientes.length > 0 && (
          <GrupoBuscar
            titulo={t('Lo que buscaste')}
            accion={
              <button type="button" className="cl-enlace" onClick={borrarBusquedas}>
                {t('Borrar todo')}
              </button>
            }
          >
            <Lista>
              {recientes.map((r) => (
                <FilaTexto key={r} icono="reloj" texto={r} alTocar={() => alPoner(r, true)} alQuitar={() => quitarBusqueda(r)} />
              ))}
            </Lista>
          </GrupoBuscar>
        )}
        {recientes.length > 0 && categorias}
        <GrupoBuscar titulo={t('También puedes buscar por')}>
          <Lista>
            <FilaTexto icono="ubicacion" texto={lugar} detalle="Una ciudad" alTocar={() => alPoner(lugar, true)} />
            <FilaTexto icono="balota" texto="Lotería de Medellín" detalle="Una lotería" alTocar={() => alPoner('Lotería de Medellín', true)} />
            <FilaTexto icono="boleto" texto="RF-00142" detalle="El código de una rifa" alTocar={() => alPoner('RF-', false)} />
          </Lista>
        </GrupoBuscar>
        {recientes.length === 0 && categorias}
      </div>
      {recientes.length > 0 && <NotaBuscar icono="candado">{t('Lo que buscas se guarda solo en este navegador.')}</NotaBuscar>}
    </>
  );
}

export function FalloBuscar({ alReintentar, alVerTodas }: { alReintentar: () => void; alVerTodas: () => void }) {
  const { t } = useIdioma();
  return (
    <div className="cw-bq-fallo" role="alert">
      <span className="cl-icono-caja">
        <Icono nombre="alerta" />
      </span>
      <h2>{t('No pudimos buscar')}</h2>
      <p>{t('Lo que escribiste sigue aquí. Inténtalo otra vez.')}</p>
      <div>
        <button type="button" className="cl-btn" onClick={alReintentar}>
          {t('Volver a intentar')}
        </button>
        <button type="button" className="cl-btn cl-btn--secundario" onClick={alVerTodas}>
          {t('Ver todas las rifas')}
        </button>
      </div>
    </div>
  );
}

function Resultado({ estado, busqueda, alCerrar, celular }: { estado: Exclude<EstadoBusqueda, { paso: 'vacio' }>; busqueda: Busqueda; alCerrar: () => void; celular: boolean }) {
  const { t } = useIdioma();
  const router = useRouter();
  if (estado.paso === 'fallo')
    return (
      <FalloBuscar
        alReintentar={busqueda.reintentar}
        alVerTodas={() => {
          alCerrar();
          router.push('/rifas');
        }}
      />
    );
  if (estado.paso === 'sin_conexion')
    return (
      <>
        <NotaSinConexion />
        <Hallado h={estado.hallazgo} q={estado.q} busqueda={busqueda} alCerrar={alCerrar} celular={celular} sinRed />
        <button type="button" className="cl-btn cl-btn--secundario cw-bq__reintentar" onClick={busqueda.reintentar}>
          {t('Volver a intentar')}
        </button>
      </>
    );
  const h = estado.paso === 'listo' ? estado.hallazgo : estado.antes;
  if (!h)
    return (
      <>
        <p className="cl-solo-lector" role="status">
          {t('Buscando…')}
        </p>
        <div className="cw-bq__dos">
          <GrupoBuscar titulo={t('Rifadores')}>
            <Huesos filas={1} />
          </GrupoBuscar>
          <GrupoBuscar titulo={t('Rifas')}>
            <Huesos filas={2} />
          </GrupoBuscar>
        </div>
      </>
    );
  return <Hallado h={h} q={estado.q} busqueda={busqueda} alCerrar={alCerrar} celular={celular} esperando={estado.paso === 'buscando'} />;
}

interface PropsHallado {
  h: Hallazgo;
  q: string;
  /** Para repetir tal como está y para seguir; donde no hay nada de eso, no va. */
  busqueda?: Pick<Busqueda, 'tal' | 'siguiendo'>;
  alCerrar: () => void;
  sinRed?: boolean;
  /** Llega lo nuevo: se sigue viendo lo anterior. */
  esperando?: boolean;
  celular?: boolean;
}

export function Hallado({ h, q, busqueda, alCerrar, sinRed, esperando, celular }: PropsHallado) {
  const { t } = useIdioma();
  const asistente = useHrefAsistente();
  const { palabras, rifas, rifadores, parecidas } = h;
  const buscado = h.corregido ?? q;
  const elegido = () => {
    recordarBusqueda(buscado);
    alCerrar();
  };
  const listaRifas = (cuales: typeof rifas.items) => (
    <Lista>
      {cuales.map((r) => (
        <FilaRifa key={r.id} r={r} palabras={palabras} alAbrir={elegido} />
      ))}
    </Lista>
  );
  const listaRifadores = (cuales: typeof rifadores.items) => (
    <Lista>
      {cuales.map((r) => (
        <FilaRifador key={r.id} r={r} palabras={palabras} alAbrir={elegido} />
      ))}
    </Lista>
  );

  const [porCodigo] = esCodigoRifa(q) && !esperando ? rifas.items : [];
  if (porCodigo)
    return (
      <div className="cw-bq__dos">
        <GrupoBuscar titulo={`${t('Rifa')} ${porCodigo.id}`}>
          <RifaPorCodigo r={porCodigo} alAbrir={elegido} />
        </GrupoBuscar>
        {rifadores.items.length > 0 && <GrupoBuscar titulo={t('Rifador')}>{listaRifadores(rifadores.items)}</GrupoBuscar>}
      </div>
    );

  const nada = rifas.total + rifadores.total === 0;
  const [unico] = rifas.total === 0 && rifadores.total === 1 ? rifadores.items : [];
  const deVerdad = parecidas?.son === 'parecidas';
  // En celular el botón sale solo si hay más que ver, como en la app.
  const verTodo = !celular || (!esperando && sePuedeBuscar(buscado) && (rifas.total > rifas.items.length || rifadores.total > rifadores.items.length || (rifas.total > 0 && rifadores.total > 0)));
  const hayParecidas = Boolean(parecidas && parecidas.rifas.length + parecidas.rifadores.length);
  const rifadoresParecidos = parecidas && parecidas.rifadores.length > 0 && <GrupoBuscar titulo={t(deVerdad ? 'Rifadores parecidos' : 'Otros rifadores')}>{listaRifadores(parecidas.rifadores)}</GrupoBuscar>;
  return (
    <>
      <p className="cl-solo-lector" role="status">
        {!esperando && `${t('Rifadores')}: ${rifadores.total}. ${t('Rifas')}: ${rifas.total}.`}
      </p>
      {h.corregido && <NotaCorregido corregido={h.corregido} />}
      {nada && !esperando && (
        <div className="cw-bq-nada">
          <h2>{`${t('No encontramos')} «${q}»`}</h2>
          <p>
            {t(
              sinRed
                ? 'No está en lo último que cargó en este navegador.'
                : !hayParecidas
                  ? 'Revisa cómo lo escribiste o busca por categoría.'
                  : deVerdad
                    ? 'Esto es lo más parecido.'
                    : 'Mientras tanto, mira lo que se está rifando.',
            )}
          </p>
        </div>
      )}
      <div className="cw-bq__dos" aria-busy={esperando || undefined}>
        {unico && unico.rifasEnVenta === 0 && !sinRed && busqueda ? (
          <GrupoBuscar titulo={t('Rifadores')}>
            <RifadorSinRifas r={unico} alSeguir={busqueda.siguiendo} alAbrir={elegido} />
          </GrupoBuscar>
        ) : (
          rifadores.items.length > 0 && <GrupoBuscar titulo={t('Rifadores')}>{listaRifadores(rifadores.items)}</GrupoBuscar>
        )}
        {rifas.items.length > 0 && <GrupoBuscar titulo={t('Rifas')}>{listaRifas(rifas.items)}</GrupoBuscar>}
        {!celular && rifadoresParecidos}
        {parecidas && parecidas.rifas.length > 0 && <GrupoBuscar titulo={t(deVerdad ? 'Rifas parecidas' : 'Otras rifas')}>{listaRifas(parecidas.rifas)}</GrupoBuscar>}
        {celular && rifadoresParecidos}
      </div>
      {h.corregido && !esperando && busqueda && (
        <button type="button" className="cl-enlace cw-bq__tal" onClick={busqueda.tal}>
          {`${t('Buscar')} «${q}» ${t('tal como está')}`}
        </button>
      )}
      {!nada && !sinRed && verTodo && (
        <Link className="cl-btn cw-bq__todo" href={`${hrefResultados(buscado)}${celular && !rifas.total ? '&ver=rifadores' : ''}`} onClick={elegido}>
          {`${t('Ver todo lo de')} «${buscado}»`}
          <Icono nombre="adelante" tam={16} />
        </Link>
      )}
      {nada && !sinRed && !esperando && <PreguntarAsistente href={asistente} alAbrir={alCerrar} titulo="¿No es lo que buscas?" />}
    </>
  );
}
