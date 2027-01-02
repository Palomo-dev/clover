/**
 * Videos · en qué orden salen en Descubrir. Se prueban otros pesos con una persona de ejemplo y, si convencen,
 * se pide el cambio, que lo aprueba otra persona.
 * También se pueden probar unos días con una parte de las personas y compararlas con las demás.
 * Arriba, lo aprendido de todos: cómo le fue anoche y la prueba con una parte de las personas.
 * Estados: ?gusto=…&cierra_pronto=… (los que se prueban) · ?categoria= · ?departamento= · ?accion=pedir · probar · aprendido · terminar · pedido-si · pedido-no.
 */
import { Cifra } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import { probarAprendido, probarPesos, proponerPesos, terminarPruebaPesos } from "@/acciones/servidor";
import { CLAVES_PESO, type ClavePeso } from "@/datos/tipos/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { numero, porcentaje } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonEnlace, EnlaceTexto, Pagina } from "@/locales/marco";
import { de100, TarjetaAprendido } from "@/locales/servidor/Aprendido";
import { PedidosPendientes } from "@/locales/servidor/automatica";
import { cambian, conPesos, pesosDeHoy, sinCalcular, suma, type Pesos } from "@/locales/servidor/descubrir";
import { DialogosPedido } from "@/locales/servidor/DialogosPedido";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { listaDe } from "@/locales/servidor/lista";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { TarjetaPrueba } from "@/locales/servidor/PruebaOrden";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Orden de Descubrir" };

const RUTA = "/videos/descubrir";
const decimal = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1 });

