import { TarjetaAviso } from "@/locales/estados";
import { EnlaceQuieto, Pagina } from "@/locales/marco";

export default function NoEncontrada() {
  return (
    <Pagina titulo="">
      <TarjetaAviso nivel={1} icono="buscar" titulo="No encontramos esta página." texto="Revisa la dirección o vuelve al tablero." codigo="ERR-404">
        <EnlaceQuieto className="cl-btn" href="/">
          Volver al tablero
        </EnlaceQuieto>
      </TarjetaAviso>
    </Pagina>
  );
}
