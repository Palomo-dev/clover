/** Descubrir con otros pesos, probado unos días con una parte de las personas: cómo va frente a las demás. */
import { CLAVES_PESO, NOMBRE_PESO, type PruebaOrden } from "@/datos/tipos/servidor";
import { fechaHora, numero, porcentaje } from "@/locales/formato";
import { BotonEnlace, EnlaceTexto } from "@/locales/marco";

const LECTURA = { mejor: "Mejor", peor: "Peor", igual: "Sin diferencia clara", faltan_datos: "Faltan datos" } as const;
const FIN = { tiempo: "Cumplió su tiempo", equipo: "La terminó el equipo", cambio_de_pesos: "Cambiaron los pesos de todos" } as const;
const pb = (v: number | undefined) => (v === undefined ? "—" : porcentaje(v / 100, 1));

export function TarjetaPrueba({ prueba, terminar, usar }: { prueba: PruebaOrden; /** Sin él, no puede terminarla. */ terminar?: string; /** Lleva estos pesos al formulario. */ usar?: string }) {
  const { personas, activa } = prueba;
  const cambios = CLAVES_PESO.filter((k) => prueba.pesos[k] !== prueba.pesosDeHoy[k]);
  const faltan = Math.min(personas.hoy, personas.prueba) < prueba.minimo;
  return (
    <section className="pn-tarjeta" aria-labelledby="ds-prueba">
      <div className="pn-tarjeta__cabeza">
        <h2 className="cl-h3" id="ds-prueba">
          {activa ? `En prueba con el ${porcentaje(prueba.partePb / 100)} de las personas` : "La última prueba"}
        </h2>
        {activa && terminar && (
          <BotonEnlace compacto href={terminar} scroll={false}>
            Terminar la prueba
          </BotonEnlace>
        )}
        {!activa && usar && <EnlaceTexto href={usar}>Usar estos pesos</EnlaceTexto>}
      </div>
      <p className="pn-ct-pie">
        {prueba.conLoAprendido ? "Lo aprendido de todos" : cambios.map((k) => `${NOMBRE_PESO[k]}: de ${prueba.pesosDeHoy[k]} a ${prueba.pesos[k]}`).join(" · ")}.{" "}
        {activa ? `Termina sola el ${fechaHora(prueba.termina)}.` : `${prueba.motivoFin ? FIN[prueba.motivoFin] : "Terminó"} el ${fechaHora(prueba.termino ?? prueba.termina)}.`}
      </p>
      <table className="cl-tabla cl-tabla--estatica">
        <caption className="cl-solo-lector">{prueba.conLoAprendido ? "El orden de hoy frente a lo aprendido de todos" : "Los pesos de hoy frente a los de la prueba"}</caption>
        <thead>
          <tr>
            <th scope="col">Medida</th>
            <th scope="col" className="cl-tabla__num">
              {prueba.conLoAprendido ? "Con el orden de hoy" : "Con los de hoy"}
            </th>
            <th scope="col" className="cl-tabla__num">
              {prueba.conLoAprendido ? "Con lo aprendido" : "Con los de la prueba"}
            </th>
            <th scope="col">Resultado</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Personas</td>
            <td className="cl-tabla__num">{numero(personas.hoy)}</td>
            <td className="cl-tabla__num">{numero(personas.prueba)}</td>
            <td />
          </tr>
          {prueba.medidas.map((m) => (
            <tr key={m.nombre}>
              <td>{m.nombre}</td>
              <td className="cl-tabla__num">{pb(m.hoyPb)}</td>
              <td className="cl-tabla__num">{pb(m.pruebaPb)}</td>
              <td className={m.lectura === "peor" ? "pn-rojo" : m.lectura === "mejor" ? undefined : "pn-tenue"}>{m.lectura === "mejor" ? <b>{LECTURA.mejor}</b> : LECTURA[m.lectura]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pn-ct-pie">
        {faltan ? `Para comparar se necesitan al menos ${numero(prueba.minimo)} personas de cada lado. ` : ""}
        {activa ? "Al terminar, a todos les salen los pesos de hoy y se borra quién estuvo en la prueba." : ""}
      </p>
    </section>
  );
}
