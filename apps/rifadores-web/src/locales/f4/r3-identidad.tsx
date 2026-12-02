'use client';

/**
 * R3 · Verificación de identidad (diseno/rweb/src/R3-1440*.html).
 * Servicio de identidad SIMULADO: las fotos son archivos locales (`<input type="file">`) o cuadros
 * de la cámara web; nada sale del navegador. La cámara se pide solo tras un clic, con la pantalla
 * previa (R3.P) y el estado negado dibujado. Al enviar se llama a `enviarIdentidad`.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { type Rifador } from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/dialogo';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEntrada } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { BarraAlta, MarcaAlta, minutosSegundos, useArchivoLocal, useCuentaRegresiva, type ArchivoLocal } from './comun';

export type Fila = 'frente' | 'reverso' | 'autorizacion' | 'selfie';
type EstadoFila = 'pendiente' | 'lista' | 'error';
type Foto = 'frente' | 'reverso' | 'selfie';

export type Vista =
  | { tipo: 'subir' }
  | { tipo: 'previa' }
  | { tipo: 'error'; motivo: string }
  | { tipo: 'permiso' }
  | { tipo: 'bloqueada' }
  | { tipo: 'camara-cedula' }
  | { tipo: 'autorizacion' }
  | { tipo: 'selfie-antes' }
  | { tipo: 'selfie-camara'; simulada?: boolean }
  | { tipo: 'selfie-lista' }
  | { tipo: 'celular' }
  | { tipo: 'resumen' };

interface Estado {
  filas: Record<Fila, EstadoFila>;
  abierta: Fila | null;
  vista: Vista;
  /** Vista a la que vuelve «Ahora no» o «Mejor sigo en este computador». */
  anterior: Vista;
  autoriza: boolean;
}

const ORDEN: Fila[] = ['frente', 'reverso', 'autorizacion', 'selfie'];

const FILAS: Record<Fila, { titulo: string; icono: string; cabecera: string; numero: string }> = {
  frente: { titulo: 'Cédula: frente', icono: 'cedula', cabecera: 'Cédula: frente', numero: '1 de 4' },
  reverso: { titulo: 'Cédula: reverso', icono: 'cedula', cabecera: 'Cédula: reverso', numero: '2 de 4' },
  autorizacion: { titulo: 'Autorización de datos biométricos', icono: 'candado', cabecera: 'Autorización', numero: '3 de 4' },
  selfie: { titulo: 'Selfie con prueba de vida', icono: 'prueba-vida', cabecera: 'Selfie', numero: '4 de 4' },
};

const INSTRUCCIONES = ['Pon tu cara dentro del óvalo', 'Gira despacio la cabeza a la derecha', 'Ahora a la izquierda', 'Mira de frente y parpadea'];

const MOTIVO_ESQUINAS = 'No vemos las cuatro esquinas. Aleja un poco el celular.';
const MOTIVO_NO_CEDULA = 'No reconocemos una cédula colombiana. Usa la cédula original.';

function filas(listas: Fila[], extra: Partial<Record<Fila, EstadoFila>> = {}): Record<Fila, EstadoFila> {
  const r = { frente: 'pendiente', reverso: 'pendiente', autorizacion: 'pendiente', selfie: 'pendiente' } as Record<Fila, EstadoFila>;
  for (const f of listas) r[f] = 'lista';
  return { ...r, ...extra };
}

/** Estado inicial de cada mesa (`?estado=`) o del paso a corregir (`?paso=reverso`). */
export function estadoInicial(variante: string, paso: string | null): Estado {
  const base = (e: Omit<Estado, 'anterior' | 'autoriza'> & { autoriza?: boolean }): Estado => ({ anterior: { tipo: 'subir' }, autoriza: false, ...e });
  const tresListas: Fila[] = ['frente', 'reverso', 'autorizacion'];
  switch (variante) {
    case 'frente-lista':
      return base({ filas: filas([]), abierta: 'frente', vista: { tipo: 'previa' } });
    case 'reverso-error':
      return base({ filas: filas(['frente'], { reverso: 'error' }), abierta: 'reverso', vista: { tipo: 'error', motivo: MOTIVO_ESQUINAS } });
    case 'autorizacion':
      return base({ filas: filas(['frente', 'reverso']), abierta: 'autorizacion', vista: { tipo: 'autorizacion' } });
    case 'permiso':
      return base({ filas: filas([]), abierta: 'frente', vista: { tipo: 'permiso' } });
    case 'camara-web':
      return base({ filas: filas(tresListas), abierta: 'selfie', vista: { tipo: 'selfie-camara', simulada: true }, autoriza: true });
    case 'camara-bloqueada':
      return base({ filas: filas(tresListas), abierta: 'selfie', vista: { tipo: 'bloqueada' }, autoriza: true });
    case 'celular':
      return { ...base({ filas: filas(tresListas), abierta: 'selfie', vista: { tipo: 'celular' }, autoriza: true }), anterior: { tipo: 'selfie-antes' } };
    case 'todo-listo':
      return base({ filas: filas(ORDEN), abierta: null, vista: { tipo: 'resumen' }, autoriza: true });
    default:
      break;
  }
  if (paso === 'reverso' || paso === 'frente') {
    return base({ filas: filas(ORDEN.filter((f) => f !== paso)), abierta: paso, vista: { tipo: 'subir' }, autoriza: true });
  }
  if (paso === 'selfie') return base({ filas: filas(tresListas), abierta: 'selfie', vista: { tipo: 'selfie-antes' }, autoriza: true });
  return base({ filas: filas([]), abierta: 'frente', vista: { tipo: 'subir' } });
}

