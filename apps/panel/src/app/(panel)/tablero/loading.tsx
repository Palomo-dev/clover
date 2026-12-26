import { Hueso } from "@/locales/estados";
import { Pagina } from "@/locales/marco";

/** A2 · Tablero cargando, con la forma que tendrá. */
export default function Cargando() {
  return (
    <Pagina titulo="Tablero" marcas={<Hueso ancho="110px" alto={24} radio={999} />}>
      <p className="cl-solo-lector" role="status">
        Cargando los pendientes…
      </p>
      <div className="pn-tablero" aria-hidden="true">
        <div className="pn-cifras">
          {["Vencen hoy", "Pendientes", "Sorteos de hoy", "Alertas abiertas"].map((x) => (
            <div className="cl-cifra" key={x}>
              <Hueso ancho="50%" alto={14} />
              <Hueso ancho="72px" alto={40} radio={12} arriba={10} />
              <Hueso ancho="80%" alto={12} arriba={10} />
            </div>
          ))}
        </div>
        <div className="pn-tablero__columnas">
          {[12, 6].map((filas) => (
            <div className="pn-tarjeta" key={filas}>
              <div className="pn-tarjeta__cabeza">
                <Hueso ancho="180px" alto={18} />
              </div>
              {Array.from({ length: filas }, (_, i) => (
                <div className="pn-hueso-fila" key={i}>
                  <div>
                    <Hueso ancho="60%" alto={12} />
                  </div>
                  <Hueso ancho="72px" alto={12} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Pagina>
  );
}
