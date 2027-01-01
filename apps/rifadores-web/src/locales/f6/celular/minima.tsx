'use client';

/** Con la rifa en venta la compra mínima solo baja: la hoja para elegir a cuánto y la ventana que lo confirma, como en la app. */
import { useState } from 'react';
import { formatearCantidad, formatearPesos } from '@clover/datos-rifadores';
import { Boton } from '@clover/ui-web';
import { cuantosBoletos, porCompra } from '../../f5/minima';
import { OpcionTarjeta, type DialogoBajarMinima } from '../../f5/minima-dialogos';
import { DialogoApp, HojaApp } from './piezas';

export function BajarMinimaApp({ precio, cantidad, vista = 'elegir', a: aInicial = 2, alCerrar, alBajar }: Parameters<typeof DialogoBajarMinima>[0]) {
  const bajos = [2, 5, 10].filter((n) => n < cantidad);
  const siguiente = [5, 10, 20, 50].find((n) => n > cantidad);
  const [a, setA] = useState(vista === 'confirmar' ? aInicial : (bajos[0] ?? 1));
  const [confirmar, setConfirmar] = useState(vista === 'confirmar');
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const bajar = async () => {
    setOcupado(true);
    setFallo(await alBajar(a));
    setOcupado(false);
  };

  if (confirmar)
    return (
      <DialogoApp
        key="confirmar"
        titulo={a > 1 ? `¿Bajar a ${cuantosBoletos(a)}?` : '¿Quitar el mínimo?'}
        texto={a > 1 ? `Quienes compren desde ahora llevarán ${formatearCantidad(a)} o más. Después no podrás volver a ${formatearCantidad(cantidad)}.` : `Cualquiera podrá comprar 1 boleto por ${formatearPesos(precio)}. Después no podrás volver a ponerlo.`}
        alCerrar={alCerrar}
        acciones={
          <>
            <Boton cargando={ocupado} onClick={() => void bajar()}>{a > 1 ? `Sí, bajar a ${formatearCantidad(a)}` : 'Sí, quitarlo'}</Boton>
            <Boton variante="secundario" deshabilitado={ocupado} onClick={alCerrar}>{`Dejar en ${formatearCantidad(cantidad)}`}</Boton>
          </>
        }
      >
        {fallo ? <p className="is-alerta" role="alert">{fallo}</p> : null}
      </DialogoApp>
    );
  return (
    <HojaApp
      key="elegir"
      titulo="Cambiar el mínimo"
      alCerrar={alCerrar}
      acciones={a === cantidad ? <Boton onClick={alCerrar}>Dejarlo como está</Boton> : <Boton onClick={() => setConfirmar(true)}>{a > 1 ? `Bajar a ${cuantosBoletos(a)}` : 'Quitar el mínimo'}</Boton>}
    >
      <p className="rwa-cuerpo is-2">Con la rifa en venta solo puede bajar. Lo que ya se vendió queda igual.</p>
      <div className="rw-mi-opciones" role="radiogroup" aria-label="Compra mínima">
        <OpcionTarjeta grupo="bajar" titulo="Quitar el mínimo" detalle="Se puede comprar 1 boleto" elegida={a === 1} alElegir={() => setA(1)} />
        {bajos.map((n) => (
          <OpcionTarjeta key={n} grupo="bajar" titulo={cuantosBoletos(n)} detalle={porCompra(n, precio)} elegida={a === n} alElegir={() => setA(n)} />
        ))}
        <OpcionTarjeta grupo="bajar" titulo={`${cuantosBoletos(cantidad)}, como está`} detalle={porCompra(cantidad, precio)} elegida={a === cantidad} alElegir={() => setA(cantidad)} />
        {siguiente ? <OpcionTarjeta grupo="bajar" titulo={cuantosBoletos(siguiente)} detalle="No se puede subir después de publicar" elegida={false} bloqueada /> : null}
      </div>
    </HojaApp>
  );
}
