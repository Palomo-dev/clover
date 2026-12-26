'use client';

/**
 * Cámara a pantalla completa (tableros Camara, CamaraRevisar, Selfie, Escaner, CamaraPermiso y CamaraNegada). La usan
 * la verificación de quien ganó, el escáner de boletos y el registro.
 * Si el navegador todavía no tiene permiso, primero explica para qué es y después lo pide. Las fotos se quedan en el
 * navegador (data URL): quien la abre decide qué hacer con ellas. Estilos en `src/estilos/premio.css`.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icono } from '@/locales';
import { EstadoCentrado } from '@/locales/kit';
import { useCapa } from './modal';

export type ModoCamara = 'frente' | 'respaldo' | 'selfie' | 'qr';

const TITULOS: Record<ModoCamara, string> = {
  frente: 'Frente de tu cédula',
  respaldo: 'Respaldo de tu cédula',
  selfie: 'Selfie',
  qr: 'Escanea el QR',
};
const GUIAS: Record<ModoCamara, string> = {
  frente: 'Que quepa completa. Busca buena luz y evita los reflejos',
  respaldo: 'Que se lea el código de barras, sin reflejos',
  selfie: 'Centra tu rostro en el marco',
  qr: 'Apunta al QR del boleto',
};
const SIN_LECTOR = 'Este navegador no lee códigos QR. Escribe el código del talón';
const PRUEBA_VIDA = ['Centra tu rostro en el marco', 'Gira despacio a la izquierda', 'Ahora a la derecha', 'Parpadea dos veces', 'Listo'];
const ULTIMO = PRUEBA_VIDA.length - 1;

type Estado = 'mirando' | 'permiso' | 'pidiendo' | 'visor' | 'revision' | 'negado';

interface Detector {
  detect(fuente: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

/** Si falta pedir el permiso. Sin la consulta de permisos (Firefox, Safari) se pide de una vez. */
async function faltaPermiso(): Promise<boolean> {
  try {
    const p = await navigator.permissions.query({ name: 'camera' as PermissionName });
    return p.state === 'prompt';
  } catch {
    return false;
  }
}

