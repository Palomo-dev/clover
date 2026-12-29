/** Piezas de Juego responsable: el resumen y los detalles de cada pestaña. */
import { Cifra, Datos, ListaReglas, SeccionDetalle } from "@clover/ui-web";
import type { CobroTarde, CuentaComparada, DetalleExclusion, DetalleIntento, FilaExclusion, PedidoExclusion, PlazoExclusion, ResumenJuego } from "@/datos/tipos/servidor";
import { Pasos, type PasoLinea } from "@/locales/dinero/piezas";
import { cuando, fecha, fechaHora, numero } from "@/locales/formato";
import { BotonEnlace, EnlaceQuieto, EnlaceTexto } from "@/locales/marco";
import { Etiq, NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { dinero } from "./juego-reglas";

const PERIODO = { dia: "Por día", semana: "Por semana", mes: "Por mes" } as const;
export const CANAL: Record<string, string> = { correo: "correo", telefono: "teléfono", chat: "chat", otro: "otro medio" };
const MEDIO: Record<string, string> = { nequi: "Nequi", pse: "PSE", tarjeta: "tarjeta", daviplata: "Daviplata", bre_b: "Bre-B" };
const persona = (clave: string | undefined) => (clave ? NOMBRE_PERSONA[clave as keyof typeof NOMBRE_PERSONA] : "");
export const nombreMedio = (m: string) => MEDIO[m] ?? m.replaceAll("_", " ");
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «Termina» o, sin fecha, desde cuándo va. */
export const terminaEn = (f: FilaExclusion) => (f.hasta ? fecha(f.hasta) : "Sin fecha");
export function detalleTermina(f: FilaExclusion): string {
  if (f.estado === "terminada") return "Volvió";
  if (f.cumplida) return "Cumplida, sigue activa";
  if (f.diasRestantes !== undefined) return f.diasRestantes === 1 ? "1 día" : `${numero(f.diasRestantes)} días`;
  return `desde ${fecha(f.desde)}`;
}

function Barras({ titulo, filas, pie }: { titulo: string; filas: { nombre: string; personas: number }[]; pie: string }) {
  const mayor = Math.max(1, ...filas.map((f) => f.personas));
  return (
    <section className="pn-tarjeta pn-juego__barras">
      <h2 className="cl-h3">{titulo}</h2>
      <ul className="pn-barras">
        {filas.map((f) => (
          <li key={f.nombre}>
            <span>{f.nombre}</span>
            <span aria-hidden="true">
              <i style={{ width: `${(f.personas / mayor) * 100}%` }} />
            </span>
            <b>{numero(f.personas)}</b>
          </li>
        ))}
      </ul>
      <p className="pn-tenue">{pie}</p>
    </section>
  );
}

const DESTINO: Record<ResumenJuego["pendientes"][number]["tipo"], (id: string) => string> = {
  devolucion: (id) => `/juego?pestana=devoluciones&id=${encodeURIComponent(id)}`,
  pedido: (id) => `/juego?pedido=${encodeURIComponent(id)}`,
  intento: (id) => `/juego?pestana=intentos&id=${encodeURIComponent(id)}`,
};

export function Resumen({ r, ahora }: { r: ResumenJuego; ahora: string }) {
  const solas = r.autoexclusiones - r.porSoporte;
  return (
    <div className="pn-pila">
      <div className="pn-cifras">
        <Cifra etiqueta="Con límite propio" valor={numero(r.conLimite)} detalle={`${numero(r.conLimitePorcentaje)} % de quienes compraron este mes`} />
        <Cifra etiqueta="En pausa hoy" valor={numero(r.enPausa)} detalle={`${numero(r.pausasMes)} ${r.pausasMes === 1 ? "pausa" : "pausas"} este mes`} />
        <Cifra etiqueta="Autoexclusiones activas" valor={numero(r.autoexclusiones)} detalle={`${numero(r.autoexclusionesMes)} ${r.autoexclusionesMes === 1 ? "empezó" : "empezaron"} este mes`} />
        <Cifra etiqueta="Compras frenadas" valor={numero(r.frenadas)} detalle="Pasaban el límite, este mes" />
      </div>
      <div className="pn-rejilla-2">
        <Barras titulo="Límites puestos" filas={[...r.limites].reverse().map((x) => ({ nombre: PERIODO[x.periodo], personas: x.personas }))} pie="Una persona puede tener los tres." />
        <Barras titulo="Autoexclusiones por plazo" filas={r.plazos.map((x) => ({ nombre: mayuscula(x.nombre), personas: x.personas }))} pie={`${numero(solas)} las activó cada persona y ${numero(r.porSoporte)} las aplicó soporte, a pedido.`} />
      </div>
      <section className="pn-tarjeta" aria-labelledby="t-pendientes">
        <div className="pn-tarjeta__cabeza">
          <h2 className="cl-h3" id="t-pendientes">
            Necesitan a una persona
          </h2>
        </div>
        {r.pendientes.length === 0 ? (
          <p className="pn-tarjeta__vacia">Nada por ahora. Aquí llega solo lo que el sistema no puede cerrar.</p>
        ) : (
          <table className="cl-tabla cl-tabla--estatica">
            <caption className="cl-oculto">Lo que espera a una persona</caption>
            <thead>
              <tr>
                <th scope="col">Qué pasó</th>
                <th scope="col">Quién</th>
                <th scope="col">Desde</th>
                <th scope="col">Vence</th>
                <th scope="col">
                  <span className="cl-oculto">Acción</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {r.pendientes.map((p) => (
                <tr key={`${p.tipo}-${p.id}`}>
                  <td>
                    <span className="cl-tabla__principal">{p.titulo}</span>
                    <span className="cl-tabla__sub">{p.detalle}</span>
                  </td>
                  <td>{p.usuario}</td>
                  <td>{p.desde ? cuando(p.desde, ahora) : ""}</td>
                  <td>{p.vence ? <Etiq texto={cuando(p.vence, ahora)} icono="reloj" /> : <span className="pn-tenue">Sin plazo</span>}</td>
                  <td>
                    <BotonEnlace compacto href={DESTINO[p.tipo](p.id)} aria-label={`Revisar: ${p.titulo}, ${p.usuario}`}>
                      Revisar
                    </BotonEnlace>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function HistoriaDe({ d }: { d: DetalleExclusion }) {
  if (d.historia.length === 0) return null;
  return (
    <SeccionDetalle titulo="Historial" accion={<EnlaceTexto href={`/bitacora?q=${d.codigo}`}>Ver todo en la bitácora</EnlaceTexto>}>
      <ol className="pn-historial">
        {d.historia.map((h, i) => (
          <li key={`${h.cuando}-${i}`}>
            <time dateTime={h.cuando}>{fechaHora(h.cuando)}</time>
            <span>
              <b>{d.usuario}</b> {h.que}
            </span>
          </li>
        ))}
      </ol>
    </SeccionDetalle>
  );
}

export function SeccionesExclusion({ d }: { d: DetalleExclusion }) {
  const c = d.cobroTarde;
  return (
    <>
      <SeccionDetalle titulo="Lo que hizo el sistema">
        <ListaReglas
          reglas={[
            { clave: "venta", texto: "Dejó de vender", detalle: "Bloqueó la compra en todas sus sesiones", estado: "cumple", dice: "Listo" },
            { clave: "reserva", texto: "Soltó las reservas", detalle: d.reservasLiberadas === 0 ? "No tenía números apartados" : `${numero(d.reservasLiberadas)} ${d.reservasLiberadas === 1 ? "número quedó libre" : "números quedaron libres"}`, estado: "cumple", dice: "Listo" },
            { clave: "promos", texto: "Apagó promociones", detalle: "Correo, app, grupos y canales", estado: "cumple", dice: "Listo" },
            { clave: "constancia", texto: "Mandó la constancia", detalle: `${d.codigo} · PDF`, estado: "cumple", dice: "Listo" },
            ...(c
              ? [
                  {
                    clave: "tarde",
                    texto: "Compra que entró tarde",
                    detalle: `La pasarela confirmó un cobro de ${dinero(c.valor, c.moneda)}${c.confirmado ? ` el ${fechaHora(c.confirmado)}` : ""}`,
                    estado: c.devuelto ? ("cumple" as const) : ("falta" as const),
                    dice: c.devuelto ? "Devuelta" : <EnlaceTexto href={`/juego?pestana=devoluciones&id=${encodeURIComponent(c.referencia)}`}>Ver la devolución</EnlaceTexto>,
                  },
                ]
              : []),
          ]}
        />
      </SeccionDetalle>
      <SeccionDetalle titulo="Lo que sigue en pie">
        <Datos
          columnas={2}
          filas={[
            { etiqueta: "Boletos por sortear", valor: numero(d.enPie.porSortear) },
            { etiqueta: "Premios ganados", valor: numero(d.enPie.premios) },
          ]}
        />
      </SeccionDetalle>
      <HistoriaDe d={d} />
      {d.consultas.length > 0 && (
        <SeccionDetalle titulo="Quién vio sus datos">
          <ol className="pn-historial">
            {d.consultas.map((x, i) => (
              <li key={`${x.cuando}-${i}`}>
                <time dateTime={x.cuando}>{fechaHora(x.cuando)}</time>
                <span>
                  <b>{persona(x.quien)}</b> {x.motivo}
                </span>
              </li>
            ))}
          </ol>
        </SeccionDetalle>
      )}
    </>
  );
}

export function SeccionesRegreso({ d }: { d: DetalleExclusion }) {
  const g = d.regreso;
  const ya = Boolean(g?.desde && new Date(g.desde) <= new Date());
  const pasos: PasoLinea[] = [
    { estado: "hecho", titulo: "Se cumplió el plazo", ...(d.volverDesde ? { detalle: fecha(d.volverDesde) } : {}) },
    { estado: "hecho", titulo: "Pidió volver", ...(g?.pedido ? { detalle: `${fechaHora(g.pedido)}, con código` } : {}) },
    { estado: "ahora", titulo: ya ? "Ya lo puede confirmar" : "Lo confirma la persona", ...(g?.desde && g.hasta ? { detalle: `Desde el ${fecha(g.desde)} y hasta el ${fecha(g.hasta)}` } : {}) },
    { estado: "falta", titulo: "Compra con límite", ...(g?.limite ? { detalle: `${dinero(g.limite, g.moneda)} por ${g.periodo === "dia" ? "día" : (g.periodo ?? "mes")}` } : {}) },
  ];
  return (
    <>
      <SeccionDetalle titulo="Cómo vuelve">
        <Pasos etiqueta="Cómo vuelve" pasos={pasos} />
      </SeccionDetalle>
      <SeccionDetalle titulo="No hay nada que aprobar">
        <p>Lo decide la persona. Si no responde, la autoexclusión sigue.</p>
      </SeccionDetalle>
      <HistoriaDe d={d} />
    </>
  );
}

const PLAZOS_EN: Record<PlazoExclusion, string> = { "6_meses": "por 6 meses", "1_ano": "por 1 año", sin_fecha: "sin fecha" };
export const plazoEnFrase = (p: PlazoExclusion) => PLAZOS_EN[p];

export function SeccionesPedido({ p, plazo, hrefPlazo }: { p: PedidoExclusion; plazo: PlazoExclusion | undefined; hrefPlazo: (p: PlazoExclusion) => string }) {
  return (
    <>
      <SeccionDetalle titulo="¿Es la persona?">
        <ListaReglas
          reglas={[
            p.desdeLaCuenta
              ? { clave: "contacto", texto: "Escribió desde el contacto de la cuenta", detalle: `Por ${CANAL[p.canal] ?? p.canal}`, estado: "cumple", dice: "Coincide" }
              : { clave: "contacto", texto: "Escribió desde otro contacto", detalle: "Su cuenta sigue igual hasta comprobar que es la persona", estado: "falta", dice: "No coincide" },
            { clave: "plazo", texto: "Dijo por cuánto tiempo", ...(plazo ? {} : { detalle: "Pregúntale antes de mandar el código" }), estado: plazo ? "cumple" : "falta", ...(plazo ? { dice: mayuscula(p.plazos.find((x) => x.plazo === plazo)?.nombre ?? "") } : {}) },
            { clave: "codigo", texto: "Responde el código", detalle: p.codigoConfirmado ? fechaHora(p.codigoConfirmado) : "Le llega a su contacto registrado y te lo dicta", estado: p.codigoConfirmado ? "cumple" : "falta" },
          ]}
        />
      </SeccionDetalle>
      <SeccionDetalle titulo="Lo que se va a aplicar">
        <ul className="pn-plazos" role="list">
          {p.plazos.map((x) => (
            <li key={x.plazo}>
              <EnlaceQuieto href={hrefPlazo(x.plazo)} className="pn-plazo" {...(x.plazo === plazo ? { "aria-current": "true" as const } : {})}>
                <b>{mayuscula(x.nombre)}</b>
                <span>{x.hasta ? `Hasta el ${fecha(x.hasta)}` : "Mínimo 1 año"}</span>
              </EnlaceQuieto>
            </li>
          ))}
        </ul>
        {p.pausaHasta && <p className="pn-tenue pn-tras-lista">Mientras responde, su cuenta queda en pausa hasta el {fechaHora(p.pausaHasta)}. Así no puede comprar.</p>}
      </SeccionDetalle>
    </>
  );
}

export function SeccionesCobro({ c }: { c: CobroTarde }) {
  const valor = dinero(c.valor, c.moneda);
  return (
    <>
      <SeccionDetalle titulo="Qué pasó">
        <Pasos
          etiqueta="Qué pasó"
          pasos={[
            { estado: "hecho", titulo: `Pagó por ${nombreMedio(c.medio)}`, ...(c.pagado ? { detalle: fechaHora(c.pagado) } : {}) },
            { estado: "hecho", titulo: "Activó la autoexclusión", ...(c.excluida ? { detalle: fechaHora(c.excluida) } : {}) },
            { estado: "hecho", titulo: "La pasarela confirmó el cobro", detalle: `${c.confirmado ? `${fechaHora(c.confirmado)}. ` : ""}El sistema no entregó el boleto` },
            c.devolucion
              ? { estado: "hecho", titulo: "El sistema pidió la devolución", detalle: `${c.devolucion.codigo}${c.devolucion.pedida ? ` · ${fechaHora(c.devolucion.pedida)}` : ""}` }
              : { estado: "ahora", titulo: "El sistema pide la devolución", detalle: "Sale sola en unos minutos" },
            { estado: c.devuelto ? "hecho" : c.devolucion ? "ahora" : "falta", titulo: "Finanzas la aprueba y sale el dinero", detalle: `${valor} completos, al mismo ${nombreMedio(c.medio)} con el que pagó` },
          ]}
        />
      </SeccionDetalle>
      <SeccionDetalle titulo="La compra">
        <Datos
          filas={[
            { etiqueta: "Valor", valor },
            { etiqueta: "Rifa", valor: [c.rifa, c.premio].filter(Boolean).join(" · ") || "Sin rifa" },
            ...(c.sorteo ? [{ etiqueta: "Sorteo", valor: fechaHora(c.sorteo) }] : []),
            { etiqueta: "Pago", valor: c.referencia },
          ]}
        />
      </SeccionDetalle>
    </>
  );
}

export function SeccionesIntento({ d }: { d: DetalleIntento }) {
  const a = d.conAutoexclusion;
  const b = d.otraCuenta;
  const mismo = d.coincide === "celular" ? "Celular físico" : "Documento";
  const fila = (nombre: string, leer: (c: CuentaComparada) => string | undefined) => ({ nombre, a: leer(a) ?? "Sin dato", b: b ? (leer(b) ?? "Sin dato") : "" });
  const filas = [
    ...(d.coincide === "celular" ? [{ nombre: mismo, a: "El mismo", b: "El mismo" }] : []),
    fila("Documento", (c) => c.documento),
    fila("Correo", (c) => c.correo),
    fila("Número de celular", (c) => c.celular),
    fila("Cuenta creada", (c) => (c.creada ? fecha(c.creada) : undefined)),
    fila("Compras desde la autoexclusión", (c) => (c.compras === 0 ? "0" : `${numero(c.compras)} · ${dinero(c.comprado)}`)),
  ];
  return (
    <>
      <SeccionDetalle titulo="Las dos cuentas">
        <table className="cl-tabla cl-tabla--estatica pn-cuentas">
          <caption className="cl-oculto">Las dos cuentas, una al lado de la otra</caption>
          <thead>
            <tr>
              <th scope="col">
                <span className="cl-oculto">Dato</span>
              </th>
              <th scope="col">
                Con autoexclusión <span className="cl-tabla__sub">{a.usuario}</span>
              </th>
              {b && (
                <th scope="col">
                  La otra cuenta <span className="cl-tabla__sub">{b.usuario}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.nombre}>
                <th scope="row">{f.nombre}</th>
                <td>{f.a === "El mismo" ? <Etiq texto={f.a} tono="activa" /> : f.a}</td>
                {b && <td>{f.b === "El mismo" ? <Etiq texto={f.b} tono="activa" /> : f.b}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </SeccionDetalle>
      {(d.verificacionPedida || d.resuelto) && (
        <SeccionDetalle titulo="Cómo va">
          <Pasos
            etiqueta="Cómo va"
            pasos={[
              ...(d.verificacionPedida ? [{ estado: "hecho" as const, titulo: "Le pedimos confirmar su identidad", detalle: fechaHora(d.verificacionPedida) }] : []),
              ...(d.documentoLeido
                ? [{ estado: "hecho" as const, titulo: "Tomó la foto de su documento", detalle: fechaHora(d.documentoLeido) }]
                : d.verificacionPedida && !d.resuelto
                  ? [{ estado: "ahora" as const, titulo: "Falta la foto de su documento", detalle: "Mientras tanto no puede comprar" }]
                  : []),
              ...(d.resuelto
                ? [{ estado: "hecho" as const, titulo: d.estado === "misma_persona" ? "Es la misma persona" : "Es otra persona", detalle: [persona(d.resueltoPor), fechaHora(d.resuelto), d.nota].filter(Boolean).join(" · ") }]
                : []),
            ]}
          />
        </SeccionDetalle>
      )}
    </>
  );
}
