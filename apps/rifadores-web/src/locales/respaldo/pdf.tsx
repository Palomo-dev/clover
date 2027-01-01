'use client';

/** El PDF del respaldo, como sale impreso. */
import { useState } from 'react';
import { formatearFecha } from '@clover/datos-rifadores';
import { Boton } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { useRifaId } from '@/locales/f6/comunes';
import { DocumentoCelular } from '@/locales/f5/respaldo-celular';
import { AvisoFlotante, Cargando, EstadoCentrado, Migas, useCelular } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { bajarRespaldo } from './bajar';
import { Certificado } from './certificado';
import { rutaRespaldo } from './respaldo';

export function RespaldoPdf() {
  const id = useRifaId();
  const repo = useRepositorio();
  const celular = useCelular();
  const carga = useDatos((r) => r.respaldoDeRifa(id), [id]);
  const [aviso, setAviso] = useState('');
  const [bajando, setBajando] = useState(false);
  const c = carga.estado === 'listo' ? carga.datos?.certificado : undefined;
  const atras = rutaRespaldo(id);
  if (celular && c) return <DocumentoCelular c={c} atras={atras} />;
  return (
    <Marco
      activo="rifas"
      celular={{ titulo: c ? `${c.codigo}.pdf` : 'Respaldo de entrega', atras }}
      capas={aviso ? <AvisoFlotante key={aviso} texto={aviso} icono={aviso.startsWith('No pudimos') ? 'alerta' : 'check'} alCerrar={() => setAviso('')} /> : null}
    >
      {carga.estado === 'cargando' ? (
        <Cargando etiqueta="Abriendo el PDF">
          <span className="cl-esqueleto rw-hoja__esqueleto" />
        </Cargando>
      ) : !c ? (
        <EstadoCentrado
          tono="error"
          icono="documento"
          titulo={carga.estado === 'error' ? 'No pudimos abrir el PDF' : 'Todavía no hay PDF'}
          texto={carga.estado === 'error' ? 'Revisa tu conexión e intenta de nuevo.' : 'Sale cuando la rifa se publica con el respaldo de Clover.'}
          acciones={carga.estado === 'error' ? <Boton onClick={carga.recargar}>Reintentar</Boton> : undefined}
        />
      ) : (
        <>
          <div className="rw-hoja__barra">
            <Migas className="rw-solo-escritorio" pasos={[{ texto: 'Respaldo de entrega', href: atras }, { texto: `${c.codigo}.pdf` }]} />
            <h1 className="cl-solo-lector">Respaldo de entrega {c.codigo}, en PDF</h1>
            <Boton
              icono="descargar"
              cargando={bajando}
              onClick={async () => {
                setBajando(true);
                const mal = await bajarRespaldo(repo, c);
                setBajando(false);
                setAviso(mal ?? 'Respaldo descargado');
              }}
            >
              Descargar
            </Boton>
            <Boton variante="secundario" onClick={() => window.print()}>
              Imprimir
            </Boton>
          </div>
          <div className="rw-hoja">
            <div>
              <Certificado c={c} />
              <p className="rw-hoja__nota">
                Emitido el {formatearFecha(c.emitido.slice(0, 10))}. Verifica que siga activo en {c.enlace}. {c.aviso}
              </p>
            </div>
          </div>
        </>
      )}
    </Marco>
  );
}
