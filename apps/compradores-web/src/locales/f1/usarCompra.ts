'use client';

/**
 * Lee la compra en curso de `/compra/[reserva]/…`.
 * - Con un id de reserva: la reserva del repositorio y su rifa.
 * - Con `nueva` y `?rifa=&numeros=`: todavía no hay reserva (el repositorio pide sesión para reservar,
 *   así que C4 manda aquí a quien no ha ingresado). También sirve para revisar C5 y C6 desde una
 *   pestaña nueva: C6 reserva al entrar y cambia la dirección por la de la reserva.
 */
import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ErrorDatos, type Reserva, type Rifa, type Rifador } from '@clover/datos-compradores';
import { useDemo } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { memoria } from './memoria';

export type EstadoCompra =
  | { estado: 'cargando' }
  | { estado: 'error'; codigo: string }
  | { estado: 'listo'; reserva: Reserva | null; rifa: Rifa; rifador: Rifador; numeros: string[]; origen: string };

const CARGANDO: EstadoCompra = { estado: 'cargando' };

export function useCompra(): EstadoCompra & { recargar: () => void; idReserva: string } {
  const { reserva: idReserva } = useParams<{ reserva: string }>();
  const params = useSearchParams();
  const demo = useDemo();
  const repo = useRepositorio();
  const [vuelta, setVuelta] = useState(0);
  const rifaQ = params.get('rifa');
  const numerosQ = params.get('numeros');
  // El resultado se guarda con la clave de la consulta: si la clave cambia, vuelve a «cargando» sin setState.
  const clave = `${idReserva}|${rifaQ ?? ''}|${numerosQ ?? ''}|${demo ?? ''}|${vuelta}`;
  const [resultado, setResultado] = useState<{ clave: string; valor: EstadoCompra } | null>(null);
  const estado: EstadoCompra = resultado?.clave === clave ? resultado.valor : CARGANDO;

  useEffect(() => {
    let vigente = true;
    if (demo === 'cargando') return;
    (async () => {
      let valor: EstadoCompra;
      try {
        await Promise.resolve();
        if (demo === 'error') throw new ErrorDatos('sin_conexion');
        let reserva: Reserva | null = null;
        let rifaId = rifaQ;
        let numeros = numerosQ?.split(',').filter(Boolean) ?? [];
        if (idReserva !== 'nueva') {
          try {
            reserva = await repo.reserva(idReserva);
            rifaId = reserva.rifaId;
            numeros = reserva.numeros;
          } catch (e) {
            const recordada = memoria.compra(idReserva);
            if (e instanceof ErrorDatos && e.codigo === 'reserva_vencida') throw e;
            if (!rifaId && recordada) {
              rifaId = recordada.rifaId;
              numeros = recordada.numeros;
            }
            if (!rifaId) throw e;
          }
        }
        if (!rifaId) throw new ErrorDatos('no_encontrado');
        const { rifa, rifador } = await repo.rifa(rifaId);
        const recordada = reserva ? memoria.compra(reserva.id) : null;
        valor = {
          estado: 'listo',
          reserva,
          rifa,
          rifador,
          numeros,
          origen: recordada?.origen ?? memoria.origen(rifa.id) ?? `/rifas/${rifa.id}`,
        };
      } catch (e) {
        valor = { estado: 'error', codigo: e instanceof ErrorDatos ? e.codigo : 'desconocido' };
      }
      if (vigente) setResultado({ clave, valor });
    })();
    return () => {
      vigente = false;
    };
  }, [clave, idReserva, rifaQ, numerosQ, repo, demo]);

  const recargar = useCallback(() => setVuelta((v) => v + 1), []);
  return useMemo(() => ({ ...estado, recargar, idReserva }), [estado, recargar, idReserva]);
}
