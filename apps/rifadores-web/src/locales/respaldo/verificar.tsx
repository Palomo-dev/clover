'use client';

/** Verificador público del respaldo (`/rc/00142`): lo ve cualquiera con el código, sin entrar a Clover. */
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { formatearFecha, type CertificadoRespaldo } from '@clover/datos-rifadores';
import { Boton, Icono, LineaResponsable, Logo } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { ErrorApp, EstadoApp, SiluetaApp } from '@/locales/f6/celular/piezas';
import { Verificado } from '@/locales/f5/respaldo-celular';
import { Cargando, EstadoCentrado, useCelular } from '@/locales/kit';
import { ahoraDe } from '@/locales/regalos/comun';
import { Certificado } from './certificado';

const TITULO: Record<CertificadoRespaldo['estado'], string> = {
  activo: 'Este respaldo es real y está activo',
  en_uso: 'Este respaldo es real y Clover está respondiendo',
  cerrado: 'Este respaldo es real y ya se cerró',
  anulado: 'Este respaldo se anuló',
};
const APOYO: Partial<Record<CertificadoRespaldo['estado'], string>> = { cerrado: 'El premio ya se entregó. ', anulado: 'La rifa se canceló y se devolvió la plata. ' };

export function VerificarRespaldo() {
  const p = useParams<{ codigo: string }>();
  const codigo = decodeURIComponent(p?.codigo ?? '');
  const repo = useRepositorio();
  const celular = useCelular();
  const carga = useDatos(async (r) => {
    try {
      const [c, ahora] = await Promise.all([r.verificarRespaldo(codigo), ahoraDe(r)]);
      return { c, ahora };
    } catch (e) {
      // El servidor explica por qué no es de Clover: se muestra tal como llega.
      if ((e as { codigoApi?: string }).codigoApi === 'RESPALDO_NO_EXISTE') return { mensaje: (e as Error).message };
      throw e;
    }
  }, [codigo]);
  const listo = carga.estado === 'listo' && carga.datos.c ? carga.datos : null;
  return (
    <div className="rw-raiz rw-verifica">
      <header>
        <Link href="/" aria-label="Clover">
          <Logo alto={46} alt="" />
        </Link>
        {listo?.c && repo.origen === 'ejemplo' ? (
          <Boton href={`/rifas/${encodeURIComponent(listo.c.rifaId)}/revision?estado=previa`} comoEnlace={Link}>
            Ver la rifa
          </Boton>
        ) : null}
      </header>
      <main id="contenido" className={celular ? 'rwa-raiz rw-ra' : undefined}>
        {celular ? (
          carga.estado === 'cargando' ? (
            <SiluetaApp etiqueta="Verificando el respaldo" bloque={230} filas={2} />
          ) : carga.estado === 'error' ? (
            <ErrorApp nivel={1} titulo="No pudimos verificarlo" texto="Revisa tu conexión e intenta de nuevo antes de comprar." alReintentar={carga.recargar} />
          ) : listo?.c ? (
            <Verificado c={listo.c} cuando={listo.ahora} />
          ) : (
            <EstadoApp nivel={1} error icono="alerta" titulo="Este código no es de Clover" {...('mensaje' in carga.datos && carga.datos.mensaje ? { texto: carga.datos.mensaje } : {})} />
          )
        ) : carga.estado === 'cargando' ? (
          <Cargando etiqueta="Verificando el respaldo">
            <span className="cl-esqueleto rw-hoja__esqueleto" />
          </Cargando>
        ) : carga.estado === 'error' ? (
          <EstadoCentrado tono="error" icono="sin-red" titulo="No pudimos verificarlo" texto="Revisa tu conexión e intenta de nuevo antes de comprar." acciones={<Boton onClick={carga.recargar}>Reintentar</Boton>} />
        ) : listo?.c ? (
          <>
            <div className="rw-verifica__titulo">
              <span className={listo.c.estado === 'anulado' ? 'is-anulado' : undefined}>
                <Icono nombre={listo.c.estado === 'anulado' ? 'alerta' : 'check'} tamano={32} />
              </span>
              <div>
                <h1>{TITULO[listo.c.estado]}</h1>
                <p>
                  {APOYO[listo.c.estado]}Consultado hoy, {formatearFecha(listo.ahora.slice(0, 10))} a las {listo.ahora.slice(11, 16)}
                </p>
              </div>
            </div>
            <Certificado c={listo.c} />
            <p className="rw-verifica__aviso">{listo.c.aviso}</p>
          </>
        ) : (
          <EstadoCentrado tono="aviso" icono="alerta" titulo="Este código no es de Clover" texto={'mensaje' in carga.datos ? carga.datos.mensaje : undefined} />
        )}
      </main>
      <footer>
        <LineaResponsable />
      </footer>
    </div>
  );
}
