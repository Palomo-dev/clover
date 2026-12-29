'use client';

/** C3 · El comprobante en su página (tableta y celular): `/rifas/<rifa>/garantias/premio`. */
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Marco, Migas } from '@/locales';
import { Cargando, EstadoCentrado } from '@/locales/kit';
import { useConsulta } from '@/datos/consulta';
import { PestanasPremio, esCombo } from '@/locales/compra2026/combo';
import { ORDEN_GARANTIAS, VisorComprobante, comprobanteDePremio, conComprobante, fichaGarantia, type TipoGarantia } from '@/locales/f1/garantias';

export default function PaginaComprobante() {
  const { rifa: id, comprobante } = useParams<{ rifa: string; comprobante: string }>();
  const tipo: TipoGarantia = ORDEN_GARANTIAS.includes(comprobante as TipoGarantia) ? (comprobante as TipoGarantia) : 'premio';
  const consulta = useConsulta(async (r) => {
    // Los porcentajes de la norma (derechos, premio mínimo) salen de los parámetros; si fallan, sin la cifra.
    const [ficha, comprobantes, parametros] = await Promise.all([r.rifa(id), r.comprobantes(id), r.parametros().catch(() => null)]);
    return { ...ficha, comprobantes, parametros };
  }, [id]);
  const datos = consulta.estado === 'listo' ? consulta.datos : null;
  const ficha = datos ? conComprobante(fichaGarantia(tipo, datos.rifa, datos.rifador, datos.parametros), datos.comprobantes) : null;
  const [cual, setCual] = useState(0);
  const premios = tipo === 'premio' && datos && esCombo(datos.rifa) ? (datos.rifa.premios ?? []) : [];
  const premio = premios[cual];
  const archivo = datos?.comprobantes.find((c) => c.tipo === tipo)?.documento;

  return (
    <Marco activa="rifas" pie celular={{ titulo: ficha?.titulo ?? 'Garantías', atras: `/rifas/${id}/garantias` }}>
      <div className="cw-pagina">
        <div className="cw-contenedor">
          {consulta.estado === 'error' ? (
            <EstadoCentrado
              tono="error"
              titulo="No pudimos cargar las garantías"
              texto="Revisa tu conexión e inténtalo de nuevo."
              acciones={
                <button className="cl-btn" type="button" onClick={consulta.recargar}>
                  Reintentar
                </button>
              }
            />
          ) : !ficha || !datos ? (
            <Cargando etiqueta="Cargando el comprobante">
              <span className="cl-esqueleto cw-c3__esq" />
            </Cargando>
          ) : (
            <>
              <Migas
                pasos={[
                  { texto: 'Rifas', href: '/rifas' },
                  { texto: datos.rifa.nombre, href: `/rifas/${id}` },
                  { texto: 'Garantías', href: `/rifas/${id}/garantias` },
                  { texto: ficha.titulo },
                ]}
              />
              {ficha.cumplida ? (
                <VisorComprobante
                  key={premio?.id}
                  ficha={premio ? comprobanteDePremio(ficha, premio) : ficha}
                  {...(premio ? { antes: <PestanasPremio premios={premios} cual={cual} alCambiar={setCual} /> } : {})}
                  {...(archivo ? { archivo } : {})} />
              ) : (
                <EstadoCentrado tono="error" icono="reloj" titulo={ficha.titulo} texto={ficha.descripcion} />
              )}
            </>
          )}
        </div>
      </div>
    </Marco>
  );
}
