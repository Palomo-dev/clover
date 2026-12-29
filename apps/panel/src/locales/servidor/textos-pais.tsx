/** Configuración · Países: qué le falta a uno para abrir y sus textos legales. */
import type { Resultado } from "@/datos/tipos/comun";
import type { Pais, TextoPais } from "@/datos/tipos/servidor";
import { DetalleVacio } from "@/locales/estados";
import { fecha } from "@/locales/formato";
import { BotonEnlace } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { IDIOMA } from "./paises";

export function TextosDePais({ pais, r, hrefCargar, hrefVer }: { pais: Pais; r: Resultado<TextoPais[]>; hrefCargar?: string; hrefVer: (id: string) => string }) {
  if (!r.ok) return <DetalleVacio titulo="No pudimos cargar los textos" texto={r.mensaje} />;
  return (
    <section className="pn-tarjeta" aria-labelledby="t-textos-pais">
      <div className="pn-tarjeta__cabeza">
        <h2 className="cl-h3" id="t-textos-pais">
          {pais.activo ? `${pais.nombre}: lo que está al día` : `Qué le falta a ${pais.nombre} para abrir`}
        </h2>
        {hrefCargar && (
          <BotonEnlace compacto href={hrefCargar}>
            Cargar un texto
          </BotonEnlace>
        )}
      </div>
      <table className="cl-tabla cl-tabla--estatica">
        <caption className="cl-solo-lector">Lo que necesita {pais.nombre}</caption>
        <tbody>
          {pais.queFalta.map((f) => (
            <tr key={f.clave}>
              <td>{f.texto}</td>
              <td>
                <Etiq texto={f.listo ? "Listo" : "Falta"} tono={f.listo ? "exito" : "neutra"} {...(f.listo ? { icono: "check" as const } : {})} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {r.valor.length > 0 && (
        <table className="cl-tabla cl-tabla--estatica">
          <caption className="cl-solo-lector">Textos legales de {pais.nombre}</caption>
          <thead>
            <tr>
              <th scope="col">Texto</th>
              <th scope="col">Idioma</th>
              <th scope="col">Vale desde</th>
              <th scope="col">Estado</th>
              <th scope="col">
                <span className="cl-oculto">Acción</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {r.valor.map((t) => (
              <tr key={t.id}>
                <td>
                  <span className="cl-tabla__principal">{t.nombre}</span>
                  <span className="cl-tabla__sub">{`Versión ${t.version}`}</span>
                </td>
                <td>
                  {IDIOMA[t.idioma] ?? t.idioma}
                  {!t.vale && <span className="cl-tabla__sub">Traducción para leer</span>}
                </td>
                <td>{fecha(`${t.desde}T12:00:00-05:00`)}</td>
                <td>
                  <Etiq texto={t.publicado ? "Publicado" : "Espera la revisión"} tono={t.publicado ? "exito" : "activa"} />
                  <span className="cl-tabla__sub">{t.revisado ? `Lo revisó ${t.abogado ?? "un abogado"}` : "Sin revisar por un abogado"}</span>
                </td>
                <td>
                  <BotonEnlace compacto href={hrefVer(t.id)} aria-label={`Leer ${t.nombre} en ${IDIOMA[t.idioma] ?? t.idioma}, versión ${t.version}`}>
                    {t.puedoRevisar && hrefCargar ? "Leer y publicar" : "Leer"}
                  </BotonEnlace>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** El texto completo, para leerlo antes de publicarlo. */
export function LecturaTexto({ t }: { t: TextoPais }) {
  return (
    <div className="pn-cuerpo">
      <h3 className="cl-h4">{t.titulo}</h3>
      {[...t.corto, ...t.puntos].map((p, i) => (
        <p key={i}>
          <b>{p.titulo}</b> {p.texto}
        </p>
      ))}
    </div>
  );
}
