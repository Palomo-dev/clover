'use client';

/** Partes del panel (R14) que solo salen en algunas rifas: la compra mínima, dónde se vende y qué premio de un combo atrae más. */
import Link from 'next/link';
import { useState } from 'react';
import { ErrorRepositorio, formatearCantidad, quienAutoriza, quienesCompran, textoLugar, type CompraMinima, type ResumenVentas, type Rifa } from '@clover/datos-rifadores';
import { useRepositorio } from '@/datos/proveedor';
import { Migas, useCelular } from '@/locales/kit';
import { enMayuscula, nombreCorto } from '../f5/combo';
import { DibujoPremio } from '../f5/combo-piezas';
import { cuantosBoletos } from '../f5/minima';
import { DialogoBajarMinima, FilaMinima } from '../f5/minima-dialogos';
import { BajarMinimaApp } from './celular/minima';
import { FilaPanel, ListaPanel } from './panel-piezas';

/** Una barra con su nombre y su cifra. `parte` va de 0 a 1. */
function Barra({ nombre, valor, parte }: { nombre: string; valor: string; parte: number }) {
  return (
    <div className="rw-pp-barra">
      <p>
        <span>{nombre}</span>
        <b>{valor}</b>
      </p>
      <span className="rw-pp-barra__via" aria-hidden="true">
        <i style={{ width: `${Math.max(1, Math.round(parte * 100))}%` }} />
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- compra mínima

export function MinimaPanel({ rifa, disponibles, vista, alAvisar, alCambiar }: { rifa: Rifa; disponibles: number; vista: string; alAvisar: (texto: string) => void; alCambiar: (m: CompraMinima | undefined) => void }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const [abierto, setAbierto] = useState(vista === 'minimo-cambiar' || vista === 'minimo-confirmar' || vista === 'minimo-quitar');
  const cantidad = rifa.compraMinima?.cantidad;
  if (!cantidad) return null;
  // Con menos boletos que el mínimo, los últimos se venden sueltos.
  if (cantidad > 1 && disponibles > 0 && disponibles < cantidad)
    return <FilaMinima cantidad={1} precio={rifa.precio} titulo="Se venden sueltos" detalle={`${disponibles === 1 ? 'Queda 1' : `Quedan ${formatearCantidad(disponibles)}`}, menos que tu mínimo de ${formatearCantidad(cantidad)}`} />;
  const seCambia = cantidad > 1 && disponibles > 0;
  const bajar = async (n: number) => {
    try {
      const r = await repo.bajarCompraMinima(rifa.id, n);
      alCambiar(r.compraMinima);
      setAbierto(false);
      alAvisar(n > 1 ? `Listo. Ya se compra desde ${cuantosBoletos(n)}.` : 'Listo. Ya se puede comprar 1 boleto.');
      return null;
    } catch (e) {
      return e instanceof ErrorRepositorio && e.codigo !== 'red' ? e.message : 'No pudimos cambiar el mínimo. Revisa tu conexión e intenta de nuevo.';
    }
  };
  const Bajar = celular ? BajarMinimaApp : DialogoBajarMinima;
  return (
    <>
      <FilaMinima cantidad={cantidad} precio={rifa.precio} alAbrir={seCambia ? () => setAbierto(true) : undefined} />
      {abierto && seCambia ? <Bajar precio={rifa.precio} cantidad={cantidad} vista={vista === 'minimo-confirmar' || vista === 'minimo-quitar' ? 'confirmar' : 'elegir'} a={vista === 'minimo-quitar' ? 1 : 2} alCerrar={() => setAbierto(false)} alBajar={bajar} /> : null}
    </>
  );
}

/** «7,6»: cuántos boletos lleva cada compra. */
export const promedioCompra = (boletos: number, compras: number) => (compras > 0 ? (Math.round((boletos * 10) / compras) / 10).toString().replace('.', ',') : '0');

// ---------------------------------------------------------------- dónde se vende

export function PestanaDonde({ rifa, ventas, resumen }: { rifa: Rifa; ventas: ResumenVentas; resumen: string }) {
  const pais = !rifa.lugar || rifa.lugar.tipo === 'pais';
  const lugares = (ventas.porDepartamento ?? []).filter((x) => x.boletos > 0);
  const total = lugares.reduce((s, x) => s + x.boletos, 0);
  return (
    <div className="rw-pp-donde">
      <Migas pasos={[{ texto: 'Resumen', href: resumen }, { texto: 'Dónde se vende' }]} />
      <section className="rw-pp-lugar">
        <h2>
          <small>Se vende en</small>
          {textoLugar(rifa.lugar)}
        </h2>
        <p>{`La compran ${quienesCompran(rifa.lugar).replace(/^Q/, 'q')}.${rifa.nivelGarantias === 'verificada' ? '' : ` Le corresponde autorizarla a ${quienAutoriza(rifa.lugar)}.`}`}</p>
      </section>
      {total ? (
        <section>
          <h2>Desde dónde compran</h2>
          <div className="rw-c-tarjeta rw-pp-barras">
            {lugares.map((x) => (
              <Barra key={x.nombre} nombre={x.nombre} valor={formatearCantidad(x.boletos)} parte={x.boletos / total} />
            ))}
          </div>
          <p className="rw-p-nota">Son boletos por departamento. No ves la ubicación de ninguna persona.</p>
        </section>
      ) : null}
      <ListaPanel>
        <FilaPanel icono="candado" titulo="Ya no se puede cambiar" apoyo="Quedó fijo al publicar. Para vender en otro lugar, crea otra rifa." />
        <FilaPanel icono="compartir" titulo="Si la compartes por fuera" apoyo={`Quien esté en otro ${pais ? 'país' : 'lugar'} la ve, pero no la puede comprar.`} />
      </ListaPanel>
    </div>
  );
}

// ---------------------------------------------------------------- combos

export function QuePremioAtrae({ rifa, porPremio }: { rifa: Rifa; porPremio: ResumenVentas['porPremio'] }) {
  const filas = (porPremio ?? []).flatMap((x) => {
    const premio = rifa.combo?.premios.find((p) => p.id === x.premioId);
    return premio ? [{ premio, porcentaje: x.porcentaje }] : [];
  });
  if (!filas.length) return null;
  return (
    <section className="rw-pp-atrae">
      <div className="rw-p-titulo">
        <h2>Qué premio atrae más</h2>
        {rifa.premio.tieneVideo ? (
          <Link className="rw-c-enlace" href="/videos">
            Ver el video
          </Link>
        ) : null}
      </div>
      <div className="rw-c-tarjeta">
        {filas.map(({ premio, porcentaje }) => (
          <div key={premio.id} className="rw-pp-atrae__fila">
            <DibujoPremio premio={premio} className="rw-co-mini" />
            <Barra nombre={enMayuscula(nombreCorto(premio))} valor={`${formatearCantidad(porcentaje)} %`} parte={porcentaje / 100} />
          </div>
        ))}
        <p className="rw-p-nota">Por qué premio llegaron quienes compraron.</p>
      </div>
    </section>
  );
}
