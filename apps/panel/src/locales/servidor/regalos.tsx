/** Piezas de los regalos: cada persona que ganó con su prueba, cómo se eligió y la comprobación. */
import { Bloque, Cifra, Datos, ListaReglas, Pliegue, SeccionDetalle } from "@clover/ui-web";
import type { ComprobacionRegalo, DetalleRegalo, GanadorRegalo, MetricasRegalos } from "@/datos/tipos/servidor";
import { fechaHora, numero, pesos } from "@/locales/formato";
import { BotonEnlace, EnlaceTexto } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { hrefArchivo } from "./rifas";

const TERMINO: Record<string, "exito" | "neutra" | "alerta"> = { recibido: "exito", confirmado: "exito", cumplido: "exito", cerrado: "exito", atrasado: "alerta", por_aclarar: "alerta" };

function Ganador({ g, con, puede }: { g: GanadorRegalo; con: (accion: string, extra?: Record<string, string>) => string; puede: boolean }) {
  const a = g.acciones;
  const ir = (accion: string) => con(accion, { ganador: g.id });
  const prueba = g.pruebas[0]; // llegan de la más nueva a la más vieja
  // Una sola acción principal por persona: primero la prueba, luego el reclamo y al final el plazo.
  const principal = a.revisarPrueba ? "pedir-prueba" : a.resolver ? "resolver" : a.ultimoPlazo ? "plazo" : "";
  const tono = (accion: string) => (accion === principal ? "negro" : "blanco");
  return (
    <SeccionDetalle titulo={g.alias} accion={<Etiq texto={g.persona?.motivo ?? g.estadoTexto} tono={g.persona ? "alerta" : (TERMINO[g.estado] ?? "neutra")} />}>
      <Datos
        filas={[
          { etiqueta: "Puesto", valor: numero(g.puesto), ...(g.suplente ? { nota: "Entró en lugar de otra persona" } : {}) },
          { etiqueta: "Boleto", valor: g.boleto },
          { etiqueta: "Sus datos", valor: g.datos ?? "Todavía no los deja" },
          ...(g.entregarHasta ? [{ etiqueta: "Entregar antes de", valor: fechaHora(g.entregarHasta), ...(g.diasAtraso > 0 ? { nota: `${numero(g.diasAtraso)} ${g.diasAtraso === 1 ? "día" : "días"} de atraso` } : {}) }] : []),
          ...(g.enviado ? [{ etiqueta: "Lo envió", valor: fechaHora(g.enviado) }] : []),
          ...(g.decision ? [{ etiqueta: "Se decidió", valor: g.decision }] : []),
        ]}
      />
      {g.reclamo && (
        <ul className="pn-dichos pn-tras-datos" role="list">
          <li>
            <div>
              <span>
                <b>{g.alias}</b> <span className="pn-tenue">· {g.reclamo.motivo}</span>
              </span>
              {g.reclamo.cuando && <time dateTime={g.reclamo.cuando}>{fechaHora(g.reclamo.cuando)}</time>}
            </div>
            {g.reclamo.detalle && <p>«{g.reclamo.detalle}»</p>}
          </li>
          {g.reclamo.informacion.map((i) => (
            <li key={i.id}>
              <div>
                <span>
                  <b>{g.alias}</b> <span className="pn-tenue">· Agregó información</span>
                </span>
                {i.cuando && <time dateTime={i.cuando}>{fechaHora(i.cuando)}</time>}
              </div>
              {i.texto && <p>«{i.texto}»</p>}
              {i.archivo && (
                <p>
                  <a className="cl-enlace" href={hrefArchivo(i.archivo)} target="_blank" rel="noopener noreferrer">
                    Ver la foto
                  </a>
                </p>
              )}
            </li>
          ))}
          <li>
            <div>
              <b>El rifador</b>
            </div>
            <p>{g.reclamo.respuesta ? `«${g.reclamo.respuesta}»` : "Todavía no responde."}</p>
          </li>
        </ul>
      )}
      {prueba && (
        <>
          <ListaReglas
            className="pn-tras-datos"
            reglas={prueba.chequeos.map((c) => ({ clave: c.codigo, texto: c.texto, estado: c.cumple ? ("cumple" as const) : ("no-cumple" as const) }))}
          />
          <p className="pn-enlaces pn-tras-lista">
            <a className="cl-enlace" href={hrefArchivo(prueba.archivo)} target="_blank" rel="noopener noreferrer">
              Ver la prueba
            </a>
            {prueba.subida && <span className="pn-tenue">Subida el {fechaHora(prueba.subida)}</span>}
          </p>
        </>
      )}
      {puede && (a.resolver || a.revisarPrueba || a.ultimoPlazo || a.sancionar || a.levantarFreno || a.escribir) && (
        <div className="pn-grupo-botones pn-tras-lista">
          {a.resolver && (
            <BotonEnlace compacto tono={tono("resolver")} href={ir("resolver")}>
              Resolver
            </BotonEnlace>
          )}
          {a.revisarPrueba && (
            <>
              <BotonEnlace compacto tono={tono("pedir-prueba")} href={ir("pedir-prueba")}>
                Pedir otra prueba
              </BotonEnlace>
              <BotonEnlace compacto href={ir("aceptar-prueba")}>
                Aceptar esta
              </BotonEnlace>
            </>
          )}
          {a.ultimoPlazo && (
            <BotonEnlace compacto tono={tono("plazo")} href={ir("plazo")}>
              Dar un último plazo
            </BotonEnlace>
          )}
          {a.levantarFreno && (
            <BotonEnlace compacto href={ir("levantar")}>
              Levantar el freno
            </BotonEnlace>
          )}
          {a.escribir && (
            <BotonEnlace compacto href={ir("escribir")}>
              Escribir al rifador
            </BotonEnlace>
          )}
          {a.sancionar && (
            <BotonEnlace compacto tono="rechazar" href={ir("sancionar")}>
              Proponer una sanción
            </BotonEnlace>
          )}
        </div>
      )}
    </SeccionDetalle>
  );
}

