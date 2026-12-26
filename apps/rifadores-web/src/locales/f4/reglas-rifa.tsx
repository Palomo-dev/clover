'use client';

/** Las reglas de cada rifa, con la sesión abierta. Llegan desde Inicio y desde Historial. */
import Link from 'next/link';
import { useState } from 'react';
import { Boton } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { Encabezado, EstadoErrorCarga, Migas } from '@/locales/kit';
import { DialogoTerminos, Marco } from '@/locales/marcos';
import { EjemploMoto, NotaAlta, RejillaReglas, SIN_OPERADOR } from './piezas-alta';

export function PaginaReglas() {
  const pedido = useDatos((r) => r.obtenerReglas(), []);
  const [terminos, setTerminos] = useState(false);
  const reglas = pedido.estado === 'listo' ? pedido.datos : undefined;
  return (
    <Marco activo="inicio" celular={{ titulo: 'Reglas', atras: '/inicio' }} capas={<DialogoTerminos abierto={terminos} alCerrar={() => setTerminos(false)} />}>
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Inicio', href: '/inicio' }, { texto: 'Reglas' }]} />
      </div>
      {pedido.estado === 'error' ? (
        <EstadoErrorCarga titulo="No pudimos cargar las reglas" alReintentar={pedido.recargar} />
      ) : (
        <>
          <Encabezado titulo="4 reglas para cada rifa" apoyo="Te las mostramos todas antes de que pagues algo." />
          <div className="rw-pag-reglas">
            <RejillaReglas reglas={reglas} nivel={2} />
            <EjemploMoto reglas={reglas} />
          </div>
          <NotaAlta>{SIN_OPERADOR}</NotaAlta>
          <div className="rw-al-acciones">
            <Boton variante="compra" href="/crear/premio" comoEnlace={Link}>
              Crear una rifa
            </Boton>
            <Boton variante="secundario" onClick={() => setTerminos(true)}>
              Leer los términos
            </Boton>
          </div>
        </>
      )}
    </Marco>
  );
}
