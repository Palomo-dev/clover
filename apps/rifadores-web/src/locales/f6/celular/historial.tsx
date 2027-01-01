'use client';

/** Historial y documentos en celular, igual que la app (`app/cuenta/historial.tsx` y `src/pantallas/historial/rifas.tsx`). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { buscarTamano, formatearBoleto, formatearCantidad, formatearFecha, formatearPesos, loteria, type Cumplimiento, type ReglasRifa, type Rifador, type RifaPasada } from '@clover/datos-rifadores';
import { Avatar, Boton, BotonIcono, Chip, InsigniaVerificado, Segmentado, useIdioma } from '@clover/ui-web';
import { useMiFoto } from '@/datos/foto-propia';
import { MiniaturaPremio, rutasDeRifa, type TonoMiniatura } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { formatearMesAnio } from '../comunes';
import { rutaVista, type DatosHistorial } from '../historial/datos';
import { EstadoApp, FilaApp, GrupoApp, HojaApp, SeccionApp, TarjetaApp } from './piezas';

export type Seccion = 'rifas' | 'documentos' | 'soporte';
const SECCIONES = [
  { clave: 'rifas', etiqueta: 'Rifas' },
  { clave: 'documentos', etiqueta: 'Documentos' },
  { clave: 'soporte', etiqueta: 'Soporte' },
] as const;
const TONOS: readonly TonoMiniatura[] = ['trebol', 'tinta', 'pino', 'menta'];
export const tonoPremio = (i: number): TonoMiniatura => TONOS[i % TONOS.length] ?? 'trebol';

/** El marco de todo el historial: cabecera con flecha, sin pestañas abajo. */
export function MarcoHistorial({ soporte, titulo, atras, subtitulo, inicio, acciones, propio, noche, capas, children }: { soporte?: boolean; titulo?: string; atras: string; subtitulo?: string; inicio?: ReactNode; acciones?: ReactNode; /** La página trae su propio título de nivel 1. */ propio?: boolean; noche?: boolean; capas?: ReactNode; children: ReactNode }) {
  const { t } = useIdioma();
  const router = useRouter();
  // El documento en grande se cierra con una X; lo demás vuelve con la flecha.
  const izquierda = noche ? <BotonIcono icono="cerrar" etiqueta={t('Cerrar')} variante="relleno" onClick={() => router.push(atras)} /> : inicio;
  return (
    <Marco activo={soporte ? 'ayuda' : 'historial'} sinBarra="celular" celular={{ ...(titulo ? { titulo: t(titulo) } : {}), ...(subtitulo ? { subtitulo: t(subtitulo) } : {}), ...(noche ? {} : { atras }), ...(izquierda ? { inicio: izquierda } : {}), ...(acciones ? { acciones } : {}) }} claseContenido={`rwa${noche ? ' rwa-noche' : ''}`} capas={capas}>
      {titulo && !propio ? <h1 className="cl-solo-lector">{t(titulo)}</h1> : null}
      {children}
    </Marco>
  );
}

export function SelectorHistorial({ seccion, alCambiar }: { seccion: Seccion; alCambiar: (s: Seccion) => void }) {
  const { t } = useIdioma();
  return <Segmentado opciones={SECCIONES.map((s) => ({ ...s, etiqueta: t(s.etiqueta) }))} activa={seccion} alCambiar={alCambiar} etiqueta={t('Secciones del historial')} idPanel={() => 'his-panel'} />;
}

