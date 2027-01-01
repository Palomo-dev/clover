'use client';

/**
 * C5 · Registro o ingreso (tableros Ingreso, Codigo, CodigoError y Datos).
 * Con sesión salta a C6. Para revisar un paso: `?paso=codigo` o `?paso=datos`.
 * Cuenta nueva: después del código sigue «Completa tu registro» (`/compra/[reserva]/registro`), que pide
 * nombre y documento una sola vez; C5 ya no los pide.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorDatos, type Comprador } from '@clover/datos-compradores';
import { AvisoLinea, NoCargo } from '@/locales/cuenta-celular/piezas';
import { EstadoCentrado } from '@/locales/kit';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Aviso, useMedia } from '@/locales/f1/comun';
import { MarcoCompraF1, ResumenCargando, ResumenCompra, useSegundos } from '@/locales/f1/compra';
import { MarcoCompraCelular, TiempoReserva } from '@/locales/f1/compra-celular';
import { FormularioIngreso, type PasoIngreso } from '@/locales/f1/ingreso';
import { memoria } from '@/locales/f1/memoria';
import { useCompra } from '@/locales/f1/usarCompra';
import { ubicacionParaCompra } from '@/locales/registro/ubicacion';

export default function PaginaIngresoCompra() {
  const router = useRouter();
  const params = useSearchParams();
  const repo = useRepositorio();
  const { comprador, porTerminar, cargando: cargandoSesion } = useSesion();
  const compra = useCompra();
  const pedido = params.get('paso') as PasoIngreso | null;
  const [paso, setPaso] = useState<PasoIngreso>(pedido ?? 'contacto');
  const [errorReserva, setErrorReserva] = useState(false);
  // Quien había confirmado su código al abrir la página y aún no tiene cuenta.
  const [alAbrir, setAlAbrir] = useState<Comprador | null | undefined>(undefined);
  if (!cargandoSesion && alAbrir === undefined) {
    setAlAbrir(porTerminar);
    if (porTerminar && !pedido && typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)').matches) setPaso('datos');
  }

  const reserva = compra.estado === 'listo' ? compra.reserva : null;
  const irAVencida = useCallback(() => router.replace(`/compra/${compra.idReserva}/fallido?motivo=vencida`), [router, compra.idReserva]);
  const seg = useSegundos(reserva?.vence, irAVencida);

  // Con sesión al entrar, C5 no hace falta (salvo para revisar un paso con ?paso=).
  const sesionAlEntrar = useRef<boolean | null>(null);
  useEffect(() => {
    if (!cargandoSesion && sesionAlEntrar.current === null) sesionAlEntrar.current = Boolean(comprador);
  }, [cargandoSesion, comprador]);
  useEffect(() => {
    if (cargandoSesion || !comprador || !sesionAlEntrar.current || pedido || compra.estado !== 'listo') return;
    router.replace(
      compra.reserva ? `/compra/${compra.reserva.id}/pago` : `/compra/nueva/pago?rifa=${compra.rifa.id}&numeros=${compra.numeros.join(',')}`,
    );
  }, [cargandoSesion, comprador, pedido, compra, router]);

  useEffect(() => {
    if (compra.estado === 'error' && compra.codigo === 'reserva_vencida') irAVencida();
  }, [compra, irAVencida]);

  const alTerminar = async (existia: boolean) => {
    if (compra.estado !== 'listo') return;
    if (existia) {
      const yo = await repo.sesion().catch(() => null);
      if (yo) memoria.dejarAviso(`Hola, ${yo.nombre}. Ya ingresaste.`);
    }
    let id = compra.reserva?.id;
    try {
      if (id) {
        // La reserva se hizo sin sesión en C4: ahora pasa a la cuenta.
        await repo.asociarReserva(id);
      } else {
        const { ubicacion } = await ubicacionParaCompra();
        const r = await repo.reservar(compra.rifa.id, compra.numeros, ubicacion ? { ubicacion } : undefined);
        memoria.guardarCompra(r.id, { rifaId: compra.rifa.id, numeros: r.numeros, origen: compra.origen });
        id = r.id;
      }
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === 'reserva_vencida') return irAVencida();
      // La pantalla de números explica la compra mínima y el lugar de venta.
      if (e instanceof ErrorDatos && (e.codigo === 'compra_minima' || e.codigo === 'fuera_de_lugar') && compra.estado === 'listo') {
        return router.replace(`/rifas/${compra.rifa.id}/numeros?numeros=${compra.numeros.join(',')}`);
      }
      setErrorReserva(true);
      return;
    }
    router.push(`/compra/${id}/pago`);
  };

  // Cuenta nueva: nombre y documento salen de «Completa tu registro» (norma §3.3.2.1), no de C5.
  const alCuentaNueva = (contacto: string) => {
    if (compra.estado !== 'listo') return;
    memoria.guardarCuentaNueva({ contacto });
    const q = compra.reserva ? '' : `?rifa=${compra.rifa.id}&numeros=${compra.numeros.join(',')}`;
    router.push(`/compra/${compra.idReserva}/registro${q}`);
  };

  const movil = useMedia('(max-width: 767px)');
  // Ya confirmó su código antes y salió sin dar sus datos: no se le pide otro.
  const retomada = useRef<boolean | null>(null);
  const contactoPorTerminar = porTerminar ? porTerminar.correo || porTerminar.celular : null;
  useEffect(() => {
    if (cargandoSesion || pedido) return;
    retomada.current ??= Boolean(contactoPorTerminar);
    // En celular sigue aquí, en sus datos, como en la app.
    if (movil || !retomada.current || !contactoPorTerminar || compra.estado !== 'listo') return;
    memoria.guardarCuentaNueva({ contacto: contactoPorTerminar });
    const q = compra.reserva ? '' : `?rifa=${compra.rifa.id}&numeros=${compra.numeros.join(',')}`;
    router.replace(`/compra/${compra.idReserva}/registro${q}`);
  }, [cargandoSesion, pedido, contactoPorTerminar, compra, router, movil]);

  const volver = () => {
    if (paso === 'datos') return setPaso(movil && alAbrir ? 'contacto' : 'codigo');
    if (paso === 'codigo') return setPaso('contacto');
    if (compra.estado === 'listo') router.push(`/rifas/${compra.rifa.id}/numeros?numeros=${compra.numeros.join(',')}`);
    else router.back();
  };

  const formulario = (
    <FormularioIngreso
      key={`${pedido ?? 'normal'}${movil && alAbrir ? alAbrir.id : ''}`}
      pasoInicial={pedido ?? 'contacto'}
      enCompra
      textoFinal="Continuar al pago"
      paso={paso}
      alCambiarPaso={setPaso}
      alTerminar={(e) => void alTerminar(e)}
      // En celular la cuenta se crea aquí mismo y, antes de pagar, se completan los datos, como en la app.
      {...(movil ? {} : { alCuentaNueva })}
      {...(movil && alAbrir && !pedido ? { retomada: alAbrir } : {})}
      {...(movil && compra.estado === 'listo' && typeof seg === 'number' ? { arriba: <TiempoReserva numeros={compra.numeros} seg={seg} /> } : {})}
    />
  );

  if (movil)
    return (
      <MarcoCompraCelular titulo="Tu cuenta" atras={volver} seg={seg}>
        {compra.estado === 'error' && compra.codigo !== 'reserva_vencida' ? (
          <NoCargo titulo="No encontramos tu reserva" alReintentar={compra.recargar} />
        ) : (
          formulario
        )}
        {errorReserva && (
          <AvisoLinea tono="alerta" icono="alerta">
            No pudimos reservar tus números. Vuelve a elegirlos.
          </AvisoLinea>
        )}
      </MarcoCompraCelular>
    );
  return (
    <MarcoCompraF1 paso={2} reserva={reserva ?? undefined} seg={seg} celular={{ titulo: 'Tu cuenta', atras: volver }}>
      <div className="cw-pagina">
        <div className="cw-contenedor cw-com">
          <section>
            {compra.estado === 'error' && compra.codigo !== 'reserva_vencida' ? (
              <EstadoCentrado
                tono="error"
                titulo="No encontramos tu reserva"
                texto="Revisa tu conexión e inténtalo de nuevo."
                acciones={
                  <button type="button" className="cl-btn" onClick={compra.recargar}>
                    Reintentar
                  </button>
                }
              />
            ) : (
              formulario
            )}
            {errorReserva && <Aviso tipo="error">No pudimos reservar tus números. Vuelve a elegirlos.</Aviso>}
          </section>
          {compra.estado !== 'error' && (
            <aside className="cw-com__lado" aria-label="Resumen de compra">
              {compra.estado === 'listo' ? <ResumenCompra rifa={compra.rifa} rifador={compra.rifador} numeros={compra.numeros} /> : <ResumenCargando />}
            </aside>
          )}
        </div>
      </div>
    </MarcoCompraF1>
  );
}
