'use client';

/**
 * «Rifas» en el celular (menos de 768 px), igual que en la app: el título con la ciudad, el buscador, el en vivo, las
 * categorías, las tarjetas y las hojas «Filtros» y «Ordenar»; los resultados de una búsqueda en dos listas, y la pantalla
 * «¿En qué ciudad estás?» (`?ciudad=elegir`). Los datos y la dirección son los de la página (`app/rifas/page`).
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cantidad, halladaDe, miles, type Hallazgo, type Rifa, type RifadorHallado } from '@clover/datos-compradores';
import { Aviso, Interruptor, useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Icono } from '../basicos';
import { BuscadorVivo, Corregido, FalloBuscar, ResultadosSinConexion } from '../busqueda';
import { Hallado } from '../busqueda/buscador';
import { BotonSeguir, FilaRifa, FilaRifador, Huesos } from '../busqueda/piezas';
import { ciudadDe, useLugar, type Ciudad } from '../compra2026/ciudad';
import { BotonCiudad, DialogoLugar, RIFAS_CERCA } from '../compra2026/lugar';
import { porCercania } from '../compra2026/lugar-texto';
import { Bloque, Boton, Centrado, Enlace, Fallo, Hoja, MarcoApp, Tarjeta } from '../cuenta-celular/piezas';
import { Dialogo } from '../dialogo';
import { Cargando, EsqueletoTarjetas } from '../kit';
import { pedirUbicacion } from '../registro/ubicacion';
import { EnVivoEnRifas } from '../vivo/lista';
import { EstadoCelular } from './celular-piezas';
import { cantidadExacta, COMBOS, FECHAS, filtroRepo, LOTERIAS, ORDENES, PRECIOS, type Filtros, type Orden } from './rifas-filtros';

/** Cuántas de todo el país se ven cuando no hay locales. */
const PRIMERAS = 2;
const SIN_FILTROS = { precio: null, fecha: null, boletos: null, loteria: null, lugar: null, minimo: null } as const;

/** Los nombres de la app para cada orden. «Más vendidas» solo está en la web. */
const TEXTO_ORDEN: Partial<Record<Orden, string>> = { cercano: 'Sorteo más cercano', recientes: 'Más recientes' };

type Cambios = Record<string, string | null>;

/** Lo que la página ya sabe. */
export interface DatosRifas {
  filtros: Filtros;
  orden: Orden;
  busqueda: string;
  /** Cuántos filtros hay puestos, sin contar la categoría. */
  puestos: number;
  ahora: number;
  ciudad: Ciudad | null;
  /** La que se le manda al servidor. */
  paraBuscar: Ciudad | null;
  lista: Rifa[];
  cargando: boolean;
  actualizando: boolean;
  /** No cargó; lo último que se vio queda en `lista`. */
  fallo: boolean;
  poner: (cambios: Cambios) => void;
  recargar: () => void;
}

/* ---------- Catálogo ---------- */

interface PropsRifas extends DatosRifas {
  categorias: { id: string; texto: string }[];
  grupoActivo: string;
  conSesion: boolean;
  lugarListo: boolean;
  tarjeta: (r: Rifa, destacada?: boolean) => ReactNode;
}

