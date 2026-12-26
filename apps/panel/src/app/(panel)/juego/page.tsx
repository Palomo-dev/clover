/**
 * Juego responsable: límites, pausas y autoexclusiones. Nadie del equipo puede quitarlas ni acortarlas.
 * Estados: ?pestana=resumen|autoexclusiones|devoluciones|intentos|regresos · ?id=CLV-AE-…|PAGO|intento ·
 * ?pedido=… (dentro del resumen) con ?plazo=6_meses|1_ano|sin_fecha ·
 * ?accion=informe|pedido|ver-datos|alargar|codigo|aplicar|descartar|verificar|otra|misma.
 */
import { Detalle } from "@clover/ui-web";
import { aplicarPedido, anotarPedido, decidirCuenta, descartarPedido, mandarCodigoPedido, pedirVerificacion } from "@/acciones/juego";
import { obtenerRepositorio } from "@/datos";
import type { PlazoExclusion } from "@/datos/tipos/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { cuando, fecha } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BarraDecision, BotonEnlace, Cola, EnlaceTexto, Fila, Herramientas, Pagina, Pestanas } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { DatosPersona } from "@/locales/servidor/DatosPersona";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { detalleTermina, plazoEnFrase, Resumen, SeccionesCobro, SeccionesExclusion, SeccionesIntento, SeccionesPedido, SeccionesRegreso, terminaEn } from "@/locales/servidor/juego";
import { dinero, PAISES_JUEGO } from "@/locales/servidor/juego-reglas";
import { listaDe } from "@/locales/servidor/lista";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Juego responsable" };

const RUTA = "/juego";
const TITULO = "Juego responsable";
const PESTANAS = ["resumen", "autoexclusiones", "devoluciones", "intentos", "regresos"] as const;
const PLAZOS: PlazoExclusion[] = ["6_meses", "1_ano", "sin_fecha"];
const ESTADO_INTENTO = { frenado: "La compra quedó frenada", por_revisar: "Por revisar", verificacion_pedida: "Espera su documento", otra_persona: "Es otra persona", misma_persona: "Es la misma persona" } as const;

