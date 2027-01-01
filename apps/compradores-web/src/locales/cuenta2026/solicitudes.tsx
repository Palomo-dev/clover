'use client';

/** Solicitudes: la fila de la bandeja, el pie del chat mientras se responde y quién quiere entrar a un grupo. */
import Link from 'next/link';
import { useState } from 'react';
import type { Conversacion, Persona } from '@clover/datos-compradores';
import { Icono } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { medirPie, textoPlano } from '../f3/chat';
import { Av, avisar } from '../f3/comunes';
import { Avatar, FilaConBoton, Grupo, NoCargo, Seccion, useCelular } from '../f3/celular';
import { mensajeError } from './regalo-piezas';

/** «Solicitudes», debajo del Asistente. Con una sola lleva directo al mensaje; con varias, a la lista. */
export function FilaSolicitudes({ solicitudes, elegida }: { solicitudes: Conversacion[]; elegida?: string }) {
  const [primera] = solicitudes;
  if (!primera) return null;
  const n = solicitudes.length;
  return (
    <Link
      className="cw-m-fila"
      href={n === 1 ? `/mensajes/${primera.id}` : '/mensajes?ver=solicitudes'}
      aria-current={solicitudes.some((s) => s.id === elegida) ? 'true' : undefined}
      data-fila
    >
      <Av nombre="Solicitudes" tam={46} icono="perfil" />
      <span className="cw-m-fila__texto">
        <b>Solicitudes</b>
        <span className="cw-m-fila__abajo">
          <small>{n === 1 ? `${primera.nombre} quiere escribirte` : `${primera.nombre} y ${n - 1} más quieren escribirte`}</small>
          <span className="cw-m-cuenta" aria-label={n === 1 ? '1 por responder' : `${n} por responder`}>
            {n}
          </span>
        </span>
      </span>
    </Link>
  );
}

/** Todas las solicitudes, en lugar de la bandeja. */
export function ListaSolicitudes({ solicitudes, elegida }: { solicitudes: Conversacion[]; elegida?: string }) {
  return (
    <>
      <Link className="cw-m-fila cw-m-volver26" href="/mensajes">
        <Icono nombre="atras" tamano={20} />
        <b>Solicitudes</b>
      </Link>
      {solicitudes.length === 0 && <p className="cw-m-lista__nota">No tienes solicitudes por responder.</p>}
      {solicitudes.map((s) => (
        <Link key={s.id} className="cw-m-fila" href={`/mensajes/${s.id}?ver=solicitudes`} aria-current={elegida === s.id ? 'true' : undefined} data-fila>
          <Av nombre={s.nombre} tam={46} imagen={s.foto ?? null} />
          <span className="cw-m-fila__texto">
            <b>{s.nombre}</b>
            <small>{textoPlano(s.vistaPrevia)}</small>
          </span>
        </Link>
      ))}
    </>
  );
}

/** En lugar de la barra de escribir, hasta que la persona responda. */
export function PieSolicitud({ nombre, ocupado, alResponder, alReportar }: { nombre: string; ocupado: boolean; alResponder: (aceptar: boolean) => void; alReportar: () => void }) {
  return (
    <div className="cw-m-pide26" ref={medirPie} role="group" aria-label={`Solicitud de ${nombre}`}>
      <b>¿Quieres hablar con {nombre}?</b>
      <small>No sabe que lo leíste hasta que aceptes.</small>
      <div className="cw-dos-botones26">
        <button type="button" className="cl-btn cl-btn--secundario" disabled={ocupado} onClick={() => alResponder(false)}>
          No, gracias
        </button>
        <button type="button" className="cl-btn" disabled={ocupado} onClick={() => alResponder(true)}>
          Aceptar
        </button>
      </div>
      <button type="button" className="cl-enlace cw-m-pide26__reportar" disabled={ocupado} onClick={alReportar}>
        Reportar y bloquear
      </button>
    </div>
  );
}

/** Quién quiere entrar al grupo: solo para quien lo administra. */
export function QuierenEntrar({ grupoId, alCambiar }: { grupoId: string; alCambiar: () => void }) {
  const repo = useRepositorio();
  const c = useConsulta((r) => r.solicitudesGrupo(grupoId), [grupoId]);
  const [resueltas, setResueltas] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const responder = async (p: Persona, aceptar: boolean) => {
    setOcupado(p.id);
    try {
      await repo.responderSolicitudGrupo(grupoId, p.id, aceptar);
      setResueltas((x) => [...x, p.id]);
      avisar(aceptar ? `${p.nombre} ya está en el grupo.` : `${p.nombre} no entra al grupo.`);
      if (aceptar) alCambiar();
    } catch (e) {
      avisar(mensajeError(e, 'No pudimos guardar tu respuesta. Intenta de nuevo.'), 'error');
    } finally {
      setOcupado(null);
    }
  };
  const lista = (c.datos ?? []).filter((p) => !resueltas.includes(p.id));
  const celular = useCelular();
  if (celular && c.estado === 'error') return <NoCargo titulo="No cargaron las solicitudes" alReintentar={c.recargar} />;
  if (lista.length === 0) return null;
  if (celular) {
    return (
      <Seccion titulo="Quieren entrar">
        <Grupo>
          {lista.map((p) => (
            <FilaConBoton
              key={p.id}
              avatar={<Avatar nombre={p.nombre} tam={40} foto={p.foto ?? null} />}
              nombre={p.nombre}
              detalle={p.ciudad}
              href={`/compradores/${encodeURIComponent(p.alias ?? p.nombre)}?desde=mensajes`}
              boton={
                <>
                  <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" disabled={ocupado === p.id} aria-label={`No dejar entrar a ${p.nombre}`} onClick={() => void responder(p, false)}>
                    No
                  </button>
                  <button type="button" className="cl-btn cl-btn--compacto" disabled={ocupado === p.id} aria-label={`Aceptar a ${p.nombre}`} onClick={() => void responder(p, true)}>
                    Aceptar
                  </button>
                </>
              }
            />
          ))}
        </Grupo>
      </Seccion>
    );
  }
  return (
    <div className="cw-m-tarjeta">
      <h2>Quieren entrar</h2>
      <ul className="cw-m-miembros">
        {lista.map((p) => (
          <li key={p.id} className="cw-m-entra26">
            <Link className="cw-m-miembro__quien" href={`/compradores/${encodeURIComponent(p.alias ?? p.nombre)}?desde=mensajes`}>
              <Av nombre={p.nombre} tam={40} imagen={p.foto ?? null} />
              <span className="cw-m-fila__texto">
                <b>{p.nombre}</b>
                {p.ciudad && <small>{p.ciudad}</small>}
              </span>
            </Link>
            <span className="cw-dos-botones26">
              <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" disabled={ocupado === p.id} aria-label={`No dejar entrar a ${p.nombre}`} onClick={() => void responder(p, false)}>
                No
              </button>
              <button type="button" className="cl-btn cl-btn--compacto" disabled={ocupado === p.id} aria-label={`Aceptar a ${p.nombre}`} onClick={() => void responder(p, true)}>
                Aceptar
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
