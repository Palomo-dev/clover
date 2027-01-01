'use client';

/** Respaldo de entrega Clover (tablero Respaldo): qué es, qué cubre y de dónde sale la plata. `/respaldos/RC-00142`. */
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ErrorDatos } from '@clover/datos-compradores';
import { BotonIcono, Icono } from '@clover/ui-web';
import { Marco, Migas, Pagina } from '@/locales';
import { Cargando, EstadoCentrado, EstadoErrorCarga } from '@/locales/kit';
import { useConsulta } from '@/datos/consulta';
import { Franja, useCompartirEnlace } from '@/locales/f2/comunes';
import { RespaldoCelular } from '@/locales/compra2026/respaldo-celular';
import { EsperandoCelular, NoCargoCelular, PantallaRegalo } from '@/locales/cuenta2026/regalo-celular';
import { useCelular } from '@/locales/f2/celular';
import { RespaldoNoExiste } from '@/locales/f2/verificador-celular';
import { Certificado, FilasQue, NO_ES_SEGURO, rutaDocumentoRespaldo } from '@/locales/compra2026/respaldo';

export default function PaginaRespaldo() {
  const codigo = decodeURIComponent(useParams<{ codigo: string }>().codigo);
  const consulta = useConsulta(async (repo) => {
    try {
      return await repo.respaldo(codigo);
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return null;
      throw e;
    }
  }, [codigo]);
  const r = consulta.estado === 'listo' ? consulta.datos : null;
  const { compartir, dialogo } = useCompartirEnlace({
    titulo: 'Compartir el respaldo',
    nombre: `Respaldo de entrega ${r?.codigo ?? codigo}`,
    apoyo: r?.rifa.premio ?? '',
    ruta: `/respaldos/${encodeURIComponent(r?.codigo ?? codigo)}`,
    texto: `Respaldo de entrega ${r?.codigo ?? codigo} de Clover.`,
  });

  const celular = useCelular();
  if (celular)
    return (
      <PantallaRegalo
        atras={r ? `/rifas/${r.rifa.id}/garantias` : '/rifas'}
        titulo="Respaldo de entrega"
        clase="cb-respaldo"
        centrada={consulta.estado === 'error' || (consulta.estado === 'listo' && !r)}
        {...(r ? { acciones: <BotonIcono icono="compartir" etiqueta="Compartir" onClick={() => void compartir()} /> } : {})}
        fuera={dialogo}
      >
        {consulta.estado === 'error' ? (
          <NoCargoCelular nivel={2} titulo="No pudimos cargar el respaldo" alReintentar={consulta.recargar} />
        ) : consulta.estado !== 'listo' ? (
          <EsperandoCelular etiqueta="Cargando el respaldo" altos={[248, 120, 220, 280]} />
        ) : r ? (
          <RespaldoCelular r={r} />
        ) : (
          <RespaldoNoExiste codigo={codigo} />
        )}
      </PantallaRegalo>
    );

  return (
    <Marco
      activa="rifas"
      pie
      celular={{
        titulo: 'Respaldo de entrega',
        atras: r ? `/rifas/${r.rifa.id}/garantias` : '/rifas',
        ...(r ? { acciones: <BotonIcono icono="compartir" etiqueta="Compartir" onClick={() => void compartir()} /> } : {}),
      }}
    >
      <Pagina>
        {consulta.estado === 'error' ? (
          <EstadoErrorCarga alReintentar={consulta.recargar} titulo="No pudimos cargar el respaldo" />
        ) : consulta.estado !== 'listo' ? (
          <Cargando etiqueta="Cargando el respaldo">
            <span className="cl-esqueleto cw-c3__esq" />
          </Cargando>
        ) : !r ? (
          <EstadoCentrado
            tono="aviso"
            icono="alerta"
            titulo="Ese respaldo no existe"
            texto={`${codigo} no es de Clover. Si alguien te lo mostró para venderte un boleto, no le pagues.`}
            acciones={
              <>
                <Link className="cl-btn" href="/perfil/cuenta/reclamo?tipo=venta">
                  Reportarlo
                </Link>
                <Link className="cl-btn cl-btn--secundario" href="/rifas">
                  Ver rifas
                </Link>
              </>
            }
          />
        ) : (
          <>
            <Migas
              pasos={[
                { texto: 'Rifas', href: '/rifas' },
                { texto: r.rifa.premio, href: `/rifas/${r.rifa.id}` },
                { texto: 'Garantías', href: `/rifas/${r.rifa.id}/garantias` },
                { texto: 'Respaldo de entrega' },
              ]}
            />
            <div className="cw-respaldo">
              <div className="cw-respaldo__que">
                <Certificado r={r} />
                <h1>Si no te entregan, respondemos</h1>
                <p>
                  Si ganas y pasan {r.diasEntrega} días sin que el rifador te entregue, Clover te entrega el mismo premio o uno equivalente, de igual valor.
                </p>
              </div>
              <div className="cw-respaldo__lado">
                <h2>De dónde sale la plata</h2>
                <FilasQue
                  filas={[
                    ['candado', 'De las ventas, que están guardadas', 'El rifador no las recibe hasta entregar'],
                    ['banco', 'Del fondo de Clover', 'Si las ventas no alcanzan'],
                    ['documento', 'Del rifador', 'Firmó que le responde a Clover'],
                  ]}
                />
                <h2>Lo que tienes que saber</h2>
                <FilasQue
                  filas={[
                    ['check', 'No te cuesta nada', 'Ya viene con tu boleto'],
                    ['perfil', 'Reclama a tiempo', 'Verificas tu identidad como en cualquier premio'],
                  ]}
                />
                <Franja icono="info" tono="blanco">
                  {NO_ES_SEGURO}
                </Franja>
              </div>
              <div className="cw-respaldo__acciones">
                <Link className="cl-btn" href={rutaDocumentoRespaldo(r.codigo)}>
                  <Icono nombre="documento" />
                  Ver el documento
                </Link>
                <Link className="cl-btn cl-btn--secundario" href={`/verificar?codigo=${encodeURIComponent(r.codigo)}`}>
                  <Icono nombre="verificado" />
                  Comprobar el código
                </Link>
              </div>
            </div>
          </>
        )}
        {dialogo}
      </Pagina>
    </Marco>
  );
}
