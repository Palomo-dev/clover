'use client';

/** C23 · Privacidad (`/perfil/privacidad`). */
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import type { Privacidad, Visibilidad } from '@clover/datos-compradores';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Cargando, Esqueleto, ErrorCarga, Icono, Marco, Pagina } from '@/locales';
import { Avisos, avisar, Confirmar, iniciales, PestanasAjustes, SubnavAjustes } from '@/locales/f3/comunes';
import { useExigirSesion } from '@/locales/f3/sesion';

type Interruptor = 'mostrarFoto' | 'mostrarIntereses' | 'mostrarSiguiendo' | 'mostrarPremios';
const INTERRUPTORES: { clave: Interruptor; texto: string; ayuda?: string }[] = [
  { clave: 'mostrarFoto', texto: 'Foto' },
  { clave: 'mostrarIntereses', texto: 'Intereses' },
  { clave: 'mostrarSiguiendo', texto: 'A quién sigues' },
  { clave: 'mostrarPremios', texto: 'Premios ganados', ayuda: 'Muestra la rifa y el número, nunca el valor que cobraste ni tus datos.' },
];
const OPCIONES: { valor: Visibilidad; texto: string }[] = [
  { valor: 'todos', texto: 'Todos' },
  { valor: 'seguidos', texto: 'Personas que sigo' },
  { valor: 'nadie', texto: 'Nadie' },
];

export default function PaginaPrivacidad() {
  const { comprador } = useExigirSesion('/perfil/privacidad');
  const c = useConsulta((repo) => repo.privacidad(), [comprador?.id]);
  return (
    <Marco activa="perfil" pie celular={{ titulo: 'Privacidad', atras: '/perfil' }}>
      <Pagina className="cw-f3">
        <h1 className="cl-h1">Perfil</h1>
        {c.estado === 'listo' ? (
          <Formulario inicial={c.datos} />
        ) : (
          <>
            <PestanasAjustes activa="privacidad" />
            <div className="cw-reticula cw-f3-ajustes">
              <SubnavAjustes activa="privacidad" />
              <div className="cw-f3-pila cw-f3-pila--5 cw-f3-contenido-ajustes">
                <h2 className="cl-h2">Privacidad</h2>
                {c.estado === 'error' ? (
                  <ErrorCarga titulo="No pudimos cargar tu privacidad." alReintentar={c.recargar} />
                ) : (
                  <Cargando etiqueta="Cargando tu privacidad">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="cw-f3-pila" style={{ marginTop: 24 }}>
                        <Esqueleto ancho={200} alto={20} />
                        <Esqueleto ancho="100%" />
                        <Esqueleto ancho="90%" />
                        <Esqueleto ancho="70%" />
                      </div>
                    ))}
                  </Cargando>
                )}
              </div>
            </div>
          </>
        )}
      </Pagina>
      <Avisos />
    </Marco>
  );
}

function igual(a: Privacidad, b: Privacidad) {
  return (
    a.mostrarFoto === b.mostrarFoto &&
    a.mostrarIntereses === b.mostrarIntereses &&
    a.mostrarSiguiendo === b.mostrarSiguiendo &&
    a.mostrarPremios === b.mostrarPremios &&
    a.quienPuedeEscribir === b.quienPuedeEscribir
  );
}