export function RifasCelular({ categorias, grupoActivo, conSesion, lugarListo, tarjeta, ...d }: PropsRifas) {
  const { t } = useIdioma();
  const router = useRouter();
  const { filtros, orden, puestos, ciudad, lista, cargando, fallo, poner } = d;
  const [hoja, setHoja] = useState<'filtros' | 'orden' | null>(null);
  const [todasDelPais, setTodasDelPais] = useState(false);

  // Por cercanía, o sin ciudad: el catálogo va por lugar. Con algo filtrado, la lista de siempre.
  const limpio = puestos === 0 && !filtros.grupo;
  const cerca = orden === 'cerca' && ciudad && limpio ? porCercania(lista) : null;
  const sinLocales = cerca !== null && lista.length > 0 && !cerca.municipio.length && !cerca.departamento.length;
  const sinCiudad = lugarListo && !ciudad && limpio && orden === 'para-ti';
  const porLugar = cerca !== null || sinCiudad;
  const enCombos = filtros.grupo === COMBOS;
  const resumen = enCombos ? cantidad(lista.length, 'combo en venta', 'combos en venta') : `${cantidad(lista.length, 'rifa')} ${conSesion && limpio && orden === 'para-ti' ? 'para ti' : 'en venta'}`;
  const pocas = (sinLocales || sinCiudad) && !todasDelPais && lista.length > PRIMERAS + 1;
  const masDelPais = cerca !== null && cerca.pais.length > 3 && !todasDelPais;

  const elegirOrden = (o: Orden) => {
    setHoja(null);
    if (o !== 'cerca') return poner({ orden: o });
    if (!ciudad) return router.push('/rifas?ciudad=elegir');
    setTodasDelPais(false);
    poner({ orden: o, grupo: null, ...SIN_FILTROS });
  };

  const cuerpo = () => {
    if (cargando)
      return (
        <Cargando etiqueta={t('Cargando rifas')}>
          <EsqueletoTarjetas cuantas={2} className="ce-lista" />
        </Cargando>
      );
    if (fallo && !lista.length)
      return (
        <EstadoCelular icono="alerta" titulo="No pudimos cargar esto" texto="Revisa tu conexión e inténtalo de nuevo." error nivel={2}>
          <button type="button" className="cl-btn" onClick={d.recargar}>
            {t('Reintentar')}
          </button>
        </EstadoCelular>
      );
    if (!lista.length)
      return (
        <SinRifas
          conFiltros={!limpio}
          alQuitar={() => poner({ grupo: null, ...SIN_FILTROS })}
        />
      );
    if (cerca && !sinLocales)
      return (
        <>
          {cerca.municipio.length > 0 && <Seccion titulo={`Solo en ${ciudad?.nombre}`} rifas={cerca.municipio} tarjeta={tarjeta} />}
          {cerca.departamento.length > 0 && <Seccion titulo={`En ${ciudad?.departamento}`} rifas={cerca.departamento} tarjeta={tarjeta} />}
          {cerca.pais.length > 0 && (
            <Seccion titulo="En todo el país" rifas={cerca.pais} vistas={masDelPais ? 1 : cerca.pais.length} tarjeta={tarjeta} {...(masDelPais ? { enlace: { texto: `Ver las ${cerca.pais.length}`, alTocar: () => setTodasDelPais(true) } } : {})} />
          )}
        </>
      );
    if (sinLocales || sinCiudad) return <Seccion titulo="En todo el país" rifas={lista} vistas={pocas ? PRIMERAS : lista.length} tarjeta={tarjeta} />;
    return <ul className="ce-lista">{lista.map((r, i) => tarjeta(r, i === 0 && orden === 'para-ti'))}</ul>;
  };

  return (
    <div className="ce-rifas">
      <div className="ce-rifas__cabeza">
        <div className="ce-rifas__titulo">
          <h1>{t('Rifas')}</h1>
          <BotonCiudad alElegir={() => router.push(RIFAS_CERCA)} />
        </div>
        <BuscadorVivo celular q="" alBuscar={() => undefined} alBorrar={() => undefined} filtros={puestos} alFiltrar={() => setHoja('filtros')} />
        {limpio && <EnVivoEnRifas />}
        {!porLugar && (
          <>
            <div className="cl-chips ce-chips" role="group" aria-label={t('Categoría')}>
              {categorias.map((c) => (
                <button key={c.id} type="button" className="cl-chip" aria-pressed={grupoActivo === c.id} onClick={() => poner({ grupo: c.id })}>
                  {t(c.texto)}
                </button>
              ))}
            </div>
            <div className="ce-rifas__orden">
              <h2 aria-live="polite">{cargando || d.actualizando || (fallo && !lista.length) ? '\u00a0' : t(resumen)}</h2>
              <Enlace alTocar={() => setHoja('orden')}>Ordenar</Enlace>
            </div>
          </>
        )}
        {sinCiudad && (
          <Bloque tono="menta">
            <h2 className="cc-h2">{t('Solo ves las rifas de todo el país')}</h2>
            <p className="ce-apoyo">{t('Con tu ciudad te mostramos también las locales.')}</p>
            <Boton href="/rifas?ciudad=elegir">Elegir mi ciudad</Boton>
          </Bloque>
        )}
        {sinLocales && (
          <Tarjeta className="ce-sin-locales">
            <span className="cl-icono-caja">
              <Icono nombre="ubicacion" tam={20} />
            </span>
            <h2 className="cc-h3">{t(`Hoy no hay rifas solo de ${ciudad?.nombre}`)}</h2>
            <p>{t(lista.length === 1 ? 'Esta se vende en todo el país y la puedes comprar desde ahí.' : `Estas ${lista.length} se venden en todo el país y las puedes comprar desde ahí.`)}</p>
          </Tarjeta>
        )}
        {fallo && lista.length > 0 && <Aviso tono="alerta">{t('No pudimos actualizar. Mostramos lo último que cargó.')}</Aviso>}
      </div>
      <section className="ce-rifas__cuerpo" aria-label={t('Resultados')} aria-busy={d.actualizando || undefined}>
        {cuerpo()}
      </section>
      {(pocas || porLugar) && !cargando && (
        <div className="ce-rifas__fin">
          {pocas && (
            <Boton variante="secundario" alTocar={() => setTodasDelPais(true)}>
              {`Ver las otras ${lista.length - PRIMERAS}`}
            </Boton>
          )}
          {porLugar && (
            <Boton variante="texto" alTocar={() => setHoja('orden')}>
              Ordenar de otra forma
            </Boton>
          )}
        </div>
      )}
      {hoja === 'filtros' && <HojaFiltros {...d} alCerrar={() => setHoja(null)} />}
      {hoja === 'orden' && (
        <Hoja titulo="Ordenar" alCerrar={() => setHoja(null)} className="ce-hoja-orden">
          <div role="radiogroup" aria-label={t('Ordenar las rifas')}>
            {ORDENES.map((o) => {
              const apoyo = o.id === 'cerca' && ciudad ? `Primero las de ${ciudad.nombre} y ${ciudad.departamento}` : o.apoyo;
              return (
                <button key={o.id} type="button" role="radio" aria-checked={orden === o.id} className="ce-opcion" onClick={() => elegirOrden(o.id)}>
                  <span>
                    <b>{t(TEXTO_ORDEN[o.id] ?? o.texto)}</b>
                    {apoyo && <small>{t(apoyo)}</small>}
                  </span>
                  {orden === o.id && <Icono nombre="check" />}
                </button>
              );
            })}
          </div>
        </Hoja>
      )}
    </div>
  );
}

