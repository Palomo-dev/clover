'use client';

/**
 * Respaldo de entrega Clover (tableros Respaldo, RespaldoPdf y RespaldoReal*): el certificado, la hoja del
 * documento y la respuesta del verificador. Nunca se llama seguro ni póliza: es un compromiso de Clover S.A.S.
 * Estilos en `src/estilos/tanda2-compra.css`.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { fecha, fechaHora, pesos, type RespaldoPublico, type Rifa } from '@clover/datos-compradores';
import { Etiqueta, FRASE_SIN_AUTORIZACION, Icono, InsigniaVerificado } from '@clover/ui-web';
import { FotoRifa } from '@/locales/kit/rifa';
import { Cuadro, Datos } from '@/locales/f2/comunes';
import { QrEnlace } from './qr';

export const NO_ES_SEGURO = 'No es un seguro ni una póliza. Es un compromiso de Clover S.A.S.';

const ESTADO: Record<RespaldoPublico['estado'], string> = { activo: 'Activo', en_uso: 'En uso', cerrado: 'Cerrado', anulado: 'Anulado' };
export const estadoRespaldo = (r: Pick<RespaldoPublico, 'estado'>) => ESTADO[r.estado];

export const rutaRespaldo = (codigo: string) => `/respaldos/${encodeURIComponent(codigo)}`;
export const rutaDocumentoRespaldo = (codigo: string) => `${rutaRespaldo(codigo)}/documento`;
/** Lo que se escribe a mano si el QR no se puede leer: «goclover.app/rc/00142». */
export const enlaceRespaldo = (r: Pick<RespaldoPublico, 'codigo' | 'enlace'>) => r.enlace ?? `goclover.app/rc/${r.codigo.replace(/^RC-/, '')}`;

/** «RC-00142», «rc 142», «RC00142». Los códigos de boleto empiezan por CLV. */
export const esCodigoRespaldo = (codigo: string) => /^\s*RC[-\s]?\d/i.test(codigo);

/** «MT-03» no se corta en el guion al cambiar de renglón. */
const sinPartir = (texto: string) => texto.replace(/(\S)-(?=\S)/g, '$1-\u2060');

/** Saca el código de lo que trae un QR: «https://goclover.app/rc/00142» o «RC-00142». */
export function respaldoDeQr(texto: string): string | null {
  const m = texto.match(/\/rc\/(?:rc-)?(\d{1,8})\b/i) ?? texto.match(/\bRC-(\d{1,8})\b/i);
  return m?.[1] ? `RC-${m[1].padStart(5, '0')}` : null;
}

/** El certificado: sello, estado, código grande y lo que cubre. */
export function Certificado({ r, titulo = 'h2' }: { r: RespaldoPublico; titulo?: 'h1' | 'h2' | 'h3' }) {
  const Titulo = titulo;
  return (
    <section className={`cw-cert cw-cert--${r.estado}`} aria-label={`Respaldo de entrega ${r.codigo}`}>
      <div className="cw-cert__cabeza">
        <InsigniaVerificado tamano={40} decorativo />
        <Etiqueta tono="exito" className="cw-cert__estado">
          {estadoRespaldo(r)}
        </Etiqueta>
      </div>
      <Titulo>
        <small>Respaldo de entrega Clover</small>
        <span>{r.codigo}</span>
      </Titulo>
      <dl>
        <div>
          <dt>Premio</dt>
          <dd>{sinPartir(r.rifa.premio)}</dd>
        </div>
        <div>
          <dt>Cubre hasta</dt>
          <dd>{pesos(r.cubreHasta)}</dd>
        </div>
        <div className="cw-cert__rifador">
          <dt>Rifador</dt>
          <dd>{r.rifador}</dd>
        </div>
      </dl>
    </section>
  );
}

