'use client';

/** C23 · Privacidad (`/perfil/privacidad`). */
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import type { Privacidad, Visibilidad } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import Link from 'next/link';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Cargando, Icono, Marco, Pagina } from '@/locales';
import { Encabezado, EstadoErrorCarga } from '@/locales/kit';
import { Av, Avisos, avisar, Confirmar, Modal, SubnavAjustes } from '@/locales/f3/comunes';
import { NotaPerfil } from '@/locales/f3/perfil-publico';
import { useExigirSesion } from '@/locales/f3/sesion';

type Clave = 'mostrarFoto' | 'mostrarIntereses' | 'mostrarSiguiendo' | 'mostrarPremios';
const INTERRUPTORES: { clave: Clave; icono: NombreIcono; texto: string; ayuda?: string }[] = [
  { clave: 'mostrarFoto', icono: 'imagen', texto: 'Foto' },
  { clave: 'mostrarIntereses', icono: 'guardar', texto: 'Intereses' },
  { clave: 'mostrarSiguiendo', icono: 'siguiendo', texto: 'A quién sigo' },
  { clave: 'mostrarPremios', icono: 'premio', texto: 'Premios ganados', ayuda: 'La rifa, nunca el valor' },
];
const OPCIONES: { valor: Visibilidad; texto: string }[] = [
  { valor: 'todos', texto: 'Todos' },
  { valor: 'seguidos', texto: 'Personas que sigo' },
  { valor: 'nadie', texto: 'Nadie' },
];

export default function PaginaPrivacidad() {
  const { comprador, cargando } = useExigirSesion('/perfil/privacidad');
  const c = useConsulta((repo) => repo.privacidad(), [comprador?.id], { activa: !cargando });
  return (
    <Marco activa="perfil" pie celular={{ titulo: 'Privacidad', atras: '/perfil' }}>
      <Pagina>
        <div className="cw-ajustes">
          <SubnavAjustes activa="privacidad" />
          <div className="cw-ajustes__contenido">
            <Encabezado titulo="Privacidad" />
            {c.estado === 'listo' && <Formulario inicial={c.datos} />}
            {c.estado === 'error' && <EstadoErrorCarga nivel={2} titulo="No cargó tu privacidad" alReintentar={c.recargar} />}
            {c.estado === 'cargando' && (
              <Cargando etiqueta="Cargando tu privacidad">
                <div className="cw-p-columnas">
                  <span className="cl-esqueleto cw-p-esq-alto" />
                  <span className="cl-esqueleto cw-p-esq-bloque" />
                </div>
              </Cargando>
            )}
          </div>
        </div>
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

  const guardar = async (): Promise<boolean> => {
    setGuardando(true);
    try {
      await repo.guardarPrivacidad(borrador);
      setGuardado(borrador);
      avisar('Guardamos tus cambios.');
      return true;
    } catch {
      avisar('No pudimos guardar tus cambios. Revisa tu conexión e intenta de nuevo.', 'error');
      return false;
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

  const salir = () => {
    const destino = salirA;
    setBorrador(guardado);
    setSalirA(null);
    if (destino) window.setTimeout(() => router.push(destino), 0);
  };

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        <div className="cw-p-columnas">
          <div>
            <section aria-labelledby={`${id}-ver`}>
              <h2 className="cw-p-subtitulo" id={`${id}-ver`}>
                Qué ven otros compradores
              </h2>
              <ul className="cw-p-lista">
                <li className="cw-p-ajuste">
                  <span className="cw-p-caja">
                    <Icono nombre="perfil" tam={20} />
                  </span>
                  <span className="cw-p-fila__texto">
                    <b>Alias</b>
                    <small>Siempre visible</small>
                  </span>
                  <Icono nombre="candado" tam={20} />
                </li>
                {INTERRUPTORES.map((i) => (
                  <li key={i.clave}>
                    <label className="cw-p-ajuste">
                      <span className="cw-p-caja">
                        <Icono nombre={i.icono} tam={20} />
                      </span>
                      <span className="cw-p-fila__texto">
                        <b>{i.texto}</b>
                        {i.ayuda && <small id={`${id}-${i.clave}`}>{i.ayuda}</small>}
                      </span>
                      <input
                        type="checkbox"
                        role="switch"
                        className="cl-interruptor"
                        aria-label={i.texto}
                        checked={borrador[i.clave]}
                        onChange={(e) => setBorrador((b) => ({ ...b, [i.clave]: e.target.checked }))}
                        aria-describedby={i.ayuda ? `${id}-${i.clave}` : undefined}
                      />
                    </label>
                  </li>
                ))}
              </ul>
            </section>
            <NotaPerfil icono="candado">Tu nombre, documento, celular, correo y lo que gastas nunca se muestran.</NotaPerfil>
          </div>
          <div>
            <section>
              <h2 className="cw-p-subtitulo" id={`${id}-escribir`}>
                Quién puede escribirte
              </h2>
              <div className="cw-p-lista" role="radiogroup" aria-labelledby={`${id}-escribir`} aria-describedby={`${id}-escribir-ayuda`}>
                {OPCIONES.map((o) => (
                  <label key={o.valor} className="cw-p-ajuste">
                    <span className="cw-p-fila__texto">
                      <b>{o.texto}</b>
                    </span>
                    <input
                      type="radio"
                      className="cw-radio"
                      name={`${id}-escribir`}
                      checked={borrador.quienPuedeEscribir === o.valor}
                      onChange={() => setBorrador((b) => ({ ...b, quienPuedeEscribir: o.valor }))}
                    />
                  </label>
                ))}
              </div>
              <p className="cw-m-letra cw-p-aire" id={`${id}-escribir-ayuda`}>
                Los canales de tus rifas, tus grupos y los avisos de Clover siguen igual. Las invitaciones a grupos usan esta misma regla.
              </p>
            </section>
            <section>
              <h2 className="cw-p-subtitulo">Bloqueados · {bloqueados.length}</h2>
              {bloqueados.length > 0 && (
                <ul className="cw-p-lista">
                  {bloqueados.map((b) => (
                    <li key={b.id} className="cw-p-ajuste">
                      <Av nombre={b.alias} tam={52} />
                      <span className="cw-p-fila__texto">
                        <b>{b.alias}</b>
                      </span>
                      <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => setDesbloquear(b)} aria-label={`Desbloquear a ${b.alias}`}>
                        Desbloquear
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="cw-m-letra cw-p-aire">
                {bloqueados.length === 0 ? 'No has bloqueado a nadie. ' : ''}
                Las personas bloqueadas no pueden escribirte, ver tu perfil ni invitarte a grupos. No les avisamos.
              </p>
            </section>
          </div>
        </div>
        <div className="cw-p-guardar">
          <button className="cl-btn" type="submit" disabled={!cambios || guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
          <Link className="cl-btn cl-btn--secundario" href="/perfil?ver=publico">
            <Icono nombre="ojo" tam={20} />
            Ver cómo te ven
          </Link>
        </div>
      </form>

      <Modal
        abierto={salirA !== null}
        alCerrar={() => setSalirA(null)}
        titulo="¿Salir sin guardar?"
        ancho={480}
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={salir}>
              Salir sin guardar
            </button>
            <button type="button" className="cl-btn" disabled={guardando} onClick={() => void guardar().then((si) => si && salirA && router.push(salirA))}>
              Guardar y salir
            </button>
          </>
        }
      >
        <p>Cambiaste tu privacidad y todavía no la guardas.</p>
      </Modal>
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
