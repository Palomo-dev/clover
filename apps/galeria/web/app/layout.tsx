import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@clover/ui-web/estilos.css";
import "./galeria.css";
import { Logo } from "@clover/ui-web";
import { secciones } from "../componentes/secciones";

export const metadata: Metadata = {
  title: "Clover · Galería web",
  description: "Componentes de @clover/ui-web con sus estados.",
};

export default function Disposicion({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO">
      <body className="cl-app">
        <div className="g">
          <header className="g-cab">
            <div className="cl-pila">
              <Logo variante="horizontal_positivo_sinfondo" alto={57} />
              <h1 className="cl-h1">Sistema de diseño</h1>
              <p>
                Sistema de diseño 2026 en web, con todos sus estados. Los datos son de ejemplo: moto Yamaha MT-03 2027, rifador Motos del
                Valle S.A.S. y compradora Laura Restrepo.
              </p>
            </div>
          </header>
          <nav className="g-indice" aria-label="Índice">
            {secciones.map((s) => (
              <a key={s.id} href={`/#${s.id}`}>
                {s.titulo}
              </a>
            ))}
            <span className="g-indice__extra">
              <a href="/pantallas">Pantallas</a>
              <a href="/panel">Panel</a>
              <a href="/avanzados">Avanzados</a>
            </span>
          </nav>
          {children}
        </div>
      </body>
    </html>
  );
}
