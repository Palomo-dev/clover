'use client';

/**
 * Cabecera de una rifa, igual en todas sus páginas: el premio, su estado, sus datos y las pestañas.
 * En celular no se ve: ahí el título va en la cabecera (`celular={{ titulo: rifa.titulo, atras: '/rifas/…' }}` de Marco).
 *
 *   <Marco activo="rifas" celular={{ titulo: rifa.titulo, atras: rutasDeRifa(rifa).resumen }}>
 *     <CabeceraRifa rifa={rifa} activa="sorteo" canal={rutaCanal} />
 *     …
 *   </Marco>
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatearCantidad, formatearFecha, formatearPesos, loteria, type Rifa } from '@clover/datos-rifadores';
import { BotonIcono, Etiqueta, TextoApp, useIdioma, type TonoEtiqueta } from '@clover/ui-web';
import { MosaicoCombo } from '../f5/combo-piezas';
import { Esqueleto } from './cargando';
import { FilaMenu, MenuEmergente } from './menu';
import { MiniaturaPremio } from './miniatura';

export type PestanaRifa = 'resumen' | 'sorteo' | 'entrega' | 'pago' | 'numeros' | 'compradores' | 'regalos' | 'canal' | 'compartir';

/** `venta`: se está vendiendo. `cerrada`: del cierre de ventas a la entrega. `terminada`: ya se pagó. `antes`: aún no sale a la venta. */
export type EtapaRifa = 'antes' | 'venta' | 'cerrada' | 'terminada';

export function etapaDeRifa(estado: Rifa['estado']): EtapaRifa {
  if (estado === 'En venta') return 'venta';
  if (estado === 'Liquidada') return 'terminada';
  if (estado === 'Ventas cerradas' || estado === 'Sorteada' || estado === 'Ganador no vendido' || estado === 'Premio entregado') return 'cerrada';
  return 'antes';
}

/** Lo que dice la etiqueta entre el cierre y el pago: el estado que da el servidor («Sorteada», «Ganador no vendido»…). */
export const textoCerrada = (estado: Rifa['estado']): string => (etapaDeRifa(estado) === 'cerrada' ? estado : 'Ventas cerradas');

export function rutasDeRifa(rifa: Pick<Rifa, 'id'>, canal = '/mensajes'): Record<PestanaRifa, string> {
  const base = `/rifas/${encodeURIComponent(rifa.id)}`;
  return { resumen: base, sorteo: `${base}/sorteo`, entrega: `${base}/entrega`, pago: `${base}/liquidacion`, numeros: `${base}?pestana=numeros`, compradores: `${base}?pestana=compradores`, regalos: `${base}/regalos`, canal, compartir: `${base}?pestana=compartir` };
}

const NOMBRES: Record<PestanaRifa, string> = { resumen: 'Resumen', sorteo: 'Sorteo', entrega: 'Entrega', pago: 'Pago', numeros: 'Números', compradores: 'Compradores', regalos: 'Regalos', canal: 'Canal', compartir: 'Compartir' };
const ORDEN: Record<EtapaRifa, readonly PestanaRifa[]> = {
  antes: ['resumen', 'numeros', 'canal'],
  venta: ['resumen', 'numeros', 'sorteo', 'compradores', 'regalos', 'canal', 'compartir'],
  cerrada: ['resumen', 'sorteo', 'entrega', 'pago', 'numeros', 'regalos', 'canal'],
  terminada: ['resumen', 'sorteo', 'entrega', 'pago', 'numeros', 'regalos', 'canal'],
};

/** «Sorteo 15/01/2027 · Lotería de Medellín · 900 boletos»; en venta, con el precio. */
function datosDeRifa(rifa: Rifa, etapa: EtapaRifa, vendidos: number): string {
  const azar = rifa.tipoSorteo === 'aleatorio';
  const cuando = `${formatearFecha(rifa.fechaSorteo)}${azar ? `, ${rifa.horaSorteo}` : ''}`;
  const viva = etapa === 'antes' || etapa === 'venta';
  return [
    `${viva ? 'Sortea el' : 'Sorteo'} ${cuando}`,
    azar ? 'Número al azar en vivo' : loteria(rifa.loteria).nombre,
    viva ? formatearPesos(rifa.precio) : `${formatearCantidad(vendidos)} ${vendidos === 1 ? 'boleto' : 'boletos'}`,
  ].join(' · ');
}

