'use client';

/** Mis rifas en celular: los grupos de la app, la que está vendiendo en grande y, al final, el historial. */
import Link from 'next/link';
import { useState } from 'react';
import { formatearCantidad, formatearFecha, formatearPesos, loteria, type BorradorRifa, type EstadoRifa, type Rifa, type Rifador } from '@clover/datos-rifadores';
import { Boton, SelloGarantias, textoPorcentaje, useIdioma } from '@clover/ui-web';
import { MiniaturaPremio, PortadaPremio, type TonoMiniatura } from '@/locales/kit';
import { rutaDeRifa } from '@/locales/f4/rutas';
import { avanceDeBorrador } from '@/locales/f5/pasos';
import { DialogoCrear, rutaDeBorrador } from '@/locales/marco/crear';
import { ErrorApp, EstadoApp, FilaApp, GrupoApp, ProgresoApp, SiluetaApp, SinRedApp } from './piezas';

/** En orden: primero lo que espera algo de quien organiza. */
const GRUPOS: { titulo: string; estados: EstadoRifa[] }[] = [
  { titulo: 'Te toca a ti', estados: ['Borrador', 'Con observaciones', 'Autorizada', 'Aprobada', 'Sorteada'] },
  { titulo: 'En venta', estados: ['En venta'] },
  { titulo: 'En revisión', estados: ['En revisión', 'Radicada'] },
  { titulo: 'Sorteo y entrega', estados: ['Ganador no vendido', 'Ventas cerradas', 'Premio entregado'] },
  { titulo: 'Terminadas', estados: ['Liquidada', 'Rechazada', 'Cancelada'] },
];

/** Qué sigue en cada estado, y el color de su miniatura. */
const SIGUE: Partial<Record<EstadoRifa, { texto: string; tono: TonoMiniatura }>> = {
  'Con observaciones': { texto: 'Corrige lo que te pedimos', tono: 'menta' },
  Autorizada: { texto: 'Ya la puedes publicar', tono: 'menta' },
  Aprobada: { texto: 'Ya la puedes publicar', tono: 'menta' },
  Rechazada: { texto: 'Mira el motivo', tono: 'tinta' },
  Cancelada: { texto: 'Mira el motivo', tono: 'tinta' },
  Sorteada: { texto: 'Coordina la entrega', tono: 'tinta' },
  'Ganador no vendido': { texto: 'Nadie tenía ese boleto, se sortea de nuevo', tono: 'menta' },
  'En revisión': { texto: 'Te avisamos cuando haya respuesta', tono: 'pino' },
  Radicada: { texto: 'Te avisamos cuando haya respuesta', tono: 'pino' },
  'Premio entregado': { texto: 'Sigue tu liquidación', tono: 'trebol' },
  Liquidada: { texto: 'Mira tu liquidación', tono: 'trebol' },
};

const comoSortea = (r: Rifa) => (r.tipoSorteo === 'aleatorio' ? `En vivo, ${r.horaSorteo}` : loteria(r.loteria).nombre);

/** El nivel de la rifa manda en la palabra: sin autorización de operador no se dice «Autorizada». */
const nombreEstado = (r: Rifa) => (r.estado === 'Autorizada' && !r.autorizacion ? 'Aprobada' : r.estado);

