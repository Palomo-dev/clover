'use client';

/**
 * C16 · fila «Tus datos de registro»: el estado del registro de la norma (§3.3.2.1) con lo principal
 * (documento, municipio de residencia y cuándo se confirmaron) y el paso a `/perfil/registro` para verlos
 * o actualizarlos.
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { TIPOS_IDENTIFICACION, type EstadoRegistro } from '@clover/datos-compradores';
import { Icono } from '@/locales';
import { Cuadro } from '@/locales/f2/comunes';
import { useRepositorio } from '@/datos/proveedor';
import { useParametros } from '@/datos/parametros';
import { fechaCorta } from './campos';

// [pendiente de comp/] los textos pequeños de la fila.
/** `plazo`: «12 meses», de los parámetros (`jugador_actualizacion_meses`); sin él, no se dice la cifra. */
export function textoFilaRegistro(e: EstadoRegistro | null, plazo?: string): string {
  if (!e) return 'Los que pide la norma de rifas. Míralos o actualízalos.';
  if (!e.completo || !e.datos) return 'Pendientes: se piden una sola vez, antes de tu primera compra.';
  const d = e.datos;
  const doc = `${TIPOS_IDENTIFICACION[d.tipoIdentificacion]} ${d.numeroIdentificacion}`;
  const donde = `${d.municipio.nombre}, ${d.municipio.departamento}`;
  if (e.requiereConfirmacion) return `${doc} · ${donde}. Toca confirmarlos${plazo ? `: pasaron ${plazo}` : ''}.`;
  const cuando = e.confirmadoEn ? ` Confirmados el ${fechaCorta(e.confirmadoEn.slice(0, 10))}.` : '';
  return `${doc} · ${donde}.${cuando}`;
}

export function FilaRegistro() {
  const repo = useRepositorio();
  const plazo = useParametros()?.textos.actualizacionJugador;
  const [estado, setEstado] = useState<EstadoRegistro | null>(null);
  useEffect(() => {
    let vigente = true;
    repo.estadoRegistro().then(
      (e) => vigente && setEstado(e),
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, [repo]);
  return (
    <Link className="cw-ajuste" href="/perfil/registro">
      <Cuadro icono="cedula" />
      <span className="cw-ajuste__texto">
        <b>Datos de registro</b>
        <small>{textoFilaRegistro(estado, plazo)}</small>
        {estado && (!estado.completo || estado.requiereConfirmacion) && <span className="cl-etiqueta cl-etiqueta--pendiente">Por completar</span>}
      </span>
      <Icono nombre="adelante" tam={20} />
    </Link>
  );
}
