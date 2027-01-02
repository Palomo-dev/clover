/**
 * La cámara, el micrófono y la conexión del en vivo, fuera de React: `useTransmision` pinta la foto de este momento.
 * - Pide la cámara, abre la sala y avisa cada 8 segundos que sigue ahí (también con la pestaña escondida).
 * - Si se pierde la sala, deja de avisar, cuenta lo que espera el servidor y vuelve sola.
 * - Al apagarse suelta la cámara y el micrófono siempre.
 */
import { ErrorRepositorio, type LatidoVivo, type RepositorioRifadores } from '@clover/datos-rifadores';
import { abrirSala, haySala, type EventosSala, type Internet, type Sala, type TipoPista } from './sala';

export const LATIDO = 8_000;
export const INTENTO = 4_000;

export type EstadoCamara = 'pidiendo' | 'lista' | 'negada' | 'sin-aparato' | 'ocupada';
export type EstadoSala = 'cerrada' | 'abriendo' | 'abierta' | 'caida' | 'fallo' | 'otro-equipo';

export interface Aparato {
  id: string;
  nombre: string;
}

export interface FotoTransmision {
  camara: EstadoCamara;
  flujo: MediaStream | null;
  /** La de adelante se ve como en un espejo. */
  lado: 'user' | 'environment';
  micro: boolean;
  video: boolean;
  aparatos: { video: Aparato[]; audio: Aparato[] };
  usando: { video: string; audio: string };
  sala: EstadoSala;
  /** Por qué no se pudo abrir la sala. */
  error: string;
  internet: Internet;
  /** Cuándo cierra el servidor si no volvemos (milisegundos). */
  venceEn: number | null;
  /** Cuándo se llega al máximo de tiempo (milisegundos). */
  maximoEn: number | null;
  /** El servidor dice que ya se cerró. */
  cierre: LatidoVivo | null;
}

const INICIAL: FotoTransmision = {
  camara: 'pidiendo',
  flujo: null,
  lado: 'user',
  micro: true,
  video: true,
  aparatos: { video: [], audio: [] },
  usando: { video: '', audio: '' },
  sala: 'cerrada',
  error: '',
  internet: 'midiendo',
  venceEn: null,
  maximoEn: null,
  cierre: null,
};

type Repo = Pick<RepositorioRifadores, 'abrirSalaVivo' | 'latidoVivo' | 'obtenerVivo' | 'quitarVivo'>;

const nada = () => undefined;
export const esTactil = (): boolean => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);

/** Sin sala no hay quien mida: lo que diga el navegador, si lo dice. */
function internetDelNavegador(): Internet {
  if (!navigator.onLine) return 'malo';
  const tipo = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
  return tipo === '4g' ? 'bueno' : tipo === '3g' ? 'regular' : tipo ? 'malo' : 'midiendo';
}

function porQueNoHayCamara(e: unknown): EstadoCamara {
  const nombre = e instanceof Error || e instanceof DOMException ? e.name : '';
  if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') return 'sin-aparato';
  if (nombre === 'NotReadableError' || nombre === 'AbortError') return 'ocupada';
  return 'negada';
}

