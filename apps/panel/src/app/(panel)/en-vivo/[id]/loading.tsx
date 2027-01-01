import { AreaPanel } from "@clover/ui-web";
import { Hueso } from "@/locales/estados";

export default function Cargando() {
  return (
    <AreaPanel id="contenido" tabIndex={-1} className="pn-escena">
      <div className="cl-negativo pn-escena__todo pn-sala">
        <p className="cl-solo-lector" role="status">
          Cargando el en vivo…
        </p>
        <div aria-hidden="true">
          <Hueso ancho="320px" alto={40} radio={12} />
          <Hueso ancho="200px" alto={14} arriba={10} />
          <div className="pn-sala__rejilla pn-sala__espera">
            <Hueso ancho="100%" alto={480} radio={24} />
            <Hueso ancho="100%" alto={480} radio={24} />
          </div>
        </div>
      </div>
    </AreaPanel>
  );
}
