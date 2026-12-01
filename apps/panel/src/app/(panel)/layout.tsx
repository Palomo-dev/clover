import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { obtenerRepositorio } from "@/datos";
import type { Pendientes } from "@/datos/tipos/comun";
import { salir } from "@/acciones/sesion";
import { Aviso } from "@/locales/Aviso";
import { BandaEnsayo } from "@/locales/bloques";
import { COOKIE_AVISO, COOKIE_MENU, leerPreferenciaMenu } from "@/locales/constantes";
import { AvisoAncho } from "@/locales/AvisoAncho";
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

/** Marco de A2–A16: banda de ensayo, menú lateral común y aviso de éxito. */
export default async function MarcoPanel({ children }: { children: ReactNode }) {
  const actual = await sesionActual();
  if (!actual) redirect("/ingreso");
  const { sesion } = actual;
  // El rol de fiscalización no ve las colas: no se le piden sus pendientes (con la API,
  // cada consulta de la cola de verificaciones queda en la bitácora).
  const pendientes: Pendientes =
    sesion.persona.rol === "fiscalizacion" ? SIN_PENDIENTES : await obtenerRepositorio().pendientes();
  const galletas = await cookies();
  const aviso = galletas.get(COOKIE_AVISO)?.value;
  const preferencia = leerPreferenciaMenu(galletas.get(COOKIE_MENU)?.value);

  return (
    <div className={`px-raiz${sesion.entorno === "ensayo" ? " px-raiz--ensayo" : ""}`}>
      <a className="px-saltar" href="#contenido">
        Saltar al contenido
      </a>
      {sesion.entorno === "ensayo" && <BandaEnsayo />}
      <div className="cl-mesa-panel px-mesa-app">
        <MenuLateral persona={sesion.persona} pendientes={pendientes} salir={salir} preferencia={preferencia} />
        <main id="contenido" className="px-cuerpo-pantalla" tabIndex={-1}>
          {children}
        </main>
      </div>
      <Aviso texto={aviso ? decodificar(aviso) : null} />
      <AvisoAncho />
    </div>
  );
}