function Formulario({ inicial }: { inicial: Privacidad }) {
  const repo = useRepositorio();
  const router = useRouter();
  const demo = useDemo();
  const id = useId();
  const [guardado, setGuardado] = useState(inicial);
  const [borrador, setBorrador] = useState(inicial);
  const [guardando, setGuardando] = useState(false);
  const [salirA, setSalirA] = useState<string | null>(null);
  const [desbloquear, setDesbloquear] = useState<{ id: string; alias: string } | null>(null);
  const bloqueados = demo === 'vacio' ? [] : guardado.bloqueados;
  const cambios = !igual(guardado, borrador);

  // Salir sin guardar: aviso del navegador al cerrar la pestaña y diálogo al seguir un enlace.
  useEffect(() => {
    if (!cambios) return;
    const antes = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const clic = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
      const destino = new URL(a.href, window.location.href);
      if (destino.origin !== window.location.origin || destino.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setSalirA(destino.pathname + destino.search);
    };
    window.addEventListener('beforeunload', antes);
    document.addEventListener('click', clic, true);
    return () => {
      window.removeEventListener('beforeunload', antes);
      document.removeEventListener('click', clic, true);
    };
  }, [cambios]);

  const guardar = async () => {
    setGuardando(true);
    try {
      await repo.guardarPrivacidad(borrador);
      setGuardado(borrador);
      avisar('Guardamos tus cambios.');
    } catch {
      avisar('No pudimos guardar tus cambios. Revisa tu conexión e intenta de nuevo.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const confirmarDesbloqueo = async () => {
    const b = desbloquear;
    setDesbloquear(null);
    if (!b) return;
    try {
      await repo.desbloquear(b.id);
      const lista = guardado.bloqueados.filter((x) => x.id !== b.id);
      setGuardado((g) => ({ ...g, bloqueados: lista }));
      setBorrador((g) => ({ ...g, bloqueados: lista }));
      avisar(`Desbloqueaste a ${b.alias}.`);
    } catch {
      avisar('No pudimos guardar tus cambios. Revisa tu conexión e intenta de nuevo.', 'error');
    }
  };

  return (
    <>
      <PestanasAjustes activa="privacidad" />
      <div className="cw-reticula cw-f3-ajustes">
        <SubnavAjustes activa="privacidad" />
        <form
          className="cw-f3-pila cw-f3-pila--5 cw-f3-contenido-ajustes"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          <h2 className="cl-h2">Privacidad</h2>
          <section className="cw-f3-seccion" style={{ marginTop: 8, gap: 0 }} aria-labelledby={`${id}-ver`}>
            <h3 className="cl-h3" id={`${id}-ver`} style={{ marginBottom: 8 }}>
              Qué se ve en tu perfil
            </h3>
            <div className="cw-f3-ajuste">
              <div>
                <label className="cl-cuerpo" htmlFor={`${id}-alias`}>
                  Alias
                </label>
                <small id={`${id}-alias-ayuda`}>Siempre visible</small>
              </div>
              <input id={`${id}-alias`} type="checkbox" role="switch" className="cl-interruptor" checked disabled aria-describedby={`${id}-alias-ayuda`} />
            </div>
            {INTERRUPTORES.map((i) => (
              <div key={i.clave} className="cw-f3-ajuste">
                <div>
                  <label className="cl-cuerpo" htmlFor={`${id}-${i.clave}`}>
                    {i.texto}
                  </label>
                  {i.ayuda && <small id={`${id}-${i.clave}-ayuda`}>{i.ayuda}</small>}
                </div>
                <input
                  id={`${id}-${i.clave}`}
                  type="checkbox"
                  role="switch"
                  className="cl-interruptor"
                  checked={borrador[i.clave]}
                  onChange={(e) => setBorrador((b) => ({ ...b, [i.clave]: e.target.checked }))}
                  aria-describedby={i.ayuda ? `${id}-${i.clave}-ayuda` : undefined}
                />
              </div>
            ))}
            <p className="cw-f3-nota" style={{ marginTop: 12 }}>
              <Icono nombre="candado" />
              Tu nombre, documento, celular, correo y boletos nunca se muestran a otros compradores.
            </p>
          </section>

          <section className="cw-f3-seccion cw-f3-opciones" style={{ marginTop: 24, gap: 4 }}>
            <h3 className="cl-h3" id={`${id}-escribir`} style={{ marginBottom: 4 }}>
              Quién puede escribirte
            </h3>
            <div role="radiogroup" aria-labelledby={`${id}-escribir`} aria-describedby={`${id}-escribir-ayuda`}>
              {OPCIONES.map((o) => (
                <label key={o.valor} className="cl-casilla">
                  <input
                    type="radio"
                    name={`${id}-escribir`}
                    checked={borrador.quienPuedeEscribir === o.valor}
                    onChange={() => setBorrador((b) => ({ ...b, quienPuedeEscribir: o.valor }))}
                  />
                  <span className="cl-casilla__texto">{o.texto}</span>
                </label>
              ))}
            </div>
            <p className="cl-campo__ayuda" id={`${id}-escribir-ayuda`}>
              No cambia los canales de tus rifas, los grupos en los que ya estás ni los avisos de Clover. Las invitaciones a grupos siguen esta
              misma regla.
            </p>
          </section>

          <section className="cw-f3-seccion" style={{ marginTop: 24, gap: 0 }}>
            <h3 className="cl-h3" style={{ marginBottom: 8 }}>
              Bloqueados · <span className="cw-f3-mono">{bloqueados.length}</span>
            </h3>
            {bloqueados.length === 0 && <p className="cl-cuerpo cl-texto-2">No has bloqueado a nadie.</p>}
            {bloqueados.map((b) => (
              <div key={b.id} className="cw-f3-bloq">
                <span className="cl-avatar" aria-hidden="true">
                  {iniciales(b.alias)}
                </span>
                <span className="cl-cuerpo">{b.alias}</span>
                <button type="button" className="cl-btn cl-btn--texto" onClick={() => setDesbloquear(b)} aria-label={`Desbloquear a ${b.alias}`}>
                  Desbloquear
                </button>
              </div>
            ))}
            <p className="cl-campo__ayuda" style={{ marginTop: 12 }}>
              Las personas bloqueadas no pueden escribirte, ver tu perfil ni invitarte a grupos. No les avisamos.
            </p>
          </section>

          <div style={{ marginTop: 24 }}>
            <button className="cl-btn" type="submit" disabled={!cambios || guardando}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>

      <Confirmar
        abierto={salirA !== null}
        alCerrar={() => setSalirA(null)}
        titulo="¿Salir sin guardar?"
        texto="Tus cambios de privacidad no se guardarán."
        confirmar={{
          texto: 'Salir sin guardar',
          alElegir: () => {
            const destino = salirA;
            setBorrador(guardado);
            setSalirA(null);
            if (destino) window.setTimeout(() => router.push(destino), 0);
          },
        }}
        cancelar="Seguir editando"
      />
      <Confirmar
        abierto={desbloquear !== null}
        alCerrar={() => setDesbloquear(null)}
        titulo={`¿Desbloquear a ${desbloquear?.alias ?? ''}?`}
        texto="Podrá volver a escribirte según lo que elegiste arriba."
        confirmar={{ texto: 'Desbloquear', alElegir: () => void confirmarDesbloqueo() }}
      />
    </>
  );
}
