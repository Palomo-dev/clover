'use client';

/**
 * Boleto (pág. 23 del manual): horizontal en escritorio y vertical en celular (C7).
 * El número va con todas las cifras de la rifa, tal como lo guarda el repositorio.
 */
import Image from 'next/image';
import type { ReactNode } from 'react';
import { fechaHora, pesos, type Boleto, type Rifa } from '@clover/datos-compradores';
import { Icono, TEXTO_RESPONSABLE } from '@/locales';

/** Código que se muestra: en ensayo lleva «ENSAYO-», salvo que ya lo traiga (la API lo envía con el prefijo). */
export function codigoVisible(codigo: string, ensayo?: boolean): string {
  return ensayo && !codigo.startsWith('ENSAYO-') ? `ENSAYO-${codigo}` : codigo;
}

export function BoletoDigital({
  boleto,
  rifa,
  vertical,
  ensayo,
  talon,
}: {
  boleto: Boleto;
  rifa: Rifa;
  vertical?: boolean;
  ensayo?: boolean;
  /** Línea extra al pie del talón: el estado del sello público (TC1). */
  talon?: ReactNode;
}) {
  const codigo = codigoVisible(boleto.codigoCorto ?? boleto.codigo, ensayo);
  return (
    <article
      className={`cl-boleto ${vertical ? 'cw-f1-boleto-v' : 'cw-f1-boleto-h'}${boleto.numero.length > 4 ? ' is-5-cifras' : ''}`}
      aria-label={`Boleto ${boleto.numero} de la rifa ${rifa.nombre}`}
    >
      <div className="cl-boleto__cuerpo">
        <div className="cl-boleto__cabeza">
          <Image src="/marca/clover_horizontal_negativo_sinfondo.svg" alt="Clover" width={136} height={40} unoptimized />
          <span className="cl-boleto__rotulo">{ensayo ? 'Boleto de ensayo' : 'Boleto digital'}</span>
        </div>
        <h2 className="cl-boleto__rifa" style={{ marginTop: vertical ? 24 : 32 }}>
          {rifa.nombre}
        </h2>
        <p className="cl-oculto">Número {boleto.numero}</p>
        <dl className="cl-boleto__datos" style={{ marginTop: 24 }}>
          <div>
            <dt>Sorteo</dt>
            <dd>{fechaHora(rifa.fechaSorteo)}</dd>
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
        <span className="cl-boleto__rotulo" style={{ color: 'var(--cl-color-texto-secundario)' }} aria-hidden="true">
          Número
        </span>
        <span className="cl-boleto__numero" aria-hidden="true">
          {boleto.numero}
        </span>
        <Image className="cw-f1-qr cw-f1-m12" src="/qr-marcador.svg" alt={`Código QR del boleto ${boleto.numero}`} width={120} height={120} unoptimized />
        <span className="cl-boleto__verificacion cw-f1-m12">
          <Icono nombre="verificado" tam={16} />
          Código de verificación
        </span>
        <span className="cl-boleto__codigo cw-f1-m2">{codigo}</span>
        {talon}
      </div>
    </article>
  );
}

/** Dibuja el boleto en un PNG sencillo (cuerpo negro y talón blanco) para «Guardar imagen». */
export async function boletoPng(boleto: Boleto, rifa: Rifa, ensayo?: boolean): Promise<Blob | null> {
  const c = document.createElement('canvas');
  c.width = 1584;
  c.height = 672;
  const g = c.getContext('2d');
  if (!g) return null;
  const mono = '"Geist Mono", ui-monospace, monospace';
  const sans = '"Geist", system-ui, sans-serif';
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000000';
  g.fillRect(0, 0, 1104, 672);
  g.fillStyle = '#FFFFFF';
  g.font = `600 40px ${sans}`;
  g.fillText('Clover', 64, 104);
  g.fillStyle = '#A3A3A3';
  g.font = `500 24px ${mono}`;
  g.fillText(ensayo ? 'BOLETO DE ENSAYO' : 'BOLETO DIGITAL', 760, 104);
  g.fillStyle = '#FFFFFF';
  g.font = `600 56px ${sans}`;
  g.fillText(rifa.nombre, 64, 232);
  const datos: [string, string][] = [
    ['SORTEO', fechaHora(rifa.fechaSorteo)],
    ['LOTERÍA', rifa.loteria],
    ['VALOR', pesos(boleto.valor)],
    ['TITULAR', boleto.titular],
  ];
  datos.forEach(([r, v], i) => {
    const x = 64 + (i % 2) * 488;
    const y = 320 + Math.floor(i / 2) * 104;
    g.fillStyle = '#A3A3A3';
    g.font = `500 24px ${mono}`;
    g.fillText(r, x, y);
    g.fillStyle = '#FFFFFF';
    g.font = `500 28px ${mono}`;
    g.fillText(v, x, y + 40);
  });
  g.fillStyle = '#A3A3A3';
  g.font = `500 24px ${mono}`;
  g.fillText(TEXTO_RESPONSABLE, 64, 608);
  g.fillStyle = '#5E5E5E';
  g.textAlign = 'center';
  g.fillText('NÚMERO', 1344, 200);
  g.fillStyle = '#000000';
  g.font = `500 80px ${mono}`;
  g.fillText(boleto.numero, 1344, 300);
  g.fillStyle = '#00804A';
  g.font = `500 24px ${mono}`;
  g.fillText('CÓDIGO DE VERIFICACIÓN', 1344, 420);
  g.fillStyle = '#000000';
  g.font = `500 28px ${mono}`;
  g.fillText(codigoVisible(boleto.codigoCorto ?? boleto.codigo, ensayo), 1344, 470);
  return new Promise((ok) => c.toBlob((b) => ok(b), 'image/png'));
}

export function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
