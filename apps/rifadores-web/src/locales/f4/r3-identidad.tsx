'use client';

/**
 * R3 · Verificación de identidad: los cuatro pasos, cómo tomar las fotos, la cámara a pantalla completa y el celular.
 * El servidor revisa cada foto apenas se toma o se sube (`revisarCedula`) y manda los pasos de la prueba de vida; aquí se
 * dice qué falló. Al enviar van las referencias de lo que ya aceptó (`enviarIdentidad`). La cámara se pide solo tras un
 * clic, con la pantalla previa y el estado negado.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { ErrorRepositorio, falloDeFoto, type FalloFoto, type Rifador } from '@clover/datos-rifadores';
import { ASI_ES_LA_SELFIE, avisoVida, GUIA_VIDA, MIRA_TU_SELFIE, type AvisoVida } from '@clover/tokens/prueba-vida';
import { Bloque, Boton, Casilla, cuadroNitido, ElementoLista, Icono, Lista, Qr, QrMarcador, usePruebaVida } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo, EstadoCentrado, EstadoErrorCarga } from '@/locales/kit';
import { DialogoBiometria, DialogoDatosPersonales, EnlaceSalida, MarcoPasos, PASOS_ALTA } from '@/locales/marcos';
import { useReglas } from '@/locales/reglas';
import { useVariante } from '@/locales/variante';
import { minutosSegundos, useArchivoLocal, useCuentaRegresiva, type ArchivoLocal } from './comun';
import { AccionesAlta, AvisoRed, CargandoAlta, CedulaDibujada, EnlaceAlta, SeRevisaSolo, Silueta, TituloAlta } from './piezas-alta';

export type Fila = 'frente' | 'reverso' | 'autorizacion' | 'selfie';
type Cara = 'frente' | 'reverso';
type EstadoFila = 'pendiente' | 'lista' | 'error';
type Fallo = { motivo?: string; titulo: string; texto: string };
/** Una foto de la cámara o de un archivo; con `ref`, el servidor ya la aceptó. */
type Foto = { url: string; contenido?: Blob; nombre?: string; ref?: string };

export type Vista =
  | { tipo: 'resumen' }
  | { tipo: 'como' }
  | { tipo: 'cedula-antes'; cara: Cara }
  | { tipo: 'subir' }
  | { tipo: 'permiso'; para: Cara | 'selfie' }
  | { tipo: 'bloqueada'; para: Cara | 'selfie' }
  | { tipo: 'camara-cedula'; cara: Cara }
  | { tipo: 'revisando'; cara: Cara }
  | { tipo: 'previa'; cara: Cara }
  | { tipo: 'error'; cara: Cara; fallo: Fallo }
  | { tipo: 'autorizacion' }
  | { tipo: 'selfie-antes' }
  | { tipo: 'selfie-camara'; simulada?: boolean }
  | { tipo: 'selfie-lista' }
  | { tipo: 'selfie-fallo' }
  | { tipo: 'celular' }
  | { tipo: 'videollamada' };

interface Estado {
  filas: Record<Fila, EstadoFila>;
  vista: Vista;
  autoriza: boolean;
}

const ORDEN: readonly Fila[] = ['frente', 'reverso', 'autorizacion', 'selfie'];

const FILAS: Record<Fila, { titulo: string; icono: NombreIcono; falta: string; sigue: string; tomar: string; repetir: string }> = {
  frente: { titulo: 'Cédula: frente', icono: 'perfil', falta: 'Falta el frente de la cédula.', sigue: 'Empieza por el frente de la cédula.', tomar: 'Tomar el frente', repetir: 'Repetir el frente' },
  reverso: { titulo: 'Cédula: reverso', icono: 'tarjeta', falta: 'Falta el reverso de la cédula.', sigue: 'Sigue el reverso de la cédula.', tomar: 'Tomar el reverso', repetir: 'Repetir el reverso' },
  autorizacion: { titulo: 'Autorización biométrica', icono: 'huella', falta: 'Falta la autorización para la selfie.', sigue: 'Sigue la autorización para la selfie.', tomar: 'Dar la autorización', repetir: 'Dar la autorización' },
  selfie: { titulo: 'Selfie en vivo', icono: 'camara', falta: 'Falta la selfie.', sigue: 'Sigue la selfie en vivo.', tomar: 'Tomar la selfie', repetir: 'Repetir la selfie' },
};

const SIN_ESQUINAS: Fallo = { titulo: 'No vemos las cuatro esquinas', texto: 'Aleja un poco la cédula de la cámara.' };
const NO_ES_IMAGEN: Fallo = { titulo: 'Ese archivo no sirve', texto: 'Sube una foto JPG o PNG de tu cédula original.' };
const MUY_PESADA: Fallo = { titulo: 'La foto pesa mucho', texto: 'Pesa más de 10 MB. Elige una más liviana.' };
const ERROR_ENVIO = 'No pudimos enviar tus fotos. Revisa tu conexión.';
const SIN_CUADRO: Fallo = { titulo: 'La foto no salió', texto: 'Apoya los codos y espera a que la cámara enfoque.' };

function filas(listas: readonly Fila[], extra: Partial<Record<Fila, EstadoFila>> = {}): Record<Fila, EstadoFila> {
  const r = { frente: 'pendiente', reverso: 'pendiente', autorizacion: 'pendiente', selfie: 'pendiente' } as Record<Fila, EstadoFila>;
  for (const f of listas) r[f] = 'lista';
  return { ...r, ...extra };
}

