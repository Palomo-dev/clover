'use client';

/** Las garantías de una rifa tal como las ven los compradores: cinco con número de autorización, o «Verificada por Clover». */
import type { ReactNode } from 'react';
import type { Rifa } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Icono, InsigniaVerificado } from '@clover/ui-web';
import { soloNumero } from './comprobante';
import { Nota, SIN_AUTORIZACION } from './piezas';

export interface FilaGarantia {
  clave: string;
  icono: NombreIcono;
  titulo: string;
  detalle?: string | undefined;
}

export function garantiasDe(rifa: Rifa, rifador?: string): FilaGarantia[] {
  const cinco = !!rifa.autorizacion;
  return [
    { clave: 'rifador', icono: 'perfil', titulo: 'Rifador verificado', detalle: rifador },
    { clave: 'premio', icono: 'premio', titulo: 'Premio verificado', detalle: 'Clover revisó la factura y el serial' },
    ...(cinco ? [{ clave: 'autorizacion', icono: 'autorizacion' as const, titulo: 'Rifa autorizada', detalle: rifa.autorizacion }] : []),
    ...(rifa.poliza?.vigente ? [{ clave: 'poliza', icono: 'poliza' as const, titulo: 'Póliza vigente', detalle: rifa.poliza.numero ? soloNumero(rifa.poliza.numero) : undefined }] : []),
    ...(cinco ? [{ clave: 'derechos', icono: 'derechos-pagados' as const, titulo: 'Derechos pagados', detalle: rifa.comprobanteDerechos ? soloNumero(rifa.comprobanteDerechos) : undefined }] : []),
  ];
}

/** La tarjeta con el nivel arriba y una fila por garantía. `alVer` vuelve botón la fila que tiene algo que mostrar. */
export function TarjetaGarantias({ rifa, rifador, alVer, pie }: { rifa: Rifa; rifador?: string; alVer?: { [clave: string]: () => void }; pie?: ReactNode }) {
  return (
    <div className="rw-c-tarjeta rw-c-garantias">
      <h3>
        <InsigniaVerificado tamano={24} decorativo />
        {rifa.autorizacion ? '5 garantías' : 'Verificada por Clover'}
      </h3>
      <ul>
        {garantiasDe(rifa, rifador).map((g) => {
          const ver = alVer?.[g.clave];
          const dentro = (
            <>
              <span className="cl-icono-caja">
                <Icono nombre={g.icono} />
              </span>
              <span className="rw-c-fila__texto">
                <b>{g.titulo}</b>
                {g.detalle ? <small>{g.detalle}</small> : null}
              </span>
              {ver ? <Icono nombre="adelante" tamano={20} /> : null}
            </>
          );
          return <li key={g.clave}>{ver ? <button type="button" onClick={ver}>{dentro}</button> : <div>{dentro}</div>}</li>;
        })}
      </ul>
      {rifa.autorizacion ? null : <Nota>{SIN_AUTORIZACION}</Nota>}
      {pie}
    </div>
  );
}
