'use client';

/**
 * Completa tu registro (norma de Coljuegos §3.3.2.1), entre C5 y C6: los datos de identidad se piden una
 * sola vez, antes de la primera compra. Llegan aquí la cuenta nueva de C5 (el registro crea la cuenta con
 * los datos del documento) y quien tiene cuenta sin registro o con la confirmación de 12 meses vencida (C6).
 * Navegación reducida de compra; el temporizador de la reserva sigue a la vista.
 * Revisión: `?vista=` (ver `RegistroJugador`).
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorDatos, type DatosJugador, type EstadoRegistro } from '@clover/datos-compradores';
import { useConsulta, useDemo } from '@/datos/consulta';
import { ensayo, useRepositorio, useSesion } from '@/datos/proveedor';
import { Aviso } from '@/locales/f1/comun';
import { CabezaResumen, FilasResumen, MarcoCompraF1, ResponsableBloque, TemporizadorCorto, useSegundos } from '@/locales/f1/compra';
import { CLAVES, memoria, useGuardado, type CuentaNueva } from '@/locales/f1/memoria';
import { useCompra } from '@/locales/f1/usarCompra';
import { RegistroJugador, type VistaRegistro } from '@/locales/registro/registro';
import { ubicacionParaCompra } from '@/locales/registro/ubicacion';

export default function PaginaRegistroCompra() {
  const router = useRouter();
  const params = useSearchParams();
  const demo = useDemo();
  const repo = useRepositorio();
  const { comprador, cargando: cargandoSesion, marcarIngreso, refrescar } = useSesion();
  const compra = useCompra();
  const guardada = useGuardado<CuentaNueva>('session', CLAVES.cuentaNueva);
  // Cuenta nueva de C5 que todavía no tiene sesión (con sesión, la memoria vieja no cuenta).
  const cuentaNueva = guardada && !comprador ? guardada : null;
  const creoCuenta = useRef(false);
  // Cuenta con sesión pero sin datos (API: `datos_completos` en falso): el registro también los completa.
  const sinDatos = Boolean(comprador && !comprador.nombre.trim());
  const contactoCuenta = cuentaNueva?.contacto ?? (sinDatos ? comprador?.correo || comprador?.celular : undefined);
  const vista = params.get('vista') as VistaRegistro | null;
  const pasoManual = Number(params.get('paso')) || undefined;
  const verEnsayo = ensayo || demo === 'ensayo';
  const [menor, setMenor] = useState(false);
  const [errorReserva, setErrorReserva] = useState(false);

  const reserva = compra.estado === 'listo' ? compra.reserva : null;
  const irAVencida = useCallback(() => router.replace(`/compra/${compra.idReserva}/fallido?motivo=vencida`), [router, compra.idReserva]);
  const seg = useSegundos(menor ? undefined : reserva?.vence, irAVencida);
  const consulta = compra.estado === 'listo' && !compra.reserva ? `?rifa=${compra.rifa.id}&numeros=${compra.numeros.join(',')}` : '';

  const registro = useConsulta<EstadoRegistro | null>(async (r) => (comprador ? r.estadoRegistro() : null), [comprador?.id], {
    activa: !cargandoSesion,
  });

  // Sin sesión y sin cuenta nueva de C5: a C5.
  useEffect(() => {
    if (cargandoSesion || comprador || cuentaNueva || vista || compra.estado !== 'listo') return;
    router.replace(`/compra/${compra.idReserva}/ingreso${consulta}`);
  }, [cargandoSesion, comprador, cuentaNueva, vista, compra, router, consulta]);

  // Registro completo y vigente: aquí no hay nada que hacer.
  useEffect(() => {
    if (vista || cuentaNueva || creoCuenta.current || registro.estado !== 'listo' || !registro.datos) return;
    if (registro.datos.completo && !registro.datos.requiereConfirmacion) router.replace(`/compra/${compra.idReserva}/pago${consulta}`);
  }, [vista, cuentaNueva, registro, router, compra.idReserva, consulta]);

  useEffect(() => {
    if (compra.estado === 'error' && compra.codigo === 'reserva_vencida') irAVencida();
  }, [compra, irAVencida]);

  /**
   * Cuenta nueva (o con sesión y sin datos): se completa con los datos del documento; nombre y documento
   * ya no se piden en C5.
   */
  const crearCuenta = async (d: DatosJugador) => {
    if (!contactoCuenta) return;
    const nueva = Boolean(cuentaNueva);
    await repo.registrar({
      contacto: contactoCuenta,
      nombre: [d.primerNombre, d.segundoNombre].filter(Boolean).join(' '),
      apellido: [d.primerApellido, d.segundoApellido].filter(Boolean).join(' '),
      tipoDocumento: d.tipoIdentificacion,
      documento: d.numeroIdentificacion,
      mayorDeEdad: true,
      aceptaTerminos: d.autorizaDatos,
    });
    creoCuenta.current = nueva;
    await marcarIngreso();
  };

  /** Datos guardados: la reserva pasa a la cuenta (o se hace) y sigue el pago. */
  const alTerminar = async () => {
    if (compra.estado !== 'listo') return;
    let id = compra.reserva?.id;
    try {
      if (creoCuenta.current && id) await repo.asociarReserva(id);
      else if (!id) {
        const { ubicacion } = await ubicacionParaCompra();
        const r = await repo.reservar(compra.rifa.id, compra.numeros, ubicacion ? { ubicacion } : undefined);
        memoria.guardarCompra(r.id, { rifaId: compra.rifa.id, numeros: r.numeros, origen: compra.origen });
        id = r.id;
      }
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === 'reserva_vencida') return irAVencida();
      setErrorReserva(true);
      return;
    }
    memoria.guardarCuentaNueva(null);
    // El nombre y el documento de la cuenta salen del registro: C6 los muestra en «El boleto queda a nombre de…».
    await refrescar().catch(() => undefined);
    router.replace(`/compra/${id}/pago`);
  };

  const alMenor = () => {
    setMenor(true);
    if (reserva) void repo.liberarReserva(reserva.id).catch(() => undefined);
  };

  const volver = () => {
    if (compra.estado === 'listo') router.push(`/rifas/${compra.rifa.id}/numeros?numeros=${compra.numeros.join(',')}`);
    else router.back();
  };

  // Una vez a la vista, el formulario no se desmonta aunque la sesión cambie al crear la cuenta nueva.
  const listoAhora = compra.estado === 'listo' && !cargandoSesion && (registro.estado === 'listo' || Boolean(!comprador && (cuentaNueva || vista)));
  const [fijo, setFijo] = useState(false);
  if (listoAhora && !fijo) setFijo(true);
  const listo = listoAhora || fijo;
  const estado = registro.estado === 'listo' ? registro.datos : null;

  return (
    <MarcoCompraF1
      paso={2}
      reserva={menor ? undefined : (reserva ?? undefined)}
      seg={menor ? null : seg}
      bandaEnsayo={verEnsayo}
      alSalir={menor ? () => router.push('/descubrir') : undefined}
      celular={{ titulo: 'Completa tu registro', atras: menor ? '/descubrir' : volver }}
    >
      <div className="cw-pagina cw-f1-c5 cw-reg-pagina">
        <div className="cw-contenedor cw-reticula">
          <section className="cw-c8 cw-f1-col">
            {compra.estado === 'listo' && typeof seg === 'number' && !menor && (
              <div className="cw-f1-solo-movil cw-f1-temporizador-movil">
                <TemporizadorCorto seg={seg} numeros={compra.numeros} />
              </div>
            )}
            {compra.estado === 'error' && compra.codigo !== 'reserva_vencida' ? (
              <Aviso tipo="error">No encontramos tu reserva. Vuelve a elegir tus números.</Aviso>
            ) : registro.estado === 'error' ? (
              <Aviso
                tipo="error"
                accion={
                  <button type="button" className="cl-btn cl-btn--texto cw-f1-btn-corto" onClick={registro.recargar}>
                    Reintentar
                  </button>
                }
              >
                No pudimos cargar tus datos. Revisa tu conexión e inténtalo de nuevo.
              </Aviso>
            ) : listo ? (
              <RegistroJugador
                contexto="compra"
                comprador={comprador}
                estado={estado}
                cuentaNueva={Boolean(cuentaNueva)}
                ensayo={verEnsayo}
                vista={vista}
                pasoManual={pasoManual}
                antesDeGuardar={contactoCuenta ? crearCuenta : undefined}
                alTerminar={() => void alTerminar()}
                alMenor={alMenor}
              />
            ) : (
              <div aria-busy="true" className="cw-f1-form cw-f1-col" style={{ gap: 12 }}>
                <span className="cl-oculto" role="status">
                  Cargando
                </span>
                <span className="cl-esqueleto cl-esqueleto--titulo" />
                <span className="cl-esqueleto" style={{ height: 72 }} />
                <span className="cl-esqueleto" style={{ height: 72 }} />
                <span className="cl-esqueleto" style={{ height: 72 }} />
              </div>
            )}
            {errorReserva && (
              <Aviso tipo="error" className="cw-f1-m16">
                No pudimos reservar tus números. Vuelve a elegirlos.
              </Aviso>
            )}
          </section>

          {!menor && (
            <aside className="cw-c4 cw-fija cw-f1-resumen cw-f1-c5-resumen" aria-label="Resumen de compra">
              {compra.estado === 'listo' ? (
                <>
                  {typeof seg === 'number' && <TemporizadorCorto seg={seg} numeros={compra.numeros} />}
                  <div className="cw-f1-m16">
                    <CabezaResumen rifa={compra.rifa} rifador={compra.rifador} />
                  </div>
                  <FilasResumen rifa={compra.rifa} numeros={compra.numeros} className="cw-f1-m16" />
                  <ResponsableBloque />
                </>
              ) : (
                <div aria-busy="true" className="cw-f1-col" style={{ gap: 12 }}>
                  <span className="cl-esqueleto" style={{ height: 40 }} />
                  <span className="cl-esqueleto" style={{ height: 200 }} />
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    </MarcoCompraF1>
  );
}
