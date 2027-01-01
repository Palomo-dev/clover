'use client';

/** Las filas y tarjetas del buscador: rifadores y rifas con lo buscado resaltado. Los nombres salen como los publicaron. */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { detalleDeRifa, detalleDeRifador, pesos, resaltar, type RifadorHallado, type RifaHallada } from '@clover/datos-compradores';
import { Avatar, Logo, Verificado, useIdioma } from '@clover/ui-web';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Icono, type NombreIcono } from '../basicos';
import { AvisoFlotante } from '../kit/flotantes';
import { FotoRifa } from '../kit/rifa';

export function Marcado({ texto, palabras }: { texto: string; palabras: readonly string[] }) {
  return <>{resaltar(texto, palabras).map((p, i) => (p.marcado ? <mark key={i}>{p.texto}</mark> : p.texto))}</>;
}

export function GrupoBuscar({ titulo, accion, children }: { titulo: string; accion?: ReactNode; children: ReactNode }) {
  return (
    <section className="cw-bq-grupo">
      <div className="cw-bq-grupo__cabeza">
        <h2>{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

export const Lista = ({ children }: { children: ReactNode }) => <ul className="cw-bq-lista">{children}</ul>;

const Nombre = ({ r, palabras }: { r: RifadorHallado; palabras: readonly string[] }) => (
  <b>
    <Marcado texto={r.nombre} palabras={palabras} />
    {r.verificado && <Verificado soloIcono />}
  </b>
);

export function FilaRifador({ r, palabras, alAbrir, seguir }: { r: RifadorHallado; palabras: readonly string[]; alAbrir?: () => void; /** Con el botón de seguir en vez de cuántas rifas tiene (los resultados en celular). */ seguir?: ReactNode }) {
  const { t } = useIdioma();
  const cuantas = t(r.rifasEnVenta === 1 ? '1 rifa' : `${r.rifasEnVenta} rifas`);
  return (
    <li {...(seguir ? { className: 'cw-bq-sigue' } : {})}>
      <Link className="cw-bq-fila" href={`/rifadores/${r.id}`} onClick={alAbrir}>
        <Avatar nombre={r.nombre} iniciales={r.iniciales} {...(r.foto ? { imagen: r.foto } : {})} rifador decorativo />
        <span className="cw-bq-fila__texto">
          <Nombre r={r} palabras={palabras} />
          <small>
            <Marcado texto={detalleDeRifador(r)} palabras={palabras} />
          </small>
        </span>
        {seguir ? null : r.rifasEnVenta ? (
          <span className="cw-bq-cuantas">
            <b>{cuantas.match(/^\d+/)?.[0]}</b>
            {cuantas.replace(/^\d+/, '')}
          </span>
        ) : (
          <span className="cw-bq-cuantas is-no">{t('Sin rifas hoy')}</span>
        )}
      </Link>
      {seguir}
    </li>
  );
}

export function FilaRifa({ r, palabras, alAbrir }: { r: RifaHallada; palabras: readonly string[]; alAbrir?: () => void }) {
  const { t } = useIdioma();
  return (
    <li>
      <Link className="cw-bq-fila" href={`/rifas/${r.id}`} onClick={alAbrir}>
        <span className="cw-bq-mini">
          <FotoRifa rifa={r} chica />
        </span>
        <span className="cw-bq-fila__texto">
          <b>
            <Marcado texto={r.nombre} palabras={palabras} />
          </b>
          <small>
            <Marcado texto={r.rifadorNombre} palabras={palabras} />
          </small>
          <small>
            <Marcado texto={t(detalleDeRifa(r, palabras))} palabras={palabras} />
          </small>
        </span>
        <span className="cw-bq-precio">
          <b>{t(pesos(r.precioBoleto, r.moneda))}</b>
          {t('por boleto')}
        </span>
      </Link>
    </li>
  );
}

/** Al buscar por código: la rifa en grande. */
export function RifaPorCodigo({ r, alAbrir }: { r: RifaHallada; alAbrir?: () => void }) {
  const { t } = useIdioma();
  const enVenta = r.estado === 'en_venta';
  return (
    <article className="cw-bq-uno cw-bq-uno--rifa">
      <div className="cw-bq-uno__foto">
        <FotoRifa rifa={r} />
      </div>
      <div className="cw-bq-uno__datos">
        <h3>{r.nombre}</h3>
        <p>{[r.rifadorNombre, enVenta ? r.loteria && t(r.loteria) : t(r.estadoTexto)].filter(Boolean).join(' · ')}</p>
        <div className="cw-bq-uno__valor">
          <p>
            <b>{t(pesos(r.precioBoleto, r.moneda))}</b> {t('por boleto')}
          </p>
          <Link className="cl-btn cl-btn--compra" href={`/rifas/${r.id}`} onClick={alAbrir}>
            {t('Ver la rifa')}
          </Link>
        </div>
      </div>
    </article>
  );
}

/** Se ve de una vez; si no se guarda, vuelve atrás. Sin cuenta queda en este navegador. */
export function BotonSeguir({ r, alSeguir, grande }: { r: RifadorHallado; alSeguir: (id: string, si: boolean) => void; grande?: boolean }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const { comprador, refrescar } = useSesion();
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState(false);
  const si = r.loSigo;
  const cambiar = async () => {
    if (ocupado) return;
    setOcupado(true);
    alSeguir(r.id, !si);
    try {
      await repo.seguir(r.id, !si);
      if (comprador) void refrescar();
    } catch {
      alSeguir(r.id, si);
      setFallo(true);
    } finally {
      setOcupado(false);
    }
  };
  const texto = t(si ? 'Siguiendo' : 'Seguir');
  return (
    <>
      <button type="button" className={`cl-btn${grande && !si ? '' : ' cl-btn--secundario'}${grande ? '' : ' cl-btn--compacto'}`} aria-pressed={si} aria-label={`${texto}, ${r.nombre}`} onClick={() => void cambiar()}>
        {(si || grande) && <Icono nombre={si ? 'check' : 'seguir'} />}
        {texto}
      </button>
      {fallo && <AvisoFlotante icono="alerta" texto={t('No pudimos guardar el cambio. Inténtalo de nuevo.')} alCerrar={() => setFallo(false)} />}
    </>
  );
}

/** El único rifador hallado, que hoy no tiene rifas: se le puede seguir. */
export function RifadorSinRifas({ r, alSeguir, alAbrir }: { r: RifadorHallado; alSeguir: (id: string, si: boolean) => void; alAbrir?: () => void }) {
  const { t } = useIdioma();
  return (
    <div className="cw-bq-uno">
      <div className="cw-bq-uno__quien">
        <Avatar nombre={r.nombre} iniciales={r.iniciales} {...(r.foto ? { imagen: r.foto } : {})} rifador tamano={72} decorativo />
        <div>
          <h3>
            {r.nombre}
            {r.verificado && <Verificado soloIcono />}
          </h3>
          <p>{detalleDeRifador(r)}</p>
          <p>{t('Hoy no tiene rifas en venta')}</p>
        </div>
      </div>
      <div className="cw-bq-uno__botones">
        <BotonSeguir r={r} alSeguir={alSeguir} grande />
        <Link className="cl-btn cl-btn--secundario" href={`/rifadores/${r.id}`} onClick={alAbrir}>
          {t('Ver perfil')}
        </Link>
      </div>
      <p>{t(r.loSigo ? 'Te avisamos cuando publique una rifa.' : 'Si sigues a este rifador, te avisamos cuando publique una rifa.')}</p>
    </div>
  );
}

/** En la página de resultados: cada rifador en su tarjeta, para seguirlo de una vez. */
export function TarjetaRifador({ r, alSeguir }: { r: RifadorHallado; alSeguir: (id: string, si: boolean) => void }) {
  const { t } = useIdioma();
  const cuantas = r.rifasEnVenta ? t(r.rifasEnVenta === 1 ? '1 rifa' : `${r.rifasEnVenta} rifas`) : t('Sin rifas hoy');
  return (
    <li className="cw-bq-tarjeta">
      <Link href={`/rifadores/${r.id}`}>
        <Avatar nombre={r.nombre} iniciales={r.iniciales} {...(r.foto ? { imagen: r.foto } : {})} rifador decorativo />
        <span className="cw-bq-fila__texto">
          <Nombre r={r} palabras={[]} />
          <small>{[r.ciudad, cuantas].filter(Boolean).join(' · ')}</small>
        </span>
      </Link>
      <BotonSeguir r={r} alSeguir={alSeguir} />
    </li>
  );
}

export function NotaBuscar({ icono, alerta, children }: { icono: NombreIcono; alerta?: boolean; children: ReactNode }) {
  return (
    <div className={`cw-bq-nota${alerta ? ' is-alerta' : ''}`} {...(alerta ? { role: 'status' } : {})}>
      <Icono nombre={icono} tam={20} />
      <p>{children}</p>
    </div>
  );
}

export function NotaSinConexion() {
  const { t } = useIdioma();
  return (
    <NotaBuscar icono="sin-red" alerta>
      <b>{t('Sin conexión.')}</b> {t('Buscamos en lo último que cargó. Los precios y boletos pueden haber cambiado.')}
    </NotaBuscar>
  );
}

/** «Mostramos resultados de lavadora», cuando se arregló una letra. */
export function NotaCorregido({ corregido }: { corregido: string }) {
  const { t } = useIdioma();
  return (
    <NotaBuscar icono="info">
      {t('Mostramos resultados de')} <b>{corregido}</b>
    </NotaBuscar>
  );
}

export function Huesos({ filas }: { filas: number }) {
  return (
    <ul className="cw-bq-lista" aria-hidden="true">
      {Array.from({ length: filas }, (_, i) => (
        <li key={i} className="cw-bq-fila cw-bq-hueso">
          <span className="cl-esqueleto" />
          <span>
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function PreguntarAsistente({ href, alAbrir, titulo = '¿No es la que buscas?', nivel: Titulo = 'h2' }: { href: string; alAbrir?: () => void; titulo?: string; nivel?: 'h2' | 'h3' }) {
  const { t } = useIdioma();
  return (
    <div className="cw-c1__no-es">
      <span className="cw-c1__no-es-simbolo">
        <Logo variante="simbolo_negativo_sinfondo" alto={28} alt="" />
      </span>
      <div>
        <Titulo>{t(titulo)}</Titulo>
        <p>{t('Cuéntale al Asistente qué premio quieres.')}</p>
      </div>
      <Link className="cl-btn cl-btn--secundario" href={href} onClick={alAbrir}>
        {t('Preguntarle')}
      </Link>
    </div>
  );
}
