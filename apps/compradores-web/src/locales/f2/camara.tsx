'use client';

/**
 * Visor de cámara (comp/f2) en un diálogo negro de escritorio (792) o a pantalla completa en celular.
 * Usa el permiso del navegador (getUserMedia) sin pantalla previa, como pide base §9: el aviso del navegador
 * sale al abrir. Si se niega: «Permite el acceso a la cámara en tu navegador.» · «Intentar de nuevo».
 * Las fotos se quedan en el navegador (data URL); no se envían a ningún servicio.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Icono } from '@/locales';
import { Modal } from './modal';
import { CamaraNegada } from './piezas';

export type ModoCamara = 'frente' | 'respaldo' | 'selfie' | 'qr';

const TITULOS: Record<ModoCamara, string> = {
  frente: 'Cédula · frente',
  respaldo: 'Cédula · respaldo',
  selfie: 'Selfie con prueba de vida',
  qr: 'Escanear el QR',
};
const GUIAS: Record<ModoCamara, string> = {
  frente: 'Ubica el frente de tu cédula dentro del marco',
  respaldo: 'Ubica el respaldo de tu cédula dentro del marco',
  selfie: 'Centra tu rostro en el marco',
  qr: 'Apunta al QR del talón del boleto',
};
const PRUEBA_VIDA = ['Centra tu rostro en el marco', 'Gira despacio la cabeza a la izquierda', 'Ahora a la derecha', 'Parpadea dos veces', 'Listo'];

type Estado = 'pidiendo' | 'visor' | 'revision' | 'negado';

interface Detector {
  detect(fuente: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

export function VisorCamara({
  abierto,
  modo,
  alCerrar,
  alCapturar,
  alLeerQr,
  textoSalida,
  alSalida,
}: {
  abierto: boolean;
  modo: ModoCamara;
  alCerrar: () => void;
  alCapturar?: (foto: string) => void;
  /** Modo QR: devuelve el texto leído. Si devuelve un mensaje, se muestra como aviso (QR ajeno). */
  alLeerQr?: (texto: string) => string | null;
  /** Botón de texto de salida: «Escribir el código» (C15) o «Prefiero verificarme en persona» (C13). */
  textoSalida?: string;
  alSalida?: () => void;
}) {
  const idTitulo = useId();
  const video = useRef<HTMLVideoElement>(null);
  const flujo = useRef<MediaStream | null>(null);
  const [estado, setEstado] = useState<Estado>('pidiendo');
  const [intento, setIntento] = useState(0);
  const [foto, setFoto] = useState<string | null>(null);
  const [paso, setPaso] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);

  const apagar = useCallback(() => {
    flujo.current?.getTracks().forEach((t) => t.stop());
    flujo.current = null;
  }, []);

  // Pide la cámara al abrir (el navegador muestra su aviso de permiso).
  useEffect(() => {
    if (!abierto) return;
    let vigente = true;
    const medios = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
    if (!medios?.getUserMedia) {
      Promise.resolve().then(() => vigente && setEstado('negado'));
      return;
    }
    medios
      .getUserMedia({ video: { facingMode: modo === 'selfie' ? 'user' : 'environment' }, audio: false })
      .then((s) => {
        if (!vigente) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        flujo.current = s;
        setEstado('visor');
        setPaso(0);
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().catch(() => undefined);
        }
      })
      .catch(() => vigente && setEstado('negado'));
    return () => {
      vigente = false;
      apagar();
    };
  }, [abierto, modo, intento, apagar]);

  // Enlaza el flujo al video cuando el elemento aparece.
  useEffect(() => {
    if (estado === 'visor' && video.current && flujo.current && video.current.srcObject !== flujo.current) {
      video.current.srcObject = flujo.current;
      void video.current.play().catch(() => undefined);
    }
  }, [estado]);

  const capturar = useCallback(() => {
    const v = video.current;
    if (!v || !v.videoWidth) {
      setAviso('No encontramos una cédula en la foto. Ubícala dentro del marco.');
      return;
    }
    const lienzo = document.createElement('canvas');
    lienzo.width = v.videoWidth;
    lienzo.height = v.videoHeight;
    lienzo.getContext('2d')?.drawImage(v, 0, 0);
    setFoto(lienzo.toDataURL('image/jpeg', 0.85));
    setAviso(null);
    setEstado('revision');
  }, []);

  // Prueba de vida: una instrucción a la vez y captura sola al terminar.
  useEffect(() => {
    if (!abierto || modo !== 'selfie' || estado !== 'visor') return;
    if (paso >= PRUEBA_VIDA.length - 1) {
      const t = window.setTimeout(capturar, 700);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setPaso((p) => p + 1), 1600);
    return () => window.clearTimeout(t);
  }, [abierto, modo, estado, paso, capturar]);

  // Lector de QR del navegador (BarcodeDetector) cuando existe.
  useEffect(() => {
    if (!abierto || modo !== 'qr' || estado !== 'visor') return;
    const Clase = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    if (!Clase || !video.current) return;
    const detector = new Clase({ formats: ['qr_code'] });
    const t = window.setInterval(async () => {
      if (!video.current) return;
      try {
        const [leido] = await detector.detect(video.current);
        if (leido) {
          const mensaje = alLeerQr?.(leido.rawValue) ?? null;
          setAviso(mensaje);
        }
      } catch {
        /* sigue intentando */
      }
    }, 500);
    return () => window.clearInterval(t);
  }, [abierto, modo, estado, alLeerQr]);

  const cerrar = () => {
    apagar();
    setEstado('pidiendo');
    setFoto(null);
    setAviso(null);
    alCerrar();
  };

  const reintentar = () => {
    setEstado('pidiendo');
    setIntento((n) => n + 1);
  };

  const negado = estado === 'negado';
  const cuenta = modo === 'frente' ? '1 de 2' : modo === 'respaldo' ? '2 de 2' : '';
  const guia = modo === 'selfie' ? (PRUEBA_VIDA[paso] ?? '') : GUIAS[modo];

  return (
    <Modal
      abierto={abierto}
      alCerrar={cerrar}
      idTitulo={idTitulo}
      className={negado ? 'cw-f2-visor cw-f2-visor--negado' : `cw-f2-visor${modo === 'qr' ? ' cw-f2-visor--qr' : ''}`}
    >
      <div className="cw-f2-visor__cabeza">
        <button className="cl-btn-icono" type="button" aria-label="Cerrar" onClick={cerrar}>
          <Icono nombre="cerrar" />
        </button>
        <p id={idTitulo}>{TITULOS[modo]}</p>
        <span>{cuenta}</span>
      </div>

      {negado ? (
        <div className="cl-estado cw-f2-negado" role="alert">
          <CamaraNegada />
          <h3 className="cl-estado__titulo">Permite el acceso a la cámara en tu navegador.</h3>
          <div className="cl-grupo-botones">
            <button type="button" className="cl-btn cl-btn--secundario" onClick={reintentar}>
              Intentar de nuevo
            </button>
            {textoSalida && (
              <button type="button" className="cl-btn cl-btn--texto" onClick={alSalida}>
                {textoSalida}
              </button>
            )}
          </div>
        </div>
      ) : estado === 'revision' && foto ? (
        <>
          <div className="cw-f2-visor__cuadro">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={foto} alt={`Foto tomada: ${TITULOS[modo]}`} className="cw-f2-visor__foto" />
          </div>
          <p className="cw-f2-visor__guia">{modo === 'selfie' ? 'Listo' : '¿Se leen bien los datos?'}</p>
          <div className="cl-grupo-botones cw-f2-visor__botones">
            <button
              type="button"
              className="cl-btn cw-f2-btn-claro"
              onClick={() => {
                apagar();
                alCapturar?.(foto);
                setFoto(null);
                setEstado('pidiendo');
              }}
            >
              Usar esta foto
            </button>
            <button
              type="button"
              className="cl-btn cl-btn--texto cw-f2-btn-blanco"
              onClick={() => {
                setFoto(null);
                setPaso(0);
                setEstado('visor');
              }}
            >
              Tomar otra
            </button>
          </div>
        </>
      ) : (
        <>
          <div
            className="cw-f2-visor__cuadro"
            tabIndex={modo === 'qr' || modo === 'selfie' ? undefined : 0}
            aria-label={modo === 'qr' || modo === 'selfie' ? undefined : 'Visor de la cámara. Pulsa Espacio o Enter para tomar la foto.'}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && modo !== 'qr' && modo !== 'selfie') {
                e.preventDefault();
                capturar();
              }
            }}
          >
            <video ref={video} className="cw-f2-visor__video" muted playsInline aria-hidden="true" />
            <div className={`cw-f2-visor__marco${modo === 'qr' ? ' cw-f2-visor__marco--qr' : modo === 'selfie' ? ' cw-f2-visor__marco--selfie' : ''}`}>
              {modo === 'selfie' && (
                <svg className="cw-f2-anillo" viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="47" pathLength={100} strokeDasharray={`${(paso / (PRUEBA_VIDA.length - 1)) * 100} 100`} />
                </svg>
              )}
              {estado === 'pidiendo' && <Icono nombre={modo === 'qr' ? 'qr' : modo === 'selfie' ? 'prueba-vida' : 'cedula'} tam={48} />}
            </div>
          </div>
          <p className={`cw-f2-visor__guia${modo === 'selfie' ? ' cl-h3' : ''}`} aria-live="polite">
            {guia}
          </p>
          {aviso && (
            <p className="cw-f2-visor__aviso" role="alert">
              {aviso}
            </p>
          )}
          {modo !== 'qr' && modo !== 'selfie' && (
            <button className="cw-f2-disparo" type="button" aria-label="Tomar foto" onClick={capturar} disabled={estado !== 'visor'}>
              <span />
            </button>
          )}
          {textoSalida && modo === 'qr' && (
            <button type="button" className="cl-btn cl-btn--texto cw-f2-btn-blanco" style={{ alignSelf: 'center' }} onClick={alSalida}>
              {textoSalida}
            </button>
          )}
          {modo !== 'qr' && (
            <p className="cw-f2-visor__pie">En este entorno de prueba la detección de la cédula y la prueba de vida son simuladas.</p>
          )}
        </>
      )}
    </Modal>
  );
}
