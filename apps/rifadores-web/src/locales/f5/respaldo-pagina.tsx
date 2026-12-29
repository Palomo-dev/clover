'use client';

/**
 * `/rifas/…/respaldo` antes de publicar: el certificado como va a quedar y la firma del compromiso. Publicada, la página es
 * la de `locales/respaldo`. Estados: los de `PASO_DE_VARIANTE`.
 */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Respaldo } from '@clover/datos-rifadores';
import { Boton } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { AvisoFlotante, BarraAccion, EstadoCentrado } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { AVISOS_RESPALDO, CertificadoRespaldo, detalleRespaldo, DialogosRespaldo, LadoRespaldo, PASO_DE_VARIANTE, pendienteDe, type PasoRespaldo } from './respaldo';
import { Nota } from './piezas';
import { MarcoRevision, RevisionCargando, RevisionError } from './revision-marco';

export function RespaldoPorPublicar({ id }: { id: string }) {
  const variante = useVariante();
  const router = useRouter();
  const carga = useDatos(async (r) => {
    const [rifa, respaldo, rifador] = await Promise.all([r.obtenerRifa(id), r.obtenerRespaldo(id), r.obtenerRifador().catch(() => null)]);
    return { rifa, respaldo, rifador };
  }, [id]);
  const [paso, setPaso] = useState<PasoRespaldo | null>(PASO_DE_VARIANTE[variante] ?? null);
  const [nuevo, setNuevo] = useState<Respaldo | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (carga.estado === 'error') return <RevisionError reintentar={carga.recargar} titulo="Respaldo de entrega" />;
  if (!carga.datos) return <RevisionCargando titulo="Respaldo de entrega" />;
  const { rifa, rifador } = carga.datos;
  const respaldo = nuevo ?? carga.datos.respaldo;
  const volver = `/rifas/${encodeURIComponent(id)}/revision`;

  const falta = pendienteDe(respaldo);
  const accion =
    falta === 'firma' && respaldo?.puedeFirmar ? (
      <Boton variante="compra" onClick={() => setPaso('compromiso')}>
        Firmar el compromiso
      </Boton>
    ) : falta === 'tope' ? (
      <Boton onClick={() => setPaso(respaldo?.topePedido ? 'persona' : 'tope')}>Resolver el respaldo</Boton>
    ) : !falta && (rifa.estado === 'Aprobada' || rifa.estado === 'Autorizada') ? (
      <Boton onClick={() => router.push(volver)}>Ir a publicar</Boton>
    ) : null;

  const capas = respaldo ? (
    <>
      <DialogosRespaldo
        rifa={rifa}
        respaldo={respaldo}
        rifador={rifador}
        paso={paso}
        variante={variante}
        alPaso={setPaso}
        alCambiar={(r, que) => {
          setNuevo(r);
          if (que !== 'persona') setAviso(AVISOS_RESPALDO[que]);
        }}
      />
      {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso(null)} /> : null}
    </>
  ) : null;

  const cuerpo = !respaldo ? (
    <EstadoCentrado nivel={2} icono="poliza" titulo="Esta rifa no lleva el respaldo de Clover" texto="La entrega del premio la cubre la póliza de una aseguradora." acciones={<Boton onClick={() => router.push(volver)}>Volver a la rifa</Boton>} />
  ) : (
    <>
      <div className="rw-rc-pagina">
        <div>
          <CertificadoRespaldo rifa={rifa} respaldo={respaldo} rifador={rifador?.nombre} />
          {falta === 'poliza' || respaldo.cumple === 'poliza' ? <Nota>{`${detalleRespaldo(respaldo)}. Con una póliza no hace falta el respaldo de Clover.`}</Nota> : null}
          {accion || (respaldo.puedeSubirPoliza && falta === 'firma') ? (
            <div className="rw-r-acciones">
              <span className="rw-solo-escritorio">{accion}</span>
              {respaldo.puedeSubirPoliza && falta === 'firma' ? (
                <Boton variante="secundario" onClick={() => setPaso('poliza')}>
                  Tengo una póliza
                </Boton>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="rw-r-lado">
          <LadoRespaldo respaldo={respaldo} {...(respaldo.topeSuperado ? {} : { alVerCompromiso: () => setPaso('compromiso') })} />
        </div>
      </div>
      {accion ? (
        <div className="rw-p-solo-barra">
          <BarraAccion accion={accion} etiqueta="Qué sigue" />
        </div>
      ) : null}
    </>
  );

  return (
    <MarcoRevision rifa={rifa} estado={{ tono: 'pendiente', texto: rifa.estado }} atras={volver} titulo="Respaldo de entrega" capas={capas}>
      {cuerpo}
    </MarcoRevision>
  );
}