/** Quién eres: toda la fila abre tu perfil público. */
export function QuienApp({ rifador }: { rifador: Rifador }) {
  const { t } = useIdioma();
  const foto = useMiFoto(rifador);
  return (
    <Link className="rwa-quien" href="/perfil/publico" aria-label={`${rifador.nombre}. ${t('Ver mi perfil público')}`}>
      <Avatar nombre={rifador.nombre} {...(foto ? { imagen: foto } : {})} rifador decorativo />
      <span>
        <b className="rwa-h3">
          {rifador.nombre}
          {rifador.verificado ? <InsigniaVerificado tamano={18} /> : null}
        </b>
        <span className="rwa-pie is-2">
          {rifador.nit ? `NIT ${rifador.nit} · ` : ''}
          {t(`En Clover desde ${formatearMesAnio(rifador.enCloverDesde)}`)}
        </span>
      </span>
    </Link>
  );
}

export function SiluetaHistorial() {
  return (
    <div className="rwa-silueta" aria-hidden="true">
      <div>
        <span className="cl-esqueleto" style={{ flex: 'none', width: 52, height: 52, borderRadius: 'var(--cl-esquina-celda)' }} />
        <div>
          <span className="cl-esqueleto" style={{ width: '70%', height: 18 }} />
          <span className="cl-esqueleto" style={{ width: '90%', height: 12 }} />
        </div>
      </div>
    </div>
  );
}

/** Pares de dato y valor, en dos columnas. */
export function ParesApp({ pares }: { pares: readonly { rotulo: string; valor: string }[] }) {
  const { t } = useIdioma();
  return (
    <dl className="rwa-datos2">
      {pares.map((p) => (
        <div key={p.rotulo}>
          <dt className="rwa-rotulo rwa-600 is-2">{t(p.rotulo)}</dt>
          <dd className="rwa-h3">{t(p.valor)}</dd>
        </div>
      ))}
    </dl>
  );
}

const deCuantos = (c: Cumplimiento) => `${formatearCantidad(c.cuantos)} de ${formatearCantidad(c.total)}`;

/** Lo que va en «Tu reputación»: nunca «0 de 0»; los seguidores, si el servidor los da. */
export function reputacionDe(r: Pick<Rifador, 'rifasRealizadas' | 'premiosEntregados' | 'entregasATiempo' | 'reclamosResueltos' | 'seguidores'>): { rotulo: string; valor: string }[] {
  return [
    { rotulo: 'Rifas realizadas', valor: formatearCantidad(r.rifasRealizadas) },
    ...(r.entregasATiempo ? [{ rotulo: 'Entregas a tiempo', valor: deCuantos(r.entregasATiempo) }] : []),
    ...(r.reclamosResueltos ? [{ rotulo: 'Reclamos resueltos', valor: deCuantos(r.reclamosResueltos) }] : []),
    r.seguidores === null ? { rotulo: 'Premios entregados', valor: formatearCantidad(r.premiosEntregados) } : { rotulo: 'Seguidores', valor: formatearCantidad(r.seguidores) },
  ];
}