/** Filas con icono, título y explicación. */
export function FilasQue({ filas }: { filas: readonly (readonly [NombreIcono, string, string?])[] }) {
  return (
    <ul className="cw-tarjeta cw-que__filas cw-respaldo__filas">
      {filas.map(([icono, titulo, texto]) => (
        <li key={titulo}>
          <Cuadro icono={icono} />
          <span>
            <b>{titulo}</b>
            {texto && <small>{texto}</small>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** La hoja del documento, igual a la que se descarga. */
export function HojaRespaldo({ r, logo }: { r: RespaldoPublico; logo: ReactNode }) {
  const enlace = enlaceRespaldo(r);
  return (
    <article className="cw-hoja-rc" aria-labelledby="hoja-respaldo">
      <div className="cw-hoja-rc__logo">{logo}</div>
      <h1 id="hoja-respaldo">Respaldo de entrega</h1>
      <p className="cw-hoja-rc__que">{r.texto}</p>
      <Datos
        columnas={3}
        datos={[
          ['Código', r.codigo],
          ['Emitido', fecha(r.emitido)],
          ['Estado', estadoRespaldo(r)],
          ['Premio', sinPartir(r.rifa.premio)],
          ['Cubre hasta', pesos(r.cubreHasta)],
          ['Rifador', r.rifador],
        ]}
      />
      {r.rifa.premios.length > 1 && (
        <p className="cw-hoja-rc__premios">
          <b>Los {r.rifa.premios.length} premios:</b> {r.rifa.premios.join(' · ')}
        </p>
      )}
      <div className="cw-hoja-rc__qr">
        <QrEnlace enlace={`https://${enlace}`} etiqueta={`Código QR de ${enlace}`} />
        <p>Escanéalo para comprobar que sigue activo, o entra a {enlace}</p>
      </div>
      <p className="cw-hoja-rc__nota">{r.aviso || `${NO_ES_SEGURO} ${FRASE_SIN_AUTORIZACION}`}</p>
    </article>
  );
}

const CABEZA: Record<RespaldoPublico['estado'], { titulo: string; texto: (r: RespaldoPublico, consultado: Date) => string; icono?: NombreIcono }> = {
  activo: { titulo: 'Es real y está activo', texto: (_, c) => `Consultado el ${fechaHora(c)}` },
  en_uso: { titulo: 'Clover está respondiendo', texto: (r) => `El rifador no entregó en ${r.diasEntrega} días`, icono: 'verificado' },
  cerrado: { titulo: 'Cerrado: premio entregado', texto: (r, c) => (r.entregadoEn ? `Se entregó el ${fecha(r.entregadoEn)}` : `Consultado el ${fechaHora(c)}`) },
  anulado: { titulo: 'Está anulado', texto: () => 'Este respaldo ya no cubre ninguna rifa', icono: 'cerrar' },
};

/** La respuesta del verificador para un respaldo que existe. */
export function RespaldoReal({ r, rifa, consultado }: { r: RespaldoPublico; rifa?: Rifa | undefined; consultado: Date }) {
  const c = CABEZA[r.estado];
  return (
    <section className={`cw-respuesta cw-rc-real cw-rc-real--${r.estado}`} aria-labelledby="respaldo-real">
      <header>
        {c.icono ? <Cuadro icono={c.icono} tono="negro" className="cw-rc-real__cuadro" /> : <InsigniaVerificado tamano={40} decorativo className="cw-respuesta__insignia" />}
        <Cuadro icono={c.icono ?? 'check'} className="cw-rc-real__celular" />
        <div>
          <h2 id="respaldo-real" tabIndex={-1}>
            {c.titulo}
          </h2>
          <p>{c.texto(r, consultado)}</p>
        </div>
      </header>
      <div className="cw-respuesta__cuerpo">
        <Certificado r={r} titulo="h3" />
        <div className="cw-rc-real__datos">
          <Link className="cw-rc-real__rifa" href={`/rifas/${r.rifa.id}`}>
            {rifa && (
              <span className="cw-rc-real__foto">
                <FotoRifa rifa={rifa} />
              </span>
            )}
            <span>
              <b>{r.rifa.premio}</b>
              <small>{r.rifador}</small>
            </span>
            <Icono nombre="adelante" tamano={20} />
          </Link>
          <Datos
            datos={[
              ['Emitido', fecha(r.emitido)],
              r.fechaSorteo && ['Sorteo', fecha(r.fechaSorteo)],
              r.enUsoDesde && r.estado === 'en_uso' && ['En uso desde', fecha(r.enUsoDesde)],
              r.entregadoEn && r.estado === 'cerrado' && ['Entregado', fecha(r.entregadoEn)],
            ]}
          />
        </div>
        <p className="cw-rc-real__nota">{NO_ES_SEGURO}</p>
        <div className="cw-respuesta__acciones">
          <Link className="cl-btn cw-rc-real__ver" href={`/rifas/${r.rifa.id}`}>
            Ver la rifa
          </Link>
          <Link className="cl-btn cl-btn--secundario" href={rutaDocumentoRespaldo(r.codigo)}>
            <Icono nombre="documento" />
            Ver el documento
          </Link>
        </div>
      </div>
    </section>
  );
}