function SinRifas({ conFiltros, alQuitar }: { conFiltros: boolean; alQuitar: () => void }) {
  const { t } = useIdioma();
  if (!conFiltros) return <EstadoCelular icono="buscar" titulo="No hay rifas en venta por ahora" texto="Vuelve pronto o cambia de ciudad para ver otras." nivel={2} />;
  return (
    <EstadoCelular icono="buscar" titulo="No hay rifas con estos filtros" texto="Prueba con otro precio u otra fecha de sorteo." nivel={2}>
      <button type="button" className="cl-btn" onClick={alQuitar}>
        {t('Quitar filtros')}
      </button>
    </EstadoCelular>
  );
}

/** «Solo en Cali 1»: las rifas de un lugar. */
function Seccion({ titulo, rifas, vistas = rifas.length, enlace, tarjeta }: { titulo: string; rifas: Rifa[]; vistas?: number; enlace?: { texto: string; alTocar: () => void }; tarjeta: (r: Rifa) => ReactNode }) {
  const { t } = useIdioma();
  return (
    <section className="ce-seccion">
      <div className="ce-seccion__titulo">
        <h2 className="cc-h2">
          {t(titulo)} <span>{rifas.length}</span>
        </h2>
        {enlace && <Enlace alTocar={enlace.alTocar}>{enlace.texto}</Enlace>}
      </div>
      <ul className="ce-lista">{rifas.slice(0, vistas).map((r) => tarjeta(r))}</ul>
    </section>
  );
}

/* ---------- Filtros ---------- */

