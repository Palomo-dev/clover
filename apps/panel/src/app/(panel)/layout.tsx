import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MesaPanel } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import type { Pendientes } from "@/datos/tipos/comun";
import { salir } from "@/acciones/sesion";
import { Aviso } from "@/locales/Aviso";
import { COOKIE_AVISO, COOKIE_MENU, leerPreferenciaMenu } from "@/locales/constantes";
import { ProveedorAlertas } from "@/locales/Campana";
import { MenuLateral } from "@/locales/MenuLateral";
import { sesionActual } from "@/locales/sesion";

const SIN_PENDIENTES: Pendientes = { A3: 0, A4: 0, A5: 0, A6: 0, A7: 0, A8: 0, A9: 0, A13: 0, A14: 0, A15: 0, A16: 0 };

/** El aviso puede llegar ya decodificado y traer «%» («será 3,1 %»): no debe romper la página. */
function decodificar(texto: string): string {
  try {
    return decodeURIComponent(texto);
  } catch {
    return texto;
  }
}

/** Marco de A2–A16: menú lateral, alertas de la campana y aviso de éxito. Cada pantalla pinta su `<Pagina>`. */
export default async function MarcoPanel({ children }: { children: ReactNode }) {
  const actual = await sesionActual();
  if (!actual) redirect("/ingreso");
  const { sesion, token } = actual;
  const repo = obtenerRepositorio();
  // La autoridad no ve las colas ni las alertas: no se le piden (con la API, cada consulta
  // de la cola de verificaciones queda en la bitácora).
  const equipo = sesion.persona.rol !== "fiscalizacion";
  const [pendientes, alertas] = equipo
    ? await Promise.all([
        repo.pendientes(),
        // Sin alertas (falló la consulta) la campana sigue ahí, vacía; las colas no se detienen por eso.
        repo.tablero(token).then(
          (t) => t?.alertas ?? [],
          () => [],
        ),
      ])
    : [SIN_PENDIENTES, null];
  const galletas = await cookies();
  const aviso = galletas.get(COOKIE_AVISO)?.value;
  const preferencia = leerPreferenciaMenu(galletas.get(COOKIE_MENU)?.value);

  return (
    <ProveedorAlertas alertas={alertas}>
      <a className="pn-saltar" href="#contenido">
        Saltar al contenido
      </a>
      <MesaPanel
        completa
        etiqueta="Panel de Clover"
        menu={<MenuLateral persona={sesion.persona} pendientes={pendientes} salir={salir} preferencia={preferencia} permisos={sesion.permisos} />}
      >
        {children}
      </MesaPanel>
      <Aviso texto={aviso ? decodificar(aviso) : null} />
    </ProveedorAlertas>
  );
}