/** Estado inicial de cada variante (`?estado=`) o del paso a corregir (`?paso=reverso`). */
export function estadoInicial(variante: string, paso: string | null): Estado {
  const dos: Fila[] = ['frente', 'reverso'];
  const tres: Fila[] = [...dos, 'autorizacion'];
  const e = (listas: readonly Fila[], vista: Vista, extra?: Partial<Record<Fila, EstadoFila>>): Estado => ({ filas: filas(listas, extra), vista, autoriza: listas.includes('autorizacion') });
  switch (variante) {
    case 'como':
      return e([], { tipo: 'como' });
    case 'cedula-antes':
      return e([], { tipo: 'cedula-antes', cara: 'frente' });
    case 'subir':
      return e(['frente'], { tipo: 'subir' });
    case 'camara-cedula':
      return e([], { tipo: 'camara-cedula', cara: 'frente' });
    case 'frente-lista':
      return e([], { tipo: 'previa', cara: 'frente' });
    case 'reverso-error':
      return e(['frente'], { tipo: 'error', cara: 'reverso', fallo: SIN_ESQUINAS }, { reverso: 'error' });
    case 'mitad':
    case 'despues':
      return e(dos, { tipo: 'resumen' });
    case 'autorizacion':
    case 'autorizacion-falta':
      return e(dos, { tipo: 'autorizacion' });
    case 'permiso':
      return e([], { tipo: 'permiso', para: 'frente' });
    case 'selfie-antes':
      return e(tres, { tipo: 'selfie-antes' });
    case 'camara-web':
      return e(tres, { tipo: 'selfie-camara', simulada: true });
    case 'selfie-lista':
      return e(tres, { tipo: 'selfie-lista' });
    case 'selfie-fallo':
      return e(tres, { tipo: 'selfie-fallo' });
    case 'camara-bloqueada':
      return e(tres, { tipo: 'bloqueada', para: 'selfie' });
    case 'celular':
      return e(tres, { tipo: 'celular' });
    case 'videollamada':
      return e(dos, { tipo: 'videollamada' });
    case 'todo-listo':
    case 'enviando':
    case 'error-envio':
      return e(ORDEN, { tipo: 'resumen' });
    default:
      break;
  }
  if (paso === 'reverso' || paso === 'frente' || paso === 'selfie') return e(ORDEN.filter((f) => f !== paso), { tipo: 'resumen' }, { [paso]: 'error' });
  return e([], { tipo: 'resumen' });
}

