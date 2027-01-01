/** «Lo aprendido de todos»: cómo le fue anoche frente al orden de hoy, y la prueba con una parte de las personas. */
import { Etiqueta } from "@clover/ui-web";
import type { AprendidoDeTodos, PruebaOrden } from "@/datos/tipos/servidor";
import { fecha, numero, porcentaje } from "@/locales/formato";
import { BotonEnlace } from "@/locales/marco";

export const de100 = (pb: number) => (pb / 100).toLocaleString("es-CO", { maximumFractionDigits: 1 });
const de = (pb: number) => String(Math.round(pb / 100));
const parte = (v: number | undefined) => (v === undefined ? "—" : porcentaje(v / 100, 1));

function Barra({ nombre, pb, gris }: { nombre: string; pb: number; gris?: boolean }) {
  return (
    <div className="pn-apr__barra">
      <span>{nombre}</span>
      <span className={gris ? "is-gris" : undefined} aria-hidden="true">
        <i style={{ width: `${Math.min(100, pb / 100)}%` }} />
      </span>
      <b>{de(pb)} de 100</b>
    </div>
  );
}

export function TarjetaAprendido({
  aprendido: a, prueba, dias, partePb, probar, apagar, otraEnCurso,
}: {
  aprendido: AprendidoDeTodos;
  /** La que está encendida, si es la de lo aprendido. */
  prueba?: PruebaOrden;
  dias: number;
  partePb: number;
  /** Sin él, no puede pedirla o ya está pedida. */
  probar?: string;
  apagar?: string;
  otraEnCurso?: boolean;
}) {
  const ultima = a.noches[0];
  const faltan = !prueba && a.estado === "faltan_datos";
  const estado = prueba
    ? { tono: "activa" as const, texto: prueba.dia ? `Encendido · día ${prueba.dia} de ${dias}` : "Encendido" }
    : { faltan_datos: { tono: "neutra" as const, texto: "Faltan datos" }, sin_mejora: { tono: "neutra" as const, texto: "Sin diferencia clara" }, listo: { tono: "exito" as const, texto: "Listo para probar" } }[a.estado];
  const pie = prueba
    ? `Le sale a ${de100(prueba.partePb)} de cada 100 personas. Termina el ${fecha(prueba.termina)}. Si una noche pierde el examen, vuelve solo el orden de hoy.`
    : a.estado !== "listo"
      ? "Mientras tanto todo sale con el orden de hoy. No tienes que hacer nada."
      : otraEnCurso
        ? "Hay otra prueba en curso. Cuando termine, puedes probar esto."
        : `Lo aprueba otra persona. Dura ${numero(dias)} días y se apaga sola. A los demás les sale el orden de hoy.`;
  return (
    <section className="pn-tarjeta pn-apr" aria-labelledby="ds-aprendido">
      <div className="pn-tarjeta__cabeza">
        <div className="pn-apr__titulo">
          <h2 className="cl-h3" id="ds-aprendido">
            Lo aprendido de todos
          </h2>
          <p>Cada noche mira qué videos le gustaron a la gente y se pone a prueba con los del último día.</p>
        </div>
        <Etiqueta tono={estado.tono}>{estado.texto}</Etiqueta>
      </div>
      {faltan ? (
        <div className="pn-apr__cuerpo">
          <div className="pn-apr__faltan">
            <span>Personas que vieron videos ayer</span>
            <b>
              {numero(a.personasAyer)} de {numero(a.minimo)}
            </b>
          </div>
          <span className="pn-apr__sola" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (a.personasAyer / Math.max(1, a.minimo)) * 100)}%` }} />
          </span>
          <p>{a.personasAyer < a.minimo ? `Con menos de ${numero(a.minimo)} personas el examen no dice nada seguro, así que no se hace.` : "Ya hay suficientes personas para el examen de esta noche."}</p>
        </div>
      ) : (
        ultima && (
          <div className="pn-apr__cuerpo">
            <h3>Examen de anoche · {numero(ultima.personas)} personas</h3>
            <Barra nombre="Como ordena hoy" pb={ultima.hoyPb} gris />
            <Barra nombre="Con lo aprendido" pb={ultima.aprendidoPb} />
            <p>Entre dos videos que vio la misma persona, cuántas veces puso primero el que más le gustó.</p>
          </div>
        )
      )}
      {prueba ? (
        <table className="cl-tabla cl-tabla--estatica">
          <caption className="cl-solo-lector">El orden de hoy frente a lo aprendido de todos</caption>
          <thead>
            <tr>
              <th scope="col">En la prueba</th>
              <th scope="col" className="cl-tabla__num">
                Hoy
              </th>
              <th scope="col" className="cl-tabla__num">
                Con lo aprendido
              </th>
              <th scope="col">Resultado</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <b>Personas</b>
              </td>
              <td className="cl-tabla__num">{numero(prueba.personas.hoy)}</td>
              <td className="cl-tabla__num">{numero(prueba.personas.prueba)}</td>
              <td />
            </tr>
            {prueba.medidas.map((m) => (
              <tr key={m.nombre}>
                <td>
                  <b>{m.nombre}</b>
                </td>
                <td className="cl-tabla__num">{parte(m.hoyPb)}</td>
                <td className="cl-tabla__num">{parte(m.pruebaPb)}</td>
                <td className={m.lectura === "peor" ? "pn-rojo" : undefined}>{m.lectura === "mejor" ? <Etiqueta tono="exito">Mejor</Etiqueta> : { peor: "Peor", igual: "Sin diferencia clara", faltan_datos: "Faltan datos" }[m.lectura]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        !faltan && (
          <table className="cl-tabla cl-tabla--estatica">
            <caption className="cl-solo-lector">Cómo le fue en las últimas noches</caption>
            <thead>
              <tr>
                <th scope="col">Últimas noches</th>
                <th scope="col" className="cl-tabla__num">
                  Hoy
                </th>
                <th scope="col" className="cl-tabla__num">
                  Aprendido
                </th>
                <th scope="col" className="cl-tabla__num">
                  Personas
                </th>
                <th scope="col">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {a.noches.map((n) => (
                <tr key={n.fecha}>
                  <td>
                    <b>{fecha(n.fecha)}</b>
                  </td>
                  <td className="cl-tabla__num">{de(n.hoyPb)}</td>
                  <td className="cl-tabla__num">{de(n.aprendidoPb)}</td>
                  <td className="cl-tabla__num">{numero(n.personas)}</td>
                  <td>{n.gana ? <Etiqueta tono="exito">Gana</Etiqueta> : "Sin diferencia clara"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      )}
      <div className="pn-apr__pie">
        <p>{pie}</p>
        {prueba
          ? apagar && (
              <BotonEnlace href={apagar} scroll={false}>
                Apagar
              </BotonEnlace>
            )
          : probar && (
              <BotonEnlace tono="aprobar" href={probar} scroll={false}>
                Probar con {de100(partePb)} de cada 100
              </BotonEnlace>
            )}
      </div>
    </section>
  );
}
