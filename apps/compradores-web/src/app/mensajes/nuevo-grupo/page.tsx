'use client';

/** C27 · Crear grupo (`/mensajes/nuevo-grupo`): diálogo de 588 sobre la bandeja. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { pareceEnlace, pareceTelefono } from '@clover/datos-compradores';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo, Esqueleto, Icono } from '@/locales';
import { Confirmar, useEstable } from '@/locales/f3/comunes';
import { CentroVacio } from '@/locales/f3/centro';
import { useMensajes } from '@/locales/f3/chat';
import { ListaSeguidos, useSeguidos } from '@/locales/f3/seguidos';

export default function CrearGrupo() {
  const router = useRouter();
  const repo = useRepositorio();
  const { refrescarBandeja } = useMensajes();
  const id = useId();
  const seguidos = useSeguidos();
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [foto, setFoto] = useState<string | null>(null);
  const [invitadosElegidos, setInvitados] = useState<string[] | null>(null);
  const [conEnlace, setConEnlace] = useState(true);
  const [tocado, setTocado] = useState(false);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState(false);
  const [descartar, setDescartar] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  // Quienes reciben invitaciones van marcados de entrada.
  const invitados = invitadosElegidos ?? (seguidos.datos ?? []).filter((p) => p.aceptaMensajes).map((p) => p.id);

  const limpio = nombre.trim();
  const errorNombre =
    pareceTelefono(limpio) || pareceEnlace(limpio) || limpio.includes('@')
      ? 'El nombre no puede tener teléfonos, correos ni enlaces.'
      : tocado && limpio.length > 0 && limpio.length < 3
        ? 'Escribe un nombre de al menos 3 caracteres.'
        : null;
  const listo = limpio.length >= 3 && !errorNombre && !creando;
  const conDatos = Boolean(limpio || descripcion.trim() || foto);

  const salir = () => router.push('/mensajes');
  const intentarCerrar = useEstable(() => (conDatos ? setDescartar(true) : salir()));

  const crear = async () => {
    if (!listo) {
      setTocado(true);
      return;
    }
    setCreando(true);
    setError(false);
    try {
      const g = await repo.crearGrupo(limpio, invitados);
      refrescarBandeja();
      router.push(`/mensajes/${g.id}?creado=1${conEnlace ? '&enlace=1' : ''}`);
    } catch {
      setError(true);
      setCreando(false);
    }
  };

  return (
    <>
      <section className="cw-conversacion" aria-label="Conversación">
        <CentroVacio />
      </section>
      <Dialogo
        abierto
        alCerrar={intentarCerrar}
        titulo="Crear grupo"
        pie={
          <>
            {error && (
              <p className="cl-campo__error cw-f3-error-pie" role="alert">
                <Icono nombre="alerta" tam={16} />
                No pudimos crear el grupo. Intenta de nuevo.
              </p>
            )}
            <button type="button" className="cl-btn" disabled={!listo} onClick={() => void crear()}>
              {creando ? 'Creando…' : 'Crear'}
            </button>
          </>
        }
      >
        <form
          className="cw-f3-modal__cuerpo cw-f3-modal__cuerpo--grupo"
          onSubmit={(e) => {
            e.preventDefault();
            void crear();
          }}
        >
          <div className="cw-f3-foto-fila">
            <span
              className="cl-avatar cw-f3-avatar-88 cw-f3-avatar-gris cw-f3-avatar-foto"
              aria-hidden="true"
              style={foto ? { backgroundImage: `url(${foto})` } : undefined}
            >
              {!foto && <Icono nombre="camara" />}
            </span>
            <div className="cw-f3-pila" style={{ gap: 0 }}>
              <div className="cl-grupo-botones" style={{ gap: 16 }}>
                <button className="cl-btn cl-btn--texto cw-f3-plano" type="button" onClick={() => archivo.current?.click()}>
                  Agregar foto
                </button>
                {foto && (
                  <button className="cl-btn cl-btn--texto cw-f3-plano" type="button" onClick={() => setFoto(null)}>
                    Quitar foto
                  </button>
                )}
              </div>
              <span className="cl-campo__ayuda">Opcional.</span>
              <input
                ref={archivo}
                type="file"
                accept="image/jpeg,image/png"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setFoto(URL.createObjectURL(f));
                  e.target.value = '';
                }}
              />
            </div>
          </div>
          <div className={`cl-campo${errorNombre ? ' is-error' : ''}`}>
            <label className="cl-campo__etiqueta" htmlFor={`${id}-nombre`}>
              Nombre del grupo
            </label>
            <div className="cl-entrada">
              <input
                id={`${id}-nombre`}
                type="text"
                maxLength={40}
                placeholder="Ej.: Moteros de Medellín"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                onBlur={() => setTocado(true)}
                aria-invalid={Boolean(errorNombre) || undefined}
                aria-describedby={`${id}-nombre-ayuda${errorNombre ? ` ${id}-nombre-error` : ''}`}
              />
              <span className="cl-pie cl-mono cl-texto-2">{nombre.length}/40</span>
            </div>
            {errorNombre && (
              <p className="cl-campo__error" id={`${id}-nombre-error`}>
                <Icono nombre="alerta" tam={16} />
                {errorNombre}
              </p>
            )}
            <p className="cl-campo__ayuda" id={`${id}-nombre-ayuda`}>
              Lo ven todos los miembros.
            </p>
          </div>
          <div className="cl-campo">
            <div className="cw-f3-fila cw-f3-fila--entre">
              <label className="cl-campo__etiqueta" htmlFor={`${id}-desc`}>
                Descripción (opcional)
              </label>
              <span className="cl-pie cl-mono cl-texto-2">{descripcion.length}/140</span>
            </div>
            <div className="cl-entrada">
              <textarea
                id={`${id}-desc`}
                rows={2}
                maxLength={140}
                placeholder="¿De qué se trata el grupo?"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                style={{ minHeight: 56, resize: 'none' }}
              />
            </div>
          </div>
          <div className="cw-f3-pila" style={{ gap: 0 }}>
            <h3 className="cl-h3">Invitar a quienes sigues</h3>
            {seguidos.estado === 'cargando' ? (
              <Esqueleto alto={88} />
            ) : (
              <ListaSeguidos seguidos={seguidos.datos ?? []} marcados={invitados} alCambiar={setInvitados} />
            )}
            <p className="cl-campo__ayuda">Les llega una invitación. Entran al grupo solo si la aceptan.</p>
            <p className="cl-pie cl-texto-2" style={{ marginTop: 4 }}>
              Solo aparecen compradores. Los rifadores no se invitan a grupos.
            </p>
          </div>
          <div className="cw-f3-pila">
            <h3 className="cl-h3">Invitar con enlace</h3>
            <div className="cw-f3-fila cw-f3-fila--entre">
              <label className="cl-cuerpo" htmlFor={`${id}-enlace`}>
                Crear enlace de invitación
              </label>
              <input
                id={`${id}-enlace`}
                type="checkbox"
                role="switch"
                className="cl-interruptor"
                checked={conEnlace}
                onChange={(e) => setConEnlace(e.target.checked)}
              />
            </div>
            <p className="cl-campo__ayuda">Quien tenga el enlace puede pedir entrar. Puedes desactivarlo cuando quieras.</p>
          </div>
          <p className="cl-pie cl-texto-2">
            Al crear el grupo aceptas las reglas de la comunidad: nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.{' '}
            <Link className="cl-btn cl-btn--texto cw-f3-plano" href="/perfil/cuenta#terminos" target="_blank" style={{ fontSize: 12 }}>
              Ver las reglas
            </Link>
          </p>
        </form>
      </Dialogo>
      <Confirmar
        abierto={descartar}
        alCerrar={() => setDescartar(false)}
        titulo="¿Descartar el grupo?"
        texto="Perderás lo que escribiste."
        confirmar={{ texto: 'Descartar', alElegir: salir }}
        cancelar="Seguir editando"
      />
    </>
  );
}