export function RifasHistorial({ d, abrirPrimera }: { d: DatosHistorial; abrirPrimera?: boolean }) {
  const { t } = useIdioma();
  const [abierta, setAbierta] = useState<RifaPasada | null>(abrirPrimera ? (d.historial[0] ?? null) : null);
  const { rifador, historial, reglas } = d;
  const enVenta = d.rifas.filter((r) => r.estado === 'En venta');
  if (!enVenta.length && !historial.length && !rifador.rifasRealizadas)
    return <EstadoApp icono="rifas" titulo="Aquí vas a ver tus rifas" texto="Cuando termines la primera, guardamos lo que vendiste, el sorteo y la entrega." acciones={<Boton href="/crear/premio" comoEnlace={Link}>{t('Crear una rifa')}</Boton>} />;
  return (
    <>
      <TarjetaApp className="rwa-tarjeta--18">
        <h2 className="rwa-h3">{t('Tu reputación')}</h2>
        <ParesApp pares={reputacionDe(rifador)} />
        <p className="rwa-pie is-2">
          {t('Son hechos que Clover comprueba.')} {rifador.entregasATiempo && reglas.plazoEntregaDias ? `${t(`A tiempo es entregar en los ${reglas.plazoEntregaDias} días siguientes al sorteo.`)} ` : ''}
          {t('No hay calificaciones con estrellas.')}
        </p>
      </TarjetaApp>
      <SeccionApp arriba={0} titulo="En venta">
        {enVenta.length ? (
          <GrupoApp>
            {enVenta.map((r) => (
              <FilaRifa key={r.id} titulo={r.titulo} detalle={`Sorteo ${formatearFecha(r.fechaSorteo)} · ${formatearCantidad(r.vendidos)} de ${formatearCantidad(r.boletos)}`} dato={`${formatearPesos(r.vendidos * r.precio)} vendidos`} premio={r.premio} tono="pino" href={`/rifas/${encodeURIComponent(r.id)}`} />
            ))}
          </GrupoApp>
        ) : (
          <div className="rwa-declaracion">
            <p className="rwa-pie is-2">{t('No tienes rifas en venta.')}</p>
            <Boton compacto href="/crear/premio" comoEnlace={Link}>{t('Crear una rifa')}</Boton>
          </div>
        )}
      </SeccionApp>
      <SeccionApp arriba={0} titulo="Rifas anteriores">
        {historial.length ? <AnterioresApp rifas={historial.slice(0, 3)} alAbrir={setAbierta} /> : <p className="rwa-pie is-2">{t('Aquí queda cada rifa que termines, con su sorteo y su entrega.')}</p>}
        {historial.length > 3 ? <Boton variante="secundario" bloque href={rutaVista('todas')} comoEnlace={Link}>{t(`Ver las ${formatearCantidad(historial.length)} rifas`)}</Boton> : null}
      </SeccionApp>
      <HojaRifa rifa={abierta} reglas={reglas} alCerrar={() => setAbierta(null)} />
    </>
  );
}

export function FilaRifa({ titulo, detalle, dato, premio, tono, href, alTocar }: { titulo: string; detalle: string; dato: string; premio: Parameters<typeof MiniaturaPremio>[0]['premio']; tono: TonoMiniatura; href?: string; alTocar?: () => void }) {
  const { t } = useIdioma();
  return (
    <FilaApp
      marca
      izquierda={<MiniaturaPremio premio={premio} tono={tono} className="rwa-mini64" />}
      titulo={titulo}
      detalle={<>{t(detalle)}<b className="rwa-pief rwa-negro">{t(dato)}</b></>}
      etiqueta={`${titulo}. ${t(detalle)}. ${t(dato)}`}
      {...(href ? { href } : {})}
      {...(alTocar ? { alTocar } : {})}
    />
  );
}

function AnterioresApp({ rifas, alAbrir }: { rifas: readonly RifaPasada[]; alAbrir: (r: RifaPasada) => void }) {
  return (
    <GrupoApp>
      {rifas.map((r, i) => (
        <FilaRifa
          key={r.id}
          titulo={r.titulo}
          detalle={`${r.fechaSorteo ? `Sorteo ${formatearFecha(r.fechaSorteo)}` : (r.sorteoTexto ?? 'Sin fecha')} · ${r.entregado ? 'Entregado' : r.estado}`}
          dato={`${formatearPesos(r.vendidos * r.precio)} vendidos`}
          premio={{ categoria: r.titulo, fotosRef: r.fotosRef }}
          tono={tonoPremio(i)}
          alTocar={() => alAbrir(r)}
        />
      ))}
    </GrupoApp>
  );
}

const ganadorDe = (r: RifaPasada, reglas: ReglasRifa) => (r.boletoGanador < 0 ? r.ganadorTexto || 'No hubo ganador en este intento' : formatearBoleto(r.boletoGanador, r.cifras ?? buscarTamano(r.boletos, reglas.tamanos)?.cifras));

