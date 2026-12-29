'use client';

/** «¿Me conviene poner un mínimo?»: la respuesta sale de las reglas y del precio de la rifa, sin preguntarle al servidor. */
import Link from 'next/link';
import { useState } from 'react';
import { ErrorRepositorio, formatearPesos, type BorradorRifa } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { cuantosBoletos, maximoMinimo, porCompra, precioTopeMinima, SUGERIDO } from '../f5/minima';

type Topes = { topeBoletos: number; topePesos: number };

const RE_MINIMO = /(?:poner|pongo|conviene|compra|boletos?).*m[ií]nim[oa]|m[ií]nim[oa].*(?:compra|boletos?|persona)/i;
/** Habla de la compra mínima y no del valor mínimo del premio. */
export const preguntaPorMinimo = (texto: string) => RE_MINIMO.test(texto) && !/premio|valer|valor/i.test(texto);

/** El mínimo que se propone con ese precio, o 0 si no se puede poner. */
export function minimoSugerido(precio: number, topes: Topes): number {
  const n = Math.min(SUGERIDO, maximoMinimo(precio, topes));
  return n < 2 ? 0 : n;
}

export function textoMinimo(precio: number | undefined, topes: Topes): string {
  const tope = formatearPesos(precioTopeMinima(topes));
  if (!precio) return `Depende del precio del boleto. Sirve con boletos baratos: se puede poner en los de hasta ${tope}.`;
  const n = minimoSugerido(precio, topes);
  const boletos = `Con boletos de ${formatearPesos(precio)}`;
  if (!n) return `${boletos} no lo necesitas, y no se puede: nadie puede quedar obligado a pagar más de ${formatearPesos(topes.topePesos)}. El mínimo sirve con boletos de hasta ${tope}.`;
  const total = formatearPesos(n * precio);
  return n * precio <= 20_000
    ? `${boletos}, sí te puede servir. Con ${n} por compra son ${total}, un monto que casi cualquiera puede pagar.`
    : `${boletos} quizá no lo necesitas. Con ${n} por compra son ${total}, y eso puede dejar gente por fuera.`;
}

export function TarjetaMinimo({ precio, topes, hayBorrador, ejemplo }: { precio: number | undefined; topes: Topes; hayBorrador: boolean; ejemplo: boolean }) {
  const repo = useRepositorio();
  const [antes, setAntes] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState('');
  const n = precio ? minimoSugerido(precio, topes) : 0;
  if (!precio || !n)
    return precio ? null : (
      <div className="rw-ia-botones">
        <Boton compacto href="/crear/numeros" comoEnlace={Link}>
          Poner el precio
        </Boton>
      </div>
    );

  /** Parte del borrador de este momento: no pisa lo que se haya cambiado mientras tanto. */
  const guardar = async (cantidad: number, seguir: (antes: number) => void) => {
    setFallo('');
    setOcupado(true);
    try {
      const b: BorradorRifa | null = await repo.obtenerBorrador();
      if (b) await repo.guardarBorrador({ ...b, compraMinima: { cantidad } });
      seguir(b?.compraMinima?.cantidad ?? 1);
    } catch (e) {
      setFallo(e instanceof ErrorRepositorio && e.codigo !== 'red' ? e.message : 'No pudimos guardarlo. Tu rifa sigue como estaba.');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <>
      <p>No le cambia el precio a nadie, y después lo puedes bajar.</p>
      <div className="rw-c-tarjeta rw-ia-minimo">
        <div>
          <span className="cl-icono-caja">
            <Icono nombre="boleto" />
          </span>
          <span>
            <b>Desde {cuantosBoletos(n)}</b>
            <small>{porCompra(n, precio)}</small>
          </span>
        </div>
        {fallo ? (
          <p className="rw-al-error" role="alert">
            <Icono nombre="alerta" tamano={20} />
            {fallo}
          </p>
        ) : null}
        {antes !== null ? (
          <>
            <p className="rw-ia-cumple" role="status">
              <Icono nombre="check" tamano={20} />
              Listo. Tu rifa ya tiene compra mínima.
            </p>
            <Boton bloque href="/crear/numeros" comoEnlace={Link}>
              Ver los números
            </Boton>
            <Boton bloque variante="secundario" cargando={ocupado} onClick={() => void guardar(antes, () => setAntes(null))}>
              Deshacer
            </Boton>
          </>
        ) : hayBorrador || ejemplo ? (
          <>
            <Boton bloque cargando={ocupado} onClick={() => void guardar(n, setAntes)}>
              Ponerlo en mi rifa
            </Boton>
            <Boton bloque variante="secundario" href="/crear/numeros" comoEnlace={Link}>
              Ver otras cantidades
            </Boton>
          </>
        ) : (
          <Boton bloque href="/crear" comoEnlace={Link}>
            Crear una rifa
          </Boton>
        )}
      </div>
    </>
  );
}