export function CabeceraRifa({
  rifa,
  activa,
  etapa = etapaDeRifa(rifa.estado),
  vendidos = rifa.vendidos,
  canal,
  acciones,
  menu,
}: {
  rifa: Rifa;
  activa: PestanaRifa;
  /** Por defecto sale del estado de la rifa. */
  etapa?: EtapaRifa;
  /** Boletos vendidos al cierre, si el resultado los trae. */
  vendidos?: number;
  /** Ruta del canal de la rifa. Por defecto, Mensajes. */
  canal?: string;
  /** Botones a la izquierda de «Más opciones». */
  acciones?: ReactNode;
  /** Filas de «Más opciones», si la página trae las suyas (el panel). */
  menu?: ReactNode;
}) {
  // En venta, «Sorteo» solo aporta con número al azar (hay sala en vivo) o si ya se está en esa página.
  const pestanas = ORDEN[etapa].filter((p) => p !== 'sorteo' || etapa !== 'venta' || activa === 'sorteo' || rifa.tipoSorteo === 'aleatorio');
  const rutas = rutasDeRifa(rifa, canal);
  const { t } = useIdioma();
  const etiqueta: { tono: TonoEtiqueta; texto: string } =
    etapa === 'venta'
      ? { tono: 'exito', texto: 'En venta' }
      : etapa === 'cerrada'
        ? { tono: 'activa', texto: textoCerrada(rifa.estado) }
        : etapa === 'terminada'
          ? { tono: 'pendiente', texto: 'Terminada' }
          : { tono: 'pendiente', texto: rifa.estado };
  return (
    <div className="rw-rifa rw-solo-escritorio">
      <div className="rw-rifa__cabeza">
        {rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} className="rw-rifa__foto" /> : <MiniaturaPremio categoria={rifa.premio.categoria} tono={etapa === 'terminada' ? 'trebol' : 'menta'} className="rw-rifa__foto" />}
        <div className="rw-rifa__texto">
          <div className="rw-rifa__titulo">
            <h1>{rifa.titulo}</h1>
            <Etiqueta tono={etiqueta.tono}>{etiqueta.texto}</Etiqueta>
          </div>
          <p><TextoApp>{datosDeRifa(rifa, etapa, vendidos)}</TextoApp></p>
        </div>
        {acciones}
        <MenuEmergente etiqueta={t('Más opciones')} ancho={336} boton={(p) => <BotonIcono icono="mas-opciones" etiqueta={t('Más opciones')} {...p} />}>
          {menu ?? (
            <>
              <FilaMenu icono="canal" href={rutas.canal}>
                Canal de la rifa
              </FilaMenu>
              <FilaMenu icono="preguntar" href="/preguntas">
                Preguntas
              </FilaMenu>
              {rifa.nivelGarantias === 'verificada' && etapa !== 'antes' ? (
                <FilaMenu icono="poliza" href={`${rutas.resumen}/respaldo`}>
                  Respaldo de entrega
                </FilaMenu>
              ) : null}
              <FilaMenu icono="candado" href={`${rutas.resumen}/sello`} apoyo="Que nadie cambió la lista">
                Sello de los boletos
              </FilaMenu>
              <FilaMenu icono="info" href="/historial?seccion=soporte">
                Ayuda con esta rifa
              </FilaMenu>
            </>
          )}
        </MenuEmergente>
      </div>
      <nav className="rw-rifa__pestanas" aria-label={t('Partes de la rifa')}>
        {pestanas.map((p) => (
          <Link key={p} href={rutas[p]} {...(p === activa ? { 'aria-current': 'page' as const } : {})}>
            <TextoApp>{NOMBRES[p]}</TextoApp>
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** La misma cabecera mientras cargan los datos. */
export function EsqueletoRifa() {
  return (
    <div className="rw-rifa rw-solo-escritorio" aria-hidden="true">
      <div className="rw-rifa__cabeza">
        <span className="cl-esqueleto rw-rifa__foto" />
        <div className="rw-rifa__texto">
          <Esqueleto ancho="40%" alto={30} />
        </div>
      </div>
      <span className="cl-esqueleto rw-rifa__esq" />
    </div>
  );
}
