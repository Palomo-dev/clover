'use client';

/** C8 · El pago no pasó o se acabó el tiempo, en celular: qué pasó, cómo quedaron los números y qué sigue, como en la app. */
import { fecha, type Numero } from '@clover/datos-compradores';
import { Etiqueta, Icono } from '@clover/ui-web';
import { Boton, Enlace, Seccion, TituloGrande, useTx } from '@/locales/cuenta-celular/piezas';
import { EstadoCelular } from './celular-piezas';
import { estadoVisible, textoEstadoNumero } from '@/locales/estados-numero';
import { MarcoCompraCelular } from './compra-celular';

/** «0003», «0003 y 0007» o «0003, 0007 y 0012». */
export const conY = (n: readonly string[]): string => (n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`);

/** «Tuyo» no aplica aquí: ese número ya lo compraste en otra compra. */
const comoQuedo = (n: Numero) => {
  const estado = estadoVisible(n, { tuyoComo: 'vendido' });
  return estado === 'reservado' ? 'Ya lo reservaron' : estado === 'vendido' ? 'Ya se vendió' : textoEstadoNumero(n);
};
const libre = (n: Numero) => estadoVisible(n) === 'disponible';

export function FallidoCelular({
  vencida,
  explicacion,
  estado,
  numeros,
  viva,
  seguir,
  intento,
  alReintentar,
}: {
  vencida: boolean;
  explicacion: string;
  estado: 'cargando' | 'listo' | 'error';
  numeros: readonly Numero[];
  viva: boolean;
  /** A dónde lleva el botón de abajo. */
  seguir: string;
  intento?: { referencia?: string | undefined; fecha: string } | null | undefined;
  alReintentar: () => void;
}) {
  const t = useTx();
  const tomados = viva ? [] : numeros.filter((n) => !libre(n)).map((n) => n.numero);
  const accion = viva ? 'Intentar de nuevo' : 'Volver a elegir';
  return (
    <MarcoCompraCelular cerrar atras="/descubrir" dock={estado === 'listo' ? <Boton href={seguir}>{accion}</Boton> : <Boton deshabilitado>{accion}</Boton>}>
      <span className="ca-alerta" aria-hidden="true">
        <Icono nombre={vencida ? 'reloj' : 'alerta'} tamano={32} />
      </span>
      <TituloGrande detalle={explicacion}>{vencida ? 'Se acabó el tiempo' : 'El pago no pasó'}</TituloGrande>
      <Seccion titulo="Tus números">
        {estado === 'error' ? (
          <EstadoCelular error nivel={2} icono="alerta" titulo="No pudimos cargar esto" texto="Revisa tu conexión e inténtalo de nuevo.">
            <Boton alTocar={alReintentar}>Reintentar</Boton>
          </EstadoCelular>
        ) : estado === 'cargando' ? (
          <span className="cl-esqueleto" style={{ height: 112 }} role="status" aria-label={t('Cargando tus números')} />
        ) : (
          <ul className="ca-tarjeta ca-quedaron" aria-live="polite">
            {numeros.map((n) => (
              <li key={n.numero}>
                <b>{n.numero}</b>
                <Etiqueta tono={viva || libre(n) ? 'exito' : 'neutra'}>{t(viva ? 'Reservado para ti' : comoQuedo(n))}</Etiqueta>
              </li>
            ))}
          </ul>
        )}
        {tomados.length > 0 && <p className="cc-pie cc-suave">{t(`El ${conY(tomados)} ya no está disponible. Puedes elegir otro.`)}</p>}
      </Seccion>
      {!vencida && <Enlace href="/perfil/cuenta/reclamo">¿Ves un cobro en tu cuenta? Abre un reclamo</Enlace>}
      {!vencida && intento?.referencia && <p className="ca-referencia">{t(`Referencia del intento: ${intento.referencia} · ${fecha(intento.fecha)}`)}</p>}
    </MarcoCompraCelular>
  );
}