function Consejos({ items }: { items: { icono: string; texto: ReactNode }[] }) {
  return (
    <ul className="w4-consejos">
      {items.map((c, i) => (
        <li key={i}>
          <Icono nombre={c.icono} tamano={20} />
          <span>{c.texto}</span>
        </li>
      ))}
    </ul>
  );
}

/** Cédula dibujada como marcador sobrio, o la foto local si la hay. */
function VistaCedula({ url, cortada, error, lista, etiqueta }: { url?: string; cortada?: boolean; error?: boolean; lista?: boolean; etiqueta: string }) {
  return (
    <div className={`w4-vista${error ? ' w4-vista--error' : ''}`} role="img" aria-label={etiqueta}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="r4-vista-foto" src={url} alt="" />
      ) : (
        <span className={`w4-vista__cedula${cortada ? ' w4-vista__cedula--cortada' : ''}`} aria-hidden="true">
          <i />
          <b />
          <b />
          <b />
        </span>
      )}
      {lista ? <Icono nombre="check-circulo" className="w4-check w4-vista__marca" /> : null}
    </div>
  );
}

function Anillo({ progreso }: { progreso: number }) {
  return (
    <svg className="w4-selfie__anillo" viewBox="0 0 236 304" aria-hidden="true">
      <ellipse cx="118" cy="152" rx="115" ry="149" fill="none" stroke="#00B86B" strokeWidth="4" strokeLinecap="round" pathLength="100" strokeDasharray={`${progreso} ${100 - progreso}`} strokeDashoffset="-75" />
    </svg>
  );
}

function CamaraTachada() {
  return (
    <svg className="cl-icono cl-icono--32" viewBox="0 0 24 24" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 6.5L9.5 4H14.5L16 6.5H19A2.5 2.5 0 0 1 21.5 9V17.5A2.5 2.5 0 0 1 19 20H5A2.5 2.5 0 0 1 2.5 17.5V9A2.5 2.5 0 0 1 5 6.5Z" />
        <circle cx="12" cy="13" r="3.5" />
        <path d="M3 3L21 21" />
      </g>
    </svg>
  );
}

/** Solo en ensayo: `?verificacion=aprobada|revision_manual|rechazada` elige qué responde el proveedor simulado. */
const ESCENARIOS = ['aprobada', 'revision_manual', 'rechazada'] as const;

