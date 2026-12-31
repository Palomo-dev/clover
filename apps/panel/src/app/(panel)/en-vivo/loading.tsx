import { Hueso } from "@/locales/estados";
import { Pagina } from "@/locales/marco";

export default function Cargando() {
  return (
    <Pagina titulo="En vivo" descripcion={<Hueso ancho="240px" alto={14} />}>
      <p className="cl-solo-lector" role="status">
        Cargando los en vivos…
      </p>
      <div className="pn-pila pn-vivos" aria-hidden="true">
        <div className="pn-vivos__rejilla">
          {[0, 1, 2].map((i) => (
            <Hueso key={i} ancho="100%" alto={400} radio={24} />
          ))}
        </div>
        <Hueso ancho="100%" alto={240} radio={24} />
      </div>
    </Pagina>
  );
}