export class Transmision {
  private foto: FotoTransmision = INICIAL;
  private readonly oyentes = new Set<() => void>();
  /** Cambia al apagar: lo que llegue de una vuelta anterior no cuenta. */
  private turno = 0;
  private activa = false;
  private abrio = false;
  private enAire = false;
  private segundosVolver = 120;
  private sala: Sala | null = null;
  private ultimoLatido = 0;
  private fallos = 0;
  private esperas = 0;
  private volviendo = false;
  private cola: Promise<void> = Promise.resolve();
  private relojLatido: ReturnType<typeof setInterval> | undefined;
  private relojVolver: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly repo: Repo,
    private readonly rifa: string,
  ) {}

  leer = (): FotoTransmision => this.foto;
  suscribir = (avisar: () => void): (() => void) => {
    this.oyentes.add(avisar);
    return () => this.oyentes.delete(avisar);
  };
  private poner(cambio: Partial<FotoTransmision>) {
    this.foto = { ...this.foto, ...cambio };
    this.oyentes.forEach((f) => f());
  }

  // ---- empezar y apagar

  async empezar(de: { enAire: boolean; segundosVolver: number }): Promise<void> {
    this.soltar();
    this.activa = true;
    this.enAire = de.enAire;
    this.segundosVolver = de.segundosVolver;
    this.ultimoLatido = 0;
    this.foto = { ...INICIAL };
    this.poner({});
    window.addEventListener('offline', this.sinRed);
    window.addEventListener('online', this.conRed);
    navigator.mediaDevices?.addEventListener?.('devicechange', this.listarAparatos);
    await this.pedirCamara();
  }

  /** Suelta la cámara y la sala. Si solo era la prueba, también la quita en el servidor. */
  apagar(): void {
    const quitar = this.activa && this.abrio && !this.enAire && !this.foto.cierre && this.foto.sala !== 'otro-equipo';
    this.activa = false;
    this.soltar();
    if (quitar) this.repo.quitarVivo(this.rifa).catch(nada);
  }

  /** Ya salió: desde aquí apagarse no lo cancela. */
  alAire(): void {
    this.enAire = true;
    void this.latir();
  }

  private soltar() {
    this.turno += 1;
    this.abrio = false;
    this.volviendo = false;
    clearInterval(this.relojLatido);
    clearInterval(this.relojVolver);
    this.relojVolver = undefined;
    window.removeEventListener('offline', this.sinRed);
    window.removeEventListener('online', this.conRed);
    navigator.mediaDevices?.removeEventListener?.('devicechange', this.listarAparatos);
    this.sala?.cerrar();
    this.sala = null;
    this.foto.flujo?.getTracks().forEach((t) => t.stop());
    if (this.foto.flujo) this.poner({ flujo: null });
  }

  // ---- cámara y micrófono

  pedirCamara = async (): Promise<void> => {
    const turno = this.turno;
    this.poner({ camara: 'pidiendo' });
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError');
      const flujo = await navigator.mediaDevices.getUserMedia({ video: this.pedidoVideo(), audio: { echoCancellation: true, noiseSuppression: true } });
      if (turno !== this.turno) return flujo.getTracks().forEach((t) => t.stop());
      flujo.getTracks().forEach((t) => this.cuidar(t));
      this.poner({ camara: 'lista', flujo, usando: { video: idDe(flujo.getVideoTracks()[0]), audio: idDe(flujo.getAudioTracks()[0]) } });
      void this.listarAparatos();
      await this.entrar();
    } catch (e) {
      if (turno === this.turno) this.poner({ camara: porQueNoHayCamara(e) });
    }
  };

  /** En celular, de pie (720 × 1280); en computador, como la da la cámara. */
  private pedidoVideo(id?: string): MediaTrackConstraints {
    const forma = esTactil()
      ? { width: { ideal: 720 }, height: { ideal: 1280 }, aspectRatio: { ideal: 9 / 16 } }
      : { width: { ideal: 1280 }, height: { ideal: 720 } };
    return { ...forma, frameRate: { ideal: 30 }, ...(id ? { deviceId: { exact: id } } : esTactil() ? { facingMode: this.foto.lado } : {}) };
  }

  /** Si el aparato se desconecta o el teléfono la quita, se vuelve a pedir. */
  private cuidar(pista: MediaStreamTrack) {
    pista.onended = () => {
      if (this.activa && this.foto.flujo?.getTracks().includes(pista)) void this.cambiar(pista.kind === 'video' ? 'video' : 'audio');
    };
  }

  /** De a un cambio: dos toques seguidos no dejan una cámara prendida sin dueño. */
  private cambiar(tipo: TipoPista, id?: string): Promise<void> {
    this.cola = this.cola.then(() => this.cambiarYa(tipo, id));
    return this.cola;
  }

  private async cambiarYa(tipo: TipoPista, id?: string): Promise<void> {
    const turno = this.turno;
    const flujo = this.foto.flujo;
    if (!flujo) return;
    // La sala la suelta antes de apagarla: con una pista muerta, el iPhone se queda mandando negro.
    await this.sala?.soltarPista(tipo).catch(nada);
    if (turno !== this.turno) return;
    // Los celulares no abren dos cámaras a la vez: primero se suelta la que está.
    for (const t of tipo === 'video' ? flujo.getVideoTracks() : flujo.getAudioTracks()) {
      t.onended = null;
      t.stop();
    }
    try {
      const nuevo = await navigator.mediaDevices.getUserMedia(tipo === 'video' ? { video: this.pedidoVideo(id) } : { audio: { echoCancellation: true, noiseSuppression: true, ...(id ? { deviceId: { exact: id } } : {}) } });
      if (turno !== this.turno) return nuevo.getTracks().forEach((t) => t.stop());
      const pista = nuevo.getTracks()[0];
      if (!pista) return;
      pista.enabled = tipo === 'video' ? this.foto.video : this.foto.micro;
      this.cuidar(pista);
      const otra = tipo === 'video' ? flujo.getAudioTracks() : flujo.getVideoTracks();
      this.poner({ camara: 'lista', flujo: new MediaStream([...otra, pista]), usando: { ...this.foto.usando, [tipo]: idDe(pista) } });
      await this.sala?.cambiarPista(pista).catch(nada);
    } catch (e) {
      if (turno === this.turno) this.poner({ camara: porQueNoHayCamara(e) });
    }
  }

  /** «Ya los activé». Si ya estaba en la sala, solo se cambian las pistas. */
  reintentarCamara = async (): Promise<void> => {
    const flujo = this.foto.flujo;
    if (!flujo) return this.pedirCamara();
    if (flujo.getAudioTracks().every((t) => t.readyState === 'ended')) await this.cambiar('audio');
    await this.cambiar('video');
  };

  voltear = (): void => {
    this.poner({ lado: this.foto.lado === 'user' ? 'environment' : 'user' });
    void this.cambiar('video');
  };
  elegir = (tipo: TipoPista, id: string): void => void this.cambiar(tipo, id);
  /** Prende o apaga el micrófono o la imagen, sin soltar el aparato. */
  alternar = (tipo: TipoPista): void => {
    const prendida = !(tipo === 'video' ? this.foto.video : this.foto.micro);
    const pistas = tipo === 'video' ? this.foto.flujo?.getVideoTracks() : this.foto.flujo?.getAudioTracks();
    pistas?.forEach((t) => {
      t.enabled = prendida;
    });
    this.poner(tipo === 'video' ? { video: prendida } : { micro: prendida });
    this.sala?.apagarPista(tipo, !prendida).catch(nada);
  };

  private listarAparatos = async (): Promise<void> => {
    const turno = this.turno;
    const todos = await navigator.mediaDevices.enumerateDevices?.().catch(() => []);
    if (!todos || turno !== this.turno) return;
    const de = (tipo: MediaDeviceKind) => todos.filter((d) => d.kind === tipo && d.deviceId).map((d) => ({ id: d.deviceId, nombre: d.label }));
    this.poner({ aparatos: { video: de('videoinput'), audio: de('audioinput') } });
  };

  // ---- la sala

  private async conectar(): Promise<void> {
    const turno = this.turno;
    const { url, permiso } = await this.repo.abrirSalaVivo(this.rifa);
    if (turno !== this.turno) {
      // Se fue mientras se abría: la prueba no se queda abierta sola.
      if (!this.activa && !this.enAire) this.repo.quitarVivo(this.rifa).catch(nada);
      return;
    }
    this.abrio = true;
    let sala: Sala | null = null;
    // El servicio dice cómo está la conexión cuando cambia, a veces antes de terminar de entrar: se borra antes, no después.
    this.poner({ internet: 'midiendo' });
    if (haySala(url)) {
      sala = await abrirSala(url, permiso, this.foto.flujo?.getTracks() ?? [], this.eventos(turno));
      if (turno !== this.turno) return sala.cerrar();
    }
    this.sala = sala;
    this.yaVolvio();
    if (!sala) this.poner({ internet: internetDelNavegador() });
  }

  /** Abre la sala por primera vez. */
  entrar = async (): Promise<void> => {
    const turno = this.turno;
    this.poner({ sala: 'abriendo', error: '' });
    clearInterval(this.relojLatido);
    this.relojLatido = setInterval(() => void this.latir(), LATIDO);
    try {
      await this.conectar();
    } catch (e) {
      if (turno !== this.turno) return;
      if (this.enAire) return this.caer();
      this.poner({ sala: 'fallo', error: e instanceof ErrorRepositorio ? e.message : 'No pudimos conectar tu cámara. Revisa tu internet e intenta de nuevo.' });
    }
  };

  private eventos(turno: number): EventosSala {
    const si = (hacer: () => void) => () => {
      if (turno === this.turno) hacer();
    };
    return {
      internet: (internet) => {
        if (turno === this.turno) this.poner({ internet });
      },
      seCayo: si(() => this.caer()),
      volvio: si(() => this.yaVolvio()),
      seCerro: si(() => {
        this.sala = null;
        this.caer();
      }),
      otroEquipo: si(() => {
        this.soltar();
        this.poner({ sala: 'otro-equipo' });
      }),
    };
  }

  private yaVolvio() {
    clearInterval(this.relojVolver);
    this.relojVolver = undefined;
    this.fallos = 0;
    this.esperas = 0;
    this.poner({ sala: 'abierta', error: '', venceEn: null });
    void this.latir();
  }

  // ---- se fue el internet

  private sinRed = () => {
    if (this.foto.sala === 'abierta') this.caer();
  };
  private conRed = () => {
    if (this.foto.sala === 'caida') void this.volver();
  };

  private caer() {
    if (!this.activa || this.relojVolver) return;
    this.esperas = 0;
    this.poner({ sala: 'caida', venceEn: (this.ultimoLatido || Date.now()) + this.segundosVolver * 1000 });
    this.relojVolver = setInterval(() => void this.volver(), INTENTO);
  }

  /** Prueba si ya hay internet y vuelve a la misma sala con otro permiso. `ya`: lo pidió la persona. */
  volver = async (ya = false): Promise<void> => {
    if (this.volviendo || !this.activa) return;
    const turno = this.turno;
    this.volviendo = true;
    try {
      const v = await this.repo.obtenerVivo(this.rifa);
      if (turno !== this.turno) return;
      if (this.enAire && v.estado !== 'en_vivo' && v.estado !== 'reconectando') return this.seCerro({ estado: 'terminado' });
      if (this.sala?.conectada()) return this.yaVolvio();
      // Primero se le da una oportunidad al servicio, que intenta volver solo y más rápido.
      if (this.sala && !ya && this.esperas++ < 1) return;
      this.sala?.cerrar();
      this.sala = null;
      await this.conectar();
    } catch {
      /* sigue sin internet: se intenta otra vez en unos segundos */
    } finally {
      if (turno === this.turno) this.volviendo = false;
    }
  };

  // ---- «sigo aquí»

  private async latir(): Promise<void> {
    if (this.foto.sala !== 'abierta') return;
    const turno = this.turno;
    try {
      const l = await this.repo.latidoVivo(this.rifa);
      if (turno !== this.turno) return;
      this.ultimoLatido = Date.now();
      this.fallos = 0;
      if (!['en_prueba', 'en_vivo', 'reconectando'].includes(l.estado)) return this.seCerro(l);
      if (l.segundosRestantes !== undefined) this.poner({ maximoEn: Date.now() + l.segundosRestantes * 1000 });
    } catch (e) {
      if (turno !== this.turno) return;
      if (e instanceof ErrorRepositorio && e.codigo === 'no-encontrado') return this.seCerro({ estado: 'cancelado' });
      if (++this.fallos >= 2) this.caer();
    }
  }

  private seCerro(cierre: LatidoVivo) {
    this.soltar();
    this.poner({ cierre });
  }
}

function idDe(pista: MediaStreamTrack | undefined): string {
  return pista?.getSettings?.().deviceId ?? '';
}