function Identidad({ rifador, inicial }: { rifador: Rifador; inicial: Estado }) {
  // Plazo de la verificación por videollamada: de `GET /parametros`, no escrito a mano.
  const reglas = useDatos((r) => r.obtenerReglas(), []);
  const diasVideollamada = reglas.estado === 'listo' ? reglas.datos.verificacionVideollamadaDiasHabiles : undefined;
  const repo = useRepositorio();
  const pedido = useSearchParams().get('verificacion');
  const escenarioEnsayo = ESCENARIOS.find((x) => x === pedido);
  const router = useRouter();
  const [e, setE] = useState<Estado>(inicial);
  const [fotos, setFotos] = useState<Partial<Record<Foto, string>>>({});
  const [pendiente, setPendiente] = useState<string | undefined>(undefined);
  const [videollamada, setVideollamada] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState(false);
  const [pasoSelfie, setPasoSelfie] = useState(e.vista.tipo === 'selfie-camara' && e.vista.simulada ? 1 : 0);
  const [venceQr, reiniciarQr] = useCuentaRegresiva(600);
  const flujo = useRef<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);

  const apagarCamara = useCallback(() => {
    flujo.current?.getTracks().forEach((t) => t.stop());
    flujo.current = null;
  }, []);
  useEffect(() => apagarCamara, [apagarCamara]);

  const ir = (vista: Vista, cambios: Partial<Estado> = {}) => {
    if (vista.tipo !== 'camara-cedula' && vista.tipo !== 'selfie-camara') apagarCamara();
    setE((s) => ({ ...s, ...cambios, vista, anterior: s.vista.tipo === 'celular' || s.vista.tipo === 'permiso' ? s.anterior : s.vista }));
  };

  const esCedula = e.abierta === 'frente' || e.abierta === 'reverso';
  const todas = ORDEN.every((f) => e.filas[f] === 'lista');

  function siguienteAbierta(f: Record<Fila, EstadoFila>): { abierta: Fila | null; vista: Vista } {
    const prox = ORDEN.find((x) => f[x] !== 'lista');
    if (!prox) return { abierta: null, vista: { tipo: 'resumen' } };
    if (prox === 'autorizacion') return { abierta: prox, vista: { tipo: 'autorizacion' } };
    if (prox === 'selfie') return { abierta: prox, vista: { tipo: 'selfie-antes' } };
    return { abierta: prox, vista: { tipo: 'subir' } };
  }

  function marcarLista(fila: Fila) {
    apagarCamara();
    setE((s) => {
      const f = { ...s.filas, [fila]: 'lista' as EstadoFila };
      return { ...s, filas: f, ...siguienteAbierta(f) };
    });
  }

  function abrir(fila: Fila) {
    if (fila === 'selfie' && e.filas.autorizacion !== 'lista') return;
    apagarCamara();
    setPendiente(undefined);
    const estado = e.filas[fila];
    let vista: Vista;
    if (fila === 'autorizacion') vista = { tipo: 'autorizacion' };
    else if (fila === 'selfie') vista = estado === 'lista' ? { tipo: 'selfie-lista' } : { tipo: 'selfie-antes' };
    else vista = estado === 'lista' ? { tipo: 'previa' } : { tipo: 'subir' };
    setE((s) => ({ ...s, abierta: fila, vista }));
  }

  function marcarError(motivo: string, url?: string) {
    const fila = e.abierta;
    if (fila !== 'frente' && fila !== 'reverso') return;
    setPendiente(url);
    setE((s) => ({ ...s, filas: { ...s.filas, [fila]: 'error' }, vista: { tipo: 'error', motivo } }));
  }

  // ---- Archivo local para la cédula
  const archivo = useArchivoLocal('r3-archivo', (a: ArchivoLocal) => {
    if (!/^image\/(jpeg|png)$/.test(a.tipo) && !/\.(jpe?g|png)$/i.test(a.nombre)) {
      marcarError(MOTIVO_NO_CEDULA, a.url);
      return;
    }
    if (a.bytes > 10 * 1024 * 1024) {
      marcarError('Pesa más de 10 MB.', a.url);
      return;
    }
    setPendiente(a.url);
    ir({ tipo: 'previa' });
  });

  function usarFoto() {
    const fila = e.abierta;
    if (fila !== 'frente' && fila !== 'reverso') return;
    if (pendiente) setFotos((f) => ({ ...f, [fila]: pendiente }));
    setPendiente(undefined);
    marcarLista(fila);
  }

  // ---- Cámara web: solo tras un clic
  async function encenderCamara(destino: 'camara-cedula' | 'selfie-camara') {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      ir({ tipo: 'bloqueada' });
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: destino === 'selfie-camara' ? { facingMode: 'user' } : true, audio: false });
      flujo.current = s;
      setPasoSelfie(0);
      ir(destino === 'selfie-camara' ? { tipo: 'selfie-camara' } : { tipo: 'camara-cedula' });
    } catch {
      ir({ tipo: 'bloqueada' });
    }
  }

  const [permisoVisto, setPermisoVisto] = useState(false);
  function pedirCamara() {
    if (permisoVisto || flujo.current) void encenderCamara(esCedula ? 'camara-cedula' : 'selfie-camara');
    else ir({ tipo: 'permiso' });
  }

  const conectarVideo = useCallback((el: HTMLVideoElement | null) => {
    video.current = el;
    if (el && flujo.current && el.srcObject !== flujo.current) {
      el.srcObject = flujo.current;
      void el.play().catch(() => undefined);
    }
  }, []);

  function cuadro(): string | undefined {
    const v = video.current;
    if (!v || !v.videoWidth) return undefined;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')?.drawImage(v, 0, 0);
    return c.toDataURL('image/jpeg', 0.85);
  }

  // Secuencia de la prueba de vida con la cámara real.
  const enSelfieReal = e.vista.tipo === 'selfie-camara' && !e.vista.simulada;
  useEffect(() => {
    if (!enSelfieReal) return undefined;
    const t = setInterval(() => setPasoSelfie((p) => Math.min(p + 1, INSTRUCCIONES.length)), 2500);
    return () => clearInterval(t);
  }, [enSelfieReal]);
  useEffect(() => {
    if (!enSelfieReal || pasoSelfie < INSTRUCCIONES.length) return undefined;
    const t = setTimeout(() => {
      const url = cuadro();
      if (url) setFotos((f) => ({ ...f, selfie: url }));
      apagarCamara();
      setE((s) => ({ ...s, filas: { ...s.filas, selfie: 'lista' }, vista: { tipo: 'selfie-lista' } }));
    }, 1200);
    return () => clearTimeout(t);
  }, [enSelfieReal, pasoSelfie, apagarCamara]);

  // Ensayo: no hay celular de verdad al otro lado del QR. Se simula que la selfie se terminó allá
  // a los 5 segundos, y se dice en pantalla. Fuera de ensayo la pantalla sigue esperando.
  const sesion = useDatos((r) => r.obtenerSesion(), []);
  const ensayo = sesion.estado === 'listo' && !!sesion.datos?.ensayo;
  const enCelularEnsayo = ensayo && e.vista.tipo === 'celular';
  useEffect(() => {
    if (!enCelularEnsayo) return undefined;
    const t = setTimeout(() => setE((s) => ({ ...s, filas: { ...s.filas, selfie: 'lista' }, vista: { tipo: 'selfie-lista' } })), 5000);
    return () => clearTimeout(t);
  }, [enCelularEnsayo]);

  async function enviar() {
    setEnviando(true);
    setErrorEnvio(false);
    try {
      // Las fotos se quedan en el navegador (verificación simulada): a la API van solo sus referencias.
      await repo.enviarIdentidad({
        frente: 'cedula-frente.jpg',
        reverso: 'cedula-reverso.jpg',
        selfie: 'selfie.jpg',
        autorizaBiometricos: e.autoriza,
        ...(escenarioEnsayo ? { escenarioEnsayo } : {}),
      });
      router.replace('/identidad/estado');
    } catch {
      setErrorEnvio(true);
      setEnviando(false);
    }
  }

  const juridica = rifador.tipoPersona === 'juridica';
  const quien = rifador.representante?.nombre ?? rifador.nombre;
  const cedula = rifador.representante?.cedula ?? '';

  // ---------------------------------------------------------------- Zona derecha
  const cabeza = e.abierta ? (
    <div className="w4-paso-abierto__cabeza">
      <h3 className="cl-cuerpo-fuerte">{FILAS[e.abierta].cabecera}</h3>
      <span className="cl-dato cl-texto-2">{FILAS[e.abierta].numero}</span>
    </div>
  ) : null;

  const botonesAlternos = (
    <div className="w4-fila-btn">
      <button className="cl-btn cl-btn--secundario" type="button" onClick={pedirCamara}>
        <Icono nombre="camara" tamano={20} />
        Tomar foto
      </button>
      <button className="cl-btn cl-btn--secundario" type="button" onClick={() => ir({ tipo: 'celular' })}>
        <Icono nombre="qr" tamano={20} />
        Continúa en tu celular
      </button>
    </div>
  );

  let zona: ReactNode;
  let etiquetaZona = e.abierta ? FILAS[e.abierta].cabecera : 'Resumen de la verificación';
  let claseZona = 'w4-paso-abierto';
  const v = e.vista;
  const fotoActual = e.abierta === 'frente' || e.abierta === 'reverso' ? (pendiente ?? fotos[e.abierta]) : undefined;

  if (v.tipo === 'subir') {
    zona = (
      <>
        {cabeza}
        <h4 className="cl-h3">{e.abierta === 'reverso' ? 'Ahora el reverso' : 'Toma la foto del frente'}</h4>
        <Consejos
          items={[
            { icono: 'cedula', texto: 'Usa la cédula original, no una fotocopia ni una foto de otra pantalla.' },
            { icono: 'imagen', texto: 'Ponla sobre una superficie oscura y lisa.' },
            { icono: 'escanear', texto: 'Que se vean las cuatro esquinas, sin reflejos.' },
          ]}
        />
        <p className="w4-pie cl-texto-2">Sirven la cédula amarilla con hologramas y la cédula digital.</p>
        <div className={`cl-carga w4-carga${archivo.encima ? ' is-encima r4-encima' : ''}`} {...archivo.soltar}>
          <Icono nombre="subir" tamano={32} className="r4-negro" />
          <strong>Arrastra el archivo aquí</strong>
          <button className="cl-btn" type="button" onClick={archivo.abrir}>
            Subir una imagen
          </button>
          <span className="w4-pie">
            JPG o PNG hasta <span className="w4-n">10 MB</span>
          </span>
        </div>
        {botonesAlternos}
      </>
    );
  } else if (v.tipo === 'previa') {
    zona = (
      <>
        {cabeza}
        <VistaCedula url={fotoActual} lista etiqueta={e.abierta === 'reverso' ? 'Foto del reverso de la cédula' : 'Foto del frente de la cédula'} />
        <h4 className="cl-h3">Se lee bien</h4>
        {e.abierta === 'frente' ? (
          <p className="w4-pie cl-texto-2">
            Leímos: {quien} · C.C. <span className="w4-n">{cedula}</span>
          </p>
        ) : null}
        <div className="w4-fila-btn">
          <button className="cl-btn" type="button" onClick={usarFoto}>
            Usar esta foto
          </button>
          <button className="cl-btn cl-btn--secundario" type="button" onClick={() => ir({ tipo: 'subir' })}>
            Tomar otra
          </button>
        </div>
      </>
    );
  } else if (v.tipo === 'error') {
    zona = (
      <>
        {cabeza}
        <VistaCedula url={fotoActual} cortada error etiqueta={e.abierta === 'reverso' ? 'Foto del reverso de la cédula, cortada' : 'Foto del frente de la cédula, con error'} />
        <h4 className="cl-h3">Toma la foto otra vez</h4>
        <p className="w4-error" role="alert">
          <Icono nombre="error-circulo" tamano={20} />
          <span>{v.motivo}</span>
        </p>
        <div className="w4-fila-btn">
          <button className="cl-btn" type="button" onClick={archivo.abrir}>
            <Icono nombre="subir" tamano={20} />
            Subir una imagen
          </button>
          <button className="cl-btn cl-btn--secundario" type="button" onClick={pedirCamara}>
            <Icono nombre="camara" tamano={20} />
            Tomar otra vez
          </button>
        </div>
      </>
    );
  } else if (v.tipo === 'permiso') {
    etiquetaZona = 'Permiso de la cámara';
    zona = (
      <>
        {cabeza}
        <span className="cl-icono-caja w4-permiso-caja">
          <Icono nombre="camara" tamano={48} />
        </span>
        <h4 className="cl-h2">Clover necesita tu cámara</h4>
        <p className="cl-cuerpo">La usamos para fotografiar tus documentos, tu cédula y la selfie de la verificación. Solo se enciende cuando tú lo pides.</p>
        <Consejos
          items={[
            { icono: 'documento', texto: 'Fotos de certificados y documentos que te pidamos.' },
            { icono: 'cedula', texto: 'Fotos de tu cédula, por ambas caras.' },
            { icono: 'prueba-vida', texto: 'Una selfie en vivo para confirmar que eres tú.' },
            { icono: 'candado', texto: 'No grabamos nada fuera de estos pasos.' },
          ]}
        />
        <p className="w4-pie cl-texto-2">Ahora tu navegador te pedirá el permiso.</p>
        <div className="cl-fila" style={{ gap: 24 }}>
          <button
            className="cl-btn"
            type="button"
            style={{ width: 200 }}
            onClick={() => {
              setPermisoVisto(true);
              void encenderCamara(esCedula ? 'camara-cedula' : 'selfie-camara');
            }}
          >
            Continuar
          </button>
          <button className="w4-enlace r4-boton-enlace" type="button" onClick={() => ir(e.anterior)}>
            Ahora no
          </button>
        </div>
      </>
    );
  } else if (v.tipo === 'bloqueada') {
    zona = (
      <>
        {cabeza}
        <span className="cl-icono-caja cl-icono-caja--l w4-permiso-caja">
          <CamaraTachada />
        </span>
        <h4 className="cl-h2">La cámara está desactivada para Clover</h4>
        <p className="cl-cuerpo">Sin la cámara no podemos hacer la selfie en vivo. Actívala en la configuración del sitio de tu navegador y recarga esta página.</p>
        <div className="w4-fila-btn" style={{ marginTop: 8 }}>
          <button className="cl-btn" type="button" onClick={() => void encenderCamara(esCedula ? 'camara-cedula' : 'selfie-camara')}>
            Ya la activé
          </button>
          <button className="cl-btn cl-btn--secundario" type="button" onClick={() => ir({ tipo: 'celular' })}>
            <Icono nombre="qr" tamano={20} />
            Continúa en tu celular
          </button>
        </div>
        {esCedula ? (
          <button className="cl-btn cl-btn--secundario" type="button" onClick={archivo.abrir}>
            <Icono nombre="subir" tamano={20} />
            Subir una imagen
          </button>
        ) : null}
        <button className="w4-enlace r4-boton-enlace" type="button" style={{ alignSelf: 'flex-start' }} onClick={() => setVideollamada(true)}>
          Verifícate por videollamada
        </button>
      </>
    );
  } else if (v.tipo === 'camara-cedula') {
    zona = (
      <>
        {cabeza}
        <p className="cl-cuerpo-fuerte">{e.abierta === 'reverso' ? 'Encuadra el reverso de tu cédula' : 'Encuadra el frente de tu cédula'}</p>
        <div className="w4-vista r4-video-cedula">
          <video ref={conectarVideo} muted playsInline aria-label="Vista de la cámara web" />
          <span className="r4-guia" aria-hidden="true" />
        </div>
        <p className="cl-cuerpo cl-texto-2" aria-live="polite">
          Buscando las cuatro esquinas…
        </p>
        <div className="w4-fila-btn">
          <button
            className="cl-btn"
            type="button"
            onClick={() => {
              const url = cuadro();
              if (url) setPendiente(url);
              ir({ tipo: 'previa' });
            }}
          >
            <Icono nombre="camara" tamano={20} />
            Tomar foto
          </button>
          <button className="cl-btn cl-btn--secundario" type="button" onClick={archivo.abrir}>
            Subir una imagen
          </button>
        </div>
      </>
    );
  } else if (v.tipo === 'autorizacion') {
    claseZona = 'w4-paso-abierto w4-paso-abierto--pie';
    zona = (
      <>
        {cabeza}
        <div className="w4-paso-abierto__desliza">
          <h4 className="cl-h2">Tu cara, solo para verificarte</h4>
          <p className="cl-cuerpo">Vamos a comparar tu selfie con la foto de tu cédula para confirmar que eres tú. Tu imagen facial es un dato sensible, por eso te pedimos permiso aparte.</p>
          <Consejos
            items={[
              { icono: 'verificado', texto: 'Para qué: verificar tu identidad y evitar que alguien rife con tu nombre.' },
              { icono: 'usuarios', texto: 'Quién: Clover y su proveedor de verificación, que no puede usarla para nada más.' },
              {
                icono: 'reloj',
                texto: (
                  <>
                    Cuánto tiempo: borramos las imágenes a los <span className="w4-n">90</span> días; guardamos solo el resultado.
                  </>
                ),
              },
              { icono: 'candado', texto: 'Tus derechos: consultar, corregir o retirar este permiso en Perfil, Privacidad.' },
            ]}
          />
          <p className="w4-pie cl-texto-2">No es obligatorio autorizarlo. Si no lo haces, te verificamos por videollamada.</p>
          <label className="cl-casilla w4-consentimiento">
            <input type="checkbox" checked={e.autoriza} onChange={(ev) => setE((s) => ({ ...s, autoriza: ev.target.checked }))} aria-describedby="r3-autoriza-pie" />
            <span className="cl-casilla__texto">Autorizo a Clover a tratar mi imagen facial para verificar mi identidad.</span>
          </label>
          <a className="w4-enlace" href="#autorizacion-completa" style={{ alignSelf: 'flex-start' }}>
            Lee la autorización completa
          </a>
        </div>
        <div className="w4-paso-abierto__acciones">
          {!e.autoriza ? (
            <p className="w4-pie cl-texto-2" id="r3-autoriza-pie">
              Marca la casilla para autorizar.
            </p>
          ) : null}
          <div className="w4-fila-btn">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setVideollamada(true)}>
              Prefiero no autorizarlo
            </button>
            <button className="cl-btn" type="button" disabled={!e.autoriza} onClick={() => marcarLista('autorizacion')}>
              Autorizar y seguir
            </button>
          </div>
        </div>
      </>
    );
  } else if (v.tipo === 'selfie-antes') {
    zona = (
      <>
        {cabeza}
        <h4 className="cl-h3">Ahora, una selfie en vivo</h4>
        <Consejos
          items={[
            { icono: 'prueba-vida', texto: 'Quítate gafas oscuras, gorra y tapabocas.' },
            { icono: 'imagen', texto: 'Busca luz de frente, no detrás de ti.' },
            { icono: 'reloj', texto: 'Te pediremos mover la cabeza despacio.' },
          ]}
        />
        <div className="w4-fila-btn">
          <button className="cl-btn" type="button" onClick={pedirCamara}>
            Empezar
          </button>
          <button className="cl-btn cl-btn--secundario" type="button" onClick={() => ir({ tipo: 'celular' })}>
            <Icono nombre="qr" tamano={20} />
            Continúa en tu celular
          </button>
        </div>
      </>
    );
  } else if (v.tipo === 'selfie-camara') {
    const paso = Math.min(pasoSelfie, INSTRUCCIONES.length - 1);
    const listo = !v.simulada && pasoSelfie >= INSTRUCCIONES.length;
    zona = (
      <>
        {cabeza}
        <h4 className="cl-h3 cl-centrado" aria-live="polite">
          {listo ? 'Listo, procesando…' : INSTRUCCIONES[paso]}
        </h4>
        <div className="w4-selfie" role="img" aria-label={v.simulada ? 'Vista de la cámara web con el óvalo guía, a la mitad' : 'Vista de la cámara web con el óvalo guía'}>
          <div className="w4-selfie__ovalo r4-ovalo">
            {v.simulada ? <span className="w4-pie">Cámara web</span> : <video ref={conectarVideo} muted playsInline />}
          </div>
          <Anillo progreso={Math.min(100, (v.simulada ? 2 : pasoSelfie) * 25)} />
        </div>
        <p className="cl-dato cl-texto-2 cl-centrado">Paso {paso + 1} de 4</p>
      </>
    );
  } else if (v.tipo === 'selfie-lista') {
    zona = (
      <>
        {cabeza}
        <div className="w4-selfie r4-selfie-lista" role="img" aria-label="Selfie lista">
          <div className="w4-selfie__ovalo r4-ovalo">
            {fotos.selfie ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fotos.selfie} alt="" />
            ) : null}
          </div>
          <Icono nombre="check-circulo" className="w4-check r4-selfie-check" />
        </div>
        <h4 className="cl-h3">Listo, ya tenemos tu selfie</h4>
        <button className="cl-btn" type="button" onClick={() => setE((s) => ({ ...s, ...siguienteAbierta(s.filas) }))}>
          Seguir
        </button>
      </>
    );
  } else if (v.tipo === 'celular') {
    zona = (
      <>
        {cabeza}
        <h4 className="cl-h3">Continúa en tu celular</h4>
        <p className="cl-cuerpo">Escanea este código con la cámara de tu celular. Allá terminas este paso y aquí ves el resultado.</p>
        <div className="w4-qr">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/qr-marcador.svg" alt="Código QR para seguir en el celular" width={200} height={200} />
        </div>
        <p className="cl-dato cl-texto-2 cl-centrado">El código vence en {minutosSegundos(venceQr)}</p>
        <p className="w4-esperando" role="status">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="cl-giro" src="/marca/clover_simbolo_positivo_sinfondo.svg" alt="" />
          Esperando tu celular…
        </p>
        {enCelularEnsayo ? <p className="w4-pie cl-texto-2 cl-centrado">Entorno de ensayo: simulamos que terminas en el celular.</p> : null}
        <button
          className="w4-enlace r4-boton-enlace"
          type="button"
          style={{ alignSelf: 'center' }}
          onClick={() => {
            reiniciarQr(600);
            ir(e.anterior);
          }}
        >
          Mejor sigo en este computador
        </button>
      </>
    );
  } else {
    const minis: { fila: Fila; vista: ReactNode }[] = [
      // eslint-disable-next-line @next/next/no-img-element
      { fila: 'frente', vista: fotos.frente ? <img src={fotos.frente} alt="" /> : <span className="w4-vista__cedula w4-vista__cedula--mini"><i /><b /><b /><b /></span> },
      // eslint-disable-next-line @next/next/no-img-element
      { fila: 'reverso', vista: fotos.reverso ? <img src={fotos.reverso} alt="" /> : <span className="w4-vista__cedula w4-vista__cedula--mini"><b /><b /><b /></span> },
      { fila: 'autorizacion', vista: <Icono nombre="candado" tamano={32} /> },
      // eslint-disable-next-line @next/next/no-img-element
      { fila: 'selfie', vista: fotos.selfie ? <img className="r4-mini-selfie" src={fotos.selfie} alt="" /> : <span className="w4-mini-ovalo" /> },
    ];
    zona = (
      <ul className="w4-resumen-fotos">
        {minis.map((m) => (
          <li key={m.fila} className="w4-mini-res">
            <div className="w4-mini-res__vista r4-mini-vista" aria-hidden="true">
              {m.vista}
            </div>
            <p className="cl-cuerpo-fuerte">{FILAS[m.fila].titulo}</p>
            <p className="w4-mini-res__estado">
              <Icono nombre="check-circulo" tamano={16} className="w4-check" />
              Lista
            </p>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <div className="w4-encabezado">
        <h2 className="cl-h2">{juridica ? 'Verifica al representante legal' : 'Verifica tu identidad'}</h2>
        <p className="cl-cuerpo cl-texto-2">{juridica ? `${quien}, como representante legal de ${rifador.nombre.replace(/\.$/, '')}. Lo haces una sola vez.` : 'Lo haces una sola vez. Tarda unos 3 minutos.'}</p>
      </div>

      <div className="w4-zonas r4-zonas">
        <div className="w4-zona-izq">
          <nav className="w4-lista-pasos" aria-label="Pasos de la verificación">
            {ORDEN.map((f) => {
              const estado = e.filas[f];
              const deshabilitada = f === 'selfie' && e.filas.autorizacion !== 'lista';
              const abierta = e.abierta === f;
              const texto = deshabilitada ? 'Primero da la autorización' : estado === 'lista' ? 'Lista' : estado === 'error' ? 'Toma la foto otra vez' : 'Pendiente';
              return (
                <button
                  key={f}
                  type="button"
                  className={`w4-fila-paso r4-fila-boton${abierta ? ' is-abierta' : ''}${deshabilitada ? ' is-deshabilitada' : ''}${estado === 'error' ? ' is-error' : ''}`}
                  aria-current={abierta ? 'step' : undefined}
                  aria-disabled={deshabilitada || undefined}
                  onClick={() => abrir(f)}
                >
                  <span className="cl-icono-caja">
                    <Icono nombre={FILAS[f].icono} tamano={20} />
                  </span>
                  <span>
                    <span className="w4-fila-paso__titulo">{FILAS[f].titulo}</span>
                    <span className="w4-fila-paso__estado">{texto}</span>
                  </span>
                  {estado === 'lista' ? (
                    <Icono nombre="check-circulo" className="w4-check" etiqueta="Lista" />
                  ) : estado === 'error' ? (
                    <Icono nombre="error-circulo" etiqueta="Con error" />
                  ) : (
                    <Icono nombre="adelante" tamano={20} />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="cl-aviso" style={{ marginTop: 24 }}>
            <Icono nombre="candado" />
            <p>
              Tus fotos viajan cifradas y solo se usan para verificarte.{' '}
              <a className="w4-enlace" href="#como-cuidamos-tus-datos">
                Cómo cuidamos tus datos
              </a>
            </p>
          </div>

          <div className="w4-enviar">
            {errorEnvio ? (
              <div className="cl-aviso" role="alert">
                <Icono nombre="alerta" />
                <p>No pudimos enviar. Tus fotos siguen guardadas en este navegador. Revisa tu conexión e inténtalo de nuevo.</p>
              </div>
            ) : null}
            {enviando ? (
              <p className="w4-pie cl-texto-2" role="status">
                Enviando tus fotos… No cierres esta pantalla.
              </p>
            ) : !todas ? (
              <p className="w4-pie cl-texto-2">Completa los cuatro pasos para enviar.</p>
            ) : null}
            <button className="cl-btn" type="button" disabled={!todas || enviando} onClick={() => void enviar()}>
              {errorEnvio ? 'Reintentar' : 'Enviar'}
            </button>
          </div>
        </div>

        <section className={claseZona} aria-label={etiquetaZona}>
          {zona}
        </section>
      </div>

      <input id="r3-archivo" className="cl-oculto" type="file" accept="image/jpeg,image/png" onChange={archivo.alCambiar} tabIndex={-1} aria-label="Elegir la foto de la cédula" />

      {videollamada ? (
        <Dialogo etiqueta="Verifícate sin la selfie" alCerrar={() => setVideollamada(false)} className="w4-dialogo">
          <h2 className="cl-h3">Verifícate sin la selfie</h2>
          <p className="cl-cuerpo">Una persona del equipo de Clover revisa tu cédula contigo en una videollamada de 10 minutos. Te escribimos para agendarla.{diasVideollamada !== undefined ? ` Tarda hasta ${diasVideollamada} días hábiles.` : ''}</p>
          <div className="w-dialogo__botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setVideollamada(false)}>
              Volver
            </button>
            <button className="cl-btn" type="button" data-foco-inicial onClick={() => router.replace('/identidad/estado?estado=videollamada')}>
              Pedir videollamada
            </button>
          </div>
        </Dialogo>
      ) : null}
    </>
  );
}

export function VerificacionIdentidad() {
  const variante = useVariante();
  const paso = useSearchParams().get('paso');
  const rifador = useDatos((r) => r.obtenerRifador(), []);
  const router = useRouter();
  const [salir, setSalir] = useState(false);
  const marca = <MarcaAlta paso={2} estados={['hecho', 'actual', 'pendiente']} />;
  const masTarde = (
    <button className="cl-btn cl-btn--texto" type="button" onClick={() => setSalir(true)}>
      Más tarde
    </button>
  );

  return (
    <MarcoEntrada marca={marca} claseTrabajo="w4-trabajo r4-trabajo">
      <BarraAlta titulo="Verificación" derecha={masTarde} estilo={{ paddingLeft: 64, paddingRight: 48 }} />
      <header className="w-cabecera-movil r4-movil r4-cabecera-alta" style={{ paddingLeft: 16 }}>
        <p className="w4-barra__titulo">Verificación</p>
        <span style={{ marginLeft: 'auto' }}>{masTarde}</span>
      </header>
      <div className="w4-cuerpo w4-cuerpo--ancho r4-cuerpo-r3">
        {rifador.estado === 'cargando' ? (
          <Cargando />
        ) : rifador.estado === 'error' ? (
          <ErrorCarga reintentar={rifador.recargar} />
        ) : (
          <Identidad key={`${variante}-${paso ?? ''}`} rifador={rifador.datos} inicial={estadoInicial(variante, paso)} />
        )}
      </div>
        {salir ? (
        <Dialogo etiqueta="¿Terminas después?" alCerrar={() => setSalir(false)} className="w4-dialogo">
          <h2 className="cl-h3">¿Terminas después?</h2>
          <p className="cl-cuerpo">Guardamos lo que ya hiciste. Puedes terminar desde Inicio cuando quieras.</p>
          <div className="w-dialogo__botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => router.push('/inicio')}>
              Terminar después
            </button>
            <button className="cl-btn" type="button" data-foco-inicial onClick={() => setSalir(false)}>
              Seguir verificando
            </button>
          </div>
        </Dialogo>
      ) : null}
    </MarcoEntrada>
  );
}
