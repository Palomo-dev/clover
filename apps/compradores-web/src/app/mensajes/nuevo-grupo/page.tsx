'use client';

/** C27 · Crear un grupo (`/mensajes/nuevo-grupo`): diálogo de 540 sobre la bandeja. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { pareceEnlace, pareceTelefono } from '@clover/datos-compradores';
import { useRepositorio } from '@/datos/proveedor';
import { Campo, Entrada, Interruptor } from '@clover/ui-web';
import { Esqueleto, Icono } from '@/locales';
import { Av, Confirmar, Modal, useEstable } from '@/locales/f3/comunes';
import { CentroVacio } from '@/locales/f3/centro';
import { useMensajes } from '@/locales/f3/chat';
import { ListaSeguidos, useSeguidos } from '@/locales/f3/seguidos';
import { useCelular } from '@/locales/f3/celular';
import { CrearGrupoCelular } from '@/locales/f3/grupo-celular';

export default function CrearGrupo() {
  const router = useRouter();
  const repo = useRepositorio();
  const celular = useCelular();
  const { refrescarBandeja } = useMensajes();
  const seguidos = useSeguidos();
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [foto, setFoto] = useState<{ url: string; archivo: File } | null>(null);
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
      const g = await repo.crearGrupo(limpio, invitados, {
        enlace: conEnlace,
        ...(descripcion.trim() ? { descripcion: descripcion.trim() } : {}),
        ...(foto ? { foto: foto.archivo } : {}),
      });
      refrescarBandeja();
      router.push(`/mensajes/${g.id}?creado=1${conEnlace ? '&enlace=1' : ''}${invitados.length > 0 ? `&invitados=${invitados.length}` : ''}`);
    } catch {
      setError(true);
      setCreando(false);
    }
  };

  const preguntaDescartar = (
    <Confirmar
      abierto={descartar}
      alCerrar={() => setDescartar(false)}
      titulo="¿Descartar el grupo?"
      texto="Perderás lo que escribiste."
      peligro
      confirmar={{ texto: 'Descartar', alElegir: salir }}
      cancelar="Seguir editando"
    />
  );
  if (celular) {
    return (
      <>
        <CrearGrupoCelular
          nombre={nombre}
          setNombre={setNombre}
          alSalirDelNombre={() => setTocado(true)}
          errorNombre={errorNombre}
          descripcion={descripcion}
          setDescripcion={setDescripcion}
          foto={foto}
          setFoto={setFoto}
          seguidos={seguidos.datos ?? []}
          cargandoSeguidos={seguidos.estado === 'cargando'}
          invitados={invitados}
          setInvitados={setInvitados}
          conEnlace={conEnlace}
          setConEnlace={setConEnlace}
          creando={creando}
          error={error}
          alCrear={() => void crear()}
          alCerrar={intentarCerrar}
        />
        {preguntaDescartar}
      </>
    );
  }

  return (
    <>
      <CentroVacio />
      <Modal
        abierto
        ancho={540}
        alCerrar={intentarCerrar}
        titulo="Crear un grupo"
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={intentarCerrar}>
              Cancelar
            </button>
            <button type="button" className="cl-btn" disabled={!listo} onClick={() => void crear()}>
              {creando ? 'Creando…' : 'Crear grupo'}
            </button>
          </>
        }
      >
        <form
          className="cw-m-form"
          onSubmit={(e) => {
            e.preventDefault();
            void crear();
          }}
        >
          <div className="cw-m-form__foto">
            <Av nombre={limpio || 'Grupo'} tam={76} {...(foto ? { imagen: foto.url } : { icono: 'camara' as const })} />
            <span>
              <button type="button" className="cl-btn cl-btn--texto" onClick={() => archivo.current?.click()}>
                {foto ? 'Cambiar foto' : 'Agregar foto'}
              </button>
              {foto ? (
                <button type="button" className="cl-btn cl-btn--texto" onClick={() => setFoto(null)}>
                  Quitar foto
                </button>
              ) : (
                <small>Opcional</small>
              )}
            </span>
            <input
              ref={archivo}
              type="file"
              accept="image/jpeg,image/png"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setFoto({ url: URL.createObjectURL(f), archivo: f });
                e.target.value = '';
              }}
            />
          </div>
          <Campo etiqueta="Nombre" ayuda="Lo ven todos los miembros." {...(errorNombre ? { error: errorNombre } : {})}>
            <Entrada
              valor={nombre}
              alCambiar={setNombre}
              onBlur={() => setTocado(true)}
              maxLength={40}
              placeholder="Moteros de Medellín"
              final={<span className="cw-m-letra">{nombre.length}/40</span>}
            />
          </Campo>
          <Campo etiqueta="Descripción" opcional>
            <Entrada
              valor={descripcion}
              alCambiar={setDescripcion}
              maxLength={140}
              placeholder="¿De qué se trata?"
              final={<span className="cw-m-letra">{descripcion.length}/140</span>}
            />
          </Campo>
          <div>
            <h3 className="cw-m-subtitulo">Invita a quienes sigues</h3>
            {seguidos.estado === 'cargando' ? <Esqueleto alto={88} /> : <ListaSeguidos seguidos={seguidos.datos ?? []} marcados={invitados} alCambiar={setInvitados} />}
          </div>
          <Interruptor etiqueta="Crear enlace de invitación" activo={conEnlace} alCambiar={setConEnlace} />
          <p className="cw-m-letra">
            Al crearlo aceptas las reglas: nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.{' '}
            <Link className="cl-enlace" href="/perfil/cuenta/terminos" target="_blank">
              Ver las reglas
            </Link>
          </p>
          {error && (
            <p className="cl-campo__error" role="alert">
              <Icono nombre="alerta" tam={16} />
              No pudimos crear el grupo. Intenta de nuevo.
            </p>
          )}
        </form>
      </Modal>
      {preguntaDescartar}
    </>
  );
}
