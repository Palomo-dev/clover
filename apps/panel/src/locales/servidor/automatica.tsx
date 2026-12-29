/** Piezas de «Revisión automática»: la barra de tres partes, las áreas, sus condiciones y los casos. */
import { Bloque, Cifra, Datos, ListaReglas, Pliegue, SeccionDetalle } from "@clover/ui-web";
import type { AreaRevision, CasoRevision, CondicionRevision, DetalleArea, FilaRevisionAutomatica, MinimoArea, ModoRevision, ResumenArea, ResumenRevision } from "@/datos/tipos/automatica";
import type { PedidoAprobacion } from "@/datos/tipos/servidor";
import { fechaHora, hora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonEnlace, EnlaceTexto } from "@/locales/marco";
import { Etiq, NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { EtiquetaColor } from "./Semaforo";

export const NOMBRE_AREA: Record<AreaRevision, string> = { identidad: "Identidad", papeles: "Papeles", videos: "Videos", rifas: "Rifas", fotos: "Fotos" };
const MODO: Record<ResumenArea["estado"], { texto: string; tono: "exito" | "neutra" | "alerta" | "activa" }> = {
  encendida: { texto: "Encendida", tono: "exito" },
  observacion: { texto: "En observación", tono: "neutra" },
  apagada: { texto: "Apagada", tono: "alerta" },
  sin_respuesta: { texto: "Sin respuesta", tono: "activa" },
};
export const EtiquetaArea = ({ estado }: { estado: ResumenArea["estado"] }) => <Etiq texto={MODO[estado].texto} tono={MODO[estado].tono} {...(estado === "encendida" ? { icono: "check" as const } : {})} />;
const NOMBRE_MODO: Record<ModoRevision, string> = { encendida: "encendida", observacion: "en observación", apagada: "apagada" };

/** A dónde se va a decidir según lo que se revisó. */
export function hrefObjeto(objeto: string): string {
  if (objeto.startsWith("RF-")) return `/rifas?id=${objeto}`;
  if (objeto.startsWith("VD-")) return `/videos?pestana=todos&id=${objeto}`;
  return `/perfiles?pestana=todos&id=${objeto}`;
}

export function Partes({ sistema, persona, freno }: { sistema: number; persona: number; freno: number }) {
  const total = sistema + persona + freno;
  if (total === 0) return null;
  const [a, b] = [(sistema / total) * 100, (persona / total) * 100];
  return (
    <svg className="pn-partes" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <rect className="pn-partes__sistema" x="0" y="0" width={a} height="4" />
      <rect className="pn-partes__persona" x={a} y="0" width={b} height="4" />
      <rect className="pn-partes__freno" x={a + b} y="0" width={100 - a - b} height="4" />
    </svg>
  );
}

export function Panorama({ r }: { r: ResumenRevision }) {
  const suma = (k: "persona" | "frenadas" | "soloAnotadas" | "listas") => r.areas.reduce((n, x) => n + x[k], 0);
  const [persona, freno, anotadas] = [suma("persona") + suma("listas"), suma("frenadas"), suma("soloAnotadas")];
  return (
    <Bloque tono="negro" aria-label="Hoy">
      <div className="pn-panorama">
        <p className="pn-panorama__cifra">
          <b>{r.total === 0 ? "0" : `${Math.round(r.porcentaje ?? 0)} %`}</b>
          <span>{r.total === 0 ? "revisiones hoy" : "lo resolvió el sistema"}</span>
        </p>
        <p className="pn-panorama__pie">{r.total === 0 ? "Lo nuevo aparece aquí apenas llegue." : `${numero(r.porElSistema)} de ${numero(r.total)} ${r.total === 1 ? "revisión" : "revisiones"} de hoy`}</p>
      </div>
      {r.total > 0 && (
        <>
          <Partes sistema={r.porElSistema} persona={persona} freno={freno} />
          <ul className="pn-partes__leyenda">
            <li>El sistema: {numero(r.porElSistema)}</li>
            <li className="is-persona">Una persona: {numero(persona)}</li>
            <li className="is-freno">Frenó: {numero(freno)}</li>
          </ul>
        </>
      )}
      {anotadas > 0 && <p className="pn-panorama__pie">{numero(anotadas)} {anotadas === 1 ? "quedó solo anotada" : "quedaron solo anotadas"}: esas áreas están en observación y decide una persona.</p>}
    </Bloque>
  );
}

export function PorArea({ areas, href }: { areas: ResumenArea[]; href: (a: AreaRevision) => string }) {
  return (
    <section className="pn-tarjeta" aria-labelledby="rv-areas">
      <div className="pn-tarjeta__cabeza">
        <h2 className="cl-h3" id="rv-areas">
          Por área
        </h2>
      </div>
      <table className="cl-tabla cl-tabla--estatica">
        <caption className="cl-solo-lector">Lo que pasó hoy en cada área</caption>
        <thead>
          <tr>
            <th scope="col">Área</th>
            <th scope="col">Estado</th>
            <th scope="col" className="cl-tabla__num">El sistema</th>
            <th scope="col" className="cl-tabla__num">Una persona</th>
            <th scope="col" className="cl-tabla__num">Frenó</th>
            <th scope="col">
              <span className="cl-solo-lector">Abrir</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {areas.map((a) => (
            <tr key={a.area}>
              <td>
                <span className="cl-tabla__principal">{a.nombre}</span>
                {a.enEspera > 0 && <span className="cl-tabla__sub">{numero(a.enEspera)} esperando respuesta</span>}
                {a.soloAnotadas > 0 && <span className="cl-tabla__sub">{numero(a.soloAnotadas)} solo {a.soloAnotadas === 1 ? "anotada" : "anotadas"}</span>}
              </td>
              <td>
                <EtiquetaArea estado={a.estado} />
              </td>
              <td className="cl-tabla__num">{numero(a.sistema)}</td>
              <td className="cl-tabla__num">{numero(a.persona + a.listas)}</td>
              <td className="cl-tabla__num">{numero(a.frenadas)}</td>
              <td className="cl-tabla__num">
                <EnlaceTexto href={href(a.area)}>
                  Ver reglas<span className="cl-solo-lector"> de {a.nombre}</span>
                </EnlaceTexto>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function PasaronAUnaPersona({ filas, hrefTodas, href }: { filas: FilaRevisionAutomatica[]; hrefTodas: string; href: (codigo: string) => string }) {
  return (
    <section className="pn-tarjeta" aria-labelledby="rv-persona">
      <div className="pn-tarjeta__cabeza">
        <h2 className="cl-h3" id="rv-persona">
          Lo que pasó a una persona
        </h2>
        <EnlaceTexto href={hrefTodas}>Ver todos los casos</EnlaceTexto>
      </div>
      {filas.length === 0 ? (
        <p className="pn-tarjeta__vacia">Hoy no pasó nada a una persona.</p>
      ) : (
        <table className="cl-tabla cl-tabla--estatica">
          <caption className="cl-solo-lector">Casos de hoy que decide una persona</caption>
          <thead>
            <tr>
              <th scope="col">Hora</th>
              <th scope="col">Qué</th>
              <th scope="col">Por qué</th>
              <th scope="col">Quién</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.codigo}>
                <td>{hora(f.creada)}</td>
                <td>
                  <EnlaceTexto href={href(f.codigo)}>{f.nombre}</EnlaceTexto>
                  <span className="cl-tabla__sub">
                    {f.objeto} · {f.areaNombre}
                  </span>
                </td>
                <td>{f.razon ?? f.accionTexto}</td>
                <td>{f.decididaPor ?? "Sin decidir"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

const FIJAS = [
  ["El sistema nunca rechaza", "Si algo no cumple, decide una persona."],
  ["La primera siempre la ve alguien", "La primera rifa y el primer video de cada rifador."],
  ["Los pagos grandes", "Los aprueban dos personas."],
  ["Una parte, al azar", "Alguien vuelve a mirar lo que aprobó el sistema."],
] as const;
export function ReglasFijas() {
  return (
    <section className="pn-tarjeta" aria-labelledby="rv-fijas">
      <div className="pn-tarjeta__cabeza">
        <h2 className="cl-h3" id="rv-fijas">
          Reglas que no cambian
        </h2>
      </div>
      <dl className="pn-fijas">
        {FIJAS.map(([t, d]) => (
          <div key={t}>
            <dt>{t}</dt>
            <dd>{d}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ───────────────────────────── Un área ─────────────────────────────

const pct = (pb: number) => `${numero(pb / 100)} %`;
export function valorMinimo(m: Pick<MinimoArea, "valor" | "unidad" | "clave">): string {
  if (typeof m.valor === "boolean") return m.valor ? "Sí" : "No";
  if (Array.isArray(m.valor)) return m.valor.length ? m.valor.join(", ") : "Ninguno";
  const n = Number(m.valor);
  if (m.unidad === "pb") return pct(n);
  if (m.unidad === "cop") return `$ ${numero(n)}`;
  if (!Number.isFinite(n) || m.valor === "") return String(m.valor || "Sin definir");
  return m.unidad && !["numero", "entero", "conteo"].includes(m.unidad) ? `${numero(n)} ${m.unidad}` : numero(n);
}
const sinPunto = (s: string) => s.replace(/\.$/, "");

export function AreaCompleta({
  d, pedidos, puede, con,
}: {
  d: DetalleArea;
  pedidos: PedidoAprobacion[];
  puede: { apagar: boolean; encender: boolean; cambiar: boolean };
  con: (accion: string, extra?: Record<string, string>) => string;
}) {
  const u = d.ultimos30;
  const muestra = u.muestraBien + u.muestraErrores;
  const viva = d.modo !== "apagada";
  return (
    <div className="pn-hoja-servidor">
      {d.estado === "sin_respuesta" && (
        <div className="pn-nota pn-nota--fuerte" role="alert">
          <Icono nombre="sin-red" />
          <span>
            <b>No hay respuesta del análisis.</b> Nada se aprobó de más: lo que llegó pasó a la cola de una persona. {numero(d.enEspera)} en espera.
          </span>
          {puede.apagar && (
            <BotonEnlace compacto href={con("reintentar")}>
              Intentar ahora
            </BotonEnlace>
          )}
        </div>
      )}
      <PedidosPendientes pedidos={pedidos} con={con} />
      <div className="pn-cifras pn-cifras--media">
        <Cifra etiqueta="Llegaron hoy" valor={numero(d.llegaron)} detalle={d.modo === "observacion" ? "Todos los decide una persona" : `${numero(d.sistema)} los resolvió el sistema`} />
        <Cifra etiqueta="Una persona" valor={numero(d.persona + d.listas + d.frenadas)} detalle={d.frenadas > 0 ? `${numero(d.frenadas)} los frenó el sistema` : "Ninguno frenado"} />
        <Cifra
          etiqueta="Coincide con el equipo"
          valor={u.coincidenPorcentaje === undefined ? "Sin datos" : `${numero(u.coincidenPorcentaje)} %`}
          detalle={u.comparadas ? `${numero(u.coinciden)} de ${numero(u.comparadas)} en 30 días` : "Se compara cuando alguien decide"}
        />
        <Cifra
          etiqueta="Aciertos en la muestra"
          valor={u.aciertosPorcentaje === undefined ? "Sin datos" : `${numero(u.aciertosPorcentaje)} %`}
          detalle={muestra ? `${numero(u.muestraErrores)} ${u.muestraErrores === 1 ? "error" : "errores"} en ${numero(muestra)}` : "Nadie ha mirado la muestra todavía"}
        />
      </div>
      <section className="pn-tarjeta" aria-labelledby="rv-minimos">
        <div className="pn-tarjeta__cabeza">
          <h2 className="cl-h3" id="rv-minimos">
            Se aprueba solo si cumple todo
          </h2>
          <span className="pn-tenue">Reglas {d.version}</span>
        </div>
        {d.minimos.length === 0 ? (
          <p className="pn-tarjeta__vacia">Esta área no tiene mínimos que cambiar.</p>
        ) : (
          <table className="cl-tabla cl-tabla--estatica">
            <caption className="cl-solo-lector">Condiciones y mínimos de {d.nombre}</caption>
            <thead>
              <tr>
                <th scope="col">Condición</th>
                <th scope="col" className="cl-tabla__num">Mínimo</th>
                {puede.cambiar && (
                  <th scope="col">
                    <span className="cl-solo-lector">Cambiar</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {d.minimos.map((m) => (
                <tr key={m.clave}>
                  <td>{sinPunto(m.descripcion)}</td>
                  <td className="cl-tabla__num">
                    <b>{valorMinimo(m)}</b>
                  </td>
                  {puede.cambiar && (
                    <td className="cl-tabla__num">
                      {!Array.isArray(m.valor) && (
                        <EnlaceTexto href={con("cambiar", { clave: m.clave })}>
                          Cambiar<span className="cl-solo-lector">: {sinPunto(m.descripcion)}</span>
                        </EnlaceTexto>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {d.siempreUnaPersona.length > 0 && (
        <section className="pn-tarjeta" aria-labelledby="rv-siempre">
          <div className="pn-tarjeta__cabeza">
            <h2 className="cl-h3" id="rv-siempre">
              Siempre lo ve una persona
            </h2>
          </div>
          <ul className="pn-con-icono">
            {d.siempreUnaPersona.map((x) => (
              <li key={x}>
                <Icono nombre="perfil" />
                {x}
              </li>
            ))}
          </ul>
        </section>
      )}
      {d.cambios.length > 0 && (
        <section className="pn-tarjeta" aria-labelledby="rv-cambios">
          <div className="pn-tarjeta__cabeza">
            <h2 className="cl-h3" id="rv-cambios">
              Cambios
            </h2>
          </div>
          <table className="cl-tabla cl-tabla--estatica">
            <caption className="cl-solo-lector">Cuándo se encendió y se apagó</caption>
            <thead>
              <tr>
                <th scope="col">Cuándo</th>
                <th scope="col">Qué pasó</th>
                <th scope="col">Por qué</th>
                <th scope="col">Quién</th>
              </tr>
            </thead>
            <tbody>
              {d.cambios.map((c) => (
                <tr key={c.cuando}>
                  <td>{fechaHora(c.cuando)}</td>
                  <td>
                    De {NOMBRE_MODO[c.desde]} a {NOMBRE_MODO[c.hacia]}
                  </td>
                  <td>{c.explicacion ?? "Sin explicación"}</td>
                  <td>{c.quien ? [c.quien, c.aprobo && `aprobó ${c.aprobo}`].filter(Boolean).join(" · ") : "Está en la bitácora"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section className="pn-tarjeta pn-franja-area" aria-labelledby="rv-interruptor">
        <div>
          <h2 className="cl-h3" id="rv-interruptor">
            {d.nombre}: {NOMBRE_MODO[d.modo]}
          </h2>
          <p className="pn-tenue">{viva ? "Apagarla es inmediato. Encenderla lo aprueban dos personas." : "Todo lo ve una persona. Encenderla lo aprueban dos personas."}</p>
        </div>
        <div className="pn-grupo-botones">
          {puede.encender && d.modo !== "encendida" && !d.pedidoEncender && (
            <BotonEnlace tono="negro" href={con("encender")}>
              {d.modo === "observacion" ? "Dejar que apruebe" : "Volver a encender"}
            </BotonEnlace>
          )}
          {puede.apagar && viva && (
            <BotonEnlace tono="rechazar" href={con("apagar")}>
              Apagar
            </BotonEnlace>
          )}
        </div>
      </section>
    </div>
  );
}

/** Lo que alguien pidió y espera a otra persona. */
export function PedidosPendientes({ pedidos, con }: { pedidos: PedidoAprobacion[]; con: (accion: string, extra?: Record<string, string>) => string }) {
  if (pedidos.length === 0) return null;
  return (
    <section className="pn-tarjeta" aria-labelledby="sv-pedidos">
      <div className="pn-tarjeta__cabeza">
        <h2 className="cl-h3" id="sv-pedidos">
          Falta la segunda persona
        </h2>
      </div>
      <ul className="pn-premios pn-premios--tarjeta">
        {pedidos.map((x) => (
          <li key={x.codigo}>
            <div>
              <b>{x.titulo}</b>
              {x.cambio && <p>{x.cambio}</p>}
              <p>
                {[x.pidio && `Lo pidió ${NOMBRE_PERSONA[x.pidio.quien] ?? x.pidio.quien} el ${fechaHora(x.pidio.cuando)}`, x.motivo].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="pn-premios__lado">
              {x.puedeRechazar && (
                <BotonEnlace compacto tono="rechazar" href={con("pedido-no", { pedido: x.codigo })}>
                  Rechazar
                </BotonEnlace>
              )}
              {x.puedeAprobar ? (
                <BotonEnlace compacto tono="negro" href={con("pedido-si", { pedido: x.codigo })}>
                  Aprobar
                </BotonEnlace>
              ) : (
                <span className="pn-tenue">{x.razon ?? "Lo aprueba otra persona"}</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ───────────────────────────── Un caso ─────────────────────────────

const regla = (c: CondicionRevision) => ({
  clave: c.clave,
  texto: c.titulo,
  detalle: [c.detalle === "Cumple." ? "" : c.detalle, c.minimoPb !== undefined && `El mínimo es ${pct(c.minimoPb)}`].filter(Boolean).join(" · "),
  estado: c.color === "verde" ? ("cumple" as const) : c.color === "rojo" ? ("no-cumple" as const) : ("falta" as const),
  ...(c.valorPb !== undefined ? { dice: pct(c.valorPb) } : c.color === "amarillo" ? { dice: "Duda" } : {}),
});

/** Condición por condición: primero lo que frenó, después lo que cumple. */
export function SeccionesCaso({ c }: { c: CasoRevision }) {
  const mal = c.condiciones.filter((x) => x.color !== "verde");
  const bien = c.condiciones.filter((x) => x.color === "verde");
  return (
    <>
      <SeccionDetalle titulo={mal.length ? "Lo que no está claro" : "Por qué quedó en verde"}>
        {c.sinAnalisis && <p>El análisis todavía no responde.{c.proximoIntento && ` Volvemos a intentar a las ${hora(c.proximoIntento)}.`} Mientras tanto lo ve una persona.</p>}
        {mal.length > 0 && <ListaReglas reglas={mal.map(regla)} />}
        {bien.length > 0 &&
          (mal.length > 0 ? (
            <Pliegue className="pn-tras-lista" titulo={bien.length === 1 ? "1 condición cumple" : `${bien.length} condiciones cumplen`}>
              <ListaReglas reglas={bien.map(regla)} />
            </Pliegue>
          ) : (
            <ListaReglas reglas={bien.map(regla)} />
          ))}
      </SeccionDetalle>
      <SeccionDetalle titulo="Con qué reglas">
        <Datos
          filas={[
            { etiqueta: "Área", valor: c.areaNombre },
            ...(c.version ? [{ etiqueta: "Versión", valor: c.version }] : []),
            { etiqueta: "Llegó", valor: fechaHora(c.creada) },
            ...(c.revisada ? [{ etiqueta: "Revisado", valor: fechaHora(c.revisada) }] : []),
            { etiqueta: "Qué hizo el sistema", valor: c.accionTexto },
            {
              etiqueta: "Qué decidió una persona",
              valor: c.decisionPersona === "aprobo" ? "Aprobó" : c.decisionPersona === "no_aprobo" ? "No aprobó" : "Sin decidir",
              ...(c.decididaPor ? { nota: c.decididaPor } : {}),
            },
          ]}
        />
      </SeccionDetalle>
      {c.anteriores.length > 0 && (
        <SeccionDetalle>
          <Pliegue icono="historial" titulo="Revisiones anteriores" detalle={String(c.anteriores.length)}>
            <ul className="pn-premios">
              {c.anteriores.map((x) => (
                <li key={x.codigo}>
                  <div>
                    <b>{fechaHora(x.creada)}</b>
                    <p>{x.razon ?? x.accionTexto}</p>
                  </div>
                  <div className="pn-premios__lado">
                    <EtiquetaColor color={x.color} {...(x.colorTexto ? { texto: x.colorTexto } : {})} />
                  </div>
                </li>
              ))}
            </ul>
          </Pliegue>
        </SeccionDetalle>
      )}
    </>
  );
}
