'use client';

/** R14 · Compradores en celular, como en la app: el total en grande, las cinco últimas personas y «Ver los 412» en su pantalla. */
import { useEffect, useState } from 'react';
import { formatearCantidad, formatearFecha, formatearHora, type CompradorDeRifa } from '@clover/datos-rifadores';
import { Avatar, Boton, Buscador, useIdioma } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { useUltimos } from '@/locales/kit';
import { textoBoletos } from '../panel-piezas';
import { ErrorApp, EstadoApp, FilaApp, GrupoApp } from './piezas';

type Orden = 'recientes' | 'boletos';
const EN_LA_PESTANA = 5;
const TANDA = 50;

export interface Personas {
  rifaId: string;
  /** Cuántas personas compraron en total. */
  total: number;
  vendidos: number;
  hoy: string;
}

/** Con cada venta nueva se vuelve a pedir; mientras llega se ve la lista anterior. */
function usePersonas({ rifaId, total, vendidos }: Personas, orden: Orden, alias: string, cuantos: number) {
  const carga = useDatos((r) => (total > 0 ? r.listarCompradores(rifaId, { orden, alias, cuantos }) : Promise.resolve({ items: [], total: 0 })), [rifaId, total, vendidos, orden, alias, cuantos]);
  const { datos } = useUltimos(carga);
  return { lista: datos?.items ?? null, total: alias ? (datos?.total ?? 0) : total, error: carga.estado === 'error', reintentar: carga.recargar };
}

function Lista({ lista, error, reintentar, hoy }: { lista: readonly CompradorDeRifa[] | null; error: boolean; reintentar: () => void; hoy: string }) {
  const { t } = useIdioma();
  const escena = useRepositorio().origen === 'ejemplo';
  if (error && !lista) return <ErrorApp titulo="No pudimos cargar tus compradores" alReintentar={reintentar} />;
  if (!lista)
    return (
      <div className="rwa-esquina" role="status" aria-label={t('Cargando tus compradores')}>
        {[0, 1, 2].map((i) => <span key={i} className="cl-esqueleto" style={{ height: 52 }} />)}
      </div>
    );
  return (
    <GrupoApp etiqueta={t('Compradores')}>
      {lista.map((c) => (
        <FilaApp
          key={c.clave}
          izquierda={<Avatar nombre={c.alias} {...(c.foto ? { imagen: c.foto } : {})} iniciales={c.alias.charAt(0).toUpperCase()} tamano={40} decorativo />}
          titulo={<span translate="no">{c.alias}</span>}
          detalle={escena && c.ultimaCompra.slice(0, 10) === hoy ? `Hoy, ${formatearHora(c.ultimaCompra)}` : `${formatearFecha(c.ultimaCompra)} · ${formatearHora(c.ultimaCompra)}`}
          derecha={<span className="rwa-dato">{t(textoBoletos(c.boletos))}</span>}
        />
      ))}
    </GrupoApp>
  );
}

function Ordenar({ orden, alCambiar }: { orden: Orden; alCambiar: (o: Orden) => void }) {
  const { t } = useIdioma();
  return (
    <div className="rwa-chips" role="group" aria-label={t('Ordenar')}>
      <button type="button" className="cl-chip" aria-pressed={orden === 'recientes'} onClick={() => alCambiar('recientes')}>{t('Más recientes')}</button>
      <button type="button" className="cl-chip" aria-pressed={orden === 'boletos'} onClick={() => alCambiar('boletos')}>{t('Más boletos')}</button>
    </div>
  );
}

export function CompradoresCelular({ personas, alCopiar, alVerTodos }: { personas: Personas; alCopiar?: (() => void) | undefined; alVerTodos: () => void }) {
  const { t } = useIdioma();
  const [orden, setOrden] = useState<Orden>('recientes');
  const { total } = personas;
  const { lista, error, reintentar } = usePersonas(personas, orden, '', EN_LA_PESTANA);
  if (total === 0)
    return <EstadoApp icono="usuarios" titulo="Aún no tienes compradores" texto="Cuando alguien compre, lo ves aquí al instante." {...(alCopiar ? { acciones: <Boton icono="copiar" onClick={alCopiar}>{t('Copiar el enlace')}</Boton> } : {})} />;
  const cuantos = formatearCantidad(total);
  const palabra = total === 1 ? 'comprador' : 'compradores';
  return (
    <div className="rwa-compradores">
      <h2 className="rwa-compradores__total">
        <b>{cuantos}</b> <span>{t(palabra)}</span>
      </h2>
      <p className="rwa-pie is-2">{t('Ves su alias, no su nombre ni su teléfono. Solo conocerás los datos completos de quien gane, para entregarle el premio.')}</p>
      {lista?.length === 0 ? null : (
        <>
          <Ordenar orden={orden} alCambiar={setOrden} />
          <Lista lista={lista} error={error} reintentar={reintentar} hoy={personas.hoy} />
        </>
      )}
      <Boton variante="secundario" bloque aria-label={t(`Ver los ${cuantos} compradores`)} onClick={alVerTodos}>{t(`Ver los ${cuantos}`)}</Boton>
    </div>
  );
}

export function TodosLosCompradores({ personas }: { personas: Personas }) {
  const { t } = useIdioma();
  const [filtro, setFiltro] = useState('');
  const [buscado, setBuscado] = useState('');
  const [orden, setOrden] = useState<Orden>('recientes');
  const [cuantos, setCuantos] = useState(TANDA);
  // Se busca al dejar de escribir.
  useEffect(() => {
    const reloj = setTimeout(() => {
      setBuscado(filtro.trim());
      setCuantos(TANDA);
    }, 300);
    return () => clearTimeout(reloj);
  }, [filtro]);
  const { lista, total, error, reintentar } = usePersonas(personas, orden, buscado, cuantos);
  return (
    <>
      <Buscador valor={filtro} alCambiar={setFiltro} etiqueta="Buscar por alias" />
      <Ordenar orden={orden} alCambiar={setOrden} />
      {lista ? <p className="rwa-pie is-2" aria-live="polite">{t(`${formatearCantidad(lista.length)} de ${formatearCantidad(total)}`)}</p> : null}
      {lista?.length === 0 ? <p className="rwa-cuerpo">{t('No encontramos a nadie con ese alias.')}</p> : <Lista lista={lista} error={error} reintentar={reintentar} hoy={personas.hoy} />}
      {lista && lista.length === cuantos && lista.length < total ? <Boton variante="secundario" bloque onClick={() => setCuantos((n) => n + TANDA)}>{t('Ver más')}</Boton> : null}
    </>
  );
}
