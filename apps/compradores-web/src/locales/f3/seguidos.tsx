'use client';

/** Compradores a quienes sigue Laura: para invitar a un grupo (C26 y C27). */
import { useState } from 'react';
import type { PerfilComprador } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Esqueleto } from '@/locales';
import { avisar, Modal } from './comunes';
import { perfilPorAlias } from './perfil-publico';
import { siguiendoDe } from './brechas';

export function useSeguidos() {
  return useConsulta<PerfilComprador[]>(async (r) => {
    const yo = await r.sesion();
    if (!yo) return [];
    const publico = await r.perfilComprador(yo.id).catch(() => null);
    const compradores = siguiendoDe(publico ?? {}).filter((s) => !s.rifadorId);
    const perfiles = await Promise.all(compradores.map((s) => perfilPorAlias(r, s.nombre).catch(() => null)));
    return perfiles.filter((p): p is PerfilComprador => p !== null);
  }, []);
}

/** Casillas de personas que sigue: marcadas por defecto las que reciben invitaciones. */
export function ListaSeguidos({
  seguidos,
  marcados,
  alCambiar,
}: {
  seguidos: PerfilComprador[];
  marcados: string[];
  alCambiar: (ids: string[]) => void;
}) {
  if (seguidos.length === 0) return <p className="cl-cuerpo cl-texto-2">Todavía no sigues a ningún comprador. Invita con el enlace.</p>;
  return (
    <>
      {seguidos.map((p) => (
        <label
          key={p.id}
          className={`cl-casilla cw-f3-casilla-persona${p.aceptaMensajes ? '' : ' is-inactiva'}`}
          style={{ alignItems: 'center', minHeight: 44, paddingBlock: 2 }}
        >
          <input
            type="checkbox"
            disabled={!p.aceptaMensajes}
            checked={marcados.includes(p.id)}
            onChange={(e) => alCambiar(e.target.checked ? [...marcados, p.id] : marcados.filter((x) => x !== p.id))}
          />
          <span className="cl-avatar" aria-hidden="true">
            {p.iniciales}
          </span>
          <span className="cl-casilla__texto">
            {p.alias}
            {!p.aceptaMensajes && <small className="cl-pie cl-texto-2"> · No recibe invitaciones de ti</small>}
          </span>
        </label>
      ))}
    </>
  );
}

export function InvitarSeguidos({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const s = useSeguidos();
  const [marcados, setMarcados] = useState<string[]>([]);
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Invitar a quienes sigues"
      pie={
        <button
          type="button"
          className="cl-btn"
          disabled={marcados.length === 0}
          onClick={() => {
            alCerrar();
            avisar('Les llega una invitación. Entran al grupo solo si la aceptan.');
            setMarcados([]);
          }}
        >
          Invitar
        </button>
      }
    >
      {s.estado === 'cargando' ? (
        <Esqueleto alto={88} />
      ) : (
        <div className="cw-f3-pila" style={{ gap: 0 }}>
          <ListaSeguidos seguidos={s.datos ?? []} marcados={marcados} alCambiar={setMarcados} />
          <p className="cl-campo__ayuda">Les llega una invitación. Entran al grupo solo si la aceptan.</p>
        </div>
      )}
    </Modal>
  );
}
