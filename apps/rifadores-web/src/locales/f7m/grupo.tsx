'use client';

/**
 * Chat de un grupo con acciones de administrador (equivalente de C26; estilo de R24 y R25):
 * hilo con el alias encima de cada burbuja ajena, compositor con «Enviar» y, en el contexto,
 * descripción, quién puede entrar, enlace de invitación y miembros.
 */
import { useCallback, useState } from 'react';
import { formatearCantidad, type Conversacion, type Grupo, type Mensaje } from '@clover/datos-rifadores';
import { useDatos } from '@/datos/proveedor';
import { ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { AvisoBreve, ContextoVacio, MenuOpciones } from './comun';
import { Compositor } from './compositor';
import { Burbujas, HiloCargando, VolverBandeja, useAlFinal, useEnvio } from './conversacion';
import { textoMayores, useReglas } from '@/locales/reglas';

/** Enlace de invitación: el repositorio no lo da; es el marcador de la mesa. */
export const ENLACE_GRUPO = 'clover.co/g/000000';

export const QUIEN_ENTRA = {
  invitacion: { texto: 'Con invitación', ayuda: 'Entra quien reciba el enlace y lo acepte.' },
  seguidores: { texto: 'Tus seguidores', ayuda: (n: string) => `Cualquiera de tus ${n} seguidores puede pedir entrar.` },
} as const;

export async function copiarEnlace(enlace: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(`https://${enlace}`);
    return true;
  } catch {
    return false;
  }
}

interface DatosGrupo {
  hoy: string;
  grupo?: Grupo;
  mensajes: Mensaje[];
}

/** `conv` cuando se llega desde la bandeja; `grupo` cuando se llega desde Grupos (R25). */
export function ChatGrupo({ conv, grupo, alCambiar }: { conv?: Conversacion; grupo?: Grupo; alCambiar: () => void }) {
  const reglas = useReglas();
  const idHilo = conv?.id ?? grupo?.id ?? '';
  const nombre = grupo?.nombre ?? conv?.titulo ?? '';
  const datos = useDatos<DatosGrupo>(
    async (r) => {
      const [mensajes, sesion, grupos] = await Promise.all([r.listarMensajes(idHilo), r.obtenerSesion(), grupo ? Promise.resolve([grupo]) : r.listarGrupos()]);
      return { hoy: sesion?.hoy ?? new Date().toISOString().slice(0, 10), mensajes, grupo: grupo ?? grupos.find((g) => g.nombre === nombre) };
    },
    [idHilo, grupo?.id],
  );
  const { locales, enviar, reintentar } = useEnvio(idHilo, alCambiar);
  const [texto, setTexto] = useState('');
  const [silenciado, setSilenciado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const cerrarAviso = useCallback(() => setAviso(null), []);
  const d = datos.estado === 'listo' ? datos.datos : null;
  const hilo = d ? [...d.mensajes, ...locales] : locales;
  const ref = useAlFinal(hilo.length);

  if (datos.estado === 'cargando') return <><HiloCargando /><ContextoVacio /></>;
  if (datos.estado === 'error' || !d) {
    return (
      <>
        <section className="w-chat__hilo" aria-label={nombre} style={{ justifyContent: 'center' }}>
          <ErrorCarga titulo="No pudimos cargar tus mensajes." reintentar={datos.recargar} />
        </section>
        <ContextoVacio />
      </>
    );
  }
  const miembros = d.grupo?.miembros ?? conv?.miembros ?? 0;

  return (
    <>
      <section className="w-chat__hilo" aria-label={nombre}>
        <div className="w7-hilo-barra">
          <VolverBandeja />
          <span className="cl-icono-caja w7-caja32">
            <Icono nombre="usuarios" tamano={20} />
          </span>
          <span className="w7-hilo-barra__texto">
            <span className="w7-fuerte">{nombre}</span>
            <span className="w7-pie">
              <span className="w7-mono">{formatearCantidad(miembros)}</span> miembros
            </span>
          </span>
          <MenuOpciones opciones={[{ texto: silenciado ? 'Quitar silencio' : 'Silenciar', icono: 'silencio', alElegir: () => setSilenciado((v) => !v) }]} />
        </div>
        <div className="w7-mensajes r7m-hilo" aria-label="Mensajes del grupo" ref={ref} tabIndex={0}>
          <p className="cl-chat__bloqueo">
            <Icono nombre="candado" tamano={20} />
            <span>{textoMayores(reglas)} Nadie entra sin aceptar. En el grupo también se ocultan teléfonos y enlaces de pago.</span>
          </p>
          <Burbujas mensajes={hilo} hoy={d.hoy} reintentar={reintentar} conAutor />
        </div>
        <Compositor
          valor={texto}
          alCambiar={setTexto}
          alEnviar={() => {
            enviar(texto);
            setTexto('');
          }}
        />
      </section>
      <aside className="w-chat__contexto w7-contexto r7m-contexto" aria-label="Administración del grupo">
        {d.grupo?.descripcion ? (
          <div className="w7-contexto__bloque">
            <span className="cl-rotulo">Descripción</span>
            <p>{d.grupo.descripcion}</p>
          </div>
        ) : null}
        <div className="w7-contexto__bloque">
          <span className="cl-rotulo">Quién puede entrar</span>
          <p className="w7-fuerte">{QUIEN_ENTRA.invitacion.texto}</p>
          <p className="w7-pie">{QUIEN_ENTRA.invitacion.ayuda}</p>
        </div>
        <div className="w7-contexto__bloque">
          <span className="cl-rotulo">Enlace de invitación</span>
          <p className="w7-dato">{ENLACE_GRUPO}</p>
          <button
            className="cl-btn cl-btn--secundario"
            type="button"
            style={{ alignSelf: 'flex-start' }}
            onClick={async () => {
              if (await copiarEnlace(ENLACE_GRUPO)) setAviso('Copiamos el enlace.');
            }}
          >
            <Icono nombre="copiar" tamano={20} />
            Copiar enlace
          </button>
        </div>
        <div className="w7-contexto__bloque" style={{ gap: 8 }}>
          <div className="w7-separa">
            <span className="cl-rotulo">Miembros</span>
            <span className="w7-mono-pie">{formatearCantidad(miembros)}</span>
          </div>
          <label className="cl-entrada" style={{ minHeight: 40 }}>
            <Icono nombre="buscar" tamano={20} />
            <input placeholder="Buscar miembros" aria-label="Buscar miembros" style={{ height: 38 }} disabled />
          </label>
          <button className="cl-btn cl-btn--texto" type="button" disabled style={{ alignSelf: 'flex-start', padding: 0, minHeight: 32 }}>
            Ver los <span className="w7-d">{formatearCantidad(miembros)}</span>
          </button>
        </div>
      </aside>
      {aviso ? <AvisoBreve texto={aviso} alCerrar={cerrarAviso} /> : null}
    </>
  );
}
