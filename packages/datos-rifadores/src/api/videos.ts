import type { ServiciosVideos } from '../servicios/videos';
import type { ContextoApi } from './contexto';

interface RevisionApi {
  chequeos: { clave: string; titulo: string; estado: 'cumple' | 'no_cumple' | 'no_aplica'; evidencia: string }[];
  pie: string;
}

export function crearVideosApi({ conSesion, protegida, pedirCrudo }: ContextoApi): ServiciosVideos {
  const leer = async (id: string, que: 'portada' | 'contenido', tipo: string) =>
    (await protegida(() => pedirCrudo(`/videos/${encodeURIComponent(id)}/${que}`, { headers: { Accept: tipo } }))).blob();
  return {
    leerFotoPremio: async (referencia, ancho) =>
      (await protegida(() => pedirCrudo(`/archivos/${encodeURIComponent(referencia)}/contenido?ancho=${ancho}`, { headers: { Accept: 'image/*' } }))).blob(),
    leerPortadaVideo: (id) => leer(id, 'portada', 'image/*'),
    leerArchivoVideo: (id) => leer(id, 'contenido', 'video/*'),
    revisarVideoAntes: async (v) => {
      const r = await conSesion<RevisionApi>('/rifador/videos/revision-previa', {
        method: 'POST',
        json: { rifa_codigo: v.rifaId, ...(v.titulo ? { titulo_video: v.titulo } : {}), texto: v.texto.trim(), duracion_segundos: Math.round(v.duracionSegundos), ancho: v.ancho, alto: v.alto },
      });
      return {
        cumplen: r.chequeos.filter((c) => c.estado === 'cumple').map((c) => c.titulo),
        observaciones: r.chequeos.filter((c) => c.estado === 'no_cumple').map((c) => ({ codigo: c.clave, titulo: c.titulo, texto: c.evidencia })),
        porMirar: r.chequeos.filter((c) => c.estado === 'no_aplica').map((c) => c.titulo),
        pie: r.pie,
      };
    },
  };
}