export default async function JuegoResponsable({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("JR", "juego.ver");
  const repo = obtenerRepositorio();
  const ahora = sesion.ahora;
  const pestana = PESTANAS.find((x) => x === param(p, "pestana")) ?? "resumen";
  const accion = param(p, "accion");
  const q = param(p, "q");
  const pagina = Number(param(p, "pagina") ?? 1);
  const resumen = await repo.resumenJuego(token);
  if (!resumen.ok) return <NoDisponible titulo={TITULO} mensaje={resumen.mensaje} />;
  const r = resumen.valor;
  const gestiona = sesion.permisos.includes("juego.gestionar");
  const f = { pagina, porPagina: 8 };

  const deExclusion = pestana === "autoexclusiones" || pestana === "regresos";
  const exclusiones = deExclusion ? await repo.autoexclusiones(token, { ...f, segmento: pestana === "regresos" ? "regresos" : "activas", ...(q ? { busqueda: q } : {}) }) : null;
  const cobros = pestana === "devoluciones" ? await repo.cobrosTarde(token, f) : null;
  const intentos = pestana === "intentos" ? await repo.intentosCuenta(token, f) : null;
  const lista = exclusiones ?? cobros ?? intentos;
  if (lista && !lista.ok) return <NoDisponible titulo={TITULO} mensaje={lista.mensaje} />;

  const primero = exclusiones?.ok ? exclusiones.valor.elementos[0]?.codigo : cobros?.ok ? cobros.valor.elementos[0]?.referencia : intentos?.ok ? intentos.valor.elementos[0]?.id : undefined;
  const id = param(p, "id") ?? primero;
  const base: Parametros = pestana !== "resumen" && id ? { ...p, id } : p;
  const volver = urlCon(RUTA, base, { accion: undefined });
  const con = (a: string) => urlCon(RUTA, base, { accion: a });
  const hrefFila = (cual: string) => urlCon(RUTA, p, { id: cual, accion: undefined });

  const d = deExclusion && id ? await repo.autoexclusion(token, id) : null;
  const cobro = cobros?.ok ? cobros.valor.elementos.find((x) => x.referencia === id) : undefined;
  const intento = pestana === "intentos" && id ? await repo.intentoCuenta(token, id) : null;
  const idPedido = pestana === "resumen" ? param(p, "pedido") : undefined;
  const pedidos = idPedido ? await repo.pedidosExclusion(token) : null;
  const pedido = pedidos?.ok ? pedidos.valor.find((x) => x.id === idPedido) : undefined;
  const plazo = PLAZOS.find((x) => x === param(p, "plazo"));
  const nombrePlazo = plazo ? plazoEnFrase(plazo) : "";
  const motivosDatos = accion === "ver-datos" ? await listaDe(repo, token, "ver_datos_autoexclusion") : [];

  const vacio = (titulo: string, texto: string) => <DetalleVacio titulo={titulo} texto={texto} />;
  const colaVacia = (ninguno: string, titulo: string, texto: string) => <ColaSinFilas ruta={RUTA} parametros={p} ninguno={ninguno} titulo={titulo} texto={texto} />;
  const comunCola = { ruta: RUTA, parametros: p, pagina };

  const cola = exclusiones?.ok ? (
    <Cola
      {...comunCola}
      etiqueta={pestana === "regresos" ? "Personas que pidieron volver" : "Autoexclusiones"}
      rotulos={["Autoexclusión y persona", pestana === "regresos" ? "Confirma" : "Termina"]}
      total={exclusiones.valor.total}
      porPagina={exclusiones.valor.porPagina}
      {...(pestana === "autoexclusiones" ? { herramientas: <Herramientas ruta={RUTA} parametros={p} buscar="Código de la persona o CLV-AE" /> } : {})}
      vacia={pestana === "regresos" ? colaVacia("Ningún regreso", "Nadie ha pedido volver", "Cuando se cumple el plazo, la autoexclusión sigue hasta que la persona pida volver.") : colaVacia("Ninguna autoexclusión", "Nadie se ha autoexcluido", "Aparecen cuando una persona la activa o la pide a soporte.")}
    >
      {exclusiones.valor.elementos.map((x) => (
        <Fila
          key={x.codigo}
          href={hrefFila(x.codigo)}
          elegida={x.codigo === id}
          titulo={x.usuario}
          detalle={`${x.codigo} · ${x.origenTexto}`}
          dato={pestana === "regresos" ? (x.regreso?.hasta ? `Hasta ${fecha(x.regreso.hasta)}` : "") : terminaEn(x)}
          datoDetalle={pestana === "regresos" ? (x.regreso?.desde ? `desde ${fecha(x.regreso.desde)}` : "") : detalleTermina(x)}
        />
      ))}
    </Cola>
  ) : cobros?.ok ? (
    <Cola {...comunCola} etiqueta="Compras por devolver" rotulos={["Pago y persona", "Valor"]} total={cobros.valor.total} porPagina={cobros.valor.porPagina} vacia={colaVacia("Ninguna compra", "Nada por devolver", "Ninguna compra entró después de una autoexclusión.")}>
      {cobros.valor.elementos.map((x) => (
        <Fila key={x.referencia} href={hrefFila(x.referencia)} elegida={x.referencia === id} titulo={x.usuario} detalle={`${x.referencia} · ${x.premio ?? x.rifa ?? ""}`} dato={dinero(x.valor, x.moneda)} datoDetalle={x.devuelto ? "Devuelta" : x.devolucion ? "Espera a Finanzas" : "Por pedir"} />
      ))}
    </Cola>
  ) : intentos?.ok ? (
    <Cola {...comunCola} etiqueta="Cuentas repetidas" rotulos={["Qué coincide y quién", "Cuándo"]} total={intentos.valor.total} porPagina={intentos.valor.porPagina} vacia={colaVacia("Ninguna cuenta", "Todo al día", "Ninguna cuenta se parece a la de una persona autoexcluida.")}>
      {intentos.valor.elementos.map((x) => (
        <Fila key={x.id} href={hrefFila(x.id)} elegida={x.id === id} titulo={x.titulo} detalle={`${x.usuario} · ${x.autoexclusion}`} dato={x.vence && x.estado !== "frenado" ? cuando(x.vence, ahora) : x.creado ? cuando(x.creado, ahora) : ""} datoDetalle={ESTADO_INTENTO[x.estado]} />
      ))}
    </Cola>
  ) : undefined;

  return (
    <Pagina
      titulo={TITULO}
      descripcion="Límites, pausas y autoexclusiones. Nadie del equipo puede quitarlas ni acortarlas."
      acciones={
        <>
          <BotonEnlace compacto icono="descargar" href={con("informe")}>
            Descargar informe
          </BotonEnlace>
          {gestiona && (
            <BotonEnlace compacto href={con("pedido")}>
              Aplicar a pedido
            </BotonEnlace>
          )}
        </>
      }
      pestanas={
        <Pestanas
          etiqueta="Secciones de Juego responsable"
          ruta={RUTA}
          parametros={p}
          actual={pestana}
          soltar={["q", "pedido", "plazo"]}
          pestanas={[
            { codigo: "resumen", texto: "Resumen" },
            { codigo: "autoexclusiones", texto: "Autoexclusiones", conteo: r.conteos.autoexclusiones },
            { codigo: "devoluciones", texto: "Compras por devolver", conteo: r.conteos.devoluciones },
            { codigo: "intentos", texto: "Cuentas repetidas", conteo: r.conteos.intentos },
            { codigo: "regresos", texto: "Regresos", conteo: r.conteos.regresos },
          ]}
        />
      }
      {...(cola ? { cola } : {})}
    >
      {pestana === "resumen" && !idPedido && <Resumen r={r} ahora={ahora} />}

      {idPedido && (
        <div className="pn-pila">
          <EnlaceTexto href={RUTA}>Volver al resumen</EnlaceTexto>
          {!pedido ? (
            vacio("Este pedido ya se resolvió", pedidos && !pedidos.ok ? pedidos.mensaje : "Si se aplicó, está en Autoexclusiones.")
          ) : (
            <Detalle
              inicio={
                <span className="pn-caja" aria-hidden="true">
                  <Icono nombre="reloj" tam={24} />
                </span>
              }
              estado={<Etiq texto="Por comprobar" tono="activa" />}
              titulo={`${pedido.usuario} pide autoexcluirse`}
              referencia={`«${pedido.mensaje}»`}
              {...(pedido.vence ? { vence: { etiqueta: "Vence", valor: cuando(pedido.vence, ahora) } } : {})}
              {...(pedido.puede
                ? {
                    acciones: (
                      <BarraDecision responsable="La persona recibe la constancia y no se puede deshacer.">
                        <BotonEnlace href={con("descartar")}>No era la persona</BotonEnlace>
                        {plazo && <BotonEnlace href={con("codigo")}>Mandar el código</BotonEnlace>}
                        {plazo && (
                          <BotonEnlace tono="aprobar" href={con("aplicar")}>
                            Aplicar
                          </BotonEnlace>
                        )}
                      </BarraDecision>
                    ),
                  }
                : {})}
            >
              <SeccionesPedido p={pedido} plazo={plazo} hrefPlazo={(x) => urlCon(RUTA, p, { plazo: x, accion: undefined })} />
            </Detalle>
          )}
        </div>
      )}

      {deExclusion &&
        (d?.ok ? (
          <Detalle
            inicio={
              <span className="pn-caja" aria-hidden="true">
                <Icono nombre="candado" tam={24} />
              </span>
            }
            estado={<Etiq texto={d.valor.estado === "volviendo" ? "Pidió volver" : d.valor.estado === "terminada" ? "Terminada" : "Activa"} tono={d.valor.estado === "volviendo" ? "activa" : "neutra"} />}
            titulo={`Autoexclusión ${plazoEnFrase(d.valor.plazo)}`}
            referencia={[d.valor.codigo, d.valor.usuario, `desde ${fecha(d.valor.desde)}`, d.valor.origenTexto].join(" · ")}
            {...(d.valor.hasta ? { vence: { etiqueta: d.valor.cumplida ? "Se cumplió" : "Termina", valor: fecha(d.valor.hasta) } } : {})}
            acciones={
              <BarraDecision responsable="Nadie puede quitarla ni acortarla.">
                {gestiona && d.valor.estado !== "terminada" && <BotonEnlace href={con("pedido")}>Alargar a pedido</BotonEnlace>}
                <BotonEnlace icono="descargar" href={`${RUTA}/constancia?id=${encodeURIComponent(d.valor.codigo)}`}>
                  Descargar constancia
                </BotonEnlace>
              </BarraDecision>
            }
          >
            {pestana === "regresos" && d.valor.regreso ? (
              <SeccionesRegreso d={d.valor} />
            ) : (
              <>
                <DatosPersona key={d.valor.codigo} codigo={d.valor.codigo} tapados={d.valor.datos} puede={d.valor.puede} abierto={accion === "ver-datos"} hrefVer={con("ver-datos")} hrefCerrar={volver} motivos={motivosDatos} />
                <SeccionesExclusion d={d.valor} />
              </>
            )}
          </Detalle>
        ) : (
          vacio(d ? "No pudimos abrir esta autoexclusión" : "Nada por aquí", d ? d.mensaje : "Elige una de la lista para ver el detalle.")
        ))}

      {pestana === "devoluciones" &&
        (cobro ? (
          <Detalle
            inicio={
              <span className="pn-caja" aria-hidden="true">
                <Icono nombre="documento" tam={24} />
              </span>
            }
            estado={<Etiq texto={cobro.devuelto ? "Devuelta" : cobro.devolucion ? "Espera a Finanzas" : "Por pedir"} tono={cobro.devuelto ? "exito" : "activa"} />}
            titulo={cobro.devuelto ? `${dinero(cobro.valor, cobro.moneda)} devueltos` : `${dinero(cobro.valor, cobro.moneda)} por devolver`}
            referencia={[cobro.usuario, cobro.autoexclusion].filter(Boolean).join(" · ")}
            acciones={
              <BarraDecision responsable="La devolución la aprueba Finanzas.">
                {cobro.autoexclusion && <BotonEnlace href={`${RUTA}?pestana=autoexclusiones&id=${encodeURIComponent(cobro.autoexclusion)}`}>Ver la autoexclusión</BotonEnlace>}
                {cobro.devolucion && <BotonEnlace href={`/finanzas?pestana=devoluciones&id=${encodeURIComponent(cobro.devolucion.codigo)}`}>Ver en Finanzas</BotonEnlace>}
              </BarraDecision>
            }
          >
            <SeccionesCobro c={cobro} />
          </Detalle>
        ) : (
          vacio("Nada por devolver", "Ninguna compra entró después de una autoexclusión.")
        ))}

      {pestana === "intentos" &&
        (intento?.ok ? (
          <Detalle
            inicio={
              <span className="pn-caja" aria-hidden="true">
                <Icono nombre="celular" tam={24} />
              </span>
            }
            estado={<Etiq texto={ESTADO_INTENTO[intento.valor.estado]} tono={intento.valor.estado === "por_revisar" || intento.valor.estado === "verificacion_pedida" ? "activa" : "neutra"} />}
            titulo={intento.valor.titulo}
            referencia={intento.valor.coincide === "celular" ? "Compartir celular no basta para bloquear: puede ser alguien de la familia." : "Es la misma cédula: el sistema no la deja comprar."}
            {...(intento.valor.vence && !intento.valor.resuelto ? { vence: { etiqueta: "Vence", valor: cuando(intento.valor.vence, ahora) } } : {})}
            {...(intento.valor.puede && (intento.valor.estado === "por_revisar" || intento.valor.estado === "verificacion_pedida")
              ? {
                  acciones: (
                    <BarraDecision responsable="Queda en la bitácora con tu nombre.">
                      <BotonEnlace href={con("otra")}>Es otra persona</BotonEnlace>
                      {intento.valor.estado === "por_revisar" ? (
                        <BotonEnlace tono="aprobar" href={con("verificar")}>
                          Pedir verificación
                        </BotonEnlace>
                      ) : (
                        <BotonEnlace href={con("misma")}>Es la misma persona</BotonEnlace>
                      )}
                    </BarraDecision>
                  ),
                }
              : {})}
          >
            <SeccionesIntento d={intento.valor} />
          </Detalle>
        ) : (
          vacio(intento ? "No pudimos abrir esta cuenta" : "Todo al día", intento ? intento.mensaje : "Ninguna cuenta se parece a la de una persona autoexcluida.")
        ))}

      <Dialogo titulo="Descargar informe" detalle="Totales por mes, sin nombres ni cédulas." abierto={accion === "informe"} hrefCerrar={volver}>
        <form action={`${RUTA}/informe`} method="get" className="pn-dialogo__forma">
          <input type="hidden" name="hoy" value={ahora.slice(0, 10)} />
          <fieldset className="pn-lista-casillas">
            <legend className="cl-campo__etiqueta">Periodo</legend>
            {[
              { valor: "mes", texto: "Este mes" },
              { valor: "trimestre", texto: "Últimos 3 meses" },
              { valor: "ano", texto: `Lo que va de ${ahora.slice(0, 4)}` },
            ].map((o, i) => (
              <label key={o.valor} className="cl-casilla">
                <input type="radio" name="periodo" value={o.valor} defaultChecked={i === 0} />
                <span className="cl-casilla__texto">{o.texto}</span>
              </label>
            ))}
          </fieldset>
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor="informe-pais">
              País
            </label>
            <span className="cl-entrada">
              <select id="informe-pais" name="pais" defaultValue="CO">
                {PAISES_JUEGO.map((x) => (
                  <option key={x.codigo} value={x.codigo}>
                    {x.nombre}
                  </option>
                ))}
              </select>
              <Icono nombre="abajo" tam={16} />
            </span>
          </div>
          <fieldset className="pn-lista-casillas">
            <legend className="cl-campo__etiqueta">Archivo</legend>
            {[
              { valor: "pdf", texto: "PDF con la marca, para presentar a la autoridad o al operador" },
              { valor: "xlsx", texto: "Excel, para revisar las cifras" },
              { valor: "csv", texto: "CSV, para otros programas" },
            ].map((o, i) => (
              <label key={o.valor} className="cl-casilla">
                <input type="radio" name="formato" value={o.valor} defaultChecked={i === 0} />
                <span className="cl-casilla__texto">{o.texto}</span>
              </label>
            ))}
          </fieldset>
          <p className="pn-tenue">Los datos de una persona solo salen con un pedido escrito de la autoridad.</p>
          <PieDialogo hrefCerrar={volver} texto="Descargar" cancelar="Cerrar" />
        </form>
      </Dialogo>

      {gestiona && (
        <DialogoServidor
          titulo={d?.ok ? "Alargar a pedido" : "Aplicar a pedido"}
          detalle="Anota lo que pidió la persona. Después compruebas que es ella."
          abierto={accion === "pedido"}
          hrefCerrar={volver}
          accion={anotarPedido}
          ocultos={{}}
          textoBoton="Anotar el pedido"
          campos={[
            { nombre: "usuario", tipo: "texto", etiqueta: "Persona", ayuda: "Su código, correo, celular o cédula", valor: d?.ok ? d.valor.usuario : "" },
            { nombre: "canal", tipo: "lista", etiqueta: "Por dónde lo pidió", valor: "correo", opciones: [{ valor: "correo", texto: "Correo" }, { valor: "telefono", texto: "Teléfono" }, { valor: "chat", texto: "Chat" }, { valor: "otro", texto: "Otro medio" }] },
            { nombre: "desde", tipo: "opciones", etiqueta: "¿Escribió desde el contacto de la cuenta?", valor: "si", opciones: [{ valor: "si", texto: "Sí: su cuenta queda en pausa mientras lo compruebas" }, { valor: "no", texto: "No: su cuenta sigue igual hasta comprobarlo" }] },
            { nombre: "mensaje", tipo: "area", etiqueta: "Qué dijo", minimo: 5, ayuda: "Si lo pide un familiar, no se aplica: mándale la página «Cómo ayudar a alguien» y no le digas si la cuenta existe." },
          ]}
        />
      )}

      {pedido?.puede && (
        <>
          <DialogoServidor titulo="¿Mandar el código?" detalle={`Le llega a su contacto registrado para confirmar la autoexclusión ${nombrePlazo}.`} abierto={accion === "codigo" && Boolean(plazo)} hrefCerrar={volver} accion={mandarCodigoPedido} ocultos={{ id: pedido.id, plazo: plazo ?? "", volver }} textoBoton="Mandar el código" />
          <DialogoServidor
            titulo={`Autoexclusión ${nombrePlazo}`}
            detalle="La persona recibe la constancia y no se puede deshacer."
            abierto={accion === "aplicar" && Boolean(plazo)}
            hrefCerrar={volver}
            accion={aplicarPedido}
            ocultos={{ id: pedido.id, plazo: plazo ?? "" }}
            textoBoton="Aplicar"
            campos={[
              { nombre: "codigo", tipo: "texto", etiqueta: "Código que te dictó", maximo: 8 },
              { nombre: "es_la_persona", tipo: "casilla", etiqueta: "Comprobé que lo pidió la propia persona" },
              { nombre: "explicacion", tipo: "area", etiqueta: "Explicación", minimo: 20, ayuda: "Cómo lo comprobaste. Queda en la bitácora." },
            ]}
          />
          <DialogoServidor titulo="¿Cerrar el pedido sin aplicarlo?" detalle="La autoexclusión no se aplica. Si la cuenta quedó en pausa, la pausa termina sola." abierto={accion === "descartar"} hrefCerrar={volver} accion={descartarPedido} ocultos={{ id: pedido.id }} textoBoton="Cerrar el pedido" campos={[{ nombre: "nota", tipo: "area", etiqueta: "Por qué", minimo: 20 }]} />
        </>
      )}

      {intento?.ok && intento.valor.puede && (
        <>
          <DialogoServidor titulo="¿Pedir verificación?" detalle="Le pedimos la foto de su documento y no puede comprar hasta mandarla. El mensaje no dice nada de la otra cuenta ni de la autoexclusión." abierto={accion === "verificar" && intento.valor.estado === "por_revisar"} hrefCerrar={volver} accion={pedirVerificacion} ocultos={{ id: intento.valor.id, volver }} textoBoton="Pedir verificación" />
          <DialogoServidor titulo="Es otra persona" detalle="Su cuenta queda aparte y puede comprar. La autoexclusión de la otra cuenta sigue igual." abierto={accion === "otra"} hrefCerrar={volver} accion={decidirCuenta} ocultos={{ id: intento.valor.id, decision: "otra_persona", volver }} textoBoton="Confirmar" campos={[{ nombre: "nota", tipo: "area", etiqueta: "Cómo lo sabes", minimo: 20 }]} />
          <DialogoServidor titulo="Es la misma persona" detalle="La autoexclusión también cubre esta cuenta. Sus boletos siguen en juego." abierto={accion === "misma" && intento.valor.estado === "verificacion_pedida"} hrefCerrar={volver} accion={decidirCuenta} ocultos={{ id: intento.valor.id, decision: "misma_persona", volver }} textoBoton="Confirmar" campos={[{ nombre: "nota", tipo: "area", etiqueta: "Cómo lo sabes", minimo: 20 }]} />
        </>
      )}
    </Pagina>
  );
}
