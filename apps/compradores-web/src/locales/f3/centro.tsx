'use client';

/** Centro de Mensajes sin conversación abierta (C24 y fondo de C27), y el diálogo «Nuevo». */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useDemo } from '@/datos/consulta';
import { useExcluida } from '@/datos/control';
import { Icono } from '@/locales';
import { filtrar } from './bandeja';
import { useMensajes } from './chat';
import { useCelular } from './celular';
import { NuevoCelular } from './mensajes-celular';
import { FilaOpcion, Modal } from './comunes';
import { EsqueletoHilo } from './uno-a-uno';

/** Ícono en su celda, título, una línea y botones, al centro de una tarjeta. */
export function VacioCentro({ icono, titulo, texto, acciones, error }: { icono: NombreIcono; titulo: string; texto?: string; acciones?: ReactNode; error?: boolean }) {
  return (
    <div className={`cw-m-vacio${error ? ' is-error' : ''}`} role={error ? 'alert' : undefined}>
      <span className="cw-m-vacio__icono">
        <Icono nombre={icono} tam={40} />
      </span>
      <h2>{titulo}</h2>
      {texto && <p>{texto}</p>}
      {acciones && <div className="cw-m-vacio__acciones">{acciones}</div>}
    </div>
  );
}

function Contenido() {
  const demo = useDemo();
  const excluida = useExcluida();
  const { conversaciones, estado, filtro, busqueda, abrirNuevo, refrescarBandeja } = useMensajes();
  if (estado === 'cargando') return <EsqueletoHilo />;
  if (estado === 'error') {
    return (
      <VacioCentro
        error
        icono="sin-red"
        titulo="No cargaron tus mensajes"
        texto="Revisa tu conexión. No se perdió ninguno."
        acciones={
          <button type="button" className="cl-btn" onClick={refrescarBandeja}>
            Reintentar
          </button>
        }
      />
    );
  }
  const filas = demo === 'vacio' ? [] : filtrar(conversaciones, filtro, busqueda);
  if (busqueda.trim() && filas.length > 0) {
    return <VacioCentro icono="buscar" titulo={filas.length === 1 ? '1 conversación' : `${filas.length} conversaciones`} texto="Toca el resultado para abrirla." />;
  }
  if (!busqueda.trim() && filtro === 'canal' && filas.length === 0) {
    return (
      <VacioCentro
        icono="canal"
        titulo="Todavía no hay canales"
        texto="Cuando compres un boleto, te unimos al canal de esa rifa."
        acciones={
          <Link className="cl-btn" href="/rifas">
            Ver rifas
          </Link>
        }
      />
    );
  }
  if (excluida) {
    return (
      <VacioCentro
        icono="mensajes"
        titulo="Elige una conversación"
        texto="Aquí siguen tus chats sobre boletos y premios, y soporte."
        acciones={
          <Link className="cl-btn cl-btn--secundario" href="/mensajes/asistente">
            Preguntarle al Asistente
          </Link>
        }
      />
    );
  }
  const primera = filas.length === 0 && !busqueda.trim() && filtro === 'todos';
  return (
    <VacioCentro
      icono="mensajes"
      titulo={primera ? 'Todavía no tienes conversaciones' : 'Elige una conversación'}
      texto={
        primera
          ? 'Aquí verás tus chats con rifadores y compradores, tus grupos y los canales de las rifas en las que compres.'
          : 'Aquí hablas con rifadores, otros compradores, tus grupos y los canales de tus rifas.'
      }
      acciones={
        <>
          <button type="button" className="cl-btn" onClick={abrirNuevo}>
            <Icono nombre="mas" tam={20} />
            Nuevo mensaje
          </button>
          <Link className="cl-btn cl-btn--secundario" href="/mensajes/asistente">
            Preguntarle al Asistente
          </Link>
        </>
      }
    />
  );
}

export function CentroVacio() {
  return (
    <section className="cw-m-chat cw-m-centro" aria-label="Conversación">
      <Contenido />
    </section>
  );
}

/** «Nuevo»: a quién escribirle. */
export function DialogoNuevo({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const celular = useCelular();
  if (celular) return <NuevoCelular abierto={abierto} alCerrar={alCerrar} />;
  return (
    <Modal abierto={abierto} alCerrar={alCerrar} titulo="Nuevo" ancho={480}>
      <FilaOpcion icono="mensajes" titulo="Escribirle a un rifador" apoyo="Desde su perfil o su rifa" href="/rifas" alElegir={alCerrar} />
      <FilaOpcion icono="perfil" titulo="Escribirle a alguien" apoyo="Tu gente y personas de tus mismas rifas" href="/comunidad" alElegir={alCerrar} />
      <FilaOpcion icono="usuarios" titulo="Crear un grupo" apoyo="Con compradores que sigues" href="/mensajes/nuevo-grupo" alElegir={alCerrar} />
      <FilaOpcion icono="asistente" titulo="Preguntarle al Asistente" apoyo="Inteligencia artificial de Clover" href="/mensajes/asistente" alElegir={alCerrar} />
    </Modal>
  );
}
