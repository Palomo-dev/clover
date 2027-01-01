'use client';

/** C18 · Intereses del primer ingreso en celular, como la app: sin atrás, con «Omitir» y la bandeja que cuenta. */
import type { Categoria } from '@clover/datos-compradores';
import { RejillaIntereses } from '../f3/intereses';
import { DockIntereses } from './gustos';
import { AvisoLinea, Boton, Enlace, MarcoApp } from './piezas';

export function InteresesInicioCelular({ valor, alCambiar, estado, guardar, omitir }: { valor: Categoria[]; alCambiar: (v: Categoria[]) => void; estado: 'quieto' | 'guardando' | 'error'; guardar: () => void; omitir: () => void }) {
  return (
    <MarcoApp
      activa={null}
      className="cc-pagina--junta cc-sin-cabeza"
      dock={
        <DockIntereses cuantas={valor.length} detalle="Los cambias en Perfil">
          <Boton deshabilitado={valor.length === 0} cargando={estado === 'guardando'} alTocar={guardar}>
            Guardar
          </Boton>
        </DockIntereses>
      }
    >
      <div className="cc-inicio">
        <div>
          <h1 className="cc-h1">¿Qué te gusta?</h1>
          <Enlace alTocar={omitir}>Omitir</Enlace>
        </div>
        <p className="cc-cuerpo cc-suave">Elige y te mostramos primero esas rifas.</p>
      </div>
      <RejillaIntereses clase="cc-intereses" valor={valor} alCambiar={alCambiar} deshabilitada={estado === 'guardando'} />
      {estado === 'error' && <AvisoLinea tono="alerta" icono="alerta">No pudimos guardar tus intereses. Revisa tu conexión e inténtalo de nuevo.</AvisoLinea>}
    </MarcoApp>
  );
}
