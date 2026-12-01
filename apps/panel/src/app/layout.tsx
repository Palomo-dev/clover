import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@clover/ui-web/estilos.css";
import "@/locales/estilos/panel.css";
import "@/locales/estilos/codigo.css";

export const metadata: Metadata = {
  title: { default: "Clover · Panel", template: "%s · Clover · Panel" },
  description: "Panel de administración de Clover.",
  robots: { index: false, follow: false },
};

export default function Raiz({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO">
      <body className="cl-app">{children}</body>
    </html>
  );
}
