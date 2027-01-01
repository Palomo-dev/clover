'use client';

/** Compradores a quienes sigue la persona: para invitar a un grupo (C26 y C27). */
import { useState } from 'react';
import { ErrorDatos, type PerfilComprador } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Esqueleto, Icono } from '@/locales';
import { useCelular } from './celular';
import { InvitarCelular } from './grupo-celular';
import { Av, avisar, compartir, copiar, Modal, puedeCompartir } from './comunes';

export function useSeguidos() {
  return useConsulta<PerfilComprador[]>(async (r) => {
    const yo = await r.sesion();
    if (!yo) return [];
    // De cada persona hace falta saber si recibe invitaciones.
    const compradores = (await r.seguidos()).filter((p) => p.tipo === 'comprador');
    const perfiles = await Promise.all(compradores.map((p) => r.perfilComprador(p.id).catch(() => null)));
    return perfiles.filter((p): p is PerfilComprador => p !== null);
  }, []);
}

/** Casillas de personas que sigue. Quien no recibe invitaciones se ve, pero no se puede marcar. */
export function ListaSeguidos({ seguidos, marcados, alCambiar }: { seguidos: PerfilComprador[]; marcados: string[]; alCambiar: (ids: string[]) => void }) {
  if (seguidos.length === 0) return <p>Todavía no sigues a ningún comprador. Invita con el enlace.</p>;
  return (
    <div className="cw-m-personas">
      {seguidos.map((p) => (
        <label key={p.id} className={`cl-casilla cw-m-persona${p.aceptaMensajes ? '' : ' is-deshabilitado'}`}>
          <Av nombre={p.alias} tam={40} siglas={p.iniciales} imagen={p.foto ?? null} apagado={!p.aceptaMensajes} />
          <span className="cw-m-fila__texto">
            <b>{p.alias}</b>
            <small>{p.aceptaMensajes ? 'Recibe invitaciones' : 'No recibe invitaciones de ti'}</small>
          </span>
          <input
            type="checkbox"
            disabled={!p.aceptaMensajes}
            checked={marcados.includes(p.id)}
            onChange={(e) => alCambiar(e.target.checked ? [...marcados, p.id] : marcados.filter((x) => x !== p.id))}
          />
        </label>
      ))}
    </div>
  );
}

/** «Invitar»: el enlace del grupo y las personas que sigues. */
export function InvitarAlGrupo({ abierto, alCerrar, enlace, grupo, grupoId, miembros = [] }: { abierto: boolean; alCerrar: () => void; enlace: string; grupo: string; grupoId: string; miembros?: string[] }) {
  const repo = useRepositorio();
  const s = useSeguidos();
  const [marcados, setMarcados] = useState<string[]>([]);
  const celular = useCelular();
  const invitar = (listo: string) => {
    alCerrar();
    const personas = marcados;
    setMarcados([]);
    repo.invitarAGrupo(grupoId, personas).then(
      () => avisar(listo),
      (e: unknown) => avisar(e instanceof ErrorDatos && e.message ? e.message : 'No pudimos invitar. Intenta de nuevo.', 'error'),
    );
  };
  if (celular) {
    return (
      <InvitarCelular
        abierto={abierto}
        alCerrar={alCerrar}
        enlace={enlace}
        grupo={grupo}
        miembros={miembros}
        seguidos={s.datos ?? []}
        cargando={s.estado === 'cargando'}
        marcados={marcados}
        alMarcar={setMarcados}
        alInvitar={() => invitar('Enviamos las invitaciones.')}
      />
    );
  }
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Invitar"
      pie={
        <button
          type="button"
          className="cl-btn cl-btn--bloque"
          disabled={marcados.length === 0}
          onClick={() => invitar('Les llega una invitación. Entran al grupo solo si la aceptan.')}
        >
          {marcados.length > 0 ? `Invitar a ${marcados.length}` : 'Invitar'}
        </button>
      }
    >
      <div className="cw-m-enlace">
        <input type="text" value={enlace} readOnly aria-label="Enlace del grupo" onFocus={(e) => e.target.select()} />
        <button type="button" className="cl-btn cl-btn--compacto" onClick={() => void copiar(enlace)}>
          <Icono nombre="copiar" tam={20} />
          Copiar
        </button>
      </div>
      {puedeCompartir() && (
        <button type="button" className="cl-btn cl-btn--texto cl-btn--compacto" onClick={() => void compartir(`/g/${enlace.split('/').pop() ?? ''}`, grupo)}>
          <Icono nombre="compartir" tam={20} />
          Compartir enlace
        </button>
      )}
      <h3 className="cw-m-subtitulo">Personas que sigues</h3>
      {s.estado === 'cargando' ? <Esqueleto alto={88} /> : <ListaSeguidos seguidos={s.datos ?? []} marcados={marcados} alCambiar={setMarcados} />}
      <p className="cw-m-letra">Entran al grupo solo si aceptan.</p>
    </Modal>
  );
}
