'use client';

/** C3 · Vista del comprobante como página propia (celular y tableta angosta): `/rifas/<rifa>/garantias/poliza`. */
import { useParams } from 'next/navigation';
import { ErrorCarga, Marco } from '@/locales';
import { useConsulta } from '@/datos/consulta';
import { ORDEN_GARANTIAS, VisorComprobante, fichaGarantia, type TipoGarantia } from '@/locales/f1/garantias';

export default function PaginaComprobante() {
  const { rifa: id, comprobante } = useParams<{ rifa: string; comprobante: string }>();
  const tipo: TipoGarantia = ORDEN_GARANTIAS.includes(comprobante as TipoGarantia) ? (comprobante as TipoGarantia) : 'rifador';
  const consulta = useConsulta(async (r) => {
    // Los porcentajes de la norma (derechos, premio mínimo) salen de los parámetros; si fallan, sin la cifra.
    const [ficha, comprobantes, parametros] = await Promise.all([r.rifa(id), r.comprobantes(id), r.parametros().catch(() => null)]);
    return { ...ficha, comprobantes, parametros };
  }, [id]);
  const ficha = consulta.estado === 'listo' ? fichaGarantia(tipo, consulta.datos.rifa, consulta.datos.rifador, consulta.datos.parametros) : null;

  return (
    <Marco activa="rifas" pie celular={{ titulo: ficha?.titulo ?? 'Garantías', atras: `/rifas/${id}/garantias` }}>
      <div className="cw-pagina cw-f1-comprobante">
        <div className="cw-contenedor">
          {consulta.estado === 'error' ? (
            <ErrorCarga titulo="No pudimos cargar las garantías" texto="Revisa tu conexión e inténtalo de nuevo." alReintentar={consulta.recargar} />
          ) : !ficha || consulta.estado !== 'listo' ? (
            <div aria-busy="true">
              <span className="cl-oculto" role="status">
                Cargando
              </span>
              <span className="cl-esqueleto" style={{ display: 'block', height: 460 }} aria-hidden="true" />
            </div>
          ) : (
            <VisorComprobante movil ficha={ficha} documento={consulta.datos.comprobantes.find((c) => c.tipo === tipo)?.documento} />
          )}
        </div>
      </div>
    </Marco>
  );
}
