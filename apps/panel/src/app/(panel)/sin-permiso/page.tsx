import { TarjetaAviso } from "@/locales/estados";
import { EnlaceQuieto, Pagina } from "@/locales/marco";

export const metadata = { title: "Sin permiso" };

export default function SinPermiso() {
  return (
    <Pagina titulo="">
      <TarjetaAviso
        nivel={1}
        rol="alert"
        icono="candado"
        titulo="Tu rol no tiene acceso a esta pantalla."
        texto="Si lo necesitas, pídeselo a un superadministrador. Este intento queda en la bitácora."
        codigo="ERR-403"
      >
        <EnlaceQuieto className="cl-btn" href="/">
          Volver al tablero
        </EnlaceQuieto>
      </TarjetaAviso>
    </Pagina>
  );
}
