import { redirect } from "next/navigation";
import { entorno, fuenteDeDatos } from "@/datos";
import { fechaHora } from "@/locales/formato";
import { param, type Parametros } from "@/locales/cola";
import { sesionActual } from "@/locales/sesion";
import { Ingreso, type VistaIngreso } from "@/locales/operacion/Ingreso";

export const metadata = { title: "Ingreso" };

/**
 * A1 · Ingreso. Estados por URL (para comparar con el diseño):
 * /ingreso · /ingreso?paso=codigo&usuario=agomez · /ingreso?paso=bloqueada&usuario=agomez · /ingreso?motivo=inactividad
 * · /ingreso?motivo=reemplazada (Coljuegos A-06: la persona abrió el panel en otro dispositivo)
 */
export default async function PaginaIngreso({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const actual = await sesionActual({ redirigirSiInactiva: false });
  if (actual) redirect(actual.sesion.persona.rol === "fiscalizacion" ? "/fiscalizacion/rifas" : "/tablero");
  const paso = param(p, "paso");
  const vista: VistaIngreso = paso === "codigo" ? "codigo" : paso === "bloqueada" ? "bloqueada" : "usuario";
  const usuario = param(p, "usuario");
  return (
    <Ingreso
      entorno={entorno() === "produccion" ? "Producción" : "Ensayo"}
      vista={vista}
      {...(usuario ? { usuarioInicial: usuario } : {})}
      inactividad={param(p, "motivo") === "inactividad"}
      reemplazada={param(p, "motivo") === "reemplazada"}
      ahora={fechaHora(new Date().toISOString())}
      // Con la API el código del segundo paso llega al correo (en ensayo, al buzón simulado)
      // y la sesión se cierra a los 15 minutos sin actividad.
      codigoPorCorreo={fuenteDeDatos() === "api"}
      minutosInactividad={fuenteDeDatos() === "api" ? 15 : 30}
    />
  );
}
