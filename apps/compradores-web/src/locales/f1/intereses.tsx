'use client';

/**
 * C18 · Intereses: cuadrícula de Tarjetas de interés y diálogo de primer ingreso.
 * Las tarjetas son los grupos de la lista única (`catalogoCategorias`), los mismos chips de C1; se guarda el nombre
 * del grupo («Tecnología») y el repositorio lo manda a la API con su código.
 */
import { useState } from 'react';
import type { Categoria } from '@clover/datos-compradores';
import { ErrorCarga, Icono } from '@/locales';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Aviso } from './comun';
import { Modal } from './capas';

export const AVISO_OMITIR = 'Puedes elegir tus intereses después en Perfil.';
export const ERROR_GUARDAR = 'No pudimos guardar tus intereses. Revisa tu conexión e inténtalo de nuevo.';

export function elegidas(n: number): string {
  return `${n} ${n === 1 ? 'elegida' : 'elegidas'}`;
}

/** Una Tarjeta de interés por grupo de la lista única, en dos columnas. Tab entre tarjetas, Espacio para elegir. */
export function CuadriculaIntereses({
  valor,
  alCambiar,
  deshabilitada,
}: {
  valor: Categoria[];
  alCambiar: (v: Categoria[]) => void;
  deshabilitada?: boolean;
}) {
  const catalogo = useConsulta((r) => r.catalogoCategorias(), []);
  if (catalogo.estado === 'cargando') return <CuadriculaInteresesCargando />;
  if (catalogo.estado === 'error') {
    // [pendiente de comp/] Error al cargar la lista de categorías.
    return <ErrorCarga titulo="No pudimos cargar las categorías" texto="Revisa tu conexión e inténtalo de nuevo." alReintentar={catalogo.recargar} />;
  }
  const grupos = catalogo.datos.grupos.map((g) => g.nombre as Categoria);
  return (
    <div className="cw-f1-intereses" role="group" aria-label="Categorías de premios">
      {grupos.map((c) => {
        const si = valor.includes(c);
        return (
          <button
            key={c}
            className="cw-f1-interes"
            type="button"
            aria-pressed={si}
            disabled={deshabilitada}
            onClick={() => alCambiar(si ? valor.filter((x) => x !== c) : [...valor, c])}
          >
            {c}
            {si && <Icono nombre="check" />}
          </button>
        );
      })}
    </div>
  );
}

/** Esqueleto de las tarjetas (gris 50). */
export function CuadriculaInteresesCargando() {
  return (
    <div className="cw-f1-intereses" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className="cl-esqueleto cw-f1-interes-esq" />
      ))}
    </div>
  );
}

/** Diálogo de primer ingreso (588), sobre la pantalla donde está la persona. */
export function DialogoIntereses({
  abierto,
  inicial,
  alOmitir,
  alGuardar,
}: {
  abierto: boolean;
  inicial: Categoria[];
  alOmitir: () => void;
  alGuardar: (v: Categoria[]) => void;
}) {
  const repo = useRepositorio();
  const [valor, setValor] = useState<Categoria[]>(inicial);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    setError(false);
    try {
      await repo.guardarIntereses(valor);
      alGuardar(valor);
    } catch {
      setError(true);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal abierto={abierto} alEscape={alOmitir} etiquetadoPor="c18-titulo" className="cw-dialogo cw-f1-dialogo">
      <button className="cl-btn cl-btn--texto cw-f1-omitir cw-f1-btn-corto" type="button" onClick={alOmitir}>
        Omitir
      </button>
      <h2 className="cl-h2 cw-f1-sin-anillo" id="c18-titulo" tabIndex={-1} data-foco-inicial>
        ¿Qué premios te interesan?
      </h2>
      <p className="cl-cuerpo cl-texto-2 cw-f1-m8">
        Elige al menos una categoría. Con eso ordenamos las rifas que ves. Puedes cambiarlo cuando quieras en Perfil.
      </p>
      <div className="cw-f1-m24">
        <CuadriculaIntereses valor={valor} alCambiar={setValor} deshabilitada={guardando} />
      </div>
      <p className="cl-pie cl-texto-2 cw-f1-m16">Solo usamos tus intereses para ordenar lo que ves.</p>
      {error && (
        <Aviso tipo="error" className="cw-f1-m16">
          {ERROR_GUARDAR}
        </Aviso>
      )}
      {valor.length === 0 && (
        <p className="cl-pie cl-texto-2 cw-f1-m16" id="c18-ayuda">
          Elige al menos una categoría.
        </p>
      )}
      <div className="cw-f1-dialogo__pie cw-f1-m24">
        <span className="cl-dato" aria-live="polite">
          {elegidas(valor.length)}
        </span>
        <button
          className="cl-btn"
          type="button"
          disabled={valor.length === 0 || guardando}
          aria-describedby={valor.length === 0 ? 'c18-ayuda' : undefined}
          onClick={guardar}
        >
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </Modal>
  );
}