/** Se escoge en un borrador y se aplica con «Ver N rifas»; cerrar la hoja lo deja como estaba. */
export function HojaFiltros({ filtros, busqueda, orden, ahora, ciudad, paraBuscar, poner, alCerrar }: DatosRifas & { alCerrar: () => void }) {
  const { t } = useIdioma();
  const id = useId();
  const [borrador, setBorrador] = useState(filtros);
  const pedir = (f: Filtros) => filtroRepo(f, busqueda, orden, ahora, paraBuscar);
  const filtro = pedir(borrador);
  const halladas = useConsulta((r) => r.rifas(filtro), [filtro]);
  const cuantas = halladas.datos?.filter((r) => !borrador.lugar || (r.lugar?.tipo ?? 'pais') === borrador.lugar).length;
  // La cantidad de boletos no es una lista fija: se ofrecen los tamaños que hay en el catálogo.
  const base = pedir({ grupo: filtros.grupo === COMBOS ? COMBOS : null, ...SIN_FILTROS });
  const todas = useConsulta((r) => r.rifas(base), [base]);
  const puesta = cantidadExacta(borrador.boletos);
  const tamanos = [...new Set([...(todas.datos ?? []).map((r) => r.cantidadBoletos), ...(puesta ? [puesta] : [])])].sort((a, b) => a - b);

  const grupo = (clave: keyof typeof SIN_FILTROS, titulo: string, opciones: readonly { id: string; texto: string }[], ayuda?: string) =>
    opciones.length > 0 && (
      <div className="ce-filtro" role="group" aria-label={t(titulo)}>
        <h3 className="cc-h3">{t(titulo)}</h3>
        <div>
          {opciones.map((o) => (
            <button key={o.id} type="button" className="cl-chip" aria-pressed={borrador[clave] === o.id} onClick={() => setBorrador((b) => ({ ...b, [clave]: b[clave] === o.id ? null : o.id }))}>
              {t(o.texto)}
            </button>
          ))}
        </div>
        {ayuda && <p>{t(ayuda)}</p>}
      </div>
    );

  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={t('Filtros')}
      className="cc-hoja ce-filtros"
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setBorrador((b) => ({ ...b, ...SIN_FILTROS }))}>
            {t('Limpiar')}
          </button>
          <button
            type="button"
            className="cl-btn"
            onClick={() => {
              const { grupo: _, ...puestos } = borrador;
              poner(puestos);
              alCerrar();
            }}
          >
            {t(cuantas === undefined ? 'Ver rifas' : `Ver ${cantidad(cuantas, 'rifa')}`)}
          </button>
        </>
      }
    >
      {ciudad &&
        grupo('lugar', 'Dónde se vende', [
          { id: 'municipio', texto: `Solo ${ciudad.nombre}` },
          { id: 'departamento', texto: ciudad.departamento },
          { id: 'pais', texto: 'Todo el país' },
        ])}
      {grupo('precio', 'Precio del boleto', PRECIOS)}
      <div className="ce-filtro--interruptor">
        <Interruptor
          activo={borrador.minimo === 'no'}
          alCambiar={(si) => setBorrador((b) => ({ ...b, minimo: si ? 'no' : null }))}
          etiqueta={t('Sin compra mínima')}
          aria-describedby={`${id}minimo`}
        />
        <p id={`${id}minimo`}>{t('Solo rifas que venden desde 1 boleto')}</p>
      </div>
      {grupo('fecha', 'Fecha del sorteo', FECHAS)}
      {grupo('boletos', 'Cantidad de boletos', tamanos.map((n) => ({ id: String(n), texto: miles(n) })), 'Menos boletos, más probabilidad de que salga el tuyo.')}
      {grupo('loteria', 'Lotería', LOTERIAS.map((l) => ({ id: l, texto: l })))}
    </Dialogo>
  );
}

/* ---------- Resultados de una búsqueda ---------- */

interface PropsResultados extends DatosRifas {
  hallazgo: Hallazgo | undefined;
  /** El error fue por la conexión. */
  sinConexion: boolean;
  alSeguir: (id: string, si: boolean) => void;
}

