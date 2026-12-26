import type { Metadata } from "next";
import { PantallaBoleto, PantallaCatalogo, PantallaDescubrir, PantallaGanador, PantallaNumeros } from "../../componentes/Pantallas";
import { Seccion } from "../../componentes/Seccion";

export const metadata: Metadata = { title: "Clover · Pantallas de referencia" };

/** Las cinco pantallas de referencia (390 × 844), compuestas solo con componentes del sistema. */
export default function Pantallas() {
  return (
    <main>
      <Seccion
        id="pantallas"
        titulo="Pantallas de referencia"
        texto="Cinco pantallas de compradores a 390 × 844, hechas solo con componentes del sistema. La foto es un dibujo de prueba con zonas casi blancas y casi negras."
      >
        <div className="g-pantallas">
          <PantallaDescubrir />
          <PantallaCatalogo />
          <PantallaNumeros />
          <PantallaBoleto />
          <PantallaGanador />
        </div>
      </Seccion>
      <Seccion
        id="pantallas-solidas"
        titulo="Con transparencia reducida"
        texto="Las mismas pantallas que usan vidrio, como las ve quien lo desactiva en su teléfono."
      >
        <div className="g-pantallas" data-cl-transparencia="reducida">
          <PantallaDescubrir id="descubrir-solida" />
          <PantallaCatalogo id="catalogo-solida" />
          <PantallaNumeros id="numeros-solida" />
        </div>
      </Seccion>
    </main>
  );
}