export function SeccionesRegalo({ d, con }: { d: DetalleRegalo; con: (accion: string, extra?: Record<string, string>) => string }) {
  const espera = d.ganadores.filter((g) => g.persona);
  const resto = d.ganadores.filter((g) => !g.persona);
  const fuera = d.porFuera;
  return (
    <>
      {d.ganadores.length === 0 && d.estado !== "cancelado" && (
        <SeccionDetalle>
          <Cifra etiqueta="Participan hoy" valor={numero(d.participan)} detalle="Una oportunidad por persona" />
        </SeccionDetalle>
      )}
      {espera.map((g) => (
        <Ganador key={g.id} g={g} con={con} puede={d.puede} />
      ))}
      {resto.length > 0 &&
        (espera.length > 0 ? (
          <SeccionDetalle>
            <Pliegue icono="usuarios" titulo={resto.length === 1 ? "1 persona más ganó" : `${resto.length} personas más ganaron`} detalle="Van sin novedad">
              {resto.map((g) => (
                <Ganador key={g.id} g={g} con={con} puede={d.puede} />
              ))}
            </Pliegue>
          </SeccionDetalle>
        ) : (
          resto.map((g) => <Ganador key={g.id} g={g} con={con} puede={d.puede} />)
        ))}
      <SeccionDetalle titulo="El regalo" accion={<EnlaceTexto href={`/rifas?id=${d.rifa}`}>Abrir la rifa</EnlaceTexto>}>
        <Datos
          filas={[
            { etiqueta: "Cada uno", valor: pesos(d.valor) },
            { etiqueta: "Cuántos", valor: numero(d.cantidad) },
            { etiqueta: "En total", valor: pesos(d.total), nota: "Lo paga el rifador, directo a quien gana" },
            { etiqueta: "Rifador", valor: d.rifador },
          ]}
        />
      </SeccionDetalle>
      <SeccionDetalle titulo={d.elegidos ? "Cómo se eligió" : "Quiénes participan"} {...(d.elegidos ? { accion: <EnlaceTexto href={con("comprobar")}>Comprobar</EnlaceTexto> } : {})}>
        <Datos
          filas={[
            { etiqueta: "Participan", valor: numero(d.participan) },
            { etiqueta: "Por fuera", valor: `${numero(fuera.rifadorYEquipo)} del rifador y su equipo`, nota: [
                `${numero(fuera.mismaCuenta)} con la misma cuenta`,
                `${numero(fuera.mismaPersona)} repetidas`,
                `${numero(fuera.mismaDireccion)} ${fuera.mismaDireccion === 1 ? "comparte" : "comparten"} dirección con el rifador`,
                ...(fuera.otros > 0 ? [`${numero(fuera.otros)} por otro motivo`] : []),
              ].join(" · ") },
            ...(d.listaCerrada ? [{ etiqueta: "Lista cerrada", valor: fechaHora(d.listaCerrada) }] : []),
            ...(d.elegidos ? [{ etiqueta: "Se eligió", valor: fechaHora(d.elegidos) }] : d.elegir ? [{ etiqueta: "Se elige", valor: fechaHora(d.elegir) }] : []),
          ]}
        />
      </SeccionDetalle>
      {d.compromiso && (
        <SeccionDetalle>
          <Pliegue icono="firma" titulo="Lo que firmó el rifador" {...(d.compromiso.cuando ? { detalle: fechaHora(d.compromiso.cuando) } : {})}>
            <p>{d.compromiso.texto}</p>
          </Pliegue>
        </SeccionDetalle>
      )}
    </>
  );
}

