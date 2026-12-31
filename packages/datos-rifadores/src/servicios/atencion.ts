import type { ArchivoParaSubir, CasoSoporte, Conversacion, Grupo, InstanteISO, Pregunta } from '../tipos';

export interface AjustesConversacion {
  silenciada?: boolean;
  /** Los canales y los grupos que administras no se archivan (`NO_SE_ARCHIVA`). */
  archivada?: boolean;
  noLeida?: boolean;
}

/** Lo que sabe quien rifa de quien le escribe: su alias y lo que pasó entre los dos. Nunca su nombre ni su documento. */
export interface FichaComprador {
  conversacionId: string;
  alias: string;
  /** Dirección de su foto, si tiene y la muestra. Cambia cuando la persona cambia la foto. */
  foto?: string;
  /** Año en que abrió su cuenta. */
  enCloverDesde: number;
  /** `null`: no te sigue. */
  teSigueDesde: InstanteISO | null;
  compras: { rifaId: string; titulo: string; estado: string; boletos: number; numeros: number[]; /** Cifras de cada número. Sin él, cuatro. */ cifras?: number; pagado: number }[];
  primeraCompra: InstanteISO | null;
}

/** Alguien a quien bloqueaste: no te escribe, y sus boletos siguen vigentes. */
export interface PersonaBloqueada {
  /** Código de la persona (`US-…`). */
  persona: string;
  alias: string;
  desde: InstanteISO;
}

export type RolGrupo = 'creador' | 'administrador' | 'miembro';

export interface MiembroGrupo {
  /** Código de la persona (`US-…`). */
  persona: string;
  nombre: string;
  /** Dirección de su foto, si tiene y la muestra. Cambia cuando la persona cambia la foto. */
  foto?: string;
  rol: RolGrupo;
  soyYo: boolean;
  puedoSacar: boolean;
}

/** Alguien que te sigue y a quien puedes invitar. */
export interface Invitable {
  persona: string;
  nombre: string;
  /** Dirección de su foto, si tiene y la muestra. Cambia cuando la persona cambia la foto. */
  foto?: string;
  /** En cuántas de tus rifas compró. */
  rifas: number;
  /** `false`: no recibe invitaciones a grupos. */
  recibe: boolean;
  estado: 'fuera' | 'invitado' | 'adentro';
}

export interface EnlaceGrupo {
  url: string;
  vence: InstanteISO | null;
}

export interface ResultadoInvitar {
  invitadas: number;
  /** Las que no se pudieron, con la razón que da el servidor (`ya_esta`, `no_recibe_invitaciones`…). */
  fuera: { persona: string; razon: string }[];
}

export type PreguntaOculta = Pregunta & {
  motivo?: string;
  /** `false`: la ocultó Clover y solo Clover la vuelve a mostrar. */
  puedesMostrarla: boolean;
};

export type EstadoCaso = 'abierto' | 'en_tramite' | 'esperando_usuario' | 'resuelto' | 'cerrado';

export interface MensajeCaso {
  id: string;
  autor: 'yo' | 'equipo' | 'sistema';
  /** «Equipo de soporte de Clover», «Clover»… */
  nombre: string;
  texto: string;
  adjuntos: number;
  instante: InstanteISO;
}

export interface DetalleCaso extends CasoSoporte {
  situacion: EstadoCaso;
  /** «Esperando tu respuesta», «Cerrado por ti»… */
  estadoTexto: string;
  abierto: boolean;
  cerradoEn: InstanteISO | null;
  mensajes: MensajeCaso[];
}

/** Capturas de un caso: se suben al enviar. Máximo 3. */
export const MAX_ADJUNTOS_CASO = 3;
export const MIN_DESCRIPCION_CASO = 20;

export interface ServiciosAtencion {
  // ---- Conversaciones
  ajustarConversacion(id: string, cambios: AjustesConversacion): Promise<void>;
  /** Una foto de un chat o del canal. */
  leerFotoMensaje(referencia: string): Promise<Blob>;
  /** La bandeja normal no trae las archivadas. */
  listarArchivadas(): Promise<Conversacion[]>;
  /** Falla con `PERFIL_NO_DISPONIBLE` si no es una conversación con quien compra o hay un bloqueo. */
  obtenerFichaComprador(conversacionId: string): Promise<FichaComprador>;
  /** La bandeja no dice quién está bloqueado: sale de aquí. */
  listarBloqueados(): Promise<PersonaBloqueada[]>;
  desbloquearPersona(persona: string): Promise<void>;
  /** `NOVEDAD_NO_SE_BORRA`: la rifa ya terminó. */
  borrarNovedad(rifaId: string, novedadId: string): Promise<void>;

  /** La foto del perfil público de quien está en la sesión. `FOTO_NO_ENCONTRADA` si no tiene. */
  leerFotoPerfil(fotoRef?: string): Promise<Blob>;

  // ---- Grupos
  leerFotoGrupo(grupoId: string, foto?: string): Promise<Blob>;
  listarMiembrosGrupo(grupoId: string, buscar?: string): Promise<MiembroGrupo[]>;
  listarInvitables(grupoId: string, buscar?: string): Promise<Invitable[]>;
  invitarAlGrupo(grupoId: string, personas: string[]): Promise<ResultadoInvitar>;
  /** Un enlace nuevo; el anterior deja de servir. */
  crearEnlaceGrupo(grupoId: string, dias: 1 | 7 | 30): Promise<EnlaceGrupo>;
  quitarEnlaceGrupo(grupoId: string): Promise<void>;
  sacarDelGrupo(grupoId: string, persona: string): Promise<void>;
  /** Solo quien creó el grupo. */
  cambiarRolGrupo(grupoId: string, persona: string, rol: 'administrador' | 'miembro'): Promise<void>;
  editarGrupo(grupoId: string, cambios: { nombre?: string; descripcion?: string }): Promise<Grupo>;
  /** Para siempre, y solo quien lo creó. */
  cerrarGrupo(grupoId: string): Promise<void>;
  salirDelGrupo(grupoId: string): Promise<void>;

  // ---- Preguntas de la ficha
  listarPreguntasOcultas(): Promise<PreguntaOculta[]>;
  ocultarPregunta(id: string, motivo?: string): Promise<void>;
  /** `OCULTA_POR_CLOVER`: esa no la puede mostrar quien rifa. */
  mostrarPregunta(id: string): Promise<void>;
  reportarPregunta(id: string, motivo: string): Promise<void>;

  // ---- Soporte
  /** Con capturas, si las hay. `abrirCasoSoporte` es lo mismo sin ellas. */
  abrirCasoConCapturas(datos: { tema: string; texto: string; rifaId?: string; capturas: ArchivoParaSubir[] }): Promise<DetalleCaso>;
  obtenerCaso(id: string): Promise<DetalleCaso>;
  /** `CASO_CERRADO`: hay que abrir uno nuevo. */
  responderCaso(id: string, texto: string, capturas?: ArchivoParaSubir[]): Promise<DetalleCaso>;
  cerrarCaso(id: string): Promise<DetalleCaso>;
}
