import {
  SeccionColor,
  SeccionForma,
  SeccionIconos,
  SeccionLogos,
  SeccionMovimiento,
  SeccionObsoletos,
  SeccionTipografia,
  SeccionVidrio,
} from "../componentes/SeccionesFundamentos";
import { SeccionBoleto, SeccionBotones, SeccionCompra, SeccionNumeros, SeccionProgreso, SeccionRifa, SeccionSello } from "../componentes/SeccionesRifa";
import { SeccionInsignia } from "../componentes/SeccionInsignia";
import { SeccionFormularios, SeccionNavegacion, SeccionPasos } from "../componentes/SeccionesFormularios";
import {
  SeccionAvisos,
  SeccionCapas,
  SeccionChat,
  SeccionEstados,
  SeccionPerfil,
  SeccionVideo,
} from "../componentes/SeccionesConversacion";

/** Galería de @clover/ui-web: fundamentos y componentes con sus estados. */
export default function Inicio() {
  return (
    <main>
      <SeccionColor />
      <SeccionTipografia />
      <SeccionForma />
      <SeccionVidrio />
      <SeccionMovimiento />
      <SeccionLogos />
      <SeccionIconos />
      <SeccionBotones />
      <SeccionRifa />
      <SeccionSello />
      <SeccionInsignia />
      <SeccionNumeros />
      <SeccionCompra />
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
      <SeccionObsoletos />
    </main>
  );
}