export function Metricas({ m }: { m: MetricasRegalos }) {
  const pct = (x: { cuantos: number; de: number }) => (x.de === 0 ? "Sin datos" : `${Math.round((x.cuantos / x.de) * 100)} %`);
  return (
    <div className="pn-cifras pn-cifras--media">
      <Cifra etiqueta="Regalos del mes" valor={numero(m.regalos)} detalle={`${numero(m.personas)} ${m.personas === 1 ? "persona ganó" : "personas ganaron"}`} />
      <Cifra etiqueta="Entregados a tiempo" valor={pct(m.aTiempo)} detalle={`${numero(m.aTiempo.cuantos)} de ${numero(m.aTiempo.de)}`} />
      <Cifra etiqueta="Se cerraron solos" valor={pct(m.sinIntervenir)} detalle={`${numero(m.sinIntervenir.cuantos)} de ${numero(m.sinIntervenir.de)}`} />
      <Cifra etiqueta="Valor entregado" valor={pesos(m.valorEntregado)} detalle="Directo de los rifadores" />
    </div>
  );
}

/** «La cuenta da lo mismo»: el servidor repite la elección con el mismo número al azar. */
export function Comprobacion({ c }: { c: ComprobacionRegalo }) {
  return (
    <div className="pn-comprobacion">
      <Bloque tono={c.coincide ? "trebol" : "negro"} aria-label="Resultado">
        <p className="pn-panorama__pie">{c.coincide === null ? "Todavía no se puede comprobar" : c.coincide ? "La cuenta da lo mismo" : "La cuenta no coincide"}</p>
        <p className="pn-panorama__cifra">
          <b>{c.elegidos.map((e) => e.puesto).join(" · ") || "Sin elegir"}</b>
        </p>
        <p className="pn-panorama__pie">{c.elegidos.map((e) => e.alias).join(", ")}</p>
      </Bloque>
      <ol className="pn-pasos-cuenta">
        {c.pasos.map((x) => (
          <li key={x.titulo}>
            <b>{x.titulo}</b>
            <p>{x.detalle}</p>
          </li>
        ))}
      </ol>
      <Datos columnas={1} filas={c.datos.map((x) => ({ etiqueta: x.etiqueta, valor: <span className="pn-parte">{x.valor}</span> }))} />
    </div>
  );
}
