'use client';

/**
 * La cámara de Clover en celular, a pantalla completa: primero cuenta para qué se pide el permiso, después la vista con
 * el marco guía, la linterna y el obturador, y al final la foto con «Repetir» y «Usar». Con `guia` es la de un número
 * grabado; sin ella, la de las fotos del premio. En computador no se usa: allá se elige el archivo.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Boton, Icono } from '@clover/ui-web';

type Vista = 'mirando' | 'permiso' | 'negada' | 'camara' | 'foto';

/** `torch` todavía no está en los tipos del navegador. */
const luz = (prender: boolean) => ({ advanced: [{ torch: prender } as MediaTrackConstraintSet] });

/** Con permiso dado va directo a la cámara; si no se sabe, primero se explica. */
async function permisoGuardado(): Promise<Vista> {
  const estado = await navigator.permissions?.query({ name: 'camera' as PermissionName }).then((p) => p.state, () => 'prompt');
  return estado === 'granted' ? 'camara' : estado === 'denied' ? 'negada' : 'permiso';
}

export function CamaraDocumento({
  titulo,
  guia,
  permiso,
  alCerrar,
  alUsar,
  alArchivo,
}: {
  titulo: string;
  guia?: string;
  permiso: { titulo: string; texto: string; puntos: string[]; negada: string };
  alCerrar: () => void;
  alUsar: (f: File) => void;
  alArchivo: () => void;
}) {
  const marco = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const flujo = useRef<MediaStream | null>(null);
  const viva = useRef(true);
  const [vista, setVista] = useState<Vista>('mirando');
  const [foto, setFoto] = useState<{ url: string; archivo: File } | null>(null);
  const [linterna, setLinterna] = useState<boolean | null>(null);

  const apagar = useCallback(() => {
    flujo.current?.getTracks().forEach((t) => t.stop());
    flujo.current = null;
    setLinterna(null);
  }, []);

  const encender = useCallback(async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      if (!viva.current) return s.getTracks().forEach((t) => t.stop());
      flujo.current = s;
      const puede = s.getVideoTracks()[0]?.getCapabilities?.() as { torch?: boolean } | undefined;
      setLinterna(puede?.torch ? false : null);
      setVista('camara');
    } catch {
      if (viva.current) setVista('negada');
    }
  }, []);

  useEffect(() => {
    viva.current = true;
    marco.current?.showModal?.();
    void permisoGuardado().then((v) => {
      if (!viva.current) return;
      if (v === 'camara') void encender();
      else setVista(v);
    });
    return () => {
      viva.current = false;
      apagar();
    };
  }, [apagar, encender]);

  const url = foto?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const conectar = useCallback((el: HTMLVideoElement | null) => {
    video.current = el;
    if (!el || !flujo.current) return;
    el.srcObject = flujo.current;
    void el.play().catch(() => undefined);
  }, []);

  const tomar = () => {
    const el = video.current;
    if (!el?.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = el.videoWidth;
    c.height = el.videoHeight;
    c.getContext('2d')?.drawImage(el, 0, 0);
    c.toBlob(
      (b) => {
        if (!b || !viva.current) return;
        apagar();
        setFoto({ url: URL.createObjectURL(b), archivo: new File([b], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' }) });
        setVista('foto');
      },
      'image/jpeg',
      0.9,
    );
  };
  const alumbrar = () => {
    const prender = !linterna;
    void flujo.current?.getVideoTracks()[0]?.applyConstraints(luz(prender)).then(() => setLinterna(prender), () => setLinterna(null));
  };
  const repetir = () => {
    setFoto(null);
    void encender();
  };

  const negra = vista === 'camara' || vista === 'foto' || vista === 'mirando';
  return createPortal(
    <dialog
      ref={marco}
      className={`rw-c-camara${negra ? ' is-negra' : ''}`}
      aria-label={titulo}
      onCancel={(e) => {
        e.preventDefault();
        alCerrar();
      }}
    >
      {vista === 'camara' ? <video ref={conectar} muted playsInline aria-label="Vista de la cámara" /> : null}
      {foto ? <img src={foto.url} alt="Vista previa de la foto" /> : null}
      <div className="rw-c-camara__arriba">
        <button type="button" className="rw-c-camara__boton" aria-label={negra ? 'Cancelar' : 'Cerrar'} onClick={alCerrar}>
          <Icono nombre="cerrar" />
        </button>
        {negra ? <p>{titulo}</p> : null}
        {vista === 'camara' && linterna !== null ? (
          <button type="button" className="rw-c-camara__boton" aria-label={linterna ? 'Apagar la linterna' : 'Prender la linterna'} aria-pressed={linterna} onClick={alumbrar}>
            <Icono nombre="rayo" />
          </button>
        ) : null}
      </div>
      {negra ? (
        <>
          <div className="rw-c-camara__centro">
            {guia && vista !== 'mirando' ? (
              <>
                <span className={`rw-c-camara__marco${foto ? ' is-tomada' : ''}`} aria-hidden="true" />
                <h2>{foto ? '¿Se lee completo?' : guia}</h2>
                <p>{foto ? 'Si salió borrosa o cortada, repítela.' : 'Sin reflejos y de cerca.'}</p>
              </>
            ) : null}
          </div>
          {foto ? (
            <div className="rw-c-camara__dos">
              <Boton variante="secundario" onClick={repetir}>
                Repetir
              </Boton>
              <Boton variante="compra" onClick={() => alUsar(foto.archivo)}>
                Usar
              </Boton>
            </div>
          ) : vista === 'camara' ? (
            <div className="rw-c-camara__abajo">
              <button type="button" className="rw-c-camara__obturador" aria-label="Tomar foto" onClick={tomar} />
              <Boton variante="secundario" compacto onClick={alArchivo}>
                {guia ? 'Subir un archivo' : 'Elegir de mis fotos'}
              </Boton>
            </div>
          ) : null}
        </>
      ) : (
        <div className="rw-c-camara__permiso">
          <span className="cl-icono-caja">
            <Icono nombre="camara" tamano={48} />
          </span>
          <h2>{vista === 'permiso' ? permiso.titulo : 'La cámara está desactivada'}</h2>
          <p>{vista === 'permiso' ? permiso.texto : permiso.negada}</p>
          {vista === 'permiso' ? (
            <ul>
              {permiso.puntos.map((p) => (
                <li key={p}>
                  <Icono nombre="check" tamano={20} />
                  {p}
                </li>
              ))}
            </ul>
          ) : null}
          <div>
            <Boton onClick={() => void encender()}>{vista === 'permiso' ? 'Continuar' : 'Ya la activé'}</Boton>
            <Boton variante="secundario" onClick={vista === 'permiso' ? alCerrar : alArchivo}>
              {vista === 'permiso' ? 'Ahora no' : guia ? 'Elegir un archivo' : 'Elegir de mis fotos'}
            </Boton>
          </div>
        </div>
      )}
    </dialog>,
    document.body,
  );
}

/** La foto de un número grabado: el chasis, el serial o el IMEI. */
export const permisoDeNumero = (foto: string) => ({
  titulo: `Toma la ${foto.toLowerCase()}`,
  texto: 'Solo la usamos para revisar tu rifa. Tu navegador te pedirá el permiso de la cámara.',
  puntos: ['Que el número salga completo y sin reflejos', 'Lo cambias cuando quieras en tu navegador'],
  negada: 'Actívala en los permisos de este sitio, en tu navegador. También puedes elegir una foto o un archivo.',
});

/** Las fotos del premio. */
export const PERMISO_PREMIO = {
  titulo: 'Clover necesita tu cámara',
  texto: 'Para tomar las fotos del premio. Tu navegador te pedirá el permiso de la cámara.',
  puntos: ['Solo se usa cuando tú tomas una foto', 'Lo cambias cuando quieras en tu navegador'],
  negada: 'Actívala en los permisos de este sitio, en tu navegador. También puedes elegir una foto.',
};
