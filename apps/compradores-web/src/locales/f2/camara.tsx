'use client';

/**
 * Cámara a pantalla completa (tableros Camara, CamaraRevisar, Selfie, Escaner, CamaraPermiso y CamaraNegada). La usan
 * la verificación de quien ganó, el escáner de boletos y el registro.
 * Si el navegador todavía no tiene permiso, primero explica para qué es y después lo pide. El servidor revisa cada foto
 * apenas se toma y aquí mismo se dice qué falló: quien la abre solo recibe fotos que sirven, con su referencia.
 * Estilos en `src/estilos/premio.css`.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { falloDeFoto, type FalloFoto } from '@clover/datos-compradores';
import { ASI_ES_LA_SELFIE, avisoVida } from '@clover/tokens/prueba-vida';
import { cuadroNitido, useEncuadre, usePruebaVida } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { Icono } from '@/locales';
import { EstadoCentrado } from '@/locales/kit';
import { PermisoCamaraCelular, VistaCamaraCelular } from './camara-celular';
import { useCelular } from './celular';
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
  selfie: 'Centra tu rostro en el óvalo',
  qr: 'Apunta al QR del boleto',
};
const SIN_LECTOR = 'Este navegador no lee códigos QR. Escribe el código del talón';

/** Lo que se espera desde que se reconoce el código de la cédula hasta tomar la foto, para que la mano quede quieta. */
const QUIETO_MS = 900;
/** En celular: lo que se ve «Se lee bien» antes de seguir sola. */
const LISTO_MS = 700;

type Estado = 'mirando' | 'permiso' | 'pidiendo' | 'visor' | 'revision' | 'negado';

const ICONO_HACIA = { izquierda: 'atras', derecha: 'adelante', cerca: 'mas' } as const;

type Revision = { fase: 'revisando' } | { fase: 'lista'; ref: string } | { fase: 'fallo'; fallo: FalloFoto };