function blobDe(dataUrl: string): Blob {
  const binario = atob(dataUrl.split(',')[1] ?? '');
  return new Blob([Uint8Array.from(binario, (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
}

/** La prueba de vida: un movimiento a la vez, con lo que el servidor vio en cada foto. */
function SelfieEnVivo({
  conectarVideo,
  video,
  alCerrar,
  alListo,
  alFallar,
}: {
  conectarVideo: (el: HTMLVideoElement | null) => void;
  video: RefObject<HTMLVideoElement | null>;
  alCerrar: () => void;
  alListo: (foto: Foto) => void;
  alFallar: (fallo: FalloFoto) => void;
}) {
  const repo = useRepositorio();
  /** La foto de frente es la que se guarda como selfie; las demás solo prueban que es en vivo. */
  const deFrente = useRef('');
  const { estado } = usePruebaVida<string>(true, {
    empezar: () => repo.empezarPruebaVida(),
    darPaso: async (id, paso, imagen) => {
      const prueba = await repo.pasoPruebaVida(id, paso, blobDe(imagen));
      if (paso === 'frente') deFrente.current = imagen;
      return prueba;
    },
    tomar: () => cuadroNitido(() => video.current),
    falloDe: falloDeFoto,
  });
  const avisos = useRef({ alListo, alFallar });
  useEffect(() => {
    avisos.current = { alListo, alFallar };
  });
  useEffect(() => {
    if (estado.fase === 'lista') avisos.current.alListo({ url: deFrente.current, ref: estado.selfie });
    if (estado.fase === 'detenida') avisos.current.alFallar(estado.fallo);
  }, [estado]);

  const paso = estado.fase === 'paso' ? estado : null;
  const aviso = avisoVida(estado);
  return (
    <Foco
      titulo={aviso.avance ? `Selfie en vivo · ${aviso.avance}` : 'Selfie en vivo'}
      h1={aviso.titulo}
      apoyo={aviso.detalle}
      alCerrar={alCerrar}
    >
      <Ovalo progreso={paso ? ((paso.hechos + 0.4) / paso.total) * 100 : 0}>
        <video ref={conectarVideo} muted playsInline aria-label="Vista de la cámara" />
        <Senal aviso={aviso} />
      </Ovalo>
    </Foco>
  );
}

const ICONO_HACIA = { izquierda: 'atras', derecha: 'adelante', cerca: 'mas' } as const;

/** Sobre la cara: hacia dónde moverse, la cuenta 3, 2, 1 y el visto bueno de cada foto. */
function Senal({ aviso }: { aviso: AvisoVida }) {
  const icono = aviso.tono === 'bien' ? 'check' : aviso.hacia ? ICONO_HACIA[aviso.hacia] : null;
  return (
    <span className="rw-ovalo__senal" data-hacia={aviso.cuenta ? undefined : aviso.hacia} aria-hidden="true">
      {aviso.cuenta ? <b key={aviso.cuenta}>{aviso.cuenta}</b> : icono ? <Icono nombre={icono} tamano={32} /> : null}
    </span>
  );
}

function Consejos({ items }: { items: readonly (readonly [NombreIcono, string])[] }) {
  return (
    <ul className="rw-lista-corta">
      {items.map(([icono, texto]) => (
        <li key={texto}>
          <Icono nombre={icono} tamano={20} />
          <span>{texto}</span>
        </li>
      ))}
    </ul>
  );
}

/** Pantalla completa negra: la cámara y lo que salió de ella. */
function Foco({ titulo, h1, apoyo, alCerrar, pie, children }: { titulo: string; h1: string; apoyo?: string; alCerrar: () => void; pie?: ReactNode; children: ReactNode }) {
  return (
    <div className="rw-raiz rw-foco">
      <header className="rw-foco__cabeza">
        <button type="button" className="rw-foco__cerrar" aria-label="Cerrar" onClick={alCerrar}>
          <Icono nombre="cerrar" tamano={20} />
        </button>
        <p>{titulo}</p>
      </header>
      <main id="contenido" className="rw-foco__centro">
        {children}
        <h1 aria-live="polite">{h1}</h1>
        {apoyo ? <p className="rw-foco__apoyo">{apoyo}</p> : null}
      </main>
      <div className="rw-foco__pie">{pie}</div>
    </div>
  );
}

function Ovalo({ progreso, children }: { progreso: number; children: ReactNode }) {
  const forma = { x: 5, y: 5, width: 340, height: 440, rx: 170, pathLength: 100 };
  return (
    <div className="rw-ovalo">
      <div className="rw-ovalo__dentro">{children}</div>
      <svg viewBox="0 0 350 450" aria-hidden="true">
        <rect className="rw-ovalo__fondo" {...forma} />
        {progreso > 0 ? <rect className="rw-ovalo__avance" {...forma} strokeDasharray={progreso >= 100 ? undefined : `${progreso} ${100 - progreso}`} /> : null}
      </svg>
    </div>
  );
}

/** Solo en ensayo: `?verificacion=aprobada|revision_manual|rechazada` elige qué responde el proveedor simulado. */
const ESCENARIOS = ['aprobada', 'revision_manual', 'rechazada'] as const;

function Identidad({ rifador, inicial, variante }: { rifador: Rifador; inicial: Estado; variante: string }) {
  // Plazo de la verificación por videollamada: de `GET /parametros`, no escrito a mano.
  const diasVideollamada = useReglas()?.verificacionVideollamadaDiasHabiles;
  const repo = useRepositorio();
  const pedido = useSearchParams().get('verificacion');
  const escenarioEnsayo = ESCENARIOS.find((x) => x === pedido);
  const router = useRouter();
  const deEjemplo = repo.origen === 'ejemplo';
  // El servidor recibe las tres fotos juntas: después de un rechazo se toman todas de nuevo.
  const [e, setE] = useState<Estado>(() => {
    if (deEjemplo || variante) return inicial;
    const { frente, reverso, selfie } = inicial.filas;
    const de = (x: EstadoFila) => (x === 'error' ? 'error' : 'pendiente');
    return { ...inicial, filas: { frente: de(frente), reverso: de(reverso), autorizacion: 'pendiente', selfie: de(selfie) }, autoriza: false };
  });
  const [anterior, setAnterior] = useState<Vista>({ tipo: 'resumen' });
  const [fotos, setFotos] = useState<Partial<Record<Cara | 'selfie', Foto>>>({});
  const [pendiente, setPendiente] = useState<Foto | null>(null);
  const [falloSelfie, setFalloSelfie] = useState<Fallo | null>(null);
  /** Cambia con cada pantalla: una respuesta que llega tarde ya no cuenta. */
  const turno = useRef(0);
  const [cara, setCara] = useState<Cara>('frente');
  /** Con qué se están tomando las fotos: al usar una se vuelve a la cámara o a los archivos. */
  const [medio, setMedio] = useState<'camara' | 'archivos' | null>(null);
  const [faltaMarcar, setFaltaMarcar] = useState(variante === 'autorizacion-falta');
  const [fallosSelfie, setFallosSelfie] = useState(0);
  const [enviando, setEnviando] = useState(variante === 'enviando');
  const [errorEnvio, setErrorEnvio] = useState<string | null>(variante === 'error-envio' ? ERROR_ENVIO : null);
  const [pidiendo, setPidiendo] = useState(false);
  const [errorLlamada, setErrorLlamada] = useState<string | null>(null);
  const [salir, setSalir] = useState(variante === 'despues');
  const [legal, setLegal] = useState<'datos' | 'biometria' | null>(null);
  const [venceQr, reiniciarQr] = useCuentaRegresiva(600);
  const flujo = useRef<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);

  // Lo que el servidor ya aceptó antes de salir vuelve a quedar listo; lo hecho desde que abrió no se toca.
  // La selfie guardada quiere decir que ya dio la autorización. Si no responde, las fotos se pueden tomar.
  useEffect(() => {
    if (deEjemplo || variante) return undefined;
    let vivo = true;
    repo.avanceIdentidad().then(
      (a) => {
        if (!vivo) return;
        const cuales = (['frente', 'reverso', 'selfie'] as const).filter((c) => a[c]);
        setFotos((f) => ({ ...Object.fromEntries(cuales.map((c) => [c, { url: '', ref: a[c] }])), ...f }));
        setE((s) => {
          const nuevas = { ...s.filas };
          for (const c of cuales) if (nuevas[c] === 'pendiente') nuevas[c] = 'lista';
          if (a.selfie) nuevas.autorizacion = 'lista';
          return { ...s, filas: nuevas, autoriza: s.autoriza || Boolean(a.selfie) };
        });
      },
      () => undefined,
    );
    return () => {
      vivo = false;
    };
  }, [deEjemplo, repo, variante]);

  const apagarCamara = useCallback(() => {
    flujo.current?.getTracks().forEach((t) => t.stop());
    flujo.current = null;
  }, []);
  useEffect(() => apagarCamara, [apagarCamara]);

  const v = e.vista;

  // Al cambiar de pantalla el foco va al título: el lector la anuncia y Tab sigue desde ahí.
  const primeraVez = useRef(true);
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    const h = document.querySelector<HTMLElement>('#contenido h1');
    if (h) {
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    }
    window.scrollTo?.({ top: 0 });
  }, [v.tipo]);

  const ir = useCallback(
    (vista: Vista, cambios: Partial<Estado> = {}) => {
      turno.current += 1;
      if (vista.tipo !== 'camara-cedula' && vista.tipo !== 'selfie-camara') apagarCamara();
      setE((s) => ({ ...s, ...cambios, vista }));
    },
    [apagarCamara],
  );
  const resumen = useCallback(() => {
    setPendiente(null);
    ir({ tipo: 'resumen' });
  }, [ir]);

  const enFoco = ['camara-cedula', 'revisando', 'previa', 'error', 'selfie-camara', 'selfie-lista', 'selfie-fallo'].includes(v.tipo);
  useEffect(() => {
    if (!enFoco) return undefined;
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') resumen();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [enFoco, resumen]);

  const listos = ORDEN.filter((f) => e.filas[f] === 'lista').length;
  const siguiente = ORDEN.find((f) => e.filas[f] !== 'lista') ?? null;
  const conError = ORDEN.some((f) => e.filas[f] === 'error');

  function abrir(fila: Fila) {
    if (enviando || (fila === 'selfie' && e.filas.autorizacion !== 'lista')) return;
    const lista = e.filas[fila] === 'lista';
    if (fila === 'autorizacion') ir({ tipo: 'autorizacion' });
    else if (fila === 'selfie') ir(lista ? { tipo: 'selfie-lista' } : { tipo: 'selfie-antes' });
    else {
      setCara(fila);
      if (lista) ir({ tipo: 'previa', cara: fila });
      else if (medio === 'camara') ir({ tipo: 'cedula-antes', cara: fila });
      else ir(medio === 'archivos' ? { tipo: 'subir' } : { tipo: 'como' });
    }
  }

  function marcarError(c: Cara, fallo: Fallo, foto?: Foto) {
    setPendiente(foto ?? null);
    ir({ tipo: 'error', cara: c, fallo }, { filas: { ...e.filas, [c]: 'error' } });
  }

  /** El servidor mira que sea la cédula y que se lea, apenas se toma o se sube. */
  async function revisar(c: Cara, foto: Foto & { contenido: Blob }) {
    setPendiente(foto);
    ir({ tipo: 'revisando', cara: c });
    const vez = turno.current;
    try {
      const ref = await repo.revisarCedula(c === 'reverso' ? 'respaldo' : 'frente', foto.contenido);
      if (turno.current !== vez) return;
      setPendiente({ ...foto, ref });
      ir({ tipo: 'previa', cara: c });
    } catch (x) {
      if (turno.current === vez) marcarError(c, falloDeFoto(x), foto);
    }
  }

  // ---- Archivo local para la cédula
  const archivo = useArchivoLocal('r3-archivo', (a: ArchivoLocal) => {
    setMedio('archivos');
    if (!/^image\/(jpeg|png)$/.test(a.tipo) && !/\.(jpe?g|png)$/i.test(a.nombre)) {
      marcarError(cara, NO_ES_IMAGEN);
      return;
    }
    if (a.bytes > 10 * 1024 * 1024) {
      marcarError(cara, MUY_PESADA, { url: a.url });
      return;
    }
    if (!a.archivo) return marcarError(cara, SIN_CUADRO);
    void revisar(cara, { url: a.url, nombre: a.nombre, contenido: a.archivo });
  });
  function elegirArchivo(c: Cara) {
    setCara(c);
    archivo.abrir();
  }

  function usarFoto(c: Cara) {
    if (pendiente) setFotos((f) => ({ ...f, [c]: pendiente }));
    setPendiente(null);
    const nuevas = { ...e.filas, [c]: 'lista' as EstadoFila };
    const otra = (['frente', 'reverso'] as const).find((x) => nuevas[x] !== 'lista');
    if (otra) setCara(otra);
    if (otra && medio === 'camara') void encenderCamara(otra, nuevas);
    else ir(medio === 'archivos' && pendiente ? { tipo: 'subir' } : { tipo: 'resumen' }, { filas: nuevas });
  }

  // ---- Cámara web: solo tras un clic
  async function encenderCamara(para: Cara | 'selfie', nuevas: Record<Fila, EstadoFila> = e.filas) {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      ir({ tipo: 'bloqueada', para }, { filas: nuevas });
      return;
    }
    try {
      flujo.current ??= await navigator.mediaDevices.getUserMedia({
        // La letra de la cédula es pequeña: se pide la mejor imagen que dé la cámara.
        video: para === 'selfie' ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } : { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      ir(para === 'selfie' ? { tipo: 'selfie-camara' } : { tipo: 'camara-cedula', cara: para }, { filas: nuevas });
    } catch {
      ir({ tipo: 'bloqueada', para }, { filas: nuevas });
    }
  }

  const [permisoVisto, setPermisoVisto] = useState(false);
  function pedirCamara(para: Cara | 'selfie') {
    if (para !== 'selfie') setMedio('camara');
    if (permisoVisto) void encenderCamara(para);
    else {
      setAnterior(v);
      ir({ tipo: 'permiso', para });
    }
  }

  const conectarVideo = useCallback((el: HTMLVideoElement | null) => {
    video.current = el;
    if (el && flujo.current && el.srcObject !== flujo.current) {
      el.srcObject = flujo.current;
      void el.play().catch(() => undefined);
    }
  }, []);

  function cuadro(): string | undefined {
    const el = video.current;
    if (!el || !el.videoWidth) return undefined;
    const c = document.createElement('canvas');
    c.width = el.videoWidth;
    c.height = el.videoHeight;
    c.getContext('2d')?.drawImage(el, 0, 0);
    return c.toDataURL('image/jpeg', 0.9);
  }

  function disparar(c: Cara) {
    const url = cuadro();
    if (!url) {
      marcarError(c, SIN_CUADRO);
      return;
    }
    void revisar(c, { url, contenido: blobDe(url) });
  }

  // Ensayo: no hay celular de verdad al otro lado del QR. Se simula que se terminó allá a los 5 segundos, y se dice
  // en pantalla. Fuera de ensayo la pantalla sigue esperando.
  const sesion = useDatos((r) => r.obtenerSesion(), []);
  const ensayo = sesion.estado === 'listo' && !!sesion.datos?.ensayo;
  const enCelularEnsayo = deEjemplo && ensayo && v.tipo === 'celular' && variante !== 'celular';
  useEffect(() => {
    if (!enCelularEnsayo) return undefined;
    const t = setTimeout(
      () =>
        setE((s) => {
          const dosCaras = s.filas.frente === 'lista' && s.filas.reverso === 'lista';
          return { ...s, filas: { ...s.filas, ...(dosCaras ? { selfie: 'lista' as const } : { frente: 'lista' as const, reverso: 'lista' as const }) }, vista: { tipo: 'resumen' } };
        }),
      5000,
    );
    return () => clearTimeout(t);
  }, [enCelularEnsayo]);

  async function enviar() {
    // Las pantallas de muestra (`?estado=`) no traen fotos: solo la fuente de ejemplo las da por buenas.
    const de = (cual: Cara | 'selfie') => fotos[cual]?.ref ?? (deEjemplo ? `${cual}.jpg` : '');
    const falta = (['frente', 'reverso', 'selfie'] as const).find((c) => !de(c));
    if (falta) return setE((s) => ({ ...s, filas: { ...s.filas, [falta]: 'error' } }));
    setEnviando(true);
    setErrorEnvio(null);
    try {
      await repo.enviarIdentidad({
        frente: de('frente'),
        reverso: de('reverso'),
        selfie: de('selfie'),
        autorizaBiometricos: e.autoriza,
        ...(escenarioEnsayo ? { escenarioEnsayo } : {}),
      });
      router.replace('/identidad/estado');
    } catch (x) {
      const f = falloDeFoto(x);
      setErrorEnvio(f.motivo === 'conexion' ? ERROR_ENVIO : `${f.titulo}. ${f.texto}`);
      setEnviando(false);
    }
  }

  const juridica = rifador.tipoPersona === 'juridica';
  const quien = rifador.representante?.nombre ?? rifador.nombre;
  const pedirVideollamada = () => {
    setAnterior(v);
    ir({ tipo: 'videollamada' });
  };

  const enviarVideollamada = async () => {
    setPidiendo(true);
    setErrorLlamada(null);
    try {
      await repo.pedirVideollamada();
      router.replace('/identidad/estado');
    } catch (x) {
      setErrorLlamada(x instanceof ErrorRepositorio && x.codigoApi && x.codigo !== 'red' ? x.message : 'No pudimos pedir la videollamada. Inténtalo de nuevo.');
      setPidiendo(false);
    }
  };

  const entrada = <input id="r3-archivo" className="cl-solo-lector" type="file" accept="image/jpeg,image/png" onChange={archivo.alCambiar} tabIndex={-1} aria-label="Elegir la foto de la cédula" />;

  // ---------------------------------------------------------------- Pantallas negras
  if (v.tipo === 'camara-cedula') {
    const reverso = v.cara === 'reverso';
    return (
      <Foco
        titulo={FILAS[v.cara].titulo}
        h1={reverso ? 'Ahora, el reverso' : 'Encuadra el frente de tu cédula'}
        apoyo={reverso ? 'El lado del código de barras' : 'Que se vean las cuatro esquinas'}
        alCerrar={resumen}
        pie={<button type="button" className="rw-obturador" aria-label="Tomar foto" onClick={() => disparar(v.cara)} />}
      >
        <div className="rw-marco">
          <video ref={conectarVideo} muted playsInline aria-label="Vista de la cámara" />
        </div>
      </Foco>
    );
  }
  if (v.tipo === 'revisando') {
    const c = v.cara;
    return (
      <Foco
        titulo={FILAS[c].titulo}
        h1="Revisando la foto…"
        apoyo="Miramos que sea tu cédula y que se lea todo"
        alCerrar={resumen}
        pie={
          <Boton variante="secundario" onClick={() => (medio === 'camara' ? void encenderCamara(c) : ir({ tipo: 'subir' }))}>
            {medio === 'camara' ? 'Repetir la foto' : 'Cambiar la foto'}
          </Boton>
        }
      >
        <div className="rw-marco" role="img" aria-label="La foto que estamos revisando">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {pendiente ? <img src={pendiente.url} alt="" /> : null}
        </div>
      </Foco>
    );
  }
  if (v.tipo === 'previa') {
    const url = pendiente?.url ?? fotos[v.cara]?.url;
    return (
      <Foco
        titulo={FILAS[v.cara].titulo}
        h1="Se lee bien"
        apoyo={v.cara === 'frente' ? 'Es tu cédula y se leen tus datos' : 'Leímos el respaldo completo'}
        alCerrar={resumen}
        pie={
          <>
            <Boton
              variante="secundario"
              onClick={() => {
                setPendiente(null);
                if (medio === 'camara') void encenderCamara(v.cara);
                else ir({ tipo: medio === 'archivos' ? 'subir' : 'como' });
              }}
            >
              Repetir
            </Boton>
            <Boton variante="compra" onClick={() => usarFoto(v.cara)}>
              Usar esta foto
            </Boton>
          </>
        }
      >
        <div className="rw-marco is-bien" role="img" aria-label={v.cara === 'reverso' ? 'Foto del reverso de la cédula' : 'Foto del frente de la cédula'}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url ? <img src={url} alt="" /> : <CedulaDibujada reverso={v.cara === 'reverso'} />}
        </div>
      </Foco>
    );
  }
  if (v.tipo === 'error') {
    // La foto puede estar bien: lo que falló fue mandarla.
    const contenido = v.fallo.motivo === 'conexion' || v.fallo.motivo === 'otro' ? pendiente?.contenido : undefined;
    return (
      <>
        <Foco
          titulo={FILAS[v.cara].titulo}
          h1={v.fallo.titulo}
          apoyo={v.fallo.texto}
          alCerrar={resumen}
          pie={
            <>
              <Boton variante="secundario" icono="subir" onClick={() => elegirArchivo(v.cara)}>
                Subir un archivo
              </Boton>
              <Boton variante={contenido ? 'secundario' : 'compra'} onClick={() => pedirCamara(v.cara)}>
                Repetir
              </Boton>
              {pendiente && contenido ? (
                <Boton variante="compra" onClick={() => void revisar(v.cara, { ...pendiente, contenido })}>
                  Revisar otra vez
                </Boton>
              ) : null}
            </>
          }
        >
          <div className="rw-marco is-mal" role="img" aria-label="La foto que no sirvió">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {pendiente ? <img src={pendiente.url} alt="" /> : <CedulaDibujada borrosa reverso={v.cara === 'reverso'} />}
          </div>
        </Foco>
        {entrada}
      </>
    );
  }
  if (v.tipo === 'selfie-camara' && v.simulada) {
    return (
      <Foco titulo="Selfie en vivo · Foto 2 de 4" h1={GUIA_VIDA.derecha.pide} apoyo={GUIA_VIDA.derecha.detalle} alCerrar={resumen}>
        <Ovalo progreso={38}>
          <Silueta />
        </Ovalo>
      </Foco>
    );
  }
  if (v.tipo === 'selfie-camara') {
    return (
      <SelfieEnVivo
        conectarVideo={conectarVideo}
        video={video}
        alCerrar={resumen}
        alListo={(foto) => {
          setPendiente(foto);
          setFallosSelfie(0);
          ir({ tipo: 'selfie-lista' });
        }}
        alFallar={(f) => {
          setFalloSelfie(f);
          setFallosSelfie((n) => n + 1);
          ir({ tipo: 'selfie-fallo' });
        }}
      />
    );
  }
  if (v.tipo === 'selfie-lista') {
    const url = pendiente?.url ?? fotos.selfie?.url;
    return (
      <Foco
        titulo="Selfie en vivo"
        h1={MIRA_TU_SELFIE.titulo}
        apoyo={MIRA_TU_SELFIE.detalle}
        alCerrar={resumen}
        pie={
          <>
            <Boton variante="secundario" onClick={() => pedirCamara('selfie')}>
              Repetir
            </Boton>
            <Boton
              variante="compra"
              onClick={() => {
                if (pendiente) setFotos((f) => ({ ...f, selfie: pendiente }));
                setPendiente(null);
                ir({ tipo: 'resumen' }, { filas: { ...e.filas, selfie: 'lista' } });
              }}
            >
              Usar esta selfie
            </Boton>
          </>
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <Ovalo progreso={100}>{url ? <img src={url} alt="Tu selfie" /> : <Silueta />}</Ovalo>
      </Foco>
    );
  }
  if (v.tipo === 'selfie-fallo') {
    const varias = fallosSelfie >= 3;
    const otra = (
      <Boton variante={varias ? 'secundario' : 'compra'} onClick={() => pedirCamara('selfie')}>
        Intentar otra vez
      </Boton>
    );
    return (
      <Foco
        titulo="Selfie en vivo"
        h1={varias ? '¿Sigue sin funcionar?' : (falloSelfie?.titulo ?? 'No alcanzamos a verte')}
        apoyo={varias ? 'Puedes verificarte por videollamada con una persona de Clover.' : (falloSelfie?.texto ?? 'Busca un lugar con luz, donde no haya nadie más, y vuelve a empezar.')}
        alCerrar={resumen}
        pie={
          <>
            {otra}
            {varias ? (
              <Boton variante="compra" onClick={pedirVideollamada}>
                Verificarme por videollamada
              </Boton>
            ) : null}
          </>
        }
      >
        <Ovalo progreso={0}>
          <Silueta />
        </Ovalo>
      </Foco>
    );
  }

  // ---------------------------------------------------------------- Pantallas con los pasos
  let cuerpo: ReactNode;
  let lateral = true;

  if (v.tipo === 'como') {
    cuerpo = (
      <>
        <TituloAlta apoyo="Con el celular salen mejor. Tu registro sigue abierto aquí.">¿Con qué tomas las fotos?</TituloAlta>
        <div className="rw-al-pila rw-al-pila--16">
          <div className="rw-como">
            <button
              type="button"
              className="es-principal"
              onClick={() => {
                setAnterior(v);
                reiniciarQr(600);
                ir({ tipo: 'celular' });
              }}
            >
              <span className="rw-como__tope">
                <span className="rw-como__caja">
                  <Icono nombre="celular" tamano={32} />
                </span>
                <span className="rw-como__sello">Recomendado</span>
              </span>
              <b>Con tu celular</b>
              <small>Escaneas un código y tomas las fotos allá.</small>
            </button>
            <button type="button" onClick={() => ir({ tipo: 'cedula-antes', cara })}>
              <span className="rw-como__caja">
                <Icono nombre="camara" tamano={32} />
              </span>
              <b>Con este equipo</b>
              <small>Usas la cámara de este equipo.</small>
            </button>
          </div>
          <Lista className="rw-al-tarjeta" sinLineaFinal>
            <ElementoLista
              icono="subir"
              titulo="Subir archivos"
              detalle="JPG o PNG de hasta 10 MB"
              alPresionar={() => {
                setMedio('archivos');
                ir({ tipo: 'subir' });
              }}
            />
            <ElementoLista icono="video" titulo="Prefiero una videollamada" detalle="La hace una persona de Clover" alPresionar={pedirVideollamada} />
          </Lista>
        </div>
      </>
    );
  } else if (v.tipo === 'cedula-antes') {
    cuerpo = (
      <>
        <div className="rw-dibujo">
          <CedulaDibujada reverso={v.cara === 'reverso'} />
        </div>
        <TituloAlta>{v.cara === 'reverso' ? 'Ahora, el reverso' : 'Que se lea todo'}</TituloAlta>
        <Consejos
          items={[
            ['rayo', 'Busca buena luz, sin flash'],
            ['tarjeta', 'Saca la original del estuche y ponla sobre una superficie lisa'],
            ['ojo', 'Que quepan las cuatro esquinas, sin reflejos'],
          ]}
        />
        <p className="rw-al-pie">Sirven la cédula amarilla con hologramas y la cédula digital.</p>
        <AccionesAlta>
          <Boton variante="compra" icono="camara" onClick={() => pedirCamara(v.cara)}>
            Tomar foto
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => {
              setMedio('archivos');
              ir({ tipo: 'subir' });
            }}
          >
            Subir un archivo
          </Boton>
        </AccionesAlta>
      </>
    );
  } else if (v.tipo === 'subir') {
    const ambas = e.filas.frente === 'lista' && e.filas.reverso === 'lista';
    cuerpo = (
      <>
        <TituloAlta apoyo="JPG o PNG de hasta 10 MB cada una.">Sube las dos caras</TituloAlta>
        <div className="rw-caras">
          {(['frente', 'reverso'] as const).map((c) => {
            const estado = e.filas[c];
            return (
              <button
                key={c}
                type="button"
                className={`${estado === 'lista' ? 'is-lista' : estado === 'error' ? 'is-alerta' : ''}${archivo.encima && cara === c ? ' is-encima' : ''}`}
                onClick={() => elegirArchivo(c)}
                {...archivo.soltar}
                onDragOver={(ev) => {
                  setCara(c);
                  archivo.soltar.onDragOver(ev);
                }}
              >
                <Icono nombre={estado === 'lista' ? 'check' : estado === 'error' ? 'alerta' : 'subir'} tamano={32} />
                <b>{c === 'frente' ? 'Frente' : 'Reverso'}</b>
                <small>{estado === 'lista' ? `${fotos[c]?.nombre ?? `cedula-${c}.jpg`} · se lee bien` : estado === 'error' ? 'Sube la foto otra vez' : 'Arrastra el archivo o búscalo'}</small>
              </button>
            );
          })}
        </div>
        <AccionesAlta>
          <Boton variante="compra" deshabilitado={!ambas} onClick={resumen}>
            Continuar
          </Boton>
          <Boton variante="secundario" onClick={() => pedirCamara(e.filas.frente === 'lista' ? 'reverso' : 'frente')}>
            Usar la cámara
          </Boton>
        </AccionesAlta>
      </>
    );
  } else if (v.tipo === 'permiso') {
    lateral = false;
    cuerpo = (
      <EstadoCentrado
        icono="camara"
        titulo="Clover necesita tu cámara"
        texto="Para tomar las fotos de tu cédula y la selfie. Solo se enciende cuando tú lo pides. El navegador te pedirá el permiso."
        acciones={
          <>
            <Boton
              onClick={() => {
                setPermisoVisto(true);
                void encenderCamara(v.para);
              }}
            >
              Continuar
            </Boton>
            <Boton variante="secundario" onClick={() => ir(anterior)}>
              Ahora no
            </Boton>
          </>
        }
      />
    );
  } else if (v.tipo === 'bloqueada') {
    lateral = false;
    cuerpo = (
      <EstadoCentrado
        icono="camara-no"
        titulo="La cámara está desactivada"
        texto="Actívala en el candado de la barra de direcciones y vuelve a cargar la página."
        acciones={
          <>
            <Boton onClick={() => void encenderCamara(v.para)}>Ya la activé</Boton>
            <Boton variante="secundario" onClick={pedirVideollamada}>
              Verificarme por videollamada
            </Boton>
          </>
        }
      >
        <p className="rw-al-otra">
          <EnlaceAlta
            alPresionar={() => {
              setAnterior(v);
              reiniciarQr(600);
              ir({ tipo: 'celular' });
            }}
          >
            Seguir en mi celular
          </EnlaceAlta>
          {v.para !== 'selfie' ? (
            <EnlaceAlta
              alPresionar={() => {
                setMedio('archivos');
                ir({ tipo: 'subir' });
              }}
            >
              Subir un archivo
            </EnlaceAlta>
          ) : null}
        </p>
      </EstadoCentrado>
    );
  } else if (v.tipo === 'celular' && !deEjemplo) {
    cuerpo = (
      <>
        <TituloAlta apoyo="Apunta la cámara a este código. Se abre esta misma página.">Sigue en tu celular</TituloAlta>
        <div className="rw-qr">
          <Qr valor={`${window.location.origin}/identidad`} etiqueta="Código QR para seguir en el celular" />
          <div>
            <h2>Ingresa allá con tu cuenta</h2>
            <p>Toma las fotos y envíalas desde el celular. Al entrar allá, tu cuenta se cierra aquí.</p>
            <EnlaceAlta alPresionar={() => ir(e.filas.reverso === 'lista' && e.filas.frente === 'lista' ? { tipo: 'selfie-antes' } : { tipo: 'cedula-antes', cara })}>Usar este equipo</EnlaceAlta>
          </div>
        </div>
      </>
    );
  } else if (v.tipo === 'celular') {
    cuerpo = (
      <>
        <TituloAlta apoyo="Apunta la cámara a este código. No tienes que instalar nada.">Sigue en tu celular</TituloAlta>
        <div className="rw-qr">
          <QrMarcador etiqueta="Código QR para seguir en el celular" />
          <div>
            <h2>{venceQr > 0 ? `El código vence en ${minutosSegundos(venceQr)}` : 'El código venció'}</h2>
            <p>Es de un solo uso y solo abre tu verificación.</p>
            <p className="rw-qr__espera" role="status">
              <Icono nombre="reloj" tamano={20} />
              {enCelularEnsayo ? 'Esperando tu celular. En ensayo simulamos que terminas allá.' : 'Esperando tu celular…'}
            </p>
            {venceQr > 0 ? null : (
              <div>
                <EnlaceAlta alPresionar={() => reiniciarQr(600)}>Pedir otro código</EnlaceAlta>
              </div>
            )}
            <EnlaceAlta alPresionar={() => ir(e.filas.reverso === 'lista' && e.filas.frente === 'lista' ? { tipo: 'selfie-antes' } : { tipo: 'cedula-antes', cara })}>Usar este equipo</EnlaceAlta>
          </div>
        </div>
      </>
    );
  } else if (v.tipo === 'autorizacion') {
    cuerpo = (
      <>
        <TituloAlta apoyo="La foto de tu cara es un dato sensible. Por eso te pedimos permiso aparte.">Tu cara, solo para verificarte</TituloAlta>
        <ul className="rw-lista-corta">
          {(
            [
              ['perfil', 'Para qué', 'Comparar tu selfie con la foto de tu cédula y con las de otros perfiles, para que nadie abra dos ni rife con tu nombre.'],
              ['poliza', 'Quién la ve', 'Clover y su proveedor de verificación, que no puede usarla para nada más.'],
              ['reloj', 'Cuánto tiempo', '90 días. Después la borramos y guardamos solo el resultado.'],
              ['documento', 'Tus derechos', 'Puedes consultarla, corregirla o pedir que la borremos.'],
            ] as const
          ).map(([icono, t, x]) => (
            <li key={t}>
              <Icono nombre={icono} tamano={20} />
              <span>
                {t}
                <small>{x}</small>
              </span>
            </li>
          ))}
        </ul>
        <p className="rw-al-fuerte">No es obligatorio. Si no lo autorizas, te verificamos por videollamada.</p>
        <div className="rw-al-casillas">
          <Casilla
            marcada={e.autoriza}
            alCambiar={(x) => {
              setE((s) => ({ ...s, autoriza: x }));
              setFaltaMarcar(false);
            }}
            {...(faltaMarcar ? { error: 'Marca la casilla para autorizar.' } : {})}
          >
            Autorizo a Clover a tratar mi imagen facial para verificar mi identidad y saber si ya está en otro perfil.
          </Casilla>
          <EnlaceAlta alPresionar={() => setLegal('biometria')}>Lee la autorización completa</EnlaceAlta>
        </div>
        <AccionesAlta>
          <Boton
            variante="compra"
            onClick={() => {
              if (!e.autoriza) setFaltaMarcar(true);
              else ir({ tipo: e.filas.selfie === 'lista' ? 'resumen' : 'selfie-antes' }, { filas: { ...e.filas, autorizacion: 'lista' } });
            }}
          >
            Autorizar y seguir
          </Boton>
          <Boton variante="secundario" onClick={pedirVideollamada}>
            Prefiero no autorizarlo
          </Boton>
        </AccionesAlta>
      </>
    );
  } else if (v.tipo === 'selfie-antes') {
    cuerpo = (
      <>
        <div className="rw-dibujo">
          <Silueta />
        </div>
        <TituloAlta apoyo={ASI_ES_LA_SELFIE.join(' ')}>Ahora, una selfie en vivo</TituloAlta>
        <Consejos
          items={[
            ['rayo', 'Pon la luz de frente'],
            ['ojo-tachado', 'Sin gafas, gorra ni tapabocas'],
            ['perfil', 'Que no salga nadie más en la imagen'],
          ]}
        />
        <p className="rw-al-pie">Te pediremos mover la cabeza despacio.</p>
        <AccionesAlta>
          <Boton variante="compra" onClick={() => pedirCamara('selfie')}>
            Empezar
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => {
              setAnterior(v);
              reiniciarQr(600);
              ir({ tipo: 'celular' });
            }}
          >
            Seguir en mi celular
          </Boton>
        </AccionesAlta>
      </>
    );
  } else if (v.tipo === 'videollamada') {
    cuerpo = (
      <EstadoCentrado
        icono="video"
        titulo="Te verificamos por videollamada"
        texto="Dura unos 10 minutos y la hace una persona de Clover. Ten a mano tu cédula original."
        acciones={
          <>
            <Boton variante="compra" cargando={pidiendo} onClick={() => void enviarVideollamada()}>
              Pedir la videollamada
            </Boton>
            <Boton variante="secundario" onClick={() => ir(anterior)}>
              {e.filas.frente === 'lista' && e.filas.reverso === 'lista' ? 'Volver a la selfie' : 'Volver'}
            </Boton>
          </>
        }
      >
        <Lista className="rw-al-tarjeta rw-al-tarjeta--centro" sinLineaFinal>
          <ElementoLista icono="reloj" titulo={diasVideollamada === undefined ? 'Te respondemos pronto' : `Hasta ${diasVideollamada} días hábiles`} detalle="Para agendarla" />
          <ElementoLista icono="correo" titulo="Te escribimos a tu correo" detalle={rifador.correo} />
        </Lista>
        {errorLlamada ? (
          <p className="cl-campo__error" role="alert">
            <Icono nombre="alerta" tamano={16} />
            {errorLlamada}
          </p>
        ) : null}
      </EstadoCentrado>
    );
  } else {
    const frase = enviando
      ? 'No cierres esta ventana.'
      : errorEnvio
        ? 'Tus fotos siguen guardadas aquí.'
        : siguiente === null
          ? 'Revisa y envía.'
          : conError
            ? FILAS[siguiente].falta
            : FILAS[siguiente].sigue;
    cuerpo = (
      <>
        {juridica ? (
          <TituloAlta apoyo={`${quien}, por ${rifador.nombre}`}>Verifica al representante legal</TituloAlta>
        ) : (
          <TituloAlta apoyo="Lo haces una sola vez. Tarda unos 3 minutos.">Verifica tu identidad</TituloAlta>
        )}
        <div className="rw-al-pila rw-al-pila--16">
          <Bloque tono="menta" className="rw-avance" role="status">
            <b>{enviando ? 'Enviando…' : `${listos} de 4 listos`}</b>
            <p>{frase}</p>
            <span className="rw-avance__barras" aria-hidden="true">
              {ORDEN.map((f, i) => (
                <i key={f} className={i < listos ? 'is-hecho' : undefined} />
              ))}
            </span>
          </Bloque>
          <Lista className="rw-al-tarjeta" sinLineaFinal aria-label="Pasos de la verificación">
            {ORDEN.map((f) => {
              const estado = e.filas[f];
              const cerrada = f === 'selfie' && e.filas.autorizacion !== 'lista';
              const sigue = f === siguiente;
              return (
                <ElementoLista
                  key={f}
                  className={`rw-al-fila is-${estado === 'lista' ? 'lista' : estado === 'error' ? 'alerta' : sigue ? 'sigue' : 'normal'}`}
                  icono={estado === 'lista' ? 'check' : estado === 'error' ? 'alerta' : FILAS[f].icono}
                  titulo={FILAS[f].titulo}
                  detalle={estado === 'lista' ? 'Lista' : estado === 'error' ? 'Toma la foto otra vez' : cerrada ? 'Primero da la autorización' : sigue ? 'Sigue' : 'Pendiente'}
                  alPresionar={() => abrir(f)}
                  aria-disabled={cerrada || enviando || undefined}
                  aria-current={sigue ? 'step' : undefined}
                  {...(estado === 'lista' ? { final: <span className="rw-al-ver">Ver</span> } : {})}
                />
              );
            })}
          </Lista>
          {errorEnvio ? <AvisoRed>{errorEnvio}</AvisoRed> : null}
          <div>
            <p className="rw-al-pie">Tus fotos viajan cifradas y solo se usan para verificarte.</p>
            <EnlaceAlta alPresionar={() => setLegal('datos')}>Cómo cuidamos tus datos</EnlaceAlta>
          </div>
        </div>
        <AccionesAlta>
          {enviando ? (
            <Boton variante="secundario" deshabilitado aria-busy>
              Enviando…
            </Boton>
          ) : siguiente === null ? (
            <Boton variante="compra" onClick={() => void enviar()}>
              {errorEnvio ? 'Reintentar' : 'Enviar'}
            </Boton>
          ) : (
            <Boton variante="compra" onClick={() => abrir(siguiente)}>
              {e.filas[siguiente] === 'error' ? FILAS[siguiente].repetir : FILAS[siguiente].tomar}
            </Boton>
          )}
        </AccionesAlta>
      </>
    );
  }

  const atras = () => {
    if (v.tipo === 'resumen') setSalir(true);
    else if (v.tipo === 'permiso' || v.tipo === 'videollamada' || v.tipo === 'celular') ir(anterior);
    else resumen();
  };

  return (
    <MarcoPasos
      pasos={PASOS_ALTA}
      actual={3}
      ancho={lateral ? 'angosto' : 'normal'}
      atras={{ etiqueta: 'Volver', alPresionar: atras }}
      salida={<EnlaceSalida alPresionar={() => setSalir(true)}>Seguir después</EnlaceSalida>}
      {...(lateral ? { lateral: <SeRevisaSolo />, etiquetaLateral: 'Cómo te verificamos' } : {})}
      capas={
        <>
          <DialogoDespues abierto={salir} alCerrar={() => setSalir(false)} />
          <DialogoDatosPersonales abierto={legal === 'datos'} alCerrar={() => setLegal(null)} />
          <DialogoBiometria abierto={legal === 'biometria'} alCerrar={() => setLegal(null)} />
        </>
      }
    >
      {cuerpo}
      {!lateral || v.tipo === 'resumen' || v.tipo === 'videollamada' ? null : (
        <p className="rw-al-otra rw-solo-escritorio">
          <EnlaceAlta alPresionar={atras}>Volver</EnlaceAlta>
        </p>
      )}
      {entrada}
    </MarcoPasos>
  );
}

function DialogoDespues({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const router = useRouter();
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="¿Terminas después?"
      pie={
        <>
          <Boton variante="secundario" onClick={() => router.push('/inicio')}>
            Terminar después
          </Boton>
          <Boton variante="compra" onClick={alCerrar}>
            Seguir verificando
          </Boton>
        </>
      }
    >
      <p>Puedes terminar desde Inicio cuando quieras. Sin verificar tu identidad no puedes enviar una rifa a revisión.</p>
    </Dialogo>
  );
}

export function VerificacionIdentidad() {
  const variante = useVariante();
  const paso = useSearchParams().get('paso');
  const pedido = useDatos((r) => r.obtenerRifador(), []);
  if (pedido.estado !== 'listo') {
    return (
      <MarcoPasos pasos={PASOS_ALTA} actual={3} ancho="angosto" salida={<EnlaceSalida href="/inicio">Seguir después</EnlaceSalida>}>
        {pedido.estado === 'cargando' ? <CargandoAlta /> : <EstadoErrorCarga alReintentar={pedido.recargar} />}
      </MarcoPasos>
    );
  }
  const rifador: Rifador = variante === 'natural' ? { ...pedido.datos, tipoPersona: 'natural' } : pedido.datos;
  return <Identidad key={`${variante}-${paso ?? ''}`} rifador={rifador} inicial={estadoInicial(variante, paso)} variante={variante} />;
}
