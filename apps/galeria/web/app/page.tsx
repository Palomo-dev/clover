import { SeccionColor, SeccionForma, SeccionIconos, SeccionLogos, SeccionTipografia } from "../componentes/SeccionesFundamentos";
import { SeccionBoleto, SeccionBotones, SeccionNumeros, SeccionProgreso, SeccionRifa, SeccionSello } from "../componentes/SeccionesRifa";
import { SeccionFormularios, SeccionNavegacion, SeccionPasos } from "../componentes/SeccionesFormularios";
import {
  SeccionAvisos,
  SeccionCapas,
  SeccionChat,
  SeccionEstados,
  SeccionPerfil,
  SeccionVideo,
} from "../componentes/SeccionesConversacion";

/** Galería de @clover/ui-web, en el orden de diseno/clover/componentes.html. */
export default function Inicio() {
  return (
    <main>
      <SeccionColor />
      <SeccionTipografia />
      <SeccionForma />
      <SeccionLogos />
      <SeccionIconos />
      <SeccionBotones />
      <SeccionRifa />
      <SeccionSello />
      <SeccionNumeros />
      <SeccionBoleto />
      <SeccionProgreso />
      <SeccionFormularios />
      <SeccionPasos />
      <SeccionNavegacion />
      <SeccionVideo />
      <SeccionChat />
      <SeccionPerfil />
      <SeccionEstados />
      <SeccionAvisos />
      <SeccionCapas />
    </main>
  );
}
