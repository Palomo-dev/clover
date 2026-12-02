'use client';

/**
 * R25 · Grupos: la bandeja filtrada por «Grupos», el grupo elegido abierto al lado con su
 * administración, y los diálogos «Crear un grupo» e «Invita a tu grupo».
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { formatearCantidad, ocultarContactos, type Grupo } from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/dialogo';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { Bandeja, conversacionDeGrupo } from './bandeja';
import { AvisoBreve, CentroVacio, ContextoVacio } from './comun';
import { HiloCargando } from './conversacion';
import { ChatGrupo, ENLACE_GRUPO, QUIEN_ENTRA, copiarEnlace } from './grupo';
import { textoMayores, useReglas } from '@/locales/reglas';

const MAX_NOMBRE = 40;
const MAX_DESCRIPCION = 200;
const MAX_GRUPOS = 5;

export function PantallaGrupos() {
  const variante = useVariante();
  const router = useRouter();
  const params = useSearchParams();
  const [version, setVersion] = useState(0);
  const alCambiar = useCallback(() => setVersion((v) => v + 1), []);
  const datos = useDatos(async (r) => {
    const [grupos, conversaciones, rifador] = await Promise.all([r.listarGrupos(), r.listarConversaciones(), r.obtenerRifador()]);
    return { grupos, conversaciones, seguidores: rifador.seguidores };
  }, [version]);
  const [dialogo, setDialogo] = useState<'crear' | 'invitar' | null>(variante === 'crear' ? 'crear' : variante === 'invitar' ? 'invitar' : null);
  const [creado, setCreado] = useState<Grupo | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const cerrarAviso = useCallback(() => setAviso(null), []);

  const d = datos.estado === 'listo' ? datos.datos : null;
  const vacio = variante === 'vacio' || (d !== null && d.grupos.length === 0);
  const elegido = d && !vacio ? (d.grupos.find((g) => g.id === params.get('grupo')) ?? d.grupos[0]) : undefined;
  const conv = elegido && d ? conversacionDeGrupo(elegido, d.conversaciones) : undefined;
  const invitado = creado ?? elegido;

  const crear = (
    <button className="cl-btn" type="button" onClick={() => setDialogo('crear')}>
      <Icono nombre="mas" tamano={20} />
      Crear un grupo
    </button>
  );

  return (
    <MarcoEscritorio activo="mensajes" migas="Mensajes / Grupos" titulo="Grupos" acciones={crear} sinContenido>
      <div className={`w-chat${elegido ? ' r-chat-con-hilo' : ''}`}>
        <Bandeja filtroInicial="grupo" version={version} sinGrupos={vacio} {...(elegido ? { abierta: elegido.id } : {})} />
        {datos.estado === 'cargando' ? (
          <>
            <HiloCargando />
            <ContextoVacio />
          </>
        ) : null}
        {d && vacio ? (
          <>
            <CentroVacio etiqueta="Grupos" icono="usuarios" titulo="Aún no tienes grupos" texto="Crea un grupo para conversar con tus seguidores. Ellos eligen si entran.">
              <button className="cl-btn" type="button" onClick={() => setDialogo('crear')}>
                <Icono nombre="mas" tamano={20} />
                Crear un grupo
              </button>
            </CentroVacio>
            <ContextoVacio />
          </>
        ) : null}
        {elegido ? <ChatGrupo key={elegido.id} grupo={elegido} alCambiar={alCambiar} {...(conv ? { conv } : {})} /> : null}
      </div>
      {dialogo === 'crear' && d ? (
        <DialogoCrearGrupo
          seguidores={d.seguidores}
          lleno={d.grupos.length >= MAX_GRUPOS}
          alCerrar={() => setDialogo(null)}
          alCrear={(g) => {
            setCreado(g);
            setAviso(`Creamos el grupo ${g.nombre}.`);
            setDialogo('invitar');
            alCambiar();
            router.replace(`/mensajes/grupos?grupo=${g.id}`);
          }}
        />
      ) : null}
      {dialogo === 'invitar' && invitado ? (
        <DialogoInvitar
          grupo={invitado}
          alCerrar={() => setDialogo(null)}
          alCopiar={async () => {
            if (await copiarEnlace(ENLACE_GRUPO)) setAviso('Copiamos el enlace.');
          }}
        />
      ) : null}
      {aviso ? <AvisoBreve texto={aviso} alCerrar={cerrarAviso} /> : null}
    </MarcoEscritorio>
  );
}

function DialogoCrearGrupo({ seguidores, lleno, alCerrar, alCrear }: { seguidores: number | null; lleno: boolean; alCerrar: () => void; alCrear: (g: Grupo) => void }) {
  const reglas = useReglas();
  const repo = useRepositorio();
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [quien, setQuien] = useState<'invitacion' | 'seguidores'>('invitacion');
  const [tocado, setTocado] = useState(false);
  const [foto, setFoto] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [falla, setFalla] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  const conEnlace = ocultarContactos(nombre).avisos.includes('enlace-pago');
  const error = conEnlace ? 'Ese nombre tiene un enlace. Quítalo.' : tocado && !nombre.trim() ? 'Escribe un nombre para el grupo.' : null;
  // `null`: la capa social aún no existe en la API. Sin cifra, nunca «0 seguidores».
  const ayuda =
    quien === 'invitacion'
      ? QUIEN_ENTRA.invitacion.ayuda
      : seguidores === null
        ? 'Cualquiera de tus seguidores puede pedir entrar.'
        : QUIEN_ENTRA.seguidores.ayuda(formatearCantidad(seguidores));

  const crear = async () => {
    setTocado(true);
    if (!nombre.trim() || conEnlace || lleno) return;
    setEnviando(true);
    setFalla(false);
    try {
      alCrear(await repo.crearGrupo({ nombre: nombre.trim(), descripcion: descripcion.trim() }));
    } catch {
      setFalla(true);
      setEnviando(false);
    }
  };

  return (
    <Dialogo etiqueta="Crear un grupo" alCerrar={alCerrar}>
      <div className="w7-separa">
        <h2 className="cl-h3">Crear un grupo</h2>
        <button className="cl-btn-icono" type="button" aria-label="Cerrar" style={{ margin: '-8px -8px 0 0' }} onClick={alCerrar}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      <div className="w7-fila" style={{ gap: 16 }}>
        <span className="w7-foto-grupo" style={foto ? { backgroundImage: `url(${foto})`, backgroundSize: 'cover' } : undefined}>
          {foto ? null : <Icono nombre="camara" />}
        </span>
        <button className="cl-btn cl-btn--texto" type="button" style={{ padding: 0 }} onClick={() => archivo.current?.click()}>
          Agregar foto
        </button>
        <input
          ref={archivo}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setFoto(URL.createObjectURL(f));
          }}
        />
      </div>
      {lleno ? (
        <p className="cl-aviso" role="alert">
          <Icono nombre="info" tamano={20} />
          <span>Ya creaste 5 grupos, el máximo. Para crear otro, cierra uno.</span>
        </p>
      ) : null}
      <label className="cl-campo">
        <span className="w7-campo-cabeza">
          <span className="cl-campo__etiqueta">Nombre del grupo</span>
          <span className="w7-contador" aria-hidden="true">
            {nombre.length} / {MAX_NOMBRE}
          </span>
        </span>
        <span className={`cl-entrada${error ? ' w7-entrada-error' : ''}`}>
          <input
            placeholder="Por ejemplo: Moteros del Valle"
            data-foco-inicial
            maxLength={MAX_NOMBRE}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onBlur={() => setTocado(true)}
            {...(error ? { 'aria-invalid': true, 'aria-describedby': 'r7m-error-nombre' } : {})}
          />
        </span>
        {error ? (
          <span className="cl-campo__error" id="r7m-error-nombre" role="alert">
            <Icono nombre="error-circulo" tamano={16} />
            {error}
          </span>
        ) : null}
      </label>
      <label className="cl-campo">
        <span className="w7-campo-cabeza">
          <span className="cl-campo__etiqueta">Descripción (opcional)</span>
          <span className="w7-contador" aria-hidden="true">
            {descripcion.length} / {MAX_DESCRIPCION}
          </span>
        </span>
        <span className="cl-entrada w7-area">
          <textarea style={{ height: 72 }} placeholder="De qué se habla en el grupo" maxLength={MAX_DESCRIPCION} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
        </span>
      </label>
      <div className="cl-campo">
        <span className="cl-campo__etiqueta" id="r7m-quien">
          Quién puede entrar
        </span>
        <div className="cl-segmentado" role="radiogroup" aria-labelledby="r7m-quien">
          {(['invitacion', 'seguidores'] as const).map((q) => (
            <button key={q} type="button" role="radio" aria-checked={quien === q} onClick={() => setQuien(q)}>
              {QUIEN_ENTRA[q].texto}
            </button>
          ))}
        </div>
        <span className="cl-campo__ayuda" aria-live="polite">
          {ayuda}
        </span>
      </div>
      <p className="w7-fila w7-pie" style={{ alignItems: 'flex-start' }}>
        <Icono nombre="info" tamano={16} />
        <span>{textoMayores(reglas)} Nadie entra sin aceptar. En el grupo también se ocultan teléfonos y enlaces de pago.</span>
      </p>
      {falla ? (
        <p className="w7-fila w7-pie" role="alert">
          <Icono nombre="alerta" tamano={16} />
          No se envió. Haz clic para reintentar.
        </p>
      ) : null}
      <div className="w-dialogo__botones">
        <button className="cl-btn cl-btn--secundario" type="button" onClick={alCerrar}>
          Cancelar
        </button>
        <button className="cl-btn" type="button" disabled={!nombre.trim() || conEnlace || lleno || enviando} onClick={crear}>
          Crear
        </button>
      </div>
    </Dialogo>
  );
}

function DialogoInvitar({ grupo, alCerrar, alCopiar }: { grupo: Grupo; alCerrar: () => void; alCopiar: () => void }) {
  return (
    <Dialogo etiqueta="Invita a tu grupo" alCerrar={alCerrar}>
      <div className="w7-separa">
        <h2 className="cl-h3">Invita a tu grupo</h2>
        <button className="cl-btn-icono" type="button" aria-label="Cerrar" style={{ margin: '-8px -8px 0 0' }} onClick={alCerrar}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      <div className="w7-dialogo-objeto">
        <span className="cl-icono-caja w7-caja48">
          <Icono nombre="usuarios" />
        </span>
        <div className="w7-pila-1">
          <span className="w7-fuerte">{grupo.nombre}</span>
          <span className="w7-mono-pie">{ENLACE_GRUPO}</span>
        </div>
      </div>
      <div className="w7-pila-2">
        <button className="cl-btn cl-btn--bloque" type="button" onClick={alCopiar} data-foco-inicial>
          <Icono nombre="copiar" tamano={20} />
          Copiar enlace
        </button>
        <button className="cl-btn cl-btn--secundario cl-btn--bloque" type="button" disabled>
          Elegir entre tus seguidores
        </button>
        <button className="cl-btn cl-btn--texto cl-btn--bloque" type="button" onClick={alCerrar}>
          Después
        </button>
      </div>
    </Dialogo>
  );
}