/** Imagen de la cámara (data URL) como Blob, para mandarla. */
function blobDe(dataUrl: string): Blob {
  const binario = atob(dataUrl.split(',')[1] ?? '');
  return new Blob([Uint8Array.from(binario, (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
}

interface Detector {
  detect(fuente: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
/** El lector de códigos del navegador, cuando lo tiene. */
const lectorDe = (formato: 'qr_code' | 'pdf417'): Detector | null => {
  const Clase = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  try {
    return Clase ? new Clase({ formats: [formato] }) : null;
  } catch {
    return null;
  }
};

const pedirImagen = (modo: ModoCamara): Promise<MediaStream> =>
  navigator.mediaDevices.getUserMedia({
    // La letra de la cédula es pequeña: se pide la mejor imagen que dé la cámara.
    video: { facingMode: modo === 'selfie' ? 'user' : 'environment', width: { ideal: modo === 'selfie' ? 1280 : 1920 }, height: { ideal: modo === 'selfie' ? 720 : 1080 } },
    audio: false,
  });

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
  para = 'identidad',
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
  /** Para qué es la foto de la cédula. */
  para?: 'registro' | 'identidad';
  /** «Foto 1 de 3». Por defecto cuenta las dos caras de la cédula. */
  cuenta?: string | undefined;
  alCerrar: () => void;
  /** Una foto que el servidor ya aceptó: la imagen para mostrarla y su referencia. */
  alCapturar?: (foto: string, ref: string) => void;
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
  const repo = useRepositorio();
  const [revision, setRevision] = useState<Revision>({ fase: 'revisando' });
  const turno = useRef(0);
  const [aviso, setAviso] = useState<string | null>(null);
  /** La selfie arranca cuando la persona ya leyó cómo es. */
  const [empezo, setEmpezo] = useState(false);

  const celular = useCelular() && !integrada;
  /** En celular, el respaldo se toma solo cuando se reconoce su código de barras; si esa foto no sirvió, la toma la persona. */
  const [detectada, setDetectada] = useState(false);
  const [sola, setSola] = useState(true);
  /** `null`: la cámara no tiene linterna o el navegador no la maneja. */
  const [linterna, setLinterna] = useState<boolean | null>(null);

  /** Cambia cada vez que se apaga: una cámara que abre tarde no se queda prendida. */
  const encendido = useRef(0);
  const apagar = useCallback(() => {
    encendido.current += 1;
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
        const s = await pedirImagen(modo);
        if (!vigente) return s.getTracks().forEach((t) => t.stop());
        flujo.current = s;
        const capacidades = s.getVideoTracks?.()[0]?.getCapabilities?.() as { torch?: boolean } | undefined;
        setLinterna(capacidades?.torch ? false : null);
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

  /** La cámara dejó de dar imagen: se apaga y se pide otra vez. */
  const reabrir = useCallback(async () => {
    apagar();
    const vez = encendido.current;
    const s = await pedirImagen(modo);
    if (encendido.current !== vez) return s.getTracks().forEach((t) => t.stop());
    flujo.current = s;
    if (!video.current) return;
    video.current.srcObject = s;
    await video.current.play();
  }, [apagar, modo]);

  /** Lo que ve la cámara ahora, sin espejo. */
  const tomar = useCallback(() => {
    const v = video.current;
    if (!v?.videoWidth) return null;
    const lienzo = document.createElement('canvas');
    lienzo.width = v.videoWidth;
    lienzo.height = v.videoHeight;
    lienzo.getContext('2d')?.drawImage(v, 0, 0);
    return lienzo.toDataURL('image/jpeg', 0.9);
  }, []);

  // Selfie: el servidor pide los movimientos, en un orden que cambia cada vez, y revisa cada foto.
  const { estado: vida, repetir: repetirVida } = usePruebaVida<string>(abierto && modo === 'selfie' && estado === 'visor' && empezo, {
    empezar: () => repo.empezarPruebaVida(),
    darPaso: (id, paso, imagen) => {
      if (paso === 'frente') setFoto(imagen); // la que se guarda como selfie; las demás solo prueban que es en vivo
      return repo.pasoPruebaVida(id, paso, blobDe(imagen));
    },
    tomar: () => cuadroNitido(() => video.current),
    reabrir,
    selfieHecha: () => repo.selfieHecha(),
    falloDe: falloDeFoto,
  });
  const selfieQuieta = modo === 'selfie' && estado === 'visor' && (vida.fase === 'lista' || vida.fase === 'detenida');

  // Enlaza la señal al video cuando el elemento aparece.
  useEffect(() => {
    if (estado === 'visor' && video.current && flujo.current && video.current.srcObject !== flujo.current) {
      video.current.srcObject = flujo.current;
      void video.current.play()?.catch(() => undefined);
    }
  }, [estado, selfieQuieta]);

  /** Si se repite o se cierra antes de la respuesta, ya no cuenta. */
  const revisar = useCallback(
    async (imagen: string) => {
      if (modo !== 'frente' && modo !== 'respaldo') return;
      const vez = (turno.current += 1);
      setRevision({ fase: 'revisando' });
      try {
        const ref = await repo.revisarCedula(modo, blobDe(imagen), para);
        if (turno.current === vez) setRevision({ fase: 'lista', ref });
      } catch (e) {
        if (turno.current === vez) setRevision({ fase: 'fallo', fallo: falloDeFoto(e) });
      }
    },
    [modo, para, repo],
  );

  const capturar = useCallback(() => {
    const imagen = tomar();
    if (!imagen) return setAviso('La cámara todavía no está lista. Espera un segundo.');
    setFoto(imagen);
    setAviso(null);
    setEstado('revision');
    void revisar(imagen);
  }, [tomar, revisar]);

  // Lector de QR del navegador (BarcodeDetector) cuando existe.
  useEffect(() => {
    if (!abierto || modo !== 'qr' || estado !== 'visor') return;
    const detector = lectorDe('qr_code');
    if (!detector) {
      const t = window.setTimeout(() => setAviso(SIN_LECTOR), 0);
      return () => window.clearTimeout(t);
    }
    if (!video.current) return;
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

  // El código de barras de la cédula, si el navegador lo lee.
  useEffect(() => {
    if (!celular || !abierto || modo !== 'respaldo' || estado !== 'visor' || !sola || detectada) return;
    const detector = lectorDe('pdf417');
    if (!detector) return;
    const t = window.setInterval(() => {
      if (video.current) detector.detect(video.current).then(([leido]) => leido && setDetectada(true), () => undefined);
    }, 400);
    return () => window.clearInterval(t);
  }, [celular, abierto, modo, estado, sola, detectada]);
  useEffect(() => {
    if (!detectada || estado !== 'visor') return;
    const t = window.setTimeout(capturar, QUIETO_MS);
    return () => window.clearTimeout(t);
  }, [detectada, estado, capturar]);

  const encuadrada = useEncuadre(celular && abierto && (modo === 'frente' || modo === 'respaldo') && estado === 'visor', () => video.current, () => video.current?.parentElement?.querySelector('.cb-cam__marco') ?? null);
  useEffect(() => {
    if (encuadrada) navigator.vibrate?.(15);
  }, [encuadrada]);

  const alternarLinterna = () => {
    const pista = flujo.current?.getVideoTracks()[0];
    const nueva = !linterna;
    pista?.applyConstraints({ advanced: [{ torch: nueva } as MediaTrackConstraintSet] }).then(() => setLinterna(nueva), () => setLinterna(null));
  };

  const reiniciar = () => {
    setDetectada(false);
    setSola(true);
    setLinterna(null);
    apagar();
    turno.current += 1;
    setEstado('mirando');
    setIntento(0);
    setFoto(null);
    setAviso(null);
    setEmpezo(false);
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
    turno.current += 1;
    // La selfie puede seguir en la foto que faltó: la de frente, si ya quedó, se conserva.
    if (modo === 'selfie') return repetirVida();
    setFoto(null);
    setDetectada(false);
    setSola(false);
    setEstado('visor');
  };

  const deCedula = modo === 'frente' || modo === 'respaldo';
  const quieta = estado === 'revision' || selfieQuieta;
  const fallo = !quieta ? undefined : deCedula ? (revision.fase === 'fallo' ? revision.fallo : undefined) : vida.fase === 'detenida' ? vida.fallo : undefined;
  const ref = !quieta ? undefined : deCedula ? (revision.fase === 'lista' ? revision.ref : undefined) : vida.fase === 'lista' ? vida.selfie : undefined;
  // La foto puede estar bien: lo que falló fue mandarla.
  const sinRevisar = deCedula && foto !== null && (fallo?.motivo === 'conexion' || fallo?.motivo === 'otro');
  const paso = vida.fase === 'paso' ? vida : null;
  const guiaVida = avisoVida(vida);

  const usar = () => {
    if (!ref || !foto) return;
    reiniciar();
    alCapturar?.(foto, ref);
  };
  // En celular, la cédula que sirve sigue sola, como en la app.
  const alUsar = useRef(usar);
  useEffect(() => {
    alUsar.current = usar;
  });
  const sigue = celular && deCedula && ref !== undefined;
  useEffect(() => {
    if (!sigue) return;
    const t = window.setTimeout(() => alUsar.current(), LISTO_MS);
    return () => window.clearTimeout(t);
  }, [sigue]);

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
  if (celular) {
    const permiso = estado === 'permiso' || estado === 'negado';
    return (
      <Capa celular clara={permiso} idTitulo={idTitulo} alCerrar={cerrar}>
        {permiso ? (
          <PermisoCamaraCelular
            id={idTitulo}
            negado={estado === 'negado'}
            qr={modo === 'qr'}
            salida={botonSalida ? { texto: textoSalida === 'Lo hago en persona' ? 'Prefiero verificarme en persona' : textoSalida, alTocar: salir } : undefined}
            alPedir={pedir}
            alAhoraNo={modo === 'qr' && botonSalida ? salir : cerrar}
            alCerrar={cerrar}
          />
        ) : (
          <VistaCamaraCelular
            id={idTitulo}
            modo={modo}
            video={<video ref={video} muted playsInline aria-hidden="true" />}
            lista={estado === 'visor'}
            foto={quieta ? foto : null}
            fallo={fallo}
            sirve={ref !== undefined}
            sinRevisar={sinRevisar}
            sola={detectada}
            encuadrada={encuadrada}
            linterna={linterna === null ? null : { encendida: linterna, alTocar: alternarLinterna }}
            aviso={aviso}
            vida={empezo ? vida : null}
            salida={botonSalida ? { texto: textoSalida, alTocar: salir, fotos: para === 'registro' } : undefined}
            alCerrar={cerrar}
            alTomar={capturar}
            alRepetir={otra}
            alRevisar={() => foto && void revisar(foto)}
            alEmpezar={() => setEmpezo(true)}
            alUsar={usar}
          />
        )}
      </Capa>
    );
  }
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

  const subtitulo = deCedula
    ? (cuenta ?? (modo === 'frente' ? 'Foto 1 de 2' : 'Foto 2 de 2'))
    : modo === 'qr'
      ? 'Se lee solo'
      : guiaVida.avance
        ? `${guiaVida.avance} · Se toma sola`
        : 'Son 4 fotos y se toman solas';
  const titulo = fallo ? 'Falta una foto clara' : !quieta || modo === 'selfie' ? TITULOS[modo] : ref ? 'Se lee bien' : 'Revisando la foto';
  /** Lo que se dice sobre la imagen: qué hacer ahora o por qué no sirvió la foto. */
  const guia: [string, ...string[]] = fallo
    ? [fallo.titulo, fallo.texto]
    : aviso
      ? [aviso]
      : quieta
        ? deCedula
          ? ref
            ? [modo === 'frente' ? 'Es tu cédula y se leen tus datos' : 'Leímos el respaldo completo']
            : ['Miramos que sea tu cédula y que se lea todo']
          : [guiaVida.titulo, guiaVida.detalle]
        : modo !== 'selfie'
          ? [GUIAS[modo]]
          : estado === 'visor' && !empezo
            ? ['Así es la selfie', ...ASI_ES_LA_SELFIE]
            : [guiaVida.titulo, guiaVida.detalle];

  const vista = (
    <div className={`cw-camara__vista cw-camara__vista--${modo}`}>
      {!quieta && <video ref={video} muted playsInline aria-hidden="true" />}
      <div className="cw-camara__marco">
        {quieta && foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto} alt={modo === 'selfie' ? 'Tu selfie' : `Foto tomada: ${TITULOS[modo].toLowerCase()}`} />
        ) : (
          estado !== 'visor' && <Icono nombre={modo === 'qr' ? 'qr' : modo === 'selfie' ? 'perfil' : 'cedula'} tam={48} />
        )}
        {modo === 'selfie' && !quieta && (
          <svg className="cw-camara__anillo" viewBox="0 0 380 480" aria-hidden="true">
            <rect x="3" y="3" width="374" height="474" rx="187" />
            <rect x="3" y="3" width="374" height="474" rx="187" pathLength={100} strokeDasharray={`${paso ? ((paso.hechos + 0.4) / paso.total) * 100 : 0} 100`} />
          </svg>
        )}
        {modo === 'selfie' && !quieta && empezo && (
          <span className="cw-camara__senal" data-hacia={guiaVida.cuenta ? undefined : guiaVida.hacia} aria-hidden="true">
            {guiaVida.cuenta ? <b key={guiaVida.cuenta}>{guiaVida.cuenta}</b> : guiaVida.tono === 'bien' ? <Icono nombre="check" tam={32} /> : guiaVida.hacia ? <Icono nombre={ICONO_HACIA[guiaVida.hacia]} tam={32} /> : null}
          </span>
        )}
      </div>
      <p className={`cw-camara__guia cl-vidrio cl-vidrio--oscuro${fallo || aviso || (modo === 'selfie' && !quieta && guiaVida.tono === 'aviso') ? ' is-aviso' : ''}`} aria-live="polite">
        {guia[0]}
        {guia.slice(1).map((linea) => (
          <span key={linea}>{linea}</span>
        ))}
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
          <b>{titulo}</b>
          <span>{subtitulo}</span>
        </p>
      </header>

      {vista}

      <footer className="cw-camara__pie">
        {quieta ? (
          <div className="cw-camara__botones">
            <button type="button" className={`cl-btn ${fallo && !sinRevisar ? 'cl-btn--compra' : 'cw-camara__repetir'}`} onClick={otra}>
              {fallo ? 'Tomar otra' : 'Repetir'}
            </button>
            {sinRevisar && (
              <button type="button" className="cl-btn cl-btn--compra" onClick={() => void revisar(foto)}>
                Revisar otra vez
              </button>
            )}
            {ref && foto && (
              <button
                type="button"
                className="cl-btn cl-btn--compra"
                onClick={usar}
              >
                <Icono nombre="check" />
                Usar esta
              </button>
            )}
            {fallo && botonSalida && (
              <button type="button" className="cw-camara__salida" onClick={salir}>
                {textoSalida}
              </button>
            )}
          </div>
        ) : (
          <>
            {modo === 'selfie' && estado === 'visor' && !empezo && (
              <button type="button" className="cl-btn cl-btn--compra" onClick={() => setEmpezo(true)}>
                Empezar
              </button>
            )}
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

function Capa({ clara, celular, idTitulo, alCerrar, children }: { clara?: boolean; celular?: boolean; idTitulo: string; alCerrar: () => void; children: ReactNode }) {
  const caja = useCapa(true, alCerrar);
  return createPortal(
    <div ref={caja} className={celular ? `cl-app cb-cam${clara ? ' cb-cam--clara' : ''}` : `cl-app cw-camara${clara ? ' cw-camara--clara' : ''}`} role="dialog" aria-modal="true" aria-labelledby={idTitulo} tabIndex={-1}>
      {children}
    </div>,
    document.body,
  );
}
