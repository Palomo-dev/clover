'use client';

/**
 * Las piezas de la compra en celular (menos de 768), como en la app: el marco con su bandeja de abajo, el tiempo que le
 * queda a la reserva, el resumen de lo que se paga y el medio de pago. Estilos en estilos/celular-compra.css («ca-»).
 */
import { useRouter } from 'next/navigation';
import { useState, type CSSProperties, type ReactNode } from 'react';
import {
  DURACION_RESERVA_MS,
  cantidad,
  fecha,
  hora,
  nombreLoteria,
  pesos,
  temporizador,
  temporizadorHablado,
  type PremioRifa,
  type Reserva,
  type Rifa,
} from '@clover/datos-compradores';
import { Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { cuantosPremios } from '@/locales/compra2026/combo';
import { FotoDePremio } from '@/locales/compra2026/dibujos';
import { Confirma, MarcoApp, useTx, type PropsMarcoApp } from '@/locales/cuenta-celular/piezas';
import { FotoRifa } from '@/locales/kit';
import { AnuncioPorVencer } from './compra';

/** El último minuto se ve en ámbar (o en Menta, en la línea de arriba). */
const ultimoMinuto = (seg: number) => seg <= 60;

/** Marco de la compra. Con `reserva`, volver pregunta antes de soltar los números. */
export function MarcoCompraCelular({ reserva, seg, atras, className, children, ...resto }: Omit<PropsMarcoApp, 'activa' | 'pestanas'> & { reserva?: Reserva | null; seg?: number | null }) {
  const repo = useRepositorio();
  const router = useRouter();
  const [salir, setSalir] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const alSalir = async () => {
    if (!reserva) return;
    setSaliendo(true);
    // Si la reserva ya no existe, se sale igual.
    await repo.liberarReserva(reserva.id).catch(() => undefined);
    router.push(`/rifas/${reserva.rifaId}`);
  };
  const volver = reserva ? () => setSalir(true) : atras;
  return (
    <MarcoApp activa={null} pie {...resto} className={`ca-compra ${className ?? ''}`} {...(volver ? { atras: volver } : {})}>
      {children}
      {typeof seg === 'number' && <AnuncioPorVencer seg={seg} />}
      {salir && (
        <Confirma
          titulo="¿Salir de la compra?"
          texto="Tus números se liberan y otras personas podrán elegirlos."
          alCerrar={() => setSalir(false)}
          confirmar={{ texto: 'Seguir comprando', alTocar: () => setSalir(false) }}
          cancelar={{ texto: 'Salir', alTocar: () => void (saliendo ? undefined : alSalir()) }}
        />
      )}
    </MarcoApp>
  );
}

/** «Guardamos el 0427 · 08:55», mientras ingresa o da sus datos. */
export function TiempoReserva({ numeros, seg }: { numeros: readonly string[]; seg: number }) {
  const t = useTx();
  const urgente = ultimoMinuto(seg);
  return (
    <div className={`ca-tiempo${urgente ? ' is-ultimo' : ''}`} role="timer" aria-label={t(`Tu reserva vence en ${temporizadorHablado(seg)}`)}>
      <Icono nombre={urgente ? 'alerta' : 'reloj'} tamano={20} />
      <b aria-hidden="true">{t(urgente ? 'Último minuto para pagar' : textoGuardados(numeros))}</b>
      <strong aria-hidden="true" data-duracion>
        {temporizador(seg)}
      </strong>
    </div>
  );
}

/** «Guardamos el 0427» o «Guardamos los 0003, 0007 y 0012». */
export function textoGuardados(numeros: readonly string[]): string {
  const n = numeros.length;
  if (n === 0) return 'Guardamos tu reserva';
  return n === 1 ? `Guardamos el ${numeros[0]}` : `Guardamos los ${numeros.slice(0, -1).join(', ')} y ${numeros[n - 1]}`;
}

/** «Tu reserva vence en 09:58», con lo que queda en una barra. */
export function ReservaVence({ seg, cuantos }: { seg: number; cuantos: number }) {
  const t = useTx();
  const urgente = ultimoMinuto(seg);
  const despues = cuantos === 1 ? 'Después, el número queda libre' : 'Después, los números quedan libres';
  return (
    <div className={`ca-vence${urgente ? ' is-ultimo' : ''}`} role="timer" aria-label={t(`${urgente ? 'Último minuto para pagar' : 'Tu reserva vence'} en ${temporizadorHablado(seg)}`)}>
      <div aria-hidden="true">
        <p>
          <b>{t(urgente ? 'Último minuto para pagar' : 'Tu reserva vence en')}</b>
          <small>{t(despues)}</small>
        </p>
        <strong data-duracion>{temporizador(seg)}</strong>
      </div>
      <span aria-hidden="true">
        <i style={{ width: `${Math.min(100, (seg * 100_000) / DURACION_RESERVA_MS)}%` }} />
      </span>
    </div>
  );
}

/** Más números que estos se cuentan. */
const A_LA_VISTA = 12;

function Numeros({ numeros, clase }: { numeros: readonly string[]; clase: string }) {
  return numeros.slice(0, A_LA_VISTA).map((n) => (
    <span key={n} className={`cl-numero ${clase}`}>
      {n}
    </span>
  ));
}

/** El bloque negro: qué rifa es, cuánto pagas y con qué números. */
export function ResumenPago({ rifa, numeros }: { rifa: Rifa; numeros: readonly string[] }) {
  const t = useTx();
  const total = pesos(rifa.precioBoleto * numeros.length, rifa.moneda);
  const mas = numeros.length - A_LA_VISTA;
  return (
    <section className="ca-pagas cl-bloque cl-bloque--negro" aria-label={t('Resumen de compra')}>
      <div className="ca-pagas__rifa">
        <span className="ca-pagas__foto">
          <FotoRifa rifa={rifa} chica />
        </span>
        <p>
          <b>{rifa.nombre}</b>
          <small>{t(`${fecha(rifa.fechaSorteo)} · ${hora(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria).replace(/^Lotería de(l)? /, '')}`)}</small>
        </p>
      </div>
      <p className="ca-pagas__total" style={{ '--n': total.length } as CSSProperties}>
        <small>{t(`Total por ${cantidad(numeros.length, 'boleto')}`)}</small>
        <strong>{total}</strong>
      </p>
      <div className="ca-pagas__numeros" role="group" aria-label={t('Tus números')}>
        <Numeros numeros={numeros} clase="is-ganador" />
        {mas > 0 && <small>{t(`y ${mas} más`)}</small>}
      </div>
      <small>{t(`${pesos(rifa.precioBoleto, rifa.moneda)} cada uno`)}</small>
    </section>
  );
}

/** Los premios de un combo, uno por fila. */
export function FilasPremio({ premios }: { premios: readonly PremioRifa[] }) {
  const t = useTx();
  return (
    <ul className="ca-tarjeta ca-premiosfila">
      {premios.map((p) => (
        <li key={p.id}>
          <span>
            <FotoDePremio premio={p} medida="52px" />
          </span>
          <p>
            <b>{p.nombre}</b>
            {p.detalle && <small>{t(p.detalle)}</small>}
            <strong>{t(pesos(p.valor, p.moneda))}</strong>
          </p>
        </li>
      ))}
    </ul>
  );
}

/** El combo que pagas: su mosaico, tus números y por qué juegas. */
export function ResumenPagoCombo({ rifa, rifador, numeros }: { rifa: Rifa; rifador: string; numeros: readonly string[] }) {
  const t = useTx();
  const mas = numeros.length - A_LA_VISTA;
  return (
    <>
      <section className="ca-tarjeta ca-pagacombo" aria-label={t('Resumen de compra')}>
        <div className="ca-pagas__rifa">
          <span className="ca-pagas__foto">
            <FotoRifa rifa={rifa} chica />
          </span>
          <p>
            <b>{t(`Combo de ${cuantosPremios(rifa)} premios`)}</b>
            <small>{rifador}</small>
          </p>
        </div>
        <div className="ca-pagacombo__numeros">
          <Numeros numeros={numeros} clase="is-seleccionado" />
          <small>{t(`${mas > 0 ? `y ${mas} más. ` : ''}Sortea el ${fecha(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria)}`)}</small>
        </div>
      </section>
      <section className="ca-juegas" aria-labelledby="c6-juegas">
        <h2 id="c6-juegas" className="cc-h2">
          {t('Juegas por')}
        </h2>
        <FilasPremio premios={rifa.premios ?? []} />
      </section>
    </>
  );
}

/** El símbolo de Clover girando despacio, mientras se confirma o se lee algo. */
export const SimboloGirando = ({ tamano }: { tamano: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img className="ca-gira" src="/marca/clover_simbolo_mono_negro.svg" alt="" width={tamano} height={tamano} />
);

/** Una espera larga: el símbolo, qué pasa y qué puede hacer. */
export function EsperaCompra({ titulo, texto, children, atras, tituloCabecera }: { titulo: string; texto: string; children?: ReactNode; atras?: string | (() => void); tituloCabecera?: string }) {
  const t = useTx();
  const Titulo = tituloCabecera ? 'h2' : 'h1';
  return (
    <MarcoApp activa={null} centrada className="ca-espera" {...(tituloCabecera ? { titulo: tituloCabecera } : {})} {...(atras ? { atras } : {})}>
      <SimboloGirando tamano={72} />
      <div className="cc-titulo" role="status">
        <Titulo className="cc-h1">{t(titulo)}</Titulo>
        <p className="cc-suave">{t(texto)}</p>
      </div>
      {children}
    </MarcoApp>
  );
}
