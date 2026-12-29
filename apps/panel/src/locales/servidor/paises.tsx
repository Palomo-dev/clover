/** Configuración · Países: moneda, idioma de los textos legales y autoridad de cada uno. */
import type { Resultado } from "@/datos/tipos/comun";
import type { Pais } from "@/datos/tipos/servidor";
import { DetalleVacio } from "@/locales/estados";
import { numero } from "@/locales/formato";
import { BotonEnlace, EnlaceTexto } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";

export const IDIOMA: Record<string, string> = { es: "Español", en: "Inglés", pt: "Portugués" };

/** A dónde salen los avisos del sorteo. Hoy solo Colombia los manda. */
export interface CorreoAutoridad {
  correo?: string;
  /** Hay un cambio esperando a otra persona. */
  pendiente: boolean;
  hrefCambiar?: string;
}

export function TablaPaises({ r, correo, hrefCambiar, hrefVer }: { r: Resultado<Pais[]>; correo?: CorreoAutoridad; hrefCambiar?: (codigo: string) => string; hrefVer: (codigo: string) => string }) {
  if (!r.ok) return <DetalleVacio titulo="No pudimos cargar los países" texto={r.mensaje} />;
  const filas = [...r.valor].sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre, "es"));
  return (
    <section className="pn-tarjeta" aria-labelledby="t-paises">
      <div className="pn-tarjeta__cabeza">
        <h2 className="cl-h3" id="t-paises">
          Países
        </h2>
      </div>
      <table className="cl-tabla cl-tabla--estatica">
        <caption className="cl-solo-lector">Países, primero los activos. «Piden aviso» cuenta a quienes pidieron «Avísame cuando abran»</caption>
        <thead>
          <tr>
            <th scope="col">País</th>
            <th scope="col">Moneda</th>
            <th scope="col">Textos legales en</th>
            <th scope="col">Autoridad</th>
            <th scope="col">Estado</th>
            <th scope="col" className="cl-tabla__num">Piden aviso</th>
            {hrefCambiar && (
              <th scope="col">
                <span className="cl-oculto">Acción</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {filas.map((p) => (
            <tr key={p.codigo}>
              <td>
                <span className="cl-tabla__principal">{p.nombre}</span>
                <span className="cl-tabla__sub">{p.indicativo}</span>
              </td>
              <td>{`${p.moneda} · ${p.simbolo}`}</td>
              <td>{IDIOMA[p.idiomaLegal] ?? p.idiomaLegal}</td>
              <td>
                {p.autoridad ?? "Sin definir"}
                {p.codigo === "CO" && correo && (
                  <span className="cl-tabla__sub">
                    {correo.correo || "Falta el correo para los avisos"}
                    {!correo.correo && p.avisosGuardados ? ` · ${p.avisosGuardados === 1 ? "1 guardado" : `${p.avisosGuardados} guardados`}` : ""}
                    {correo.pendiente ? " · con un cambio en curso" : ""}
                    {correo.hrefCambiar && !correo.pendiente && (
                      <>
                        {" · "}
                        <EnlaceTexto href={correo.hrefCambiar}>
                          {correo.correo ? "Cambiar" : "Agregar"}
                          <span className="cl-solo-lector"> el correo de la autoridad</span>
                        </EnlaceTexto>
                      </>
                    )}
                  </span>
                )}
              </td>
              <td>
                <Etiq texto={p.activo ? "Activo" : "Sin abrir"} tono={p.activo ? "exito" : "neutra"} />
                <span className="cl-tabla__sub">
                  <EnlaceTexto href={hrefVer(p.codigo)}>
                    {p.activo ? "Sus textos" : "Qué le falta"}
                    <span className="cl-solo-lector">{`, ${p.nombre}`}</span>
                  </EnlaceTexto>
                </span>
              </td>
              <td className="cl-tabla__num">{p.activo ? <span className="pn-tenue">Ya abrió</span> : numero(p.interesados)}</td>
              {hrefCambiar && (
                <td>
                  {p.pendiente ? (
                    <span className="pn-tenue">Con un cambio en curso</span>
                  ) : (
                    <BotonEnlace compacto href={hrefCambiar(p.codigo)} aria-label={`Cambiar ${p.nombre}`}>
                      Cambiar
                    </BotonEnlace>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