export function VisorCamara({
  abierto,
  modo,
  cuenta,
  alCerrar,
  alCapturar,
  alLeerQr,
  textoSalida,
  alSalida,
  integrada,
}: {
  abierto: boolean;
  modo: ModoCamara;
  /** «Foto 1 de 3». Por defecto cuenta las dos caras de la cédula. */
  cuenta?: string | undefined;
  alCerrar: () => void;
  alCapturar?: (foto: string) => void;
  /** Modo QR: devuelve el texto leído. Si devuelve un mensaje, se muestra como aviso (QR ajeno). */
  alLeerQr?: (texto: string) => string | null;
  /** Otra forma de hacerlo, siempre a la vista: «Escribir el código», «Seguir en el celular», «Lo hago en persona». */
  textoSalida?: string;
  alSalida?: () => void;
  /** La vista va dentro de la página y no a pantalla completa (verificador en tableta y escritorio). */
  integrada?: boolean;
}) {
  const idTitulo = useId();
  const video = useRef<HTMLVideoElement>(null);
  const flujo = useRef<MediaStream | null>(null);
  const [estado, setEstado] = useState<Estado>('mirando');
  const [intento, setIntento] = useState(0);
  const [foto, setFoto] = useState<string | null>(null);
  const [paso, setPaso] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);

  const apagar = useCallback(() => {
    flujo.current?.getTracks().forEach((t) => t.stop());
    flujo.current = null;
  }, []);

  // Al abrir: explica el permiso si hace falta, o pide la cámara de una vez.
  useEffect(() => {
    if (!abierto) return;
    let vigente = true;
    const medios = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
    const abrir = async () => {
      if (!medios?.getUserMedia) return vigente && setEstado('negado');
      if (intento === 0 && (await faltaPermiso())) return vigente && setEstado('permiso');
      if (!vigente) return;
      setEstado('pidiendo');
      try {
        const s = await medios.getUserMedia({ video: { facingMode: modo === 'selfie' ? 'user' : 'environment' }, audio: false });
        if (!vigente) return s.getTracks().forEach((t) => t.stop());
        flujo.current = s;
        setPaso(0);
        setEstado('visor');
      } catch {
        if (vigente) setEstado('negado');
      }
    };
    void abrir();
    return () => {
      vigente = false;
      apagar();
    };
  }, [abierto, modo, intento, apagar]);

  // Enlaza la señal al video cuando el elemento aparece.
  useEffect(() => {
    if (estado === 'visor' && video.current && flujo.current && video.current.srcObject !== flujo.current) {
      video.current.srcObject = flujo.current;
      void video.current.play()?.catch(() => undefined);
    }
  }, [estado]);

  const capturar = useCallback(() => {
    const v = video.current;
    if (!v || !v.videoWidth) {
      setAviso(modo === 'selfie' ? 'No vemos tu rostro. Ubícalo dentro del marco.' : 'No encontramos una cédula en la foto. Ubícala dentro del marco.');
      return;
    }
    const lienzo = document.createElement('canvas');
    lienzo.width = v.videoWidth;
    lienzo.height = v.videoHeight;
    lienzo.getContext('2d')?.drawImage(v, 0, 0);
    setFoto(lienzo.toDataURL('image/jpeg', 0.85));
    setAviso(null);
    setEstado('revision');
  }, [modo]);

  // Prueba de vida: una instrucción a la vez, y la foto se toma sola al terminar.
  useEffect(() => {
    if (!abierto || modo !== 'selfie' || estado !== 'visor') return;
    const t = window.setTimeout(paso >= ULTIMO ? capturar : () => setPaso((p) => p + 1), paso >= ULTIMO ? 700 : 1600);
    return () => window.clearTimeout(t);
  }, [abierto, modo, estado, paso, capturar]);

  // Lector de QR del navegador (BarcodeDetector) cuando existe.
  useEffect(() => {
    if (!abierto || modo !== 'qr' || estado !== 'visor') return;
    const Clase = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    if (!Clase) {
      const t = window.setTimeout(() => setAviso(SIN_LECTOR), 0);
      return () => window.clearTimeout(t);
    }
    if (!video.current) return;
    const detector = new Clase({ formats: ['qr_code'] });
    const t = window.setInterval(async () => {
      if (!video.current) return;
      try {
        const [leido] = await detector.detect(video.current);
        if (leido) setAviso(alLeerQr?.(leido.rawValue) ?? null);
      } catch {
        /* sigue intentando */
      }
    }, 500);
    return () => window.clearInterval(t);
  }, [abierto, modo, estado, alLeerQr]);

  const reiniciar = () => {
    apagar();
    setEstado('mirando');
    setIntento(0);
    setFoto(null);
    setPaso(0);
    setAviso(null);
  };
  const cerrar = () => {
    reiniciar();
    alCerrar();
  };
  const salir = () => {
    reiniciar();
    alSalida?.();
  };
  const pedir = () => {
    setEstado('pidiendo');
    setIntento((n) => n + 1);
  };
  const otra = () => {
    setFoto(null);
    setPaso(0);
    setEstado('visor');
  };

  const deCedula = modo === 'frente' || modo === 'respaldo';
  const revisando = estado === 'revision' && foto !== null;

  // La barra espaciadora toma la foto desde cualquier parte, salvo sobre otro botón.
  useEffect(() => {
    if (!abierto || !deCedula || estado !== 'visor') return;
    const tecla = (e: KeyboardEvent) => {
      if ((e.key !== ' ' && e.key !== 'Enter') || (e.target as HTMLElement | null)?.closest?.('button,a')) return;
      e.preventDefault();
      capturar();
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [abierto, deCedula, estado, capturar]);

  if (!abierto) return null;

  const botonSalida = textoSalida && alSalida;
  if (estado === 'permiso' || estado === 'negado')
    return (
      <Capa clara idTitulo={idTitulo} alCerrar={cerrar}>
        <button type="button" className="cl-btn-icono cw-camara__cerrar" aria-label="Cerrar" onClick={cerrar}>
          <Icono nombre="cerrar" />
        </button>
        {estado === 'permiso' ? (
          <EstadoCentrado
            icono="camara"
            titulo={<span id={idTitulo}>Necesitamos tu cámara</span>}
            texto={modo === 'qr' ? 'La usamos solo para leer el QR del boleto.' : 'La usamos solo mientras tomas las fotos. Nunca grabamos sonido.'}
            acciones={
              <>
                <button type="button" className="cl-btn" onClick={pedir}>
                  Continuar
                </button>
                <button type="button" className="cl-btn cl-btn--secundario" onClick={cerrar}>
                  Ahora no
                </button>
              </>
            }
          >
            <ul className="cw-camara__promesas">
              <li>
                <Icono nombre="check" tam={20} />
                {modo === 'qr' ? 'No tomamos fotos ni grabamos.' : 'Van directo a la verificación, no a tus archivos.'}
              </li>
              <li>
                <Icono nombre="check" tam={20} />
                Puedes quitar el permiso en el navegador.
              </li>
            </ul>
          </EstadoCentrado>
        ) : (
          <EstadoCentrado
            tono="aviso"
            icono="camara"
            titulo={<span id={idTitulo}>El navegador bloqueó la cámara</span>}
            texto="Toca el candado junto a la dirección de la página, permite la cámara y vuelve a intentarlo."
            acciones={
              <>
                <button type="button" className="cl-btn" onClick={pedir}>
                  Reintentar
                </button>
                {botonSalida && (
                  <button type="button" className="cl-btn cl-btn--secundario" onClick={salir}>
                    {textoSalida}
                  </button>
                )}
              </>
            }
          />
        )}
      </Capa>
    );

  const subtitulo = deCedula ? (cuenta ?? (modo === 'frente' ? 'Foto 1 de 2' : 'Foto 2 de 2')) : modo === 'selfie' ? `Paso ${Math.min(paso + 1, ULTIMO)} de ${ULTIMO} · Se toma sola` : 'Se lee solo';

  const vista = (
    <div className={`cw-camara__vista cw-camara__vista--${modo}`}>
      {!revisando && <video ref={video} muted playsInline aria-hidden="true" />}
      <div className="cw-camara__marco">
        {revisando ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto} alt={modo === 'selfie' ? 'Tu selfie' : `Foto tomada: ${TITULOS[modo].toLowerCase()}`} />
        ) : (
          estado !== 'visor' && <Icono nombre={modo === 'qr' ? 'qr' : modo === 'selfie' ? 'perfil' : 'cedula'} tam={48} />
        )}
        {modo === 'selfie' && !revisando && (
          <svg className="cw-camara__anillo" viewBox="0 0 380 480" aria-hidden="true">
            <rect x="3" y="3" width="374" height="474" rx="187" />
            <rect x="3" y="3" width="374" height="474" rx="187" pathLength={100} strokeDasharray={`${(paso / ULTIMO) * 100} 100`} />
          </svg>
        )}
      </div>
      <p className={`cw-camara__guia cl-vidrio cl-vidrio--oscuro${aviso ? ' is-aviso' : ''}`} aria-live="polite">
        {aviso ?? (revisando ? (modo === 'selfie' ? 'Que se vea tu rostro completo y sin sombras' : 'Revisa que se lean los datos. Si está borrosa, tómala otra vez') : modo === 'selfie' ? PRUEBA_VIDA[paso] : GUIAS[modo])}
      </p>
    </div>
  );
  if (integrada) return vista;

  return (
    <Capa idTitulo={idTitulo} alCerrar={cerrar}>
      <header className="cw-camara__cabeza">
        <button type="button" className="cl-vidrio cl-vidrio--oscuro cl-vidrio--circulo cw-camara__cerrar" aria-label="Cerrar" onClick={cerrar}>
          <Icono nombre="cerrar" />
        </button>
        <p id={idTitulo}>
          <b>{revisando && deCedula ? '¿Se lee bien?' : TITULOS[modo]}</b>
          <span>{revisando && modo === 'selfie' ? 'Revisa cómo quedó' : subtitulo}</span>
        </p>
      </header>

      {vista}

      <footer className="cw-camara__pie">
        {revisando ? (
          <div className="cw-camara__botones">
            <button type="button" className="cl-btn cw-camara__repetir" onClick={otra}>
              Repetir
            </button>
            <button
              type="button"
              className="cl-btn cl-btn--compra"
              onClick={() => {
                reiniciar();
                alCapturar?.(foto);
              }}
            >
              <Icono nombre="check" />
              Usar esta
            </button>
          </div>
        ) : (
          <>
            {botonSalida && (
              <button type="button" className="cw-camara__salida" onClick={salir}>
                {textoSalida}
              </button>
            )}
            {deCedula && (
              <>
                <button type="button" className="cw-camara__disparo" aria-label="Tomar foto" onClick={capturar} disabled={estado !== 'visor'} />
                <span className="cw-camara__ayuda">También con la barra espaciadora</span>
              </>
            )}
          </>
        )}
      </footer>
    </Capa>
  );
}

function Capa({ clara, idTitulo, alCerrar, children }: { clara?: boolean; idTitulo: string; alCerrar: () => void; children: ReactNode }) {
  const caja = useCapa(true, alCerrar);
  return createPortal(
    <div ref={caja} className={`cl-app cw-camara${clara ? ' cw-camara--clara' : ''}`} role="dialog" aria-modal="true" aria-labelledby={idTitulo} tabIndex={-1}>
      {children}
    </div>,
    document.body,
  );
}
