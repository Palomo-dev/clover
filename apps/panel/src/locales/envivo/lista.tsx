/** La lista de En vivo: una tarjeta por cada uno al aire y la tabla «Hoy». */
import type { FilaEnVivo } from "@/datos/tipos/servidor";
import { Icono } from "@/locales/Icono";
import { BotonEnlace, EnlaceQuieto } from "@/locales/marco";
import { Cuadro } from "./piezas";
import { comoVa, cuandoSale, lleva, textoReportes } from "./textos";
import { VideoVivo } from "./VideoVivo";

/** Más de tres videos a la vez pesan demasiado: los demás muestran la foto del premio. */
export const VIDEOS_A_LA_VEZ = 3;

export function TarjetaVivo({ f, video, ahora, hrefCortar }: { f: FilaEnVivo; video?: string | undefined; ahora: string; /** Sin él, la persona no puede cortar. */ hrefCortar?: string | undefined }) {
  return (
    <article className="pn-vivo" aria-label={`En vivo de ${f.rifador}`}>
      <Cuadro f={f} ancho={800}>
        {video && <VideoVivo fuente={video} etiqueta={`Video de ${f.rifador}, en silencio`} />}
      </Cuadro>
      <div className="pn-vivo__cuerpo">
        <h2>{f.rifador}</h2>
        <p className="pn-tenue">{[f.premio, f.inicio ? lleva(f.inicio, ahora) : ""].filter(Boolean).join(" · ")}</p>
        <p className={`pn-vivo__franja${f.reportes > 0 ? " is-mal" : ""}`}>
          <Icono nombre={f.reportes > 0 ? "alerta" : "check-circulo"} tam={20} />
          {textoReportes(f)}
        </p>
        <div className="pn-vivo__botones">
          <BotonEnlace tono="negro" href={`/en-vivo/${f.id}`} aria-label={`Entrar al en vivo de ${f.rifador}`}>
            Entrar al en vivo
          </BotonEnlace>
          {hrefCortar && (
            <BotonEnlace href={hrefCortar} aria-label={`Cortar el en vivo de ${f.rifador}`}>
              Cortar
            </BotonEnlace>
          )}
        </div>
      </div>
    </article>
  );
}

export function TablaHoy({ filas, ahora }: { filas: FilaEnVivo[]; ahora: string }) {
  return (
    <section className="pn-vivo-hoy" aria-labelledby="vivo-hoy">
      <h2 id="vivo-hoy">Hoy</h2>
      {filas.length === 0 ? (
        <p className="pn-tenue">No hay más en vivos hoy.</p>
      ) : (
        <div className="pn-vivo-hoy__tabla">
          <table>
            <caption className="cl-solo-lector">En vivos de hoy</caption>
            <thead>
              <tr>
                <th scope="col">Rifa</th>
                <th scope="col">Quién sale</th>
                <th scope="col">Cuándo</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id}>
                  <th scope="row">
                    <EnlaceQuieto href={`/en-vivo/${f.id}`}>
                      {f.premio} · {f.rifa}
                    </EnlaceQuieto>
                  </th>
                  <td>{f.rifador}</td>
                  <td>{cuandoSale(f, ahora)}</td>
                  <td>{comoVa(f)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
