/** A13 Videos. */
import { S, type Estado } from "./tipos.mts";

export const VIDEOS: Estado[] = [
  { nombre: "A13-video", persona: S, ruta: "/videos", tablero: "Videos" },
  { nombre: "A13-cumple", persona: S, ruta: "/videos?id=VD-00304", tablero: "VideoCumple" },
  { nombre: "A13-otra-persona", persona: S, ruta: "/videos?id=VD-00316", tablero: "VideoOtraPersona" },
  { nombre: "A13-no-en-venta", persona: S, ruta: "/videos?id=VD-00322", tablero: "VideoNoVenta" },
  { nombre: "A13-aprobados", persona: S, ruta: "/videos?pestana=aprobados", tablero: "VideosAprobados" },
  { nombre: "A13-rechazados", persona: S, ruta: "/videos?pestana=rechazados", tablero: "VideosRechazados" },
  { nombre: "A13-todos", persona: S, ruta: "/videos?pestana=todos", tablero: "VideosTodos" },
  { nombre: "A13-rechazar", persona: S, ruta: "/videos?accion=rechazar", tablero: "VideoRechazar" },
  { nombre: "A13-aprobar", persona: S, ruta: "/videos?id=VD-00304&accion=aprobar", tablero: "VideoAprobar" },
  { nombre: "A13-aprobar-falla", persona: S, ruta: "/videos?accion=aprobar", tablero: "VideoAprobarFalla" },
  { nombre: "A13-reglas", persona: S, ruta: "/videos?accion=reglas", tablero: "VideosReglas" },
  { nombre: "A13-filtros", persona: S, ruta: "/videos?filtros=1&riesgo=alto", tablero: "VideosFiltros" },
  { nombre: "A13-vacia", persona: S, ruta: "/videos", escenario: "a13-vacia", tablero: "VideosAlDia" },
];