/** «Ver todo lo de «moto»»: las rifas y los rifadores hallados, cada lista completa. */
export function ResultadosCelular({ hallazgo: h, sinConexion, alSeguir, ...d }: PropsResultados) {
  const { t } = useIdioma();
  const router = useRouter();
  const { busqueda, puestos, lista, cargando, fallo, poner } = d;
  const ver = useSearchParams().get('ver') === 'rifadores' ? 'rifadores' : 'rifas';
  const [hoja, setHoja] = useState(false);
  const buscado = h?.corregido ?? busqueda;
  const palabras = h?.palabras ?? [];
  // Por su código también sale una que ya no está en venta.
  const cerradas = puestos ? [] : (h?.rifas.items.filter((r) => r.estado !== 'en_venta' && !lista.some((x) => x.id === r.id)) ?? []);
  const rifas = [...cerradas, ...lista.map(halladaDe)];
  const rifadores = h?.rifadores.total ?? 0;
  const nada = h && !puestos && rifas.length + rifadores === 0;

  const cuerpo = () => {
    if (fallo && !cargando) return sinConexion ? <ResultadosSinConexion q={busqueda} alReintentar={d.recargar} /> : <FalloBuscar alReintentar={d.recargar} alVerTodas={() => router.push('/rifas')} />;
    if (nada) return <Hallado h={h} q={busqueda} celular alCerrar={() => undefined} />;
    return (
      <>
        <div className="ce-resultados__ver" role="group" aria-label={t('Resultados')}>
          {(['rifas', 'rifadores'] as const).map((v) => (
            <button key={v} type="button" className="cl-chip" aria-pressed={ver === v} onClick={() => poner({ ver: v === 'rifas' ? null : v })}>
              {t(v === 'rifas' ? 'Rifas' : 'Rifadores')}
              {!cargando && ` · ${v === 'rifas' ? rifas.length : rifadores}`}
            </button>
          ))}
        </div>
        {h?.corregido && <Corregido corregido={h.corregido} q={busqueda} />}
        {cargando ? (
          <div role="status" aria-label={t('Buscando…')}>
            <Huesos filas={4} />
          </div>
        ) : ver === 'rifadores' ? (
          <ListaRifadores key={buscado} q={buscado} primeros={h?.rifadores.items ?? []} siguiente={h?.rifadores.siguiente} palabras={palabras} alSeguir={alSeguir} />
        ) : rifas.length ? (
          <ul className="cw-bq-lista">
            {rifas.map((r) => (
              <FilaRifa key={r.id} r={r} palabras={palabras} />
            ))}
          </ul>
        ) : puestos ? (
          <SinRifas conFiltros alQuitar={() => poner(SIN_FILTROS)} />
        ) : (
          <EstadoCelular icono="buscar" titulo="Hoy no hay rifas en venta con eso" texto="Mira los rifadores: si sigues a uno, te avisamos cuando publique." nivel={2} />
        )}
      </>
    );
  };

  return (
    <div className="ce-resultados">
      <h1 className="cl-oculto">{`${t('Resultados')} «${buscado}»`}</h1>
      <BuscadorVivo celular q={busqueda} alBuscar={() => undefined} alBorrar={() => undefined} alVolver={() => router.push('/rifas')} filtros={puestos} {...(ver === 'rifas' ? { alFiltrar: () => setHoja(true) } : {})} />
      <div className="ce-resultados__cuerpo" aria-busy={d.actualizando || undefined}>
        {cuerpo()}
      </div>
      {hoja && <HojaFiltros {...d} alCerrar={() => setHoja(false)} />}
    </div>
  );
}

