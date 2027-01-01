'use client';

/**
 * C8 · Pago fallido o reserva vencida (tableros FalloPago y FalloVencida): `?motivo=pago|vencida`.
 * Tras un pago rechazado la reserva sigue hasta que venza: con ella se intenta de nuevo. Si ya no sirve, los números
 * quedaron libres y su estado se lee en vivo para no prometer que siguen libres.
 */
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { fecha } from '@clover/datos-compradores';
import { Icono } from '@clover/ui-web';
import { Marco } from '@/locales';
import { Esqueleto } from '@/locales/kit';
import { useConsulta } from '@/datos/consulta';
import { memoria } from '@/locales/f1/memoria';
import { useParametros } from '@/datos/parametros';
import { useMedia } from '@/locales/f1/comun';
import { FallidoCelular } from '@/locales/f1/fallido-celular';
import { estadoVisible, textoEstadoNumero } from '@/locales/estados-numero';

export default function PaginaFallido() {
  const { reserva: id } = useParams<{ reserva: string }>();
  const params = useSearchParams();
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
    const reserva = vencida || id === 'nueva' ? null : await r.reserva(id).catch(() => null);
    const viva = reserva !== null && reserva.vigente !== false && Date.parse(reserva.vence) > Date.now();
    // La reserva no debe quedar viva si se llegó aquí por otro camino.
    if (id !== 'nueva' && !viva) await r.liberarReserva(id).catch(() => undefined);
    const estados = await Promise.all(numeros.map((n) => r.buscarNumero(rifaId, n)));
    // Referencia del intento rechazado: la guardó C6 con el resultado del pago.
    const intento = memoria.pago(id);
    return { rifaId, estados, viva, origen: recordada?.origen ?? memoria.origen(rifaId) ?? `/rifas/${rifaId}`, intento };
  }, [id, params, vencida]);

  const datos = consulta.estado === 'listo' ? consulta.datos : null;
  const libres = datos?.estados.filter((n) => estadoVisible(n) === 'disponible').map((n) => n.numero) ?? [];
  const volverAElegir = datos ? `/rifas/${datos.rifaId}/numeros${libres.length ? `?numeros=${libres.join(',')}` : ''}` : '/rifas';

  const viva = datos?.viva ?? false;
  const varios = (datos?.estados.length ?? 2) > 1;
  const movil = useMedia('(max-width: 767px)');
  const explicacion = vencida
    ? `${parametros ? `Pasaron los ${parametros.textos.reserva} sin recibir el pago` : 'No recibimos el pago a tiempo'}. No se hizo ningún cobro.`
    : `La pasarela lo rechazó. No se hizo ningún cobro.${viva ? ` ${varios ? 'Tus números siguen reservados' : 'Tu número sigue reservado'} mientras se acaba el tiempo.` : ''}`;

  if (movil)
    return (
      <FallidoCelular
        vencida={vencida}
        explicacion={explicacion}
        estado={consulta.estado}
        numeros={datos?.estados ?? []}
        viva={viva}
        seguir={viva ? `/compra/${id}/pago` : volverAElegir}
        intento={datos?.intento}
        alReintentar={consulta.recargar}
      />
    );
  return (
    <Marco activa="rifas" pie celular={{ titulo: vencida ? 'Reserva vencida' : 'Pago', atras: datos?.origen ?? '/rifas' }}>
      <div className="cw-pagina">
        <div className="cw-fallo">
          <span className="cw-fallo__icono">
            <Icono nombre={vencida ? 'reloj' : 'alerta'} tamano={32} />
          </span>
          <h1>{vencida ? 'Se acabó el tiempo' : 'El pago no pasó'}</h1>
          <p className="cw-com__apoyo">{explicacion}</p>
          <h2>Tus números</h2>
          {consulta.estado === 'cargando' ? (
            <Esqueleto alto={136} />
          ) : consulta.estado === 'error' ? (
            <p className="cw-com__apoyo">No pudimos consultar el estado de tus números.</p>
          ) : (
            <ul className="cw-tarjeta" aria-live="polite">
              {datos?.estados.map((n) => {
                const libre = viva || estadoVisible(n) === 'disponible';
                return (
                  <li key={n.numero}>
                    <b>{n.numero}</b>
                    {/* En C8 «Tuyo» no aplica: ese número ya lo compraste en otra compra. */}
                    <span className={`cl-etiqueta${libre ? ' cl-etiqueta--exito' : ''}`}>
                      {viva ? 'Reservado para ti' : estadoVisible(n) === 'reservado' ? 'Ya lo reservaron' : textoEstadoNumero(n, { tuyoComo: 'vendido' })}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="cw-com__acciones">
            <Link className="cl-btn" href={viva ? `/compra/${id}/pago` : volverAElegir}>
              {viva ? 'Intentar de nuevo' : vencida ? (varios ? 'Volver a elegirlos' : 'Volver a elegirlo') : 'Volver a elegir'}
            </Link>
            {vencida ? (
              <Link className="cl-enlace" href="/rifas">
                Ver otras rifas
              </Link>
            ) : (
              <Link className="cl-enlace" href="/perfil/cuenta/reclamo">
                ¿Ves un cobro en tu cuenta? Abre un reclamo
              </Link>
            )}
          </div>
          {!vencida && datos?.intento?.referencia && (
            <p className="cw-fallo__referencia">
              Referencia del intento: {datos.intento.referencia} · {fecha(datos.intento.fecha)}
            </p>
          )}
        </div>
      </div>
    </Marco>
  );
}
