'use client';

/** R20 · Grabar con la cámara. Tableros: SubirGrabar, SubirGrabando, SubirToma y SubirTomaCorta. La cámara se pide al entrar, tras un clic. */
import { useEffect, useRef, useState } from 'react';
import { formatearPesos, mesEnPalabras, type Rifa } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { MiniaturaPremio, useCelular } from '@/locales/kit';
import { mmss, VIDEO_MAX_S, VIDEO_MIN_S } from './logica';

export interface Toma {
  url: string | null;
  bytes: number;
  segundos: number;
  ancho: number;
  alto: number;
  tipo: string;
}

export type EscenaCamara = 'grabar' | 'grabando' | 'toma' | 'toma-corta';

export function CamaraVideo({ rifa, escena, alCerrar, alGaleria, alNegar, alUsar }: { rifa: Rifa | null; escena?: EscenaCamara | undefined; alCerrar: () => void; alGaleria: () => void; alNegar: () => void; alUsar: (t: Toma) => void }) {
  const esCelular = useCelular();
  const vista = useRef<HTMLVideoElement>(null);
  const repaso = useRef<HTMLVideoElement>(null);
  const [corre, setCorre] = useState(false);
  const flujo = useRef<MediaStream | null>(null);
  const grabador = useRef<MediaRecorder | null>(null);
  const inicio = useRef(0);
  const [lado, setLado] = useState<'environment' | 'user'>('environment');
  const [estado, setEstado] = useState<'pidiendo' | 'lista' | 'grabando' | 'toma'>(!escena ? 'pidiendo' : escena === 'grabar' ? 'lista' : escena === 'grabando' ? 'grabando' : 'toma');
  const [segundos, setSegundos] = useState(escena === 'grabando' ? 12 : 0);
  const [toma, setToma] = useState<Toma | null>(escena === 'toma' || escena === 'toma-corta' ? { url: null, bytes: 48 * 1024 * 1024, segundos: escena === 'toma' ? 30 : 11, ancho: 1080, alto: 1920, tipo: 'video/mp4' } : null);
  const negar = useRef(alNegar);
  useEffect(() => {
    negar.current = alNegar;
  }, [alNegar]);

  useEffect(() => {
    if (escena) return;
    let vivo = true;
    const pedir =
      navigator.mediaDevices?.getUserMedia({ video: { facingMode: lado, width: { ideal: 1080 }, height: { ideal: 1920 }, aspectRatio: { ideal: 9 / 16 } }, audio: true }) ?? Promise.reject(new Error('sin cámara'));
    pedir.then(
      (s) => {
        if (!vivo) return s.getTracks().forEach((t) => t.stop());
        flujo.current = s;
        if (vista.current) vista.current.srcObject = s;
        setEstado('lista');
      },
      () => vivo && negar.current(),
    );
    return () => {
      vivo = false;
      if (grabador.current?.state === 'recording') {
        grabador.current.onstop = null;
        grabador.current.stop();
      }
      flujo.current?.getTracks().forEach((t) => t.stop());
      flujo.current = null;
    };
  }, [lado, escena]);

  useEffect(() => {
    if (estado !== 'grabando' || escena) return;
    const t = setInterval(() => {
      const s = (Date.now() - inicio.current) / 1000;
      setSegundos(Math.min(s, VIDEO_MAX_S));
      if (s >= VIDEO_MAX_S && grabador.current?.state === 'recording') grabador.current.stop();
    }, 200);
    return () => clearInterval(t);
  }, [estado, escena]);

  const grabar = () => {
    const s = flujo.current;
    if (!s || typeof MediaRecorder === 'undefined') return;
    const mp4 = 'video/mp4';
    const g = new MediaRecorder(s, MediaRecorder.isTypeSupported?.(mp4) ? { mimeType: mp4 } : undefined);
    const trozos: Blob[] = [];
    g.ondataavailable = (e) => {
      if (e.data.size) trozos.push(e.data);
    };
    g.onstop = () => {
      const blob = new Blob(trozos, { type: g.mimeType || 'video/webm' });
      const pista = s.getVideoTracks()[0]?.getSettings();
      setToma({ url: URL.createObjectURL(blob), bytes: blob.size, segundos: Math.min(VIDEO_MAX_S, (Date.now() - inicio.current) / 1000), ancho: pista?.width ?? 1080, alto: pista?.height ?? 1920, tipo: blob.type });
      setEstado('toma');
    };
    grabador.current = g;
    inicio.current = Date.now();
    setSegundos(0);
    g.start();
    setEstado('grabando');
  };

  const repetir = () => {
    if (toma?.url) URL.revokeObjectURL(toma.url);
    setToma(null);
    setCorre(false);
    setSegundos(0);
    setEstado('lista');
  };
  // Al volver de la toma, el video de la cámara se monta de nuevo y hay que conectarlo.
  useEffect(() => {
    if (estado === 'lista' && vista.current && flujo.current) vista.current.srcObject = flujo.current;
  }, [estado]);

  const faltan = Math.ceil(VIDEO_MIN_S - segundos);
  const corta = toma !== null && Math.round(toma.segundos) < VIDEO_MIN_S;
  const consejos: { icono: NombreIcono; texto: string }[] = [
    { icono: 'premio', texto: 'Muestra el premio completo' },
    { icono: 'fecha', texto: rifa ? `Di la fecha: ${Number(rifa.fechaSorteo.slice(8))} de ${mesEnPalabras(rifa.fechaSorteo)}` : 'Di la fecha del sorteo' },
    { icono: 'derechos-pagados', texto: rifa ? `Di el precio: ${formatearPesos(rifa.precio)}` : 'Di el precio del boleto' },
    { icono: 'perfil', texto: 'Solo personas adultas' },
  ];

  return (
    <div className="rw-graba">
      <section className="rw-graba__camara" aria-label="Cámara">
        <h1 className="cl-solo-lector">Graba tu video</h1>
        {toma?.url ? (
          <video key="toma" ref={repaso} src={toma.url} playsInline loop autoPlay={esCelular} aria-label="Tu toma" onPlay={() => setCorre(true)} onPause={() => setCorre(false)} />
        ) : escena && esCelular ? null : escena ? (
          <MiniaturaPremio premio={rifa?.premio} tono="pino" />
        ) : (
          <video key="vista" ref={vista} autoPlay muted playsInline className={lado === 'user' ? 'is-espejo' : ''} aria-label="Lo que ve tu cámara" />
        )}
        {toma && !(escena && esCelular) ? (
          <button
            type="button"
            className={`rw-reproductor__boton${corre ? ' is-corre' : ''}`}
            aria-label={corre ? 'Pausar tu toma' : 'Ver tu toma'}
            onClick={() => {
              const v = repaso.current;
              if (!v) return;
              if (v.paused) void v.play().catch(() => undefined);
              else v.pause();
            }}
          >
            <Icono nombre={corre ? 'pausa' : 'reproducir'} />
          </button>
        ) : null}
        <div className="rw-graba__arriba">
          <button type="button" className="rw-vidrio" aria-label="Cerrar la cámara" onClick={alCerrar}>
            <Icono nombre="cerrar" tamano={esCelular ? 24 : 20} />
          </button>
          <span className={`rw-graba__tiempo${estado === 'grabando' ? ' is-graba' : ''}`} role="timer" aria-label="Tiempo de grabación">
            {toma ? mmss(toma.segundos) : `${mmss(Math.floor(segundos))} / ${mmss(VIDEO_MAX_S)}`}
          </span>
          <button type="button" className="rw-vidrio" aria-label="Cambiar de cámara" disabled={estado !== 'lista'} onClick={() => setLado((l) => (l === 'user' ? 'environment' : 'user'))}>
            <Icono nombre={esCelular ? 'voltear' : 'camara'} tamano={esCelular ? 24 : 20} />
          </button>
        </div>
        <div className="rw-graba__abajo">
          <p aria-live="polite">
            {estado === 'pidiendo'
              ? 'Permite la cámara y el micrófono en tu navegador. Solo se usan mientras grabas.'
              : estado === 'lista'
                ? 'Muestra el premio y di la fecha del sorteo y el precio del boleto'
                : estado === 'grabando'
                  ? faltan > 0
                    ? `Faltan ${faltan} ${faltan === 1 ? 'segundo' : 'segundos'} para el mínimo`
                    : 'Ya puedes parar cuando quieras'
                  : corta
                    ? `Dura ${Math.round(toma?.segundos ?? 0)} segundos. El mínimo es ${VIDEO_MIN_S}.`
                    : '¿Se ve bien el premio y se te oye claro?'}
          </p>
          {toma ? (
            <div className="rw-graba__botones">
              {corta ? (
                <Boton {...(esCelular ? { variante: 'secundario' as const } : {})} onClick={repetir}>
                  Grabar otra vez
                </Boton>
              ) : (
                <>
                  <Boton variante="secundario" onClick={repetir}>
                    Repetir
                  </Boton>
                  <Boton variante="compra" onClick={() => alUsar(toma)}>
                    Usar
                  </Boton>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="rw-graba__barra" aria-hidden="true">
                <i style={{ width: `${(segundos / VIDEO_MAX_S) * 100}%` }} />
                <span>15 s</span>
              </div>
              <div className="rw-graba__mandos">
                {estado === 'grabando' ? (
                  <span />
                ) : (
                  <button type="button" className="rw-graba__galeria" onClick={alGaleria}>
                    <Icono nombre="imagen" tamano={esCelular ? 24 : 20} />
                    Galería
                  </button>
                )}
                <button
                  type="button"
                  className={`rw-graba__disparo${estado === 'grabando' ? ' is-graba' : ''}`}
                  aria-label={estado === 'grabando' ? 'Parar' : 'Grabar'}
                  disabled={estado === 'pidiendo'}
                  onClick={() => (estado === 'grabando' ? grabador.current?.stop() : grabar())}
                />
                <span />
              </div>
            </>
          )}
        </div>
      </section>
      <aside className="rw-graba__lado">
        <h2 className="rw-h2">Mientras grabas</h2>
        <ul className="rw-filas">
          {consejos.map((c) => (
            <li key={c.icono} className="rw-renglon">
              <span className="cl-icono-caja">
                <Icono nombre={c.icono} tamano={20} />
              </span>
              <span className="rw-renglon__texto">
                <b>{c.texto}</b>
              </span>
            </li>
          ))}
        </ul>
        <section className="rw-hoja-video">
          <h2>¿Mejor con el celular?</h2>
          <p className="rw-nota">Abre Clover en tu celular, toca Crear y graba. El video queda en esta misma cuenta.</p>
        </section>
      </aside>
    </div>
  );
}
