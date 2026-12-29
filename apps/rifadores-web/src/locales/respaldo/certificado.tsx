/** El certificado del respaldo de entrega: igual en la página del rifador, en el PDF y en el verificador público. */
import type { ReactNode } from 'react';
import { formatearFecha, formatearPesos, type CertificadoRespaldo } from '@clover/datos-rifadores';
import { Etiqueta, Logo, Qr, type TonoEtiqueta } from '@clover/ui-web';

const TONO: Record<CertificadoRespaldo['estado'], TonoEtiqueta> = { activo: 'ganador', en_uso: 'activa', cerrado: 'neutra', anulado: 'alerta' };
const CORTO: Record<CertificadoRespaldo['estado'], string> = { activo: 'Activo', en_uso: 'En uso', cerrado: 'Cerrado', anulado: 'Anulado' };

export const enlaceDe = (c: Pick<CertificadoRespaldo, 'enlace'>) => `https://${c.enlace}`;

export function Certificado({ c }: { c: CertificadoRespaldo }) {
  const filas: [string, ReactNode, boolean?][] = [
    [
      'Rifa',
      <>
        {c.premio} · <span className="rw-cert__codigo">{c.rifaId}</span>
      </>,
    ],
    ...(c.rifador ? ([['Rifador', c.rifador]] as [string, string][]) : []),
    ['Cubre hasta', formatearPesos(c.cubreHasta), true],
    ['Vale desde', formatearFecha(c.emitido.slice(0, 10))],
    ['Hasta', 'El acta de entrega firmada'],
  ];
  return (
    <section className="rw-cert" aria-label={`Respaldo de entrega ${c.codigo}`}>
      <div className="rw-cert__alto">
        <p className="rw-cert__marca">
          <Logo variante="horizontal_negativo_sinfondo" alto={40} />
          <Etiqueta tono={TONO[c.estado]}>{CORTO[c.estado]}</Etiqueta>
        </p>
        <p className="rw-cert__nombre">Respaldo de entrega</p>
        <strong>{c.codigo}</strong>
      </div>
      <div className="rw-cert__datos">
        <dl className="rw-g-renglones">
          {filas.map(([k, v, grande]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd className={grande ? 'is-grande' : undefined}>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="rw-cert__qr">
          <Qr valor={enlaceDe(c)} etiqueta={`Código QR para verificar ${c.codigo}`} />
          <span>{c.enlace}</span>
        </p>
      </div>
      <p className="rw-cert__pie">Clover S.A.S. responde ante quien gane si el rifador no entrega el premio. No es un seguro ni una póliza.</p>
    </section>
  );
}
