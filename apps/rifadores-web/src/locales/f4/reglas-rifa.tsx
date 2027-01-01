'use client';

/** Las reglas de cada rifa, con la sesión abierta. Llegan desde Inicio y desde Historial. */
import Link from 'next/link';
import { useState } from 'react';
import { Boton } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { Encabezado, Migas, useCelular } from '@/locales/kit';
import { ErrorPagina } from '@/locales/f7m/comun';
import { DialogoTerminos, Marco } from '@/locales/marcos';
import { EjemploMoto, NotaAlta, RejillaReglas, SIN_OPERADOR } from './piezas-alta';

export function PaginaReglas() {
  const pedido = useDatos((r) => r.obtenerReglas(), []);
  const [terminos, setTerminos] = useState(false);
  const celular = useCelular();
  const reglas = pedido.estado === 'listo' ? pedido.datos : undefined;
  return (
    <Marco activo="inicio" sinBarra="celular" claseContenido="rw-cta" celular={{ titulo: 'Reglas de una rifa', atras: '/inicio' }} capas={<DialogoTerminos abierto={terminos} alCerrar={() => setTerminos(false)} />}>
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Inicio', href: '/inicio' }, { texto: 'Reglas' }]} />
      </div>
      {pedido.estado === 'error' ? (
        <ErrorPagina titulo="No pudimos cargar las reglas" alReintentar={pedido.recargar} />
      ) : celular ? (
        <>
          <h1 className="cl-solo-lector">Reglas de una rifa</h1>
          <section className="rw-reglas-app" aria-labelledby="rw-las-reglas">
            <h2 id="rw-las-reglas" className="rw-h2">
              4 reglas para cada rifa
            </h2>
            <RejillaReglas reglas={reglas} />
            <NotaAlta>
              Las rifas que creas hoy no tienen todavía autorización de operador. Clover verifica tu identidad y el premio, y aprueba cada rifa a mano antes de publicarla.
            </NotaAlta>
          </section>
          <EjemploMoto reglas={reglas} />
          <button type="button" className="cl-enlace rw-reglas-app__todas" onClick={() => setTerminos(true)}>
            Lee las reglas completas
          </button>
          <p className="rw-nota">Solo mayores de 18 años pueden crear rifas o comprar boletos.</p>
        </>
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