/** Los demás se piden solos al llegar al final. */
function ListaRifadores({ q, primeros, siguiente, palabras, alSeguir }: { q: string; primeros: RifadorHallado[]; siguiente: number | undefined; palabras: readonly string[]; alSeguir: (id: string, si: boolean) => void }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const { paraBuscar } = useLugar();
  const municipio = paraBuscar?.municipio;
  const [mas, setMas] = useState<{ items: RifadorHallado[]; siguiente: number | undefined; fallo?: boolean }>({ items: [], siguiente });
  const fin = useRef<HTMLDivElement>(null);
  const pidiendo = useRef(false);
  const { siguiente: pagina, fallo } = mas;
  const pedir = async () => {
    if (!pagina || pidiendo.current) return;
    pidiendo.current = true;
    try {
      const r = await repo.buscar(q, { solo: 'rifadores', exacto: true, pagina, ...(municipio ? { municipio } : {}) });
      setMas((m) => ({ items: [...m.items, ...r.rifadores.items], siguiente: r.rifadores.siguiente }));
    } catch {
      setMas((m) => ({ ...m, fallo: true }));
    } finally {
      pidiendo.current = false;
    }
  };
  const ultimo = useRef(pedir);
  useEffect(() => {
    ultimo.current = pedir;
  });
  useEffect(() => {
    const marca = fin.current;
    if (!marca || !pagina || fallo || typeof IntersectionObserver === 'undefined') return;
    const mira = new IntersectionObserver((v) => v.some((x) => x.isIntersecting) && void ultimo.current(), { rootMargin: '400px' });
    mira.observe(marca);
    return () => mira.disconnect();
  }, [pagina, fallo]);

  const lista = [...primeros, ...mas.items.filter((x) => !primeros.some((r) => r.id === x.id))];
  const seguir = (id: string, si: boolean) => {
    alSeguir(id, si);
    setMas((m) => ({ ...m, items: m.items.map((r) => (r.id === id ? { ...r, loSigo: si } : r)) }));
  };
  if (!lista.length) return <EstadoCelular icono="buscar" titulo="Ningún rifador se llama así" texto="Mira las rifas que encontramos." nivel={2} />;
  return (
    <>
      <ul className="cw-bq-lista">
        {lista.map((r) => (
          <FilaRifador key={r.id} r={r} palabras={palabras} seguir={<BotonSeguir r={r} alSeguir={seguir} />} />
        ))}
      </ul>
      {pagina && (
        <div ref={fin} className="ce-resultados__mas">
          <Enlace
            centrado
            alTocar={() => {
              setMas((m) => ({ ...m, fallo: false }));
              void pedir();
            }}
          >
            {t('Ver más rifadores')}
          </Enlace>
        </div>
      )}
    </>
  );
}

/* ---------- ¿En qué ciudad estás? ---------- */

/** Se abre al tocar «Elige tu ciudad», nunca sola. Al terminar vuelve a donde se abrió (`?de=descubrir`). */
export function CiudadCelular() {
  const repo = useRepositorio();
  const router = useRouter();
  const deDescubrir = useSearchParams().get('de') === 'descubrir';
  const { elegir } = useLugar();
  const [hoja, setHoja] = useState(false);
  const [mirando, setMirando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const seguir = () => router.replace(deDescubrir ? '/descubrir' : RIFAS_CERCA);
  const salir = () => router.replace(deDescubrir ? '/descubrir' : '/rifas');

  const usar = async () => {
    setMirando(true);
    setFallo(null);
    try {
      const { ubicacion, negado } = await pedirUbicacion();
      if (!ubicacion) return setFallo(negado ? 'No tenemos permiso para ver tu ubicación. Elige tu ciudad en la lista.' : 'No pudimos ver tu ubicación. Elige tu ciudad en la lista.');
      const m = await repo.municipioPorUbicacion(ubicacion);
      if (!m) return setFallo('Parece que estás fuera de Colombia. Elige en la lista de qué ciudad quieres ver rifas.');
      elegir(ciudadDe(m, 'dispositivo'));
      seguir();
    } catch {
      setFallo('No pudimos mirar en qué ciudad estás. Revisa tu conexión.');
    } finally {
      setMirando(false);
    }
  };

  return (
    <MarcoApp activa={null} centrada atras={salir}>
      <Centrado
        icono="ubicacion"
        titulo="¿En qué ciudad estás?"
        texto="Hay rifas que solo se venden en una ciudad o en un departamento. Así ves las que puedes comprar."
        acciones={[
          { texto: 'Usar mi ubicación', alTocar: () => void usar(), cargando: mirando },
          { texto: 'Elegir mi ciudad', alTocar: () => setHoja(true) },
        ]}
      >
        <Fallo>{fallo}</Fallo>
      </Centrado>
      <Enlace centrado alTocar={salir}>
        Ahora no
      </Enlace>
      <DialogoLugar abierto={hoja} buscar alCerrar={() => setHoja(false)} alElegir={seguir} />
    </MarcoApp>
  );
}
