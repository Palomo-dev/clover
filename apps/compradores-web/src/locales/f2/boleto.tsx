'use client';

/**
 * Boleto digital (pág. 23 del manual): cuerpo negro con la cuadrícula 2 × 2 y talón con número, QR y código.
 * Vertical en la vista previa de C9 y en celular; horizontal en C10 (escritorio).
 */
import type { ReactNode } from 'react';
import { fecha, hora, pesos, type Boleto, type Rifa } from '@clover/datos-compradores';
import { Firma, Icono, TEXTO_RESPONSABLE } from '@/locales';
import { ensayo } from '@/datos/proveedor';
import { codigoVisible } from '@/locales/f1/boleto';
import { Qr } from './piezas';

export function BoletoGrande({
  boleto,
  rifa,
  horizontal,
  alAmpliarQr,
  talon,
}: {
  boleto: Pick<Boleto, 'numero' | 'titular' | 'valor' | 'codigo' | 'codigoCorto' | 'estado'>;
  rifa: Pick<Rifa, 'nombre' | 'fechaSorteo' | 'loteria'>;
  horizontal?: boolean;
  /** Clic en el QR: lo amplía en un diálogo (C10). */
  alAmpliarQr?: () => void;
  /** Línea extra al pie del talón: el estado del sello público (TC1). */
  talon?: ReactNode;
}) {
  const qr = <Qr etiqueta={`Código QR del boleto ${boleto.numero}`} />;
  return (
    <article
      className={`cl-boleto${horizontal ? ' cl-boleto--horizontal cw-f2-boleto-h' : ''}`}
      aria-label={`Boleto ${boleto.numero} de la rifa ${rifa.nombre}`}
    >
      <div className="cl-boleto__cuerpo">
        <div className="cl-boleto__cabeza">
          <Firma negativo />
          <span className="cl-boleto__rotulo">Boleto digital</span>
        </div>
        <h2 className="cl-boleto__rifa">{rifa.nombre}</h2>
        <dl className="cl-boleto__datos">
          <div>
            <dt>Sorteo</dt>
            <dd>
              {fecha(rifa.fechaSorteo)} · {hora(rifa.fechaSorteo)}
            </dd>
          </div>
          <div>
            <dt>Lotería</dt>
            <dd>{rifa.loteria}</dd>
          </div>
          <div>
            <dt>Valor</dt>
            <dd>{pesos(boleto.valor)}</dd>
          </div>
          <div>
            <dt>Titular</dt>
            <dd>{boleto.titular}</dd>
          </div>
        </dl>
        <p className="cl-boleto__legal">{TEXTO_RESPONSABLE}</p>
      </div>
      <div className="cl-boleto__talon">
        {boleto.estado === 'ganador' && (
          <span className="cl-etiqueta cl-etiqueta--ganador">
            <Icono nombre="ganador" />
            Ganador
          </span>
        )}
        <span className="cl-boleto__rotulo" style={{ color: 'var(--cl-color-neutro-600)' }}>
          Número
        </span>
        <span className="cl-boleto__numero">{boleto.numero}</span>
        {alAmpliarQr ? (
          <button className="cw-f2-qr-boton" type="button" aria-label={`Ampliar el código QR del boleto ${boleto.numero}`} onClick={alAmpliarQr}>
            {qr}
          </button>
        ) : (
          qr
        )}
        <span className="cl-boleto__verificacion">
          <Icono nombre="verificado" tam={16} />
          Código de verificación
        </span>
        {/* El talón lleva el código corto; en ensayo, con «ENSAYO-» delante (comp/f1, banda de ensayo). */}
        <span className="cl-boleto__codigo">{codigoVisible(boleto.codigoCorto ?? boleto.codigo, ensayo)}</span>
        {talon}
      </div>
    </article>
  );
}

/** Silueta del boleto mientras carga (cuerpo gris 900, talón gris 100). */
export function SiluetaBoleto({ horizontal }: { horizontal?: boolean }) {
  return (
    <div className={`cw-f2-silueta${horizontal ? ' cw-f2-silueta--h' : ''}`} aria-hidden="true">
      <div className="cw-f2-silueta__cuerpo" />
      <div className="cw-f2-silueta__talon" />
    </div>
  );
}

/**
 * «Guardar imagen» (adaptado): dibuja el boleto horizontal en un lienzo y lo descarga como PNG.
 * Todo pasa en el navegador.
 */
export async function descargarBoleto(
  boleto: Pick<Boleto, 'numero' | 'titular' | 'valor' | 'codigo' | 'codigoCorto'>,
  rifa: Pick<Rifa, 'nombre' | 'fechaSorteo' | 'loteria'>,
): Promise<void> {
  const e = 2;
  const ancho = 680;
  const alto = 300;
  const talon = 196;
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho * e;
  lienzo.height = alto * e;
  const c = lienzo.getContext('2d');
  if (!c) return;
  c.scale(e, e);
  const sans = 'Geist, system-ui, sans-serif';
  const mono = '"Geist Mono", ui-monospace, monospace';
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 0, ancho, alto);
  c.fillStyle = '#000000';
  c.beginPath();
  c.roundRect(0, 0, ancho - talon, alto, [16, 0, 0, 16]);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,.64)';
  c.font = `500 12px ${mono}`;
  c.fillText('BOLETO DIGITAL', 24, 36);
  c.fillStyle = '#FFFFFF';
  c.font = `600 24px ${sans}`;
  c.fillText(rifa.nombre, 24, 84);
  const datos: [string, string][] = [
    ['SORTEO', `${fecha(rifa.fechaSorteo)} · ${hora(rifa.fechaSorteo)}`],
    ['LOTERÍA', rifa.loteria],
    ['VALOR', pesos(boleto.valor)],
    ['TITULAR', boleto.titular],
  ];
  datos.forEach(([r, v], i) => {
    const x = 24 + (i % 2) * 220;
    const y = 128 + Math.floor(i / 2) * 52;
    c.fillStyle = 'rgba(255,255,255,.64)';
    c.font = `500 12px ${mono}`;
    c.fillText(r, x, y);
    c.fillStyle = '#FFFFFF';
    c.font = `500 14px ${mono}`;
    c.fillText(v, x, y + 20);
  });
  c.fillStyle = 'rgba(255,255,255,.64)';
  c.font = `500 12px ${mono}`;
  c.fillText(TEXTO_RESPONSABLE, 24, alto - 24);
  const x0 = ancho - talon;
  const centro = x0 + talon / 2;
  c.textAlign = 'center';
  c.fillStyle = '#525252';
  c.fillText('NÚMERO', centro, 36);
  c.fillStyle = '#000000';
  c.font = `500 32px ${mono}`;
  c.fillText(boleto.numero, centro, 72);
  await new Promise<void>((listo) => {
    const img = new Image();
    img.onload = () => {
      c.drawImage(img, centro - 56, 88, 112, 112);
      listo();
    };
    img.onerror = () => listo();
    img.src = '/qr-marcador.svg';
  });
  c.fillStyle = '#00804A';
  c.font = `500 10px ${mono}`;
  c.fillText('CÓDIGO DE VERIFICACIÓN', centro, 226);
  c.fillStyle = '#000000';
  c.font = `500 14px ${mono}`;
  c.fillText(codigoVisible(boleto.codigoCorto ?? boleto.codigo, ensayo), centro, 250);
  const enlace = document.createElement('a');
  enlace.download = `boleto-${boleto.numero}.png`;
  enlace.href = lienzo.toDataURL('image/png');
  enlace.click();
}