export default async function OrdenDescubrir({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token } = await exigirPantalla("A13", "descubrir.ver");
  const repo = obtenerRepositorio();
  const x = await repo.descubrir(token);
  if (!x.ok) return <NoDisponible titulo="Orden de Descubrir" mensaje={x.mensaje} />;
  const d = x.valor;
  const hoy = pesosDeHoy(d);
  const escrito = (k: keyof Pesos) => {
    const v = param(p, k);
    return v !== undefined && /^\d{1,3}$/.test(v) ? Number(v) : hoy[k];
  };
  const nuevos = Object.fromEntries(CLAVES_PESO.map((k) => [k, escrito(k)])) as Pesos;
  const total = suma(nuevos);
  const prueba = cambian(hoy, nuevos);
  const [categorias, departamentos, ...deOrden] = await Promise.all([
    repo.categoriasPremio(token),
    repo.departamentos(token),
    repo.pedidosAprobacion(token, "descubrir.cambiar_pesos"),
    repo.pedidosAprobacion(token, "descubrir.probar_pesos"),
    repo.pedidosAprobacion(token, "descubrir.probar_aprendido"),
  ]);
  // Lo que venga en la dirección y no esté en las listas no se pregunta.
  const de = (r: typeof categorias, k: string) => (r.ok ? r.valor.find((c) => c.codigo === param(p, k))?.codigo : undefined);
  const categoria = de(categorias, "categoria");
  const departamento = de(departamentos, "departamento");
  const ejemplo = await repo.ejemploDescubrir(token, { categorias: categoria ? [categoria] : [], ...(departamento ? { departamento } : {}) });
  const filas = ejemplo.ok ? conPesos(ejemplo.valor, hoy, total === 100 ? nuevos : hoy) : [];
  const cambia = prueba && total === 100;
  const sinDato = cambia ? sinCalcular(hoy, nuevos) : [];
  const pendientes = deOrden.flatMap((x) => (x.ok ? x.valor : []));
  const accion = param(p, "accion");
  const con = (a: string, extra: Record<string, string> = {}) => urlCon(RUTA, p, { accion: a, ...extra });
  const volver = urlCon(RUTA, p, { accion: undefined, pedido: undefined });
  const pedido = pendientes.find((q) => q.codigo === param(p, "pedido"));
  const s = d.semana;
  const sePide = d.puede && cambia && pendientes.length === 0;
  const enCurso = d.prueba?.activa === true;
  const cambios = d.pesos.filter((q) => q.valor !== nuevos[q.clave]).map((q) => `${q.nombre}: de ${q.valor} a ${nuevos[q.clave]}`).join(". ");
  const ocultos = Object.fromEntries(CLAVES_PESO.map((k) => [k, String(nuevos[k])]));
  const motivosCambio = accion === "pedir" || accion === "probar" || accion === "aprendido" ? await listaDe(repo, token, "configuracion") : [];
  const encendido = enCurso && d.prueba?.conLoAprendido ? d.prueba : undefined;
  const ultima = encendido && d.aprendido ? undefined : d.prueba;
  const sePrueba = d.puede && d.aprendido?.estado === "listo" && !enCurso && pendientes.length === 0;
  return (
    <Pagina titulo="Orden de Descubrir" descripcion="Nadie paga por salir primero" acciones={<BotonEnlace href="/videos">Volver a Videos</BotonEnlace>}>
      <div className="pn-hoja-servidor">
        <PedidosPendientes pedidos={pendientes} con={con} />
        {d.aprendido && (
          <TarjetaAprendido
            aprendido={d.aprendido}
            dias={d.paraProbar.dias}
            partePb={d.paraProbar.partePb}
            otraEnCurso={enCurso && !encendido}
            {...(encendido ? { prueba: encendido } : {})}
            {...(sePrueba ? { probar: con("aprendido") } : {})}
            {...(d.puede ? { apagar: con("terminar") } : {})}
          />
        )}
        <div className="pn-cifras pn-cifras--media">
          <Cifra etiqueta="Videos vistos" valor={numero(s.vistas)} detalle="En los últimos 7 días" />
          <Cifra etiqueta="Hasta el final" valor={s.hastaElFinalPb === undefined ? "Sin datos" : porcentaje(s.hastaElFinalPb / 100)} detalle="De los videos vistos" />
          <Cifra etiqueta="Pasados rápido" valor={numero(s.pasadosRapido)} detalle="Los que la gente pasó en menos de 3 segundos" />
          <Cifra etiqueta="Guardados" valor={numero(s.guardados)} detalle={`${numero(s.compartidos)} compartidos`} />
          <Cifra etiqueta="No me interesa" valor={numero(s.noMeInteresa)} detalle={d.sinAprender === 0 ? "Nadie apagó sus gustos" : d.sinAprender === 1 ? "1 persona apagó sus gustos" : `${numero(d.sinAprender)} personas apagaron sus gustos`} />
        </div>
        {ultima && (
          <TarjetaPrueba
            prueba={ultima}
            {...(d.puede ? { terminar: con("terminar") } : {})}
            {...(d.puede && !enCurso && cambian(hoy, ultima.pesos) ? { usar: urlCon(RUTA, {}, Object.fromEntries(CLAVES_PESO.map((k) => [k, String(ultima.pesos[k])]))) } : {})}
          />
        )}
        <form className="pn-hoja-servidor" action={RUTA} method="get">
          <section className="pn-tarjeta" aria-labelledby="ds-pesos">
            <div className="pn-tarjeta__cabeza">
              <h2 className="cl-h3" id="ds-pesos">
                Cuánto pesa cada cosa
              </h2>
              <span className={total === 100 ? "pn-tenue" : "pn-rojo"} role="status">
                {total === 100 ? "Suman 100" : `Suman ${numero(total)}. Tienen que sumar 100`}
              </span>
            </div>
            <table className="cl-tabla cl-tabla--estatica pn-ct-ajustes">
              <caption className="cl-solo-lector">Pesos del orden de Descubrir</caption>
              <thead>
                <tr>
                  <th scope="col">Señal</th>
                  <th scope="col" className="cl-tabla__num">
                    Hoy
                  </th>
                  {d.puede && <th scope="col">Probar con</th>}
                </tr>
              </thead>
              <tbody>
                {d.pesos.map((q) => (
                  <tr key={q.clave}>
                    <td>{q.nombre}</td>
                    <td className="cl-tabla__num">
                      <b>{numero(q.valor)}</b>
                    </td>
                    {d.puede && (
                      <td>
                        <span className={`cl-entrada${nuevos[q.clave] !== q.valor ? " is-cambiado" : ""}`}>
                          <input key={nuevos[q.clave]} name={q.clave} type="number" min={0} max={100} step={1} required defaultValue={nuevos[q.clave]} aria-label={`Probar «${q.nombre}» con`} />
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="pn-tarjeta" aria-labelledby="ds-ejemplo">
            <div className="pn-tarjeta__cabeza">
              <h2 className="cl-h3" id="ds-ejemplo">
                {cambia ? "Cómo quedaría para una persona" : "Cómo sale hoy para una persona"}
              </h2>
              {sePide && (
                <div className="pn-herramientas">
                  <BotonEnlace compacto href={con("pedir")} scroll={false}>
                    Cambiarlo para todos
                  </BotonEnlace>
                  {!enCurso && (
                    <BotonEnlace compacto tono="negro" href={con("probar")} scroll={false}>
                      Probarlo con unas personas
                    </BotonEnlace>
                  )}
                </div>
              )}
            </div>
            <div className="pn-barra-filtros">
              <div className="pn-herramientas">
                <span className="cl-entrada">
                  <select name="categoria" defaultValue={categoria ?? ""} aria-label="Lo que le gusta">
                    <option value="">Sin gustos marcados</option>
                    {(categorias.ok ? categorias.valor : []).map((c) => (
                      <option key={c.codigo} value={c.codigo}>
                        Le gusta: {c.nombre}
                      </option>
                    ))}
                  </select>
                  <Icono nombre="abajo" tam={16} />
                </span>
                <span className="cl-entrada">
                  <select name="departamento" defaultValue={departamento ?? ""} aria-label="Dónde está">
                    <option value="">Cualquier lugar</option>
                    {(departamentos.ok ? departamentos.valor : []).map((c) => (
                      <option key={c.codigo} value={c.codigo}>
                        Está en {c.nombre}
                      </option>
                    ))}
                  </select>
                  <Icono nombre="abajo" tam={16} />
                </span>
                <button type="submit" className="cl-btn cl-btn--secundario cl-btn--compacto">
                  Ver cómo queda
                </button>
                {(prueba || categoria || departamento) && <EnlaceTexto href={RUTA}>Quitar todo</EnlaceTexto>}
              </div>
            </div>
            {filas.length === 0 ? (
              <p className="pn-tarjeta__vacia">{ejemplo.ok ? "No hay videos que esta persona pueda ver." : ejemplo.mensaje}</p>
            ) : (
              <table className="cl-tabla cl-tabla--estatica">
                <caption className="cl-solo-lector">Videos en el orden en que salen, con lo que suma cada señal</caption>
                <thead>
                  <tr>
                    <th scope="col">Lugar</th>
                    <th scope="col">Rifa</th>
                    {d.pesos.map((q) => (
                      <th key={q.clave} scope="col" className="cl-tabla__num">
                        {CORTO[q.clave]}
                      </th>
                    ))}
                    <th scope="col" className="cl-tabla__num">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filas.slice(0, 10).map((v, i) => (
                    <tr key={v.codigo}>
                      <td>
                        <b>{i + 1}</b>
                        {cambia && v.antes !== i + 1 && <span className="cl-tabla__sub">Hoy va {v.antes}</span>}
                      </td>
                      <td>
                        <span className="cl-tabla__principal">{v.premio}</span>
                        <span className="cl-tabla__sub">
                          <EnlaceTexto href={`/videos?pestana=todos&id=${v.codigo}`}>{v.codigo}</EnlaceTexto> · {v.rifa}
                          {v.distinto && " · algo distinto a sus gustos"}
                        </span>
                      </td>
                      {CLAVES_PESO.map((k) => (
                        <td key={k} className="cl-tabla__num">
                          {decimal(v.partes[k] ?? 0)}
                        </td>
                      ))}
                      <td className="cl-tabla__num">
                        <b>{decimal(v.puntaje)}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="pn-ct-pie">
              {sinDato.length > 0 ? "Una señal que hoy pesa 0 no se puede calcular en el ejemplo. " : ""}
              El ejemplo no guarda nada.{cambia ? " Al aplicarlo, el orden puede variar un poco: nunca salen más de dos videos seguidos del mismo rifador." : ""}
            </p>
          </section>
        </form>
        <section className="pn-tarjeta" aria-labelledby="ds-reglas">
          <div className="pn-tarjeta__cabeza">
            <h2 className="cl-h3" id="ds-reglas">
              Esto no cambia con los pesos
            </h2>
          </div>
          <ul className="pn-con-icono">
            {d.reglas.map((q) => (
              <li key={q}>
                <Icono nombre="check" />
                {q}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <DialogoServidor
        titulo="¿Pedir este cambio para todos?"
        detalle={`${cambios}. Lo aprueba otra persona; mientras tanto todo sigue igual.${enCurso ? " Al aprobarlo termina la prueba en curso." : ""}`}
        abierto={accion === "pedir" && sePide}
        hrefCerrar={volver}
        accion={proponerPesos}
        ocultos={ocultos}
        textoBoton="Pedir el cambio"
        motivo={{ opciones: motivosCambio }}
      />
      <DialogoServidor
        titulo="¿Probarlo con unas personas?"
        detalle={`${cambios}. Lo aprueba otra persona y empieza: al ${porcentaje(d.paraProbar.partePb / 100)} de las personas les sale este orden durante ${numero(d.paraProbar.dias)} días, y a las demás el de hoy.`}
        abierto={accion === "probar" && sePide && !enCurso}
        hrefCerrar={volver}
        accion={probarPesos}
        ocultos={ocultos}
        textoBoton="Pedir la prueba"
        motivo={{ opciones: motivosCambio }}
      />
      <DialogoServidor
        titulo="¿Probar lo aprendido de todos?"
        detalle={`Lo aprueba otra persona y empieza: a ${de100(d.paraProbar.partePb)} de cada 100 personas les sale este orden durante ${numero(d.paraProbar.dias)} días, y a las demás el de hoy.`}
        abierto={accion === "aprendido" && sePrueba}
        hrefCerrar={volver}
        accion={probarAprendido}
        ocultos={{}}
        textoBoton="Pedir la prueba"
        motivo={{ opciones: motivosCambio }}
      />
      <DialogoServidor
        titulo={encendido ? "¿Apagar lo aprendido?" : "¿Terminar la prueba?"}
        detalle="A todos les sale el orden de hoy desde la próxima vez que abran Descubrir. Las cifras quedan guardadas."
        abierto={accion === "terminar" && d.puede && enCurso}
        hrefCerrar={volver}
        accion={terminarPruebaPesos}
        ocultos={{}}
        textoBoton={encendido ? "Apagar" : "Terminar la prueba"}
      />
      <DialogosPedido pedido={pedido} accion={accion} volver={volver} motivos={accion === "pedido-no" ? await listaDe(repo, token, "sop_rechazo_configuracion") : []} />
    </Pagina>
  );
}

const CORTO: Record<ClavePeso, string> = { gusto: "Gusto", cierra_pronto: "Cierra", interesa: "Interesa", nueva: "Nueva", siguiendo: "Sigue", variedad: "Variedad" };