/** Todo lo de una rifa que ya terminó. */
function HojaRifa({ rifa, reglas, alCerrar }: { rifa: RifaPasada | null; reglas: ReglasRifa; alCerrar: () => void }) {
  const { t } = useIdioma();
  if (!rifa) return null;
  return (
    <HojaApp
      titulo={rifa.titulo}
      alCerrar={alCerrar}
      acciones={
        <>
          <Boton href={`/rifas/${encodeURIComponent(rifa.id)}?estado=lectura`} comoEnlace={Link}>{t('Ver la rifa')}</Boton>
          {rifa.entregado ? <Boton variante="secundario" href={rutasDeRifa(rifa).pago} comoEnlace={Link}>{t('Ver su liquidación')}</Boton> : null}
        </>
      }
    >
      <ParesApp
        pares={[
          { rotulo: 'Vendiste', valor: formatearPesos(rifa.vendidos * rifa.precio) },
          { rotulo: 'Boletos', valor: `${formatearCantidad(rifa.vendidos)} de ${formatearCantidad(rifa.boletos)}` },
          { rotulo: 'Precio del boleto', valor: formatearPesos(rifa.precio) },
          { rotulo: 'Sorteo', valor: rifa.fechaSorteo ? formatearFecha(rifa.fechaSorteo) : (rifa.sorteoTexto ?? 'Sin fecha') },
          { rotulo: 'Lotería', valor: loteria(rifa.loteria).nombre },
          { rotulo: 'Ganó', valor: ganadorDe(rifa, reglas) },
          { rotulo: 'Premio entregado', valor: rifa.entregado ? formatearFecha(rifa.entregado) : 'Pendiente' },
          { rotulo: 'Estado', valor: rifa.estado },
        ]}
      />
    </HojaApp>
  );
}

/** Los años que hay, del más reciente al más viejo, con cuántas rifas tiene cada uno. */
export function porAnio(rifas: readonly Pick<RifaPasada, 'fechaSorteo'>[]): { anio: string; cuantas: number }[] {
  const cuenta = new Map<string, number>();
  for (const r of rifas) {
    const anio = r.fechaSorteo.slice(0, 4);
    if (anio) cuenta.set(anio, (cuenta.get(anio) ?? 0) + 1);
  }
  return [...cuenta].sort(([a], [b]) => b.localeCompare(a)).map(([anio, cuantas]) => ({ anio, cuantas }));
}

const DE_A = 6;

export function TodasCelular({ d }: { d: DatosHistorial }) {
  const { t } = useIdioma();
  const [anio, setAnio] = useState('');
  const [cuantas, setCuantas] = useState(DE_A);
  const [abierta, setAbierta] = useState<RifaPasada | null>(null);
  const { historial, reglas } = d;
  const filtradas = anio ? historial.filter((r) => r.fechaSorteo.startsWith(anio)) : historial;
  const visibles = filtradas.slice(0, cuantas);
  const elegir = (a: string) => {
    setAnio(a);
    setCuantas(DE_A);
  };
  return (
    <>
      <div className="rwa-chips is-corrida" role="group" aria-label={t('Filtrar por año')}>
        <Chip seleccionado={!anio} alPresionar={() => elegir('')}>{`${t('Todas')} ${formatearCantidad(historial.length)}`}</Chip>
        {porAnio(historial).map((a) => (
          <Chip key={a.anio} seleccionado={anio === a.anio} alPresionar={() => elegir(a.anio)}>{`${a.anio} · ${a.cuantas}`}</Chip>
        ))}
      </div>
      <AnterioresApp rifas={visibles} alAbrir={setAbierta} />
      <p className="rwa-pie is-2 is-centrado" role="status">{t(`${visibles.length} de ${formatearCantidad(filtradas.length)}`)}</p>
      {filtradas.length > visibles.length ? <Boton variante="secundario" bloque onClick={() => setCuantas((n) => n + DE_A)}>{t('Ver más')}</Boton> : null}
      <HojaRifa rifa={abierta} reglas={reglas} alCerrar={() => setAbierta(null)} />
    </>
  );
}
