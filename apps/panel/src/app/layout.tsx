import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@clover/ui-web/estilos.css";
import "@/locales/estilos/panel.css";
import "@/locales/estilos/operacion.css";
import "@/locales/estilos/sorteos.css";
import "@/locales/estilos/dinero.css";
import "@/locales/estilos/casos.css";
import "@/locales/estilos/videos.css";
import "@/locales/estilos/asistente.css";
import "@/locales/estilos/control.css";
import "@/locales/estilos/servidor.css";
import "@/locales/estilos/envivo.css";

export const metadata: Metadata = {
  title: { default: "Clover · Panel", template: "%s · Clover · Panel" },
  description: "Panel de administración de Clover.",
  robots: { index: false, follow: false },
};

export default function Raiz({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO">
      <body className="cl-app" data-cl-tema="panel">{children}</body>
    </html>
  );
}
