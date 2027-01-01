'use client';

/** El documento del respaldo (tablero RespaldoPdf): la misma hoja que se descarga, con su QR. `/respaldos/RC-00142/documento`. */
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ErrorDatos } from '@clover/datos-compradores';
import { BotonIcono, Icono, Logo } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { guardarArchivo } from '@/datos/documentos';
import { useRepositorio } from '@/datos/proveedor';
import { Marco, Migas, Pagina } from '@/locales';
import { BarraAccion, Cargando, EstadoCentrado, EstadoErrorCarga } from '@/locales/kit';
import { HojaRespaldo, rutaDocumentoRespaldo, rutaRespaldo } from '@/locales/compra2026/respaldo';
import { DocumentoCelular } from '@/locales/compra2026/respaldo-celular';
import { EsperandoCelular, NoCargoCelular, PantallaRegalo } from '@/locales/cuenta2026/regalo-celular';
import { useCelular } from '@/locales/f2/celular';
import { RespaldoNoExiste } from '@/locales/f2/verificador-celular';
import { useCompartirEnlace } from '@/locales/f2/comunes';

export default function PaginaDocumentoRespaldo() {
  const codigo = decodeURIComponent(useParams<{ codigo: string }>().codigo);
  const repo = useRepositorio();
  const [bajando, setBajando] = useState(false);
  const [error, setError] = useState('');
  const consulta = useConsulta(async (rp) => {
    try {
      return await rp.respaldo(codigo);
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return null;
      throw e;
    }
  }, [codigo]);
  const r = consulta.estado === 'listo' ? consulta.datos : null;
  const { compartir, dialogo } = useCompartirEnlace({
    titulo: 'Compartir el documento',
    nombre: `${r?.codigo ?? codigo}.pdf`,
    apoyo: r?.rifa.premio ?? '',
    ruta: rutaDocumentoRespaldo(r?.codigo ?? codigo),
    texto: `Respaldo de entrega ${r?.codigo ?? codigo} de Clover.`,
  });

  const descargar = async () => {
    if (!r) return;
    setError('');
    // Con datos de ejemplo no hay servidor: se abre el PDF de muestra.
    if (repo.modo !== 'api') {
      window.open('/ejemplo/respaldo.pdf', '_blank', 'noopener');
      return;
    }
    setBajando(true);
    try {
      guardarArchivo(await repo.descargar(r.documento ?? `/respaldos/${r.codigo}/documento.pdf`));
    } catch (e) {
      setError(e instanceof ErrorDatos && e.message ? e.message : 'No pudimos descargarlo. Intenta de nuevo.');
    } finally {
      setBajando(false);
    }
  };
  const boton = (
    <button type="button" className="cl-btn" disabled={bajando} aria-busy={bajando || undefined} onClick={() => void descargar()}>
      <Icono nombre="descargar" />
      {bajando ? 'Descargando…' : 'Descargar'}
    </button>
  );

  const celular = useCelular();
  if (celular)
    return (
      <PantallaRegalo
        atras={rutaRespaldo(codigo)}
        titulo={`${r?.codigo ?? codigo}.pdf`}
        conDock={Boolean(r)}
        centrada={consulta.estado === 'error' || (consulta.estado === 'listo' && !r)}
        {...(r ? { acciones: <BotonIcono icono="compartir" etiqueta="Compartir" onClick={() => void compartir()} /> } : {})}
        fuera={dialogo}
      >
        {consulta.estado === 'error' ? (
          <NoCargoCelular nivel={2} titulo="No pudimos cargar el documento" alReintentar={consulta.recargar} />
        ) : consulta.estado !== 'listo' ? (
          <EsperandoCelular etiqueta="Cargando el documento" altos={[560]} />
        ) : r ? (
          <DocumentoCelular r={r} error={error} bajando={bajando} alDescargar={() => void descargar()} />
        ) : (
          <RespaldoNoExiste codigo={codigo} />
        )}
      </PantallaRegalo>
    );

  return (
    <Marco
      activa="rifas"
      pie
      sinPestanas={Boolean(r)}
      celular={{
        titulo: `${r?.codigo ?? codigo}.pdf`,
        atras: rutaRespaldo(codigo),
        ...(r ? { acciones: <BotonIcono icono="compartir" etiqueta="Compartir" onClick={() => void compartir()} /> } : {}),
      }}
    >
      <Pagina>
        {consulta.estado === 'error' ? (
          <EstadoErrorCarga alReintentar={consulta.recargar} titulo="No pudimos cargar el documento" />
        ) : consulta.estado !== 'listo' ? (
          <Cargando etiqueta="Cargando el documento">
            <span className="cl-esqueleto cw-c3__esq" />
          </Cargando>
        ) : !r ? (
          <EstadoCentrado tono="aviso" icono="alerta" titulo="Ese respaldo no existe" texto={`${codigo} no es de Clover. Si alguien te lo mostró para venderte un boleto, no le pagues.`} />
        ) : (
          <>
            <div className="cw-doc-rc__cabeza">
              <Migas pasos={[{ texto: 'Respaldo de entrega', href: rutaRespaldo(r.codigo) }, { texto: `${r.codigo}.pdf` }]} />
              <div className="cw-doc-rc__botones">
                {boton}
                <button type="button" className="cl-btn cl-btn--secundario" onClick={() => window.print()}>
                  Imprimir
                </button>
              </div>
            </div>
            {error && (
              <p className="cw-doc-rc__error" role="alert">
                {error}
              </p>
            )}
            <div className="cw-doc-rc">
              <HojaRespaldo r={r} logo={<Logo alto={34} />} />
            </div>
            <BarraAccion etiqueta="Descargar el documento" accion={boton} />
          </>
        )}
        {dialogo}
      </Pagina>
    </Marco>
  );
}
