/** C16 · Abrir un reclamo */
import { enTarjeta } from "@/locales";
import { conSesion } from "@/pantallas/cuenta/piezas";
import Contenido from "@/pantallas/f2/C16Reclamo";

export default enTarjeta(conSesion(Contenido, "Ingresa para abrir un reclamo."));
