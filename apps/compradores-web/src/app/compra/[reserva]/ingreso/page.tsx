'use client';

/**
 * C5 · Registro o ingreso (diseno/cweb/f1/C5-1440.html, C5-1440-codigo.html, C5-390.html).
 * Con sesión salta a C6. Para revisar un paso: `?paso=codigo` o `?paso=datos`.
 * Cuenta nueva: después del código sigue «Completa tu registro» (`/compra/[reserva]/registro`), que pide
 * nombre y documento una sola vez; C5 ya no los pide.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorDatos } from '@clover/datos-compradores';
import { Icono } from '@/locales';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Aviso } from '@/locales/f1/comun';
import { CabezaResumen, FilasResumen, MarcoCompraF1, ResponsableBloque, TemporizadorCorto, useSegundos } from '@/locales/f1/compra';
import { FormularioIngreso, datosCompletos, type DatosFormulario, type PasoIngreso } from '@/locales/f1/ingreso';
import { memoria } from '@/locales/f1/memoria';
import { useCompra } from '@/locales/f1/usarCompra';
import { ubicacionParaCompra } from '@/locales/registro/ubicacion';

const ID_FORM = 'c5-datos';

export default function PaginaIngresoCompra() {
  const router = useRouter();
  const params = useSearchParams();
  const repo = useRepositorio();
  const { comprador, cargando: cargandoSesion } = useSesion();
  const compra = useCompra();
  const pedido = params.get('paso') as PasoIngreso | null;
  const [paso, setPaso] = useState<PasoIngreso>(pedido ?? 'contacto');
  const [datos, setDatos] = useState<DatosFormulario | null>(null);
  const [errorReserva, setErrorReserva] = useState(false);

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

  const volver = () => {
    if (paso === 'datos') return setPaso('codigo');
    if (paso === 'codigo') return setPaso('contacto');
    if (compra.estado === 'listo') router.push(`/rifas/${compra.rifa.id}/numeros?numeros=${compra.numeros.join(',')}`);
    else router.back();
  };

  const completo = datos ? datosCompletos(datos) : false;
  const ponerDatos = useCallback((d: DatosFormulario) => setDatos(d), []);

  return (
    <MarcoCompraF1 paso={2} reserva={reserva ?? undefined} seg={seg} celular={{ titulo: 'Tu cuenta', atras: volver }}>
      <div className="cw-pagina cw-f1-c5">
        <div className="cw-contenedor cw-reticula">
          <section className="cw-c8 cw-f1-col">
            {compra.estado === 'listo' && typeof seg === 'number' && (
              <div className="cw-f1-solo-movil cw-f1-temporizador-movil">
                <TemporizadorCorto seg={seg} numeros={compra.numeros} />
              </div>
            )}
            {compra.estado === 'error' && compra.codigo !== 'reserva_vencida' ? (
              <div className="cw-f1-estado-zona" role="alert">
                <span className="cl-icono-caja">
                  <Icono nombre="alerta" />
                </span>
                <h1 className="cl-h3">No encontramos tu reserva</h1>
                <p className="cl-cuerpo cl-texto-2">Revisa tu conexión e inténtalo de nuevo.</p>
                <button type="button" className="cl-btn cl-btn--secundario" onClick={compra.recargar}>
                  Reintentar
                </button>
              </div>
            ) : (
              <FormularioIngreso
                key={pedido ?? 'normal'}
                pasoInicial={pedido ?? 'contacto'}
                enCompra
                idFormDatos={ID_FORM}
                textoFinal="Continuar al pago"
                paso={paso}
                alCambiarPaso={setPaso}
                alCambiarDatos={ponerDatos}
                alTerminar={(e) => void alTerminar(e)}
                alCuentaNueva={alCuentaNueva}
              />
            )}
            {errorReserva && (
              <Aviso tipo="error" className="cw-f1-m16">
                No pudimos reservar tus números. Vuelve a elegirlos.
              </Aviso>
            )}
          </section>

          <aside className="cw-c4 cw-fija cw-f1-resumen cw-f1-c5-resumen" aria-label="Resumen de compra">
            {compra.estado === 'listo' ? (
              <>
                {typeof seg === 'number' && <TemporizadorCorto seg={seg} numeros={compra.numeros} />}
                <div className="cw-f1-m16">
                  <CabezaResumen rifa={compra.rifa} rifador={compra.rifador} />
                </div>
                <FilasResumen rifa={compra.rifa} numeros={compra.numeros} className="cw-f1-m16" />
                {paso === 'datos' && completo ? null : (
                  <p className="cl-pie cl-texto-2 cw-f1-m16" id="c5-ayuda">
                    Completa tus datos para continuar.
                  </p>
                )}
                <button
                  className={`cl-btn cl-btn--bloque ${paso === 'datos' && completo ? 'cw-f1-m16' : 'cw-f1-m8'}`}
                  type="submit"
                  form={ID_FORM}
                  disabled={paso !== 'datos' || !completo}
                  aria-describedby={paso === 'datos' && completo ? undefined : 'c5-ayuda'}
                >
                  Continuar al pago
                </button>
                <ResponsableBloque />
              </>
            ) : (
              <div aria-busy="true" className="cw-f1-col" style={{ gap: 12 }}>
                <span className="cl-esqueleto" style={{ height: 40 }} />
                <span className="cl-esqueleto" style={{ height: 200 }} />
              </div>
            )}
          </aside>
        </div>
      </div>
    </MarcoCompraF1>
  );
}
