'use client';

/**
 * C8 · Pago fallido o reserva vencida (diseno/cweb/f1/C8-*.html): `?motivo=pago|vencida`.
 * Los números ya quedaron libres; su estado se lee en vivo para no prometer que siguen libres.
 */
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { fecha } from '@clover/datos-compradores';
import { Icono } from '@/locales';
import { useConsulta } from '@/datos/consulta';
import { MarcoCompraF1, ResponsableBloque } from '@/locales/f1/compra';
import { memoria } from '@/locales/f1/memoria';
import { useParametros } from '@/datos/parametros';
import { estadoVisible, textoEstadoNumero } from '@/locales/estados-numero';

export default function PaginaFallido() {
  const { reserva: id } = useParams<{ reserva: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const vencida = params.get('motivo') === 'vencida';
  const parametros = useParametros();

  // Lo que se reservó: de la memoria de la compra o, para revisar, de ?rifa=&numeros=.
  const consulta = useConsulta(async (r) => {
    const recordada = memoria.compra(id);
    let rifaId = recordada?.rifaId ?? params.get('rifa');
    let numeros = recordada?.numeros ?? params.get('numeros')?.split(',').filter(Boolean) ?? [];
    if (!rifaId) {
      const reserva = await r.reserva(id);
      rifaId = reserva.rifaId;
      numeros = reserva.numeros;
    }
    // La reserva no debe quedar viva si se llegó aquí por otro camino.
    if (id !== 'nueva') await r.liberarReserva(id).catch(() => undefined);
    const estados = await Promise.all(numeros.map((n) => r.buscarNumero(rifaId, n)));
    // Referencia del intento rechazado: la guardó C6 con el resultado del pago.
    const intento = memoria.pago(id);
    return { rifaId, estados, origen: recordada?.origen ?? memoria.origen(rifaId) ?? `/rifas/${rifaId}`, intento };
  }, [id, params]);

  const datos = consulta.estado === 'listo' ? consulta.datos : null;
  const libres = datos?.estados.filter((n) => estadoVisible(n) === 'disponible').map((n) => n.numero) ?? [];
  const tomados = datos?.estados.filter((n) => estadoVisible(n) !== 'disponible') ?? [];
  const salir = () => router.push(datos?.origen ?? '/rifas');
  const volverAElegir = datos ? `/rifas/${datos.rifaId}/numeros${libres.length ? `?numeros=${libres.join(',')}` : ''}` : '/rifas';

  return (
    <MarcoCompraF1 paso={3} alSalir={salir} celular={{ cerrar: salir }}>
      <div className="cw-pagina cw-f1-c8">
        <div className="cw-f1-centro6 cw-f1-col">
          <span className="cl-icono-caja cw-f1-icono-gris">
            <Icono nombre="alerta" />
          </span>
          <h1 className="cl-h2 cw-f1-m16">{vencida ? 'Tu reserva venció' : 'El pago no se completó'}</h1>
          {vencida ? (
            <>
              <p className="cl-cuerpo cw-f1-m8">
                {parametros ? `Pasaron los ${parametros.textos.reserva}` : 'Se acabó el tiempo de tu reserva'} y no recibimos el pago. No se hizo ningún cobro.
              </p>
              <p className="cl-cuerpo cw-f1-m8">Tus números quedaron libres para otras personas.</p>
            </>
          ) : (
            <>
              <p className="cl-cuerpo cw-f1-m8">La pasarela de pagos rechazó el pago. No se hizo ningún cobro.</p>
              <p className="cl-cuerpo cw-f1-m8">Tus números quedaron libres. Si quieres, puedes volver a elegirlos.</p>
            </>
          )}
          <div className="cw-f1-liberados cw-f1-m24">
            <p className="cl-pie cl-texto-2">Tus números</p>
            {consulta.estado === 'cargando' ? (
              <span className="cl-esqueleto cw-f1-m8" style={{ display: 'block', height: 32 }} aria-label="Cargando" />
            ) : consulta.estado === 'error' ? (
              <p className="cl-cuerpo cl-texto-2 cw-f1-m8">No pudimos consultar el estado de tus números.</p>
            ) : (
              <ul className="cw-f1-m8">
                {datos?.estados.map((n) => (
                  <li key={n.numero}>
                    <span className="cl-dato">{n.numero}</span>
                    <span className="cl-etiqueta" aria-live="polite">
                      {/* En C8 «Tuyo» no aplica: ese número ya lo compraste en otra compra. */}
                      {textoEstadoNumero(n, { tuyoComo: 'vendido' })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {tomados.map((n) => (
              <p key={n.numero} className="cl-pie cl-texto-2 cw-f1-m4">
                El {n.numero} ya no está disponible. Puedes elegir otro.
              </p>
            ))}
          </div>
          {!vencida && datos?.intento?.referencia && (
            <p className="cl-dato cl-texto-2 cw-f1-m12 cw-f1-referencia">
              Referencia del intento: {datos.intento.referencia} · {fecha(datos.intento.fecha)}
            </p>
          )}
          <Link className="cl-btn cl-btn--bloque cw-f1-m24" href={volverAElegir}>
            Volver a elegir
          </Link>
          {!vencida && (
            <Link className="cl-btn cl-btn--texto cw-f1-m8 cw-f1-btn-corto" href="/perfil/cuenta/reclamo" style={{ alignSelf: 'center' }}>
              ¿Ves un cobro en tu cuenta? Abre un reclamo
            </Link>
          )}
          <ResponsableBloque />
        </div>
      </div>
    </MarcoCompraF1>
  );
}