export function MisRifasCelular({
  datos,
  error,
  alReintentar,
}: {
  datos: { rifas: Rifa[]; borrador: BorradorRifa | null; rifador: Rifador; /** La hora de lo que se ve, si no hay conexión. */ sinRed: string | null } | null;
  error: boolean;
  alReintentar: () => void;
}) {
  const { t } = useIdioma();
  const [creando, setCreando] = useState(false);
  if (error) return <ErrorApp titulo="No pudimos cargar tus rifas" texto="Siguen igual. Revisa tu conexión e intenta de nuevo." alReintentar={alReintentar} />;
  if (!datos) return <SiluetaApp etiqueta="Cargando tus rifas" />;
  const { rifas, borrador, rifador, sinRed } = datos;
  if (rifas.length === 0 && !borrador)
    return (
      <>
        <EstadoApp
          icono="regalo"
          titulo="Aún no tienes rifas"
          texto="Crea la primera. Te acompañamos paso a paso."
          acciones={<Boton variante="compra" onClick={() => setCreando(true)}>{t('Crear una rifa')}</Boton>}
        />
        <DialogoCrear abierto={creando} alCerrar={() => setCreando(false)} />
      </>
    );
  return (
    <>
      {sinRed ? <SinRedApp texto={`Sin conexión. Esto es de las ${sinRed}`} alReintentar={alReintentar} /> : null}
      {GRUPOS.map((g, n) => {
        const lista = rifas.filter((r) => g.estados.includes(r.estado));
        const conBorrador = n === 0 ? borrador : null;
        const cuantas = lista.length + (conBorrador ? 1 : 0);
        if (cuantas === 0) return null;
        return (
          <section key={g.titulo} className="rwa-mis__grupo" aria-label={t(g.titulo)}>
            <h2 className="rwa-mis__titulo rwa-h2">
              {t(g.titulo)} <span className="rwa-h3 is-2">{formatearCantidad(cuantas)}</span>
            </h2>
            {g.titulo === 'En venta' ? (
              lista.map((r) => <EnVenta key={r.id} rifa={r} />)
            ) : (
              <GrupoApp>
                {conBorrador ? <FilaPremio titulo={conBorrador.premio.nombre || 'Tu rifa'} estado="Borrador" detalle={`Sigue en el paso ${avanceDeBorrador(conBorrador).numero} de ${avanceDeBorrador(conBorrador).total}`} tono="menta" premio={conBorrador.premio} href={rutaDeBorrador(conBorrador)} /> : null}
                {lista.map((r, i) => (
                  <FilaPremio
                    key={`${r.id}-${r.estado}-${i}`}
                    titulo={r.titulo}
                    estado={nombreEstado(r)}
                    detalle={SIGUE[r.estado]?.texto ?? `${r.tipoSorteo === 'aleatorio' ? 'En vivo el' : 'Sortea el'} ${formatearFecha(r.fechaSorteo)} a las ${r.horaSorteo}`}
                    tono={SIGUE[r.estado]?.tono ?? 'menta'}
                    premio={r.premio}
                    href={rutaDeRifa(r)}
                  />
                ))}
              </GrupoApp>
            )}
          </section>
        );
      })}
      {rifador.rifasRealizadas > 0 ? (
        <GrupoApp>
          <FilaApp
            icono="historial"
            titulo="Historial"
            detalle={`${formatearCantidad(rifador.rifasRealizadas)} ${rifador.rifasRealizadas === 1 ? 'rifa realizada' : 'rifas realizadas'} · ${formatearCantidad(rifador.premiosEntregados)} ${rifador.premiosEntregados === 1 ? 'premio entregado' : 'premios entregados'}`}
            href="/historial"
          />
        </GrupoApp>
      ) : null}
    </>
  );
}

/** La rifa que está vendiendo: la foto y el recaudo mandan. */
function EnVenta({ rifa: r }: { rifa: Rifa }) {
  const { t } = useIdioma();
  const plata = formatearPesos(r.vendidos * r.precio);
  const vendidos = `${formatearCantidad(r.vendidos)} de ${formatearCantidad(r.boletos)} vendidos`;
  return (
    <Link className="rwa-venta" href={rutaDeRifa(r)} aria-label={t(`${r.titulo}, ${r.estado}. ${plata}, ${vendidos}. Sorteo ${formatearFecha(r.fechaSorteo)}, ${comoSortea(r)}`)}>
      <PortadaPremio premio={r.premio} alt="" areaPatron={{ ancho: 350, alto: 150 }} />
      <span className="rwa-venta__datos">
        <b className="rwa-h2">{r.titulo}</b>
        <SelloGarantias nivel={r.autorizacion ? 'cinco' : 'verificada'} {...(r.autorizacion ? { resolucion: r.autorizacion } : {})} />
        <span className="rwa-venta__plata">
          <b>{plata}</b>
          <span className="rwa-h3">{t(textoPorcentaje(r.vendidos, r.boletos))}</span>
        </span>
        <ProgresoApp valor={(r.vendidos * 100) / Math.max(1, r.boletos)} />
        <span className="rwa-pief">{t(vendidos)}</span>
        <span className="rwa-pie is-2">{t(`Sortea el ${formatearFecha(r.fechaSorteo)} · ${comoSortea(r)}`)}</span>
      </span>
    </Link>
  );
}

function FilaPremio({ titulo, estado, detalle, tono, premio, href }: { titulo: string; estado: string; detalle: string; tono: TonoMiniatura; premio: Parameters<typeof MiniaturaPremio>[0]['premio']; href: string }) {
  const { t } = useIdioma();
  return (
    <FilaApp
      izquierda={<MiniaturaPremio premio={premio} tono={tono} />}
      marca
      titulo={titulo}
      etiqueta={`${titulo}, ${t(estado)}. ${t(detalle)}`}
      detalle={
        <>
          <b className="rwa-estadofila">{t(estado)}</b>
          {t(detalle)}
        </>
      }
      href={href}
    />
  );
}
