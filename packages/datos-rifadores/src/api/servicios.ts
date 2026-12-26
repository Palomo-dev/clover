import type { ServiciosRifador } from '../servicios';
import type { Verificacion } from '../tipos';
import type { ContextoApi } from './contexto';
import { crearAsistenteApi } from './asistente';
import { crearAtencionApi } from './atencion';
import { crearAutomaticasApi } from './automaticas';
import { crearAvisosApi } from './avisos';
import { crearEnVivoApi } from './en-vivo';
import { crearInternacionalApi } from './internacional';
import { crearRegalosApi } from './regalos';
import { crearRespaldoApi } from './respaldo';
import { crearVideosApi } from './videos';

export const crearServiciosApi = (ctx: ContextoApi, verificacion: (v: never) => Verificacion): ServiciosRifador => ({
  ...crearAsistenteApi(ctx),
  ...crearAtencionApi(ctx),
  ...crearAvisosApi(ctx),
  ...crearInternacionalApi(ctx, verificacion),
  ...crearRegalosApi(ctx),
  ...crearRespaldoApi(ctx),
  ...crearAutomaticasApi(ctx),
  ...crearEnVivoApi(ctx),
  ...crearVideosApi(ctx),
});

/** Operaciones de `ServiciosRifador` que salen de la API. */
export const OPERACIONES_SERVICIOS = [
  'listarIdiomas',
  'listarPaises',
  'obtenerPreferenciasRegion',
  'guardarPreferenciasRegion',
  'leerTextoLegal',
  'misTextosLegales',
  'aceptarTextoLegal',
  'pedirVideollamada',
  'obtenerRegalos',
  'obtenerRegalo',
  'crearRegalo',
  'cambiarFechaRegalo',
  'elegirRegaloAhora',
  'cancelarRegalo',
  'datosGanadorRegalo',
  'leerPruebaRegalo',
  'guardarPruebaRegalo',
  'responderReclamoRegalo',
  'pruebaEleccionRegalo',
  'listaSelladaRegalo',
  'archivoRegalo',
  'respaldoDeRifa',
  'verificarRespaldo',
  'documentoRespaldo',
  'listarAvisos',
  'contarAvisosSinLeer',
  'marcarAvisosLeidos',
  'obtenerPreferenciasAvisos',
  'guardarPreferenciasAvisos',
  'ajustarConversacion',
  'leerFotoMensaje',
  'listarBloqueados',
  'desbloquearPersona',
  'leerFotoPerfil',
  'leerFotoGrupo',
  'listarArchivadas',
  'obtenerFichaComprador',
  'borrarNovedad',
  'listarMiembrosGrupo',
  'listarInvitables',
  'invitarAlGrupo',
  'crearEnlaceGrupo',
  'quitarEnlaceGrupo',
  'sacarDelGrupo',
  'cambiarRolGrupo',
  'editarGrupo',
  'cerrarGrupo',
  'salirDelGrupo',
  'listarPreguntasOcultas',
  'ocultarPregunta',
  'mostrarPregunta',
  'reportarPregunta',
  'abrirCasoConCapturas',
  'obtenerCaso',
  'responderCaso',
  'cerrarCaso',
  'crearCharlaAsistente',
  'listarCharlasAsistente',
  'obtenerCharlaAsistente',
  'borrarCharlaAsistente',
  'enviarAlAsistente',
  'confirmarCambioAsistente',
  'descartarCambioAsistente',
  'deshacerCambioAsistente',
  'pausarAsistente',
  'revisarVideoAntes',
  'leerPortadaVideo',
  'leerArchivoVideo',
  'listarRespuestasAutomaticas',
  'reportarRespuestaAutomatica',
  'escucharMensajes',
] as const satisfies readonly (keyof ServiciosRifador)[];
