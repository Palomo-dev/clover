import { BarraLote } from "@clover/ui-web";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { Rol } from "@/datos/tipos/comun";
import type { CambioConfiguracion, ObjetoCambio } from "@/datos/tipos/dinero";
import { MOTIVOS_DINERO } from "@/datos/tipos/dinero";
import { aprobarCambioConfiguracion, guardarConfiguracion, rechazarCambioConfiguracion, suspenderVentas } from "@/acciones/dinero";
import { tienePermiso } from "@/reglas/permisos";
import { cargarTextoPais, pedirCambioPais, pedirCambioLoteria, pedirCorreoAutoridad, revisarTextoPais } from "@/acciones/servidor";
import { urlCon, type Parametros } from "@/locales/cola";
import { Icono } from "@/locales/Icono";
import { cuando, NOMBRE_LOTERIA, numero } from "@/locales/formato";
import { BotonEnlace, Pagina, Pestanas } from "@/locales/marco";
import { exigirPantalla } from "@/locales/sesion";
import { diaLargo, mayuscula } from "@/locales/operacion/fechas-sorteo";
import { Etiq } from "@/locales/operacion/piezas";
import { DialogoDinero } from "@/locales/dinero/DialogoDinero";
import { nombrePersona, Nota } from "@/locales/dinero/piezas";
import { CabezaAjustes, DIA, TablaCambios, TablaPermisos, TarjetaAjustes, TarjetaCambio, textoAjuste, textoValor } from "@/locales/dinero/control/configuracion";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { listaDe } from "@/locales/servidor/lista";
import { PedidosPendientes } from "@/locales/servidor/automatica";
import { DialogosPedido } from "@/locales/servidor/DialogosPedido";
import { IDIOMA, TablaPaises } from "@/locales/servidor/paises";
import { COMO_ESCRIBIRLOS } from "@/locales/servidor/puntos";
import { LecturaTexto, TextosDePais } from "@/locales/servidor/textos-pais";
import { DialogoRegla, SeccionReglasJuego } from "@/locales/servidor/ReglasJuego";
import { pedidoEnPalabras, sePuedeCambiar } from "@/locales/servidor/juego-reglas";
import { InterruptorUrl, TarjetaPorcentajes, type FilaAjuste } from "@/locales/dinero/control/ConfiguracionCliente";
import { DialogoProponer, type PropsProponer } from "@/locales/dinero/control/DialogoProponer";
import { Dos } from "@/locales/dinero/control/piezas";
import { SeccionVentas } from "@/locales/dinero/control/ventas";
import {
  aDia, aIso, cambiosSinGuardar, codificarObjeto, leerObjeto, parametrosSinGuardar, primeroDelMesSiguiente, uno, urlLista, type CambioSinGuardar,
} from "@/locales/dinero/control/filtros";

export const metadata = { title: "Configuración" };

const RUTA = "/configuracion";
const PESTANAS = [
  { codigo: "ventas", texto: "Ventas" },
  { codigo: "loterias", texto: "Loterías" },
  { codigo: "porcentajes", texto: "Porcentajes" },
  { codigo: "tamanos", texto: "Tamaños" },
  { codigo: "categorias", texto: "Categorías" },
  { codigo: "equipo", texto: "Equipo" },
  // Solo con el servidor: los datos de ejemplo no tienen países ni juego responsable.
  ...(fuenteDeDatos() === "api" ? [{ codigo: "juego", texto: "Juego responsable" }, { codigo: "paises", texto: "Países" }] : []),
];
/** Los que Finanzas y Cumplimiento pueden proponer. */
const PORCENTAJES = ["derechos", "premio_minimo", "comision", "pasarela"];
const DOBLE = "pide-doble";

/** «el nuevo costo de la pasarela»; los demás, «el cambio de «Rifas al mes por rifador»». */
function queCambia(c: CambioConfiguracion): string {
  const nombre = `${c.nombre.charAt(0).toLowerCase()}${c.nombre.slice(1)}`;
  if (c.objeto.tipo === "ajuste" && c.objeto.clave === "comision") return `la nueva ${nombre}`;
  if (c.objeto.tipo === "ajuste" && c.objeto.clave === "derechos") return `los nuevos ${nombre}`;
  if (c.objeto.tipo === "ajuste" && PORCENTAJES.includes(c.objeto.clave)) return `el nuevo ${nombre}`;
  return `el cambio de «${c.nombre}»`;
}

/** «Lee sola», o qué le falta a Clover para leer esa página. */
function LecturaDeFuente({ f }: { f?: { nombre?: string; tieneLector: boolean; leeSola: boolean; falla?: string } | undefined }) {
  const si = f?.leeSola === true;
  return (
    <>
      <span className={`pn-lee${si ? "" : " is-no"}`}>
        <Icono nombre={si ? "check" : "candado"} tam={16} />
        {si ? "Lee sola" : f?.tieneLector ? "Falta permiso" : "Sin lector"}
      </span>
      {si && f?.falla && <span className="cl-tabla__sub">La última vez no respondió</span>}
    </>
  );
}

const rifas = (n: number) => (n === 1 ? "1 rifa abierta" : `${n} rifas abiertas`);

/** La pestaña de un objeto, para los enlaces que solo traen la acción. */
function pestanaDe(p: Parametros): string {
  const pedida = uno(p, "pestana");
  if (pedida && PESTANAS.some((x) => x.codigo === pedida)) return pedida;
  const o = leerObjeto(uno(p, "objeto"));
  if (o?.tipo === "ajuste") return "porcentajes";
  if (o?.tipo === "loteria") return "loterias";
  if (o?.tipo === "tamano") return "tamanos";
  if (uno(p, "cat")) return "categorias";
  return uno(p, "accion") === "rol" ? "equipo" : "ventas";
}

/**
 * A11 · Configuración. Cada pestaña es una URL (`?pestana=`). Acciones: aprobar y rechazar (`&id=CF-0007`),
 * suspender, proponer (`&objeto=ajuste:pasarela&nuevo=3,1`), guardar (las categorías sin guardar van en
 * `cat=deportes:true`) y rol (`&persona=jtorres`).
 */
export default async function ConfiguracionPagina({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A11", "configuracion.ver");
  const repo = obtenerRepositorio();
  const r = await repo.configuracion(token);
  if (!r.ok) throw new Error(r.mensaje);
  const cfg = r.valor;
  const equipo = await repo.equipo();
  const yo = sesion.persona.clave;
  const hoy = aIso(sesion.ahora.slice(0, 10)) ?? "2026-12-04";
  const textoRol = (rol: Rol) => cfg.roles.find((x) => x.rol === rol)?.texto.replace(" · ", ", ") ?? rol;
  const pestana = pestanaDe(p);
  const accion = uno(p, "accion");

  const puedeGuardar = cfg.acciones.guardar === true;
  const editarTodo = tienePermiso(sesion, "configuracion.editar");
  const puedeProponer = (o: ObjetoCambio) =>
    o.tipo === "ventas"
      ? cfg.acciones.reanudar === true && cfg.ventas.suspendidas && !cfg.ventas.pendiente
      : editarTodo || (cfg.acciones.proponer === true && o.tipo === "ajuste" && PORCENTAJES.includes(o.clave));

  // Direcciones: todas conservan la pestaña y las categorías sin guardar.
  const sinGuardar = puedeGuardar ? cambiosSinGuardar(p, cfg.categorias.permitidas) : [];
  const con = (lista: CambioSinGuardar[], cambios: Record<string, string | undefined> = {}) =>
    urlLista(RUTA, { ...(pestana !== "ventas" ? { pestana } : {}), cat: parametrosSinGuardar(lista) }, cambios);
  const base = con(sinGuardar);
  const conAccion = (cambios: Record<string, string | undefined>) => con(sinGuardar, cambios);
  const hrefProponer = (o: ObjetoCambio, nuevo?: string) => conAccion({ accion: "proponer", objeto: codificarObjeto(o), nuevo });

  const conApi = fuenteDeDatos() === "api";
  // Países: el correo de la autoridad se pide aquí y lo aprueba otra persona.
  const [correo, pedidos, paises, pedidosPais] =
    conApi && pestana === "paises"
      ? await Promise.all([repo.correoAutoridad(token), repo.pedidosAprobacion(token, "configuracion.parametro"), repo.paises(token), repo.pedidosAprobacion(token, "configuracion.pais")])
      : [];
  // Juego responsable: las reglas de «Tu control», con los montos de cada país.
  const [reglas, pedidosParametro] = conApi ? await Promise.all([pestana === "juego" ? repo.reglasJuego(token) : null, repo.pedidosAprobacion(token, "configuracion.parametro")]) : [];
  const pedidosJuego = pedidosParametro?.ok ? pedidosParametro.valor.filter((x) => x.objeto?.startsWith("juego_")).map(pedidoEnPalabras) : [];
  const conJuego = (cambios: Record<string, string | undefined>) => urlCon(RUTA, { pestana: "juego", pais: uno(p, "pais") }, cambios);
  const reglaElegida = accion === "regla" && cfg.acciones.proponer === true && reglas?.ok ? reglas.valor.find((x) => x.clave === uno(p, "regla") && sePuedeCambiar(x)) : undefined;
  const pais = accion === "pais" && correo?.ok && correo.valor.puede && paises?.ok ? paises.valor.find((x) => x.codigo === uno(p, "pais") && !x.pendiente) : undefined;
  // El único país abierto no se cierra; uno sin reglas no se abre.
  const cambiaEstado = pais && (pais.activo ? paises?.ok && paises.valor.filter((x) => x.activo).length > 1 : !pais.porQueNo);
  // Con el servidor, cada decisión trae su lista de motivos.
  const [motivosReanudar, motivosRechazo] = conApi
    ? await Promise.all([accion === "proponer" ? listaDe(repo, token, "reanudar_ventas") : [], accion === "rechazar" ? listaDe(repo, token, "sop_rechazo_configuracion") : []])
    : [];
  const avisoSegunda = cfg.faltaSegunda && <Nota>{cfg.faltaSegunda}</Nota>;
  const pedidosCorreo = pedidos?.ok ? pedidos.valor.filter((x) => x.objeto === "correo_autoridad") : [];
  const pedidosPaises = [...pedidosCorreo, ...(pedidosPais?.ok ? pedidosPais.valor : [])];
  // Los textos legales de un país y lo que le falta para abrir.
  const paisVisto = pestana === "paises" && paises?.ok ? paises.valor.find((x) => x.codigo === uno(p, "ver")) : undefined;
  const textosVistos = paisVisto && (await repo.textosDePais(token, paisVisto.codigo));
  const textoVisto = accion === "leer-texto" && textosVistos?.ok ? textosVistos.valor.find((x) => x.id === uno(p, "texto")) : undefined;
  const puedeTextos = cfg.acciones.proponer === true;
  const conTexto = (a?: string, extra: Record<string, string> = {}) => urlCon(RUTA, { pestana: "paises", ver: paisVisto?.codigo }, { ...(a ? { accion: a } : {}), ...extra });
  const volverPais = urlCon(RUTA, { pestana: "paises" }, {});
  const conPais = (a: string, extra: Record<string, string> = {}) => urlCon(RUTA, { pestana: "paises" }, { accion: a, ...extra });
  const loteriaDe = conApi && accion === "loteria" && cfg.acciones.proponer === true ? cfg.loterias.find((l) => l.loteria === uno(p, "loteria") && !l.pendiente) : undefined;
  const pendientes = cfg.cambios.filter((c) => c.estado === "pendiente");
  const aprobados = cfg.cambios.filter((c) => c.estado === "aprobado");
  const programados = aprobados.filter((c) => c.vigenteDesde > hoy);
  const ultimos = aprobados
    .filter((c) => c.vigenteDesde <= hoy)
    .sort((a, b) => (b.doble.segunda?.cuando ?? b.vigenteDesde).localeCompare(a.doble.segunda?.cuando ?? a.vigenteDesde))
    .slice(0, 5);
  const elegido = pendientes.find((c) => c.id === uno(p, "id"));
  const puedeElegido = elegido ? cfg.acciones.cambios[elegido.id] : undefined;
  const persona = puedeGuardar ? cfg.equipo.find((x) => x.clave === uno(p, "persona") && x.clave !== yo && x.clave !== "fiscal.01") : undefined;
  const objeto = accion === "proponer" ? leerObjeto(uno(p, "objeto")) : undefined;

  const descripcion = [
    cfg.vigenteDesde ? `Vigente desde el ${aDia(cfg.vigenteDesde)}` : "",
    programados.length ? (programados.length === 1 ? "un cambio programado" : `${programados.length} cambios programados`) : "",
    "todo cambio queda en la bitácora",
  ].filter(Boolean).join(" · ").replace(/^t/, "T");
  const pideDos = cfg.acciones.guardarPideDos === true;

  return (
    <Pagina
      titulo="Configuración"
      descripcion={descripcion}
      pestanas={
        <Pestanas
          etiqueta="Secciones de la configuración"
          ruta={RUTA}
          parametros={{}}
          actual={pestana}
          pestanas={PESTANAS.map((x) => {
            const conteo = x.codigo === "ventas" ? pendientes.length : x.codigo === "juego" ? pedidosJuego.length : 0;
            return conteo ? { ...x, conteo } : x;
          })}
        />
      }
    >
      <div className="pn-control">
        {pestana === "ventas" && (
          <>
            <SeccionVentas
              ventas={cfg.ventas}
              ahora={sesion.ahora}
              {...(cfg.acciones.suspender ? { suspender: cfg.acciones.suspender } : {})}
              {...(cfg.acciones.reanudar ? { reanudar: cfg.acciones.reanudar } : {})}
              {...(cfg.ventas.cambio ? { quien: nombrePersona(cfg.ventas.cambio.quien, equipo) } : {})}
              hrefSuspender={conAccion({ accion: "suspender" })}
              hrefReanudar={hrefProponer({ tipo: "ventas" }, "false")}
            />
            {[...pendientes].sort((a, b) => Number(b.objeto.tipo === "ventas") - Number(a.objeto.tipo === "ventas")).map((c) => (
              <TarjetaCambio
                key={c.id}
                c={c}
                cfg={cfg}
                equipo={equipo}
                acciones={cfg.acciones.cambios[c.id]}
                yo={yo}
                hoy={hoy}
                hayVarios={pendientes.length > 1}
                hrefAprobar={conAccion({ accion: "aprobar", id: c.id })}
                hrefRechazar={conAccion({ accion: "rechazar", id: c.id })}
              />
            ))}
            {programados.length > 0 && <TablaCambios titulo="Cambios programados" cambios={programados} cfg={cfg} equipo={equipo} columnas={["Hoy", "Nuevo"]} />}
            {ultimos.length > 0 && (
              <TablaCambios
                titulo="Últimos cambios"
                cambios={ultimos}
                cfg={cfg}
                equipo={equipo}
                columnas={["Antes", "Ahora"]}
                {...(tienePermiso(sesion, "bitacora.ver") ? { hrefTodo: "/bitacora?tipo=configuracion" } : {})}
              />
            )}
          </>
        )}

        {pestana === "juego" && reglas && (
          <>
            <PedidosPendientes pedidos={pedidosJuego} con={(a, extra = {}) => conJuego({ accion: a, ...extra })} />
            <SeccionReglasJuego r={reglas} pais={uno(p, "pais")} puede={cfg.acciones.proponer === true} con={conJuego} ruta={RUTA} />
            {reglaElegida && <DialogoRegla regla={reglaElegida} volver={conJuego({})} motivos={await listaDe(repo, token, "configuracion")} />}
            <DialogosPedido
              pedido={pedidosJuego.find((x) => x.codigo === uno(p, "pedido"))}
              accion={accion}
              volver={conJuego({})}
              motivos={accion === "pedido-no" ? await listaDe(repo, token, "sop_rechazo_configuracion") : []}
            />
          </>
        )}

        {pestana === "paises" && (
          <>
            <PedidosPendientes pedidos={pedidosPaises} con={conPais} />
            <TablaPaises
              r={paises ?? (await repo.paises(token))}
              hrefVer={(codigo) => urlCon(RUTA, { pestana: "paises" }, { ver: codigo })}
              {...(correo?.ok && correo.valor.puede ? { hrefCambiar: (codigo: string) => conPais("pais", { pais: codigo }) } : {})}
              {...(correo?.ok
                ? {
                    correo: {
                      ...(correo.valor.correo ? { correo: correo.valor.correo } : {}),
                      pendiente: pedidosCorreo.length > 0,
                      ...(correo.valor.puede ? { hrefCambiar: conPais("correo-autoridad") } : {}),
                    },
                  }
                : {})}
            />
            {paisVisto && textosVistos && (
              <>
                <TextosDePais
                  pais={paisVisto}
                  r={textosVistos}
                  {...(puedeTextos ? { hrefCargar: conTexto("cargar-texto") } : {})}
                  hrefVer={(t) => conTexto("leer-texto", { texto: t })}
                />
                <DialogoServidor
                  titulo={`Cargar un texto de ${paisVisto.nombre}`}
                  detalle="Lo redacta el abogado de ese país. Nadie lo ve hasta que otra persona del equipo anote quién lo revisó."
                  abierto={accion === "cargar-texto" && puedeTextos}
                  hrefCerrar={conTexto()}
                  accion={cargarTextoPais}
                  ocultos={{ pais: paisVisto.codigo, volver: conTexto() }}
                  textoBoton="Cargar"
                  campos={[
                    { nombre: "clave", tipo: "lista", etiqueta: "Texto", opciones: [{ valor: "terminos", texto: "Términos y condiciones" }, { valor: "terminos-rifadores", texto: "Términos de rifadores" }, { valor: "politica-datos", texto: "Política de datos" }] },
                    { nombre: "idioma", tipo: "lista", etiqueta: "Idioma", valor: paisVisto.idiomaLegal, opciones: Object.entries(IDIOMA).map(([valor, texto]) => ({ valor, texto })), ayuda: `En ${paisVisto.nombre} vale el texto en ${(IDIOMA[paisVisto.idiomaLegal] ?? "").toLowerCase()}.` },
                    { nombre: "titulo", tipo: "texto", etiqueta: "Título", maximo: 120 },
                    { nombre: "corto", tipo: "area", etiqueta: "Lo importante, en corto", ayuda: COMO_ESCRIBIRLOS, maximo: 8000, filas: 5 },
                    { nombre: "puntos", tipo: "area", etiqueta: "El texto completo", ayuda: COMO_ESCRIBIRLOS, maximo: 200000, filas: 12 },
                    { nombre: "desde", tipo: "fecha", etiqueta: "Vale desde", opcional: true, min: hoy, ayuda: "Vacío: desde que se publique." },
                  ]}
                />
                {textoVisto && textoVisto.puedoRevisar && puedeTextos && (
                  <DialogoServidor
                    titulo={`${textoVisto.nombre} de ${paisVisto.nombre}`}
                    detalle="Al publicarlo, vale para quienes usen Clover en ese país. No se edita: si cambia algo, se carga otra versión."
                    abierto
                    hrefCerrar={conTexto()}
                    accion={revisarTextoPais}
                    ocultos={{ pais: paisVisto.codigo, id: textoVisto.id, volver: conTexto() }}
                    textoBoton="Publicar"
                    campos={[
                      { nombre: "abogado", tipo: "texto", etiqueta: "Quién lo revisó", maximo: 120, ayuda: "El nombre del abogado. No se muestra a la gente." },
                      { nombre: "tarjeta", tipo: "texto", etiqueta: "Su tarjeta profesional", maximo: 40 },
                    ]}
                  >
                    <LecturaTexto t={textoVisto} />
                  </DialogoServidor>
                )}
                {textoVisto && !(textoVisto.puedoRevisar && puedeTextos) && (
                  <section className="pn-tarjeta" aria-label={textoVisto.nombre}>
                    <LecturaTexto t={textoVisto} />
                    <BotonEnlace compacto href={conTexto()}>
                      Cerrar
                    </BotonEnlace>
                  </section>
                )}
              </>
            )}
            <DialogoServidor
              titulo="Correo de la autoridad"
              detalle="Ahí llegan los avisos cuando un sorteo se detiene, se suspende o cambia de fecha. Lo aprueba otra persona; apenas quede, salen los que están guardados."
              abierto={accion === "correo-autoridad" && correo?.ok === true && correo.valor.puede && pedidosCorreo.length === 0}
              hrefCerrar={volverPais}
              accion={pedirCorreoAutoridad}
              ocultos={{ id: "correo-autoridad" }}
              textoBoton="Pedir el cambio"
              campos={[{ nombre: "correo", tipo: "texto", etiqueta: "Correo", valor: correo?.ok ? (correo.valor.correo ?? "") : "", ayuda: "Uno solo. Déjalo vacío para no enviar avisos.", opcional: true, maximo: 200 }]}
              motivo={{ opciones: accion === "correo-autoridad" ? await listaDe(repo, token, "configuracion") : [] }}
            />
            {pais && (
              <DialogoServidor
                key={pais.codigo}
                titulo={`Cambiar ${pais.nombre}`}
                detalle={cfg.faltaSegunda ?? "Sigue como está hasta que otra persona lo apruebe."}
                abierto
                hrefCerrar={volverPais}
                accion={pedirCambioPais}
                ocultos={{ id: pais.codigo, autoridad_antes: pais.autoridad ?? "", idioma_antes: pais.idiomaLegal, activo_antes: String(pais.activo) }}
                textoBoton="Pedir el cambio"
                campos={[
                  { nombre: "autoridad", tipo: "texto", etiqueta: "Autoridad", valor: pais.autoridad ?? "", maximo: 80, ayuda: "Solo la ve el equipo." },
                  { nombre: "idioma", tipo: "lista", etiqueta: "Textos legales en", valor: pais.idiomaLegal, opciones: [{ valor: "es", texto: "Español" }, { valor: "en", texto: "Inglés" }, { valor: "pt", texto: "Portugués" }] },
                  ...(cambiaEstado ? [{ nombre: "activo", tipo: "opciones" as const, etiqueta: "Estado", valor: String(pais.activo), opciones: [{ valor: "true", texto: "Abierto" }, { valor: "false", texto: "Cerrado" }] }] : []),
                ]}
                motivo={{ opciones: await listaDe(repo, token, "configuracion") }}
              >
                {pais.porQueNo && <p className="pn-cuerpo pn-tenue">{pais.porQueNo}</p>}
              </DialogoServidor>
            )}
            <DialogosPedido
              pedido={pedidosPaises.find((x) => x.codigo === uno(p, "pedido"))}
              accion={accion}
              volver={volverPais}
              motivos={accion === "pedido-no" ? await listaDe(repo, token, "sop_rechazo_configuracion") : []}
            />
          </>
        )}

        {pestana === "loterias" && (
          <TarjetaAjustes
            titulo="Loterías habilitadas"
            doble={DOBLE}
            pie={
              conApi
                ? "Con las dos fuentes, Clover confirma solo. Si falta una, siempre decide una persona."
                : "Si deshabilitas una lotería, las rifas abiertas con ella siguen igual; las nuevas no la pueden elegir."
            }
          >
            <table className="cl-tabla cl-tabla--estatica">
              <caption className="cl-oculto">Loterías habilitadas</caption>
              <thead>
                <tr>
                  <th scope="col">Lotería</th>
                  <th scope="col">Día y hora</th>
                  {conApi ? (
                    <>
                      <th scope="col">Próximo sorteo</th>
                      <th scope="col">Página oficial</th>
                      <th scope="col">Segunda fuente</th>
                    </>
                  ) : (
                    <>
                      <th scope="col">Cifras que usa</th>
                      <th scope="col" className="cl-tabla__num">
                        Rifas abiertas
                      </th>
                    </>
                  )}
                  <th scope="col">Habilitada</th>
                  {(conApi ? cfg.acciones.proponer === true : editarTodo) && (
                    <th scope="col">
                      <span className="cl-oculto">Acción</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {cfg.loterias.map((l) => {
                  const nombre = NOMBRE_LOTERIA[l.loteria];
                  const o = { tipo: "loteria", loteria: l.loteria } as const;
                  const editable = puedeProponer({ ...o, campo: "habilitada" }) && !l.pendiente;
                  return (
                    <tr key={l.loteria}>
                      <td>
                        <Dos principal={nombre} detalle={l.pendiente && "Con un cambio en curso"} />
                      </td>
                      <td>
                        {DIA[l.dia]} · {l.hora}
                      </td>
                      {conApi ? (
                        <>
                          <td>
                            {l.juego && <Dos principal={mayuscula(diaLargo(l.juego.proximo.fecha))} detalle={l.juego.proximo.enVezDe && "Cambia por festivo"} />}
                          </td>
                          {[1, 2].map((n) => (
                            <td key={n}>
                              <LecturaDeFuente f={l.juego?.fuentes.find((q) => q.fuente === n)} />
                            </td>
                          ))}
                        </>
                      ) : (
                        <>
                          <td>{l.cifras.join(", ").replace(/, (\d)$/, " o $1")} últimas del premio mayor</td>
                          <td className="cl-tabla__num">
                            {l.cuantasAbiertas ?? l.rifasAbiertas.length}
                            {l.rifasAbiertas.length > 0 && (
                              <span className="cl-tabla__sub">
                                {l.rifasAbiertas.map((a) => `${a.id}${a.estado === "sorteo_por_confirmar" ? ", por confirmar" : ""}`).join(" · ")}
                              </span>
                            )}
                          </td>
                        </>
                      )}
                      <td>
                        <InterruptorUrl
                          marcado={l.habilitada}
                          etiqueta={`${nombre} habilitada`}
                          href={hrefProponer({ ...o, campo: "habilitada" }, String(!l.habilitada))}
                          reemplazar={false}
                          deshabilitado={!editable}
                          descrito={DOBLE}
                        />
                      </td>
                      {conApi
                        ? cfg.acciones.proponer === true && (
                            <td>
                              {!l.pendiente && (
                                <BotonEnlace compacto href={urlCon("/configuracion", { pestana: "loterias" }, { accion: "loteria", loteria: l.loteria })} aria-label={`Cambiar la ${nombre}`}>
                                  Cambiar
                                </BotonEnlace>
                              )}
                            </td>
                          )
                        : editarTodo && (
                            <td>
                              {editable && (
                                <BotonEnlace compacto href={hrefProponer({ ...o, campo: "dia" })} aria-label={`Cambiar día u hora de la ${nombre}`}>
                                  Cambiar día u hora
                                </BotonEnlace>
                              )}
                            </td>
                          )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TarjetaAjustes>
        )}
        {pestana === "loterias" && cfg.festivos && cfg.festivos.length > 0 && (
          <TarjetaAjustes titulo="Festivos que mueven sorteos" pie="Clover te avisa y propone la fecha. Las rifas nuevas ya salen con el día correcto.">
            <table className="cl-tabla cl-tabla--estatica">
              <caption className="cl-oculto">Festivos que mueven sorteos</caption>
              <thead>
                <tr>
                  <th scope="col">Festivo</th>
                  <th scope="col">Lotería</th>
                  <th scope="col">Jugaría el</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {cfg.festivos.map((q) => (
                  <tr key={`${q.festivo}-${q.loteria}`}>
                    <td>
                      <Dos principal={mayuscula(diaLargo(q.festivo))} detalle={q.nombre} />
                    </td>
                    <td>{NOMBRE_LOTERIA[q.loteria].replace(/^Lotería del? /, "")}</td>
                    <td>{q.juegaEl ? mayuscula(diaLargo(q.juegaEl)) : "Sin regla conocida"}</td>
                    <td>
                      {q.rifasPorMover > 0 ? (
                        <Etiq tono="alerta" texto={q.rifasPorMover === 1 ? "1 rifa por mover" : `${q.rifasPorMover} rifas por mover`} />
                      ) : (
                        <Etiq {...(q.juegaEl && q.loAnuncia ? { tono: "exito" as const, icono: "check" as const } : {})} texto={!q.juegaEl ? "Pregúntale a la lotería" : q.loAnuncia ? "Ya lo anunció" : "Falta el aviso oficial"} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TarjetaAjustes>
        )}
        {loteriaDe && (
          <DialogoServidor
            titulo={`Cambiar la ${NOMBRE_LOTERIA[loteriaDe.loteria]}`}
            detalle="Lo aprueba otra persona. Las rifas abiertas siguen con su fecha."
            abierto
            hrefCerrar="/configuracion?pestana=loterias"
            accion={pedirCambioLoteria}
            ocultos={{
              id: loteriaDe.loteria,
              era_dia: loteriaDe.dia,
              era_hora: loteriaDe.hora,
              era_pagina: loteriaDe.paginaResultados ?? "",
              era_festivo: loteriaDe.juego?.siguienteHabil ? "siguiente" : "no_se_sabe",
              ...Object.fromEntries((loteriaDe.juego?.fuentes ?? []).filter((q) => q.tieneLector).map((q) => [q.fuente === 1 ? "era_lee_oficial" : "era_lee_segunda", q.leeSola ? "si" : "no"])),
            }}
            textoBoton="Pedir el cambio"
            campos={[
              { nombre: "dia", tipo: "lista", etiqueta: "Día de juego", sinVacia: true, valor: loteriaDe.dia, opciones: Object.entries(DIA).map(([valor, texto]) => ({ valor, texto })) },
              { nombre: "hora", tipo: "hora", etiqueta: "Hora", valor: loteriaDe.hora },
              {
                nombre: "festivo", tipo: "lista", etiqueta: "Si su día es festivo", sinVacia: true, valor: loteriaDe.juego?.siguienteHabil ? "siguiente" : "no_se_sabe",
                opciones: [{ valor: "siguiente", texto: "Juega el siguiente día hábil" }, { valor: "no_se_sabe", texto: "No se sabe: lo mira una persona" }],
              },
              { nombre: "pagina", tipo: "texto", etiqueta: "Página de resultados", opcional: true, valor: loteriaDe.paginaResultados ?? "", ayuda: "Quien compró abre desde ahí lo que publica la lotería. Tiene que empezar por https.", maximo: 500 },
              ...(loteriaDe.juego?.fuentes ?? []).filter((q) => q.tieneLector).map((q) => ({
                nombre: q.fuente === 1 ? "lee_oficial" : "lee_segunda",
                tipo: "casilla" as const,
                etiqueta: `Clover lee ${q.fuente === 1 ? "la página oficial" : "la segunda fuente"}: ${q.nombre ?? ""}`,
                marcada: q.leeSola,
                ayuda: "Actívalo solo con el permiso escrito del dueño de la página.",
              })),
              { nombre: "desde", tipo: "fecha", etiqueta: "Desde cuándo", opcional: true, min: sesion.ahora.slice(0, 10), ayuda: "Vacío: apenas se apruebe." },
            ]}
            motivo={{ opciones: await listaDe(repo, token, "configuracion") }}
          />
        )}

        {pestana === "porcentajes" && (
          <TarjetaPorcentajes
            cabeza={<CabezaAjustes titulo="Porcentajes y límites" doble={DOBLE} />}
            pie={
              <p className="pn-ct-pie">
                Las rifas ya creadas conservan sus condiciones. El costo de la pasarela aplica a los pagos desde su fecha.
                {!editarTodo && cfg.acciones.proponer === true && " Tu rol solo propone los porcentajes; los demás límites los cambia el superadministrador."}
              </p>
            }
            filas={cfg.ajustes.map((a): FilaAjuste => {
              const pendiente = a.pendiente ? pendientes.find((c) => c.id === a.pendiente) : undefined;
              const o: ObjetoCambio = { tipo: "ajuste", clave: a.clave };
              const notas = [
                pendiente ? `Cambio pendiente: ${textoValor(cfg, o, pendiente.nuevo)} desde el ${aDia(pendiente.vigenteDesde)}.` : "",
                a.programado ? `Programado: ${textoAjuste(a, a.programado.valor)} desde el ${aDia(a.programado.desde)}.` : "",
              ].filter(Boolean).join(" ");
              return {
                clave: a.clave,
                nombre: a.nombre,
                ayuda: a.ayuda,
                hoy: textoAjuste(a, a.valor),
                escrito: a.unidad === "porcentaje" ? String(a.valor).replace(".", ",") : numero(a.valor),
                sufijo: SUFIJO[a.unidad],
                ...(a.unidad === "si_no" ? { siNo: true } : {}),
                ...(notas ? { nota: notas } : {}),
                ...(puedeProponer(o) && !pendiente ? { href: hrefProponer(o) } : {}),
              };
            })}
          />
        )}

        {pestana === "tamanos" && (
          <TarjetaAjustes
            titulo="Tamaños de rifa"
            doble={DOBLE}
            pie="El rifador solo puede elegir un tamaño habilitado. Uno «Por validar» espera la confirmación de la autoridad."
          >
            <table className="cl-tabla cl-tabla--estatica">
              <caption className="cl-oculto">Tamaños de rifa</caption>
              <thead>
                <tr>
                  <th scope="col">Boletos</th>
                  <th scope="col">Número</th>
                  <th scope="col">Cómo sale el ganador</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="cl-tabla__num">
                    Rifas abiertas
                  </th>
                  {editarTodo && (
                    <th scope="col">
                      <span className="cl-oculto">Acción</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {cfg.tamanos.map((t) => {
                  const o: ObjetoCambio = { tipo: "tamano", boletos: t.boletos };
                  const habilitado = t.estado === "habilitado";
                  return (
                    <tr key={t.boletos}>
                      <td className="pn-ct-tamano">{numero(t.boletos)}</td>
                      <td>{t.cifras} cifras</td>
                      <td>
                        {t.regla}
                        <span className="cl-tabla__sub">{t.fuente}</span>
                      </td>
                      <td>
                        <Etiq texto={habilitado ? "Habilitado" : "Por validar"} tono={habilitado ? "exito" : "neutra"} icono={habilitado ? "check" : "reloj"} />
                      </td>
                      <td className="cl-tabla__num">{t.rifasAbiertas}</td>
                      {editarTodo && (
                        <td>
                          {t.pendiente ? (
                            <span className="pn-tenue">Con un cambio en curso</span>
                          ) : (
                            <BotonEnlace
                              compacto
                              tono={habilitado ? "blanco" : "negro"}
                              href={hrefProponer(o, habilitado ? "por_validar" : "habilitado")}
                              aria-label={`${habilitado ? "Pasar a «Por validar»" : "Habilitar"} el tamaño de ${numero(t.boletos)} boletos`}
                            >
                              {habilitado ? "Pasar a «Por validar»" : "Habilitar"}
                            </BotonEnlace>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TarjetaAjustes>
        )}

        {pestana === "categorias" && (
          <>
            <div className="pn-ct-categorias">
              <TarjetaAjustes titulo="Permitidas" texto="El premio debe ser nuevo, con factura a nombre del rifador y la entrega respaldada por su valor.">
                <ul className="pn-ct-lista">
                  {cfg.categorias.permitidas.map((c) => {
                    const cambio = sinGuardar.find((x) => x.codigo === c.codigo);
                    const otros = sinGuardar.filter((x) => x !== cambio);
                    const alternar = cambio ? otros : [...otros, { codigo: c.codigo, nombre: c.nombre, antes: c.habilitada, despues: !c.habilitada }];
                    return (
                      <li key={c.codigo}>
                        <b className="pn-fuerte">{c.nombre}</b>
                        {cambio && <Etiq texto="Sin guardar" />}
                        <InterruptorUrl
                          marcado={cambio ? cambio.despues : c.habilitada}
                          etiqueta={`${c.nombre} permitida`}
                          href={con(alternar)}
                          deshabilitado={!puedeGuardar}
                        />
                      </li>
                    );
                  })}
                </ul>
              </TarjetaAjustes>
              <TarjetaAjustes titulo="Prohibidas" pie="No se activan desde aquí: vienen de las reglas de Clover.">
                <ul className="pn-ct-lista">
                  {cfg.categorias.prohibidas.map((x) => (
                    <li key={x}>
                      <Icono nombre="bloquear" tam={16} />
                      <span>{x}</span>
                    </li>
                  ))}
                </ul>
              </TarjetaAjustes>
            </div>
            {sinGuardar.length > 0 && (
              <BarraLote className="pn-ct-barra" texto={sinGuardar.length === 1 ? "1 cambio sin guardar" : `${sinGuardar.length} cambios sin guardar`}>
                <BotonEnlace href={con([])}>Descartar</BotonEnlace>
                <BotonEnlace tono="aprobar" href={conAccion({ accion: "guardar" })}>
                  {pideDos ? "Pedir aprobación" : "Guardar"}
                </BotonEnlace>
              </BarraLote>
            )}
          </>
        )}

        {pestana === "equipo" && (
          <>
            {avisoSegunda}
            <TarjetaAjustes titulo="Personas">
              <table className="cl-tabla cl-tabla--estatica">
                <caption className="cl-oculto">Personas del equipo</caption>
                <thead>
                  <tr>
                    <th scope="col">Persona</th>
                    <th scope="col">Rol</th>
                    <th scope="col">Último ingreso</th>
                    <th scope="col">Segundo paso</th>
                    {puedeGuardar && (
                      <th scope="col">
                        <span className="cl-oculto">Acción</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {cfg.equipo.map((x) => (
                    <tr key={x.clave}>
                      <td>
                        <div className="pn-ct-persona">
                          <span className="cl-avatar" aria-hidden="true">
                            {x.nombre.split(" ").slice(0, 2).map((y) => y.charAt(0).toUpperCase()).join("")}
                          </span>
                          <div>
                            <Dos principal={x.nombre} detalle={x.clave} />
                          </div>
                        </div>
                      </td>
                      <td>{textoRol(x.rol)}</td>
                      <td>{x.ultimoIngreso ? cuando(x.ultimoIngreso, sesion.ahora) : "—"}</td>
                      <td>{x.segundoPaso === "activo" ? <Etiq texto="Activo" tono="exito" icono="check" /> : <Etiq texto="Inactivo" />}</td>
                      {puedeGuardar && (
                        <td>
                          {x.clave !== yo && x.clave !== "fiscal.01" && (
                            <BotonEnlace compacto href={conAccion({ accion: "rol", persona: x.clave })} aria-label={`Cambiar el rol de ${x.nombre}`}>
                              Cambiar rol
                            </BotonEnlace>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TarjetaAjustes>
            <TarjetaAjustes titulo="Permisos por rol" pie={`Nadie aprueba lo que pidió. ${cfg.reglasFijas.join(" ")}`}>
              <TablaPermisos cfg={cfg} />
            </TarjetaAjustes>
          </>
        )}
      </div>

      {/* Guardar categorías: sin segunda aprobación */}
      {sinGuardar.length > 0 && (
        <DialogoDinero
          titulo={
            sinGuardar.length === 1
              ? `¿${sinGuardar[0]?.despues ? "Habilitar" : "Deshabilitar"} la categoría ${sinGuardar[0]?.nombre}?`
              : `¿Guardar ${sinGuardar.length} cambios?`
          }
          abierto={accion === "guardar"}
          hrefCerrar={base}
          accion={guardarConfiguracion}
          ocultos={{}}
          textoBoton={pideDos ? "Pedir aprobación" : "Guardar"}
          tono="aprobar"
          texto={
            sinGuardar.length === 1
              ? `Los rifadores ${sinGuardar[0]?.despues ? "la pueden" : "no la pueden"} elegir ${pideDos ? "cuando otra persona lo apruebe" : "desde hoy. No necesita segunda aprobación"}.`
              : `${pideDos ? "Cuando otra persona los apruebe" : "Desde hoy"}: ${sinGuardar.map((c) => `${c.nombre}, ${c.despues ? "habilitada" : "deshabilitada"}`).join("; ")}.${pideDos ? "" : " No necesitan segunda aprobación."}`
          }
          motivo={{ opciones: MOTIVOS_DINERO.configuracion, filas: 2 }}
        >
          {sinGuardar.map((c) => (
            <input key={c.codigo} type="hidden" name="categoria" value={`${c.codigo}:${c.despues}`} />
          ))}
        </DialogoDinero>
      )}

      {/* Cambiar el rol de una persona */}
      {persona && (
        <DialogoDinero
          key={persona.clave}
          titulo={`¿Cambiar el rol de ${persona.nombre}?`}
          abierto={accion === "rol"}
          hrefCerrar={base}
          accion={guardarConfiguracion}
          ocultos={{}}
          textoBoton={pideDos ? "Pedir el cambio" : "Cambiar el rol"}
          {...(avisoSegunda ? { despues: avisoSegunda } : {})}
          texto={`Hoy es ${textoRol(persona.rol)}. ${pideDos ? "Cuando otra persona lo apruebe, entra" : "Entra"} con los permisos nuevos y lo que aprobó antes sigue contando.`}
          motivo={{ opciones: MOTIVOS_DINERO.configuracion, filas: 2 }}
        >
          <div className="cl-campo">
            <label className="cl-campo__etiqueta" htmlFor="rol-nuevo">
              Rol nuevo
            </label>
            <span className="cl-entrada">
              <select id="rol-nuevo" name="rol" defaultValue="">
                <option value="" disabled>
                  Elige un rol
                </option>
                {cfg.roles.filter((x) => x.rol !== "fiscalizacion" && x.rol !== persona.rol).map((x) => (
                  <option key={x.rol} value={`${persona.clave}:${x.rol}`}>
                    {x.texto}
                  </option>
                ))}
              </select>
              <Icono nombre="abajo" tam={16} />
            </span>
          </div>
        </DialogoDinero>
      )}

      {elegido && puedeElegido?.aprobar === true && <Aprobar c={elegido} abierto={accion === "aprobar"} hrefCerrar={base} hoy={textoValor(cfg, elegido.objeto, elegido.anterior)} nuevo={textoValor(cfg, elegido.objeto, elegido.nuevo)} />}

      {elegido && puedeElegido?.rechazar === true && (
        <DialogoDinero
          titulo="¿Rechazar el cambio?"
          abierto={accion === "rechazar"}
          hrefCerrar={base}
          accion={rechazarCambioConfiguracion}
          ocultos={{ id: elegido.id }}
          textoBoton="Rechazar el cambio"
          texto={`${elegido.objeto.tipo === "ventas" ? "Las ventas siguen suspendidas." : `Sigue el valor actual, ${textoValor(cfg, elegido.objeto, elegido.anterior)}.`} Le avisamos a ${nombrePersona(elegido.doble.primera.quien, equipo)}.`}
          motivo={{ opciones: motivosRechazo ?? MOTIVOS_DINERO.configuracion, filas: 2 }}
        />
      )}

      {cfg.acciones.suspender === true && !cfg.ventas.suspendidas && (
        <DialogoDinero
          titulo="¿Suspender todas las ventas?"
          abierto={accion === "suspender"}
          hrefCerrar={base}
          accion={suspenderVentas}
          ocultos={{}}
          textoBoton="Suspender ventas"
          tono="rechazar"
          texto="Desde ya, nadie puede reservar ni pagar en ninguna rifa. Para reanudar se necesitan dos personas."
          motivo={{ opciones: MOTIVOS_DINERO.suspender_ventas, filas: 2 }}
        />
      )}

      {objeto && puedeProponer(objeto) && dialogoProponer(objeto)}
    </Pagina>
  );

  function dialogoProponer(o: ObjetoCambio) {
    const nuevo = uno(p, "nuevo");
    const vigente = aIso(uno(p, "vigente")) ?? (o.tipo === "ventas" ? hoy : primeroDelMesSiguiente(hoy));
    const comun = { abierto: true, hrefCerrar: base, objeto: o, vigente };
    let props: Pick<PropsProponer, "titulo" | "detalle" | "nuevo" | "fijo" | "sufijo" | "loteria" | "confirmar" | "motivos"> | undefined;
    if (o.tipo === "ventas") {
      props = {
        titulo: "¿Pedir que se reanuden las ventas?",
        detalle: "Tu aprobación queda como 1 de 2. Las ventas siguen suspendidas hasta que otra persona apruebe.",
        nuevo: "false",
        ...(motivosReanudar ? { motivos: motivosReanudar } : {}),
      };
    } else if (o.tipo === "ajuste") {
      const a = cfg.ajustes.find((x) => x.clave === o.clave);
      if (!a) return null;
      const siNo = a.unidad === "si_no";
      const valor = siNo ? (nuevo ? Number(nuevo === "1") : Number(!a.valor)) : nuevo ? Number(nuevo.replace(",", ".")) : NaN;
      const actual = textoAjuste(a, a.valor);
      props = {
        titulo: "¿Guardar y pedir la segunda aprobación?",
        detalle: `${a.nombre} ${Number.isFinite(valor) ? `pasa de ${actual} a ${textoAjuste(a, valor)}` : `hoy está en ${actual}`}. Sigue en ${actual} hasta que otra persona apruebe.`,
        sufijo: SUFIJO[a.unidad],
        ...(siNo ? { nuevo: String(valor), fijo: true } : nuevo ? { nuevo: a.unidad === "pesos" && Number.isFinite(valor) ? numero(valor) : nuevo } : {}),
      };
    } else if (o.tipo === "loteria") {
      const l = cfg.loterias.find((x) => x.loteria === o.loteria);
      if (!l) return null;
      const nombre = NOMBRE_LOTERIA[l.loteria];
      const habilitar = nuevo ? nuevo === "true" : !l.habilitada;
      const abiertas = l.cuantasAbiertas ?? l.rifasAbiertas.length;
      props = o.campo === "habilitada"
        ? {
            titulo: `¿${habilitar ? "Habilitar" : "Deshabilitar"} la ${nombre}?`,
            detalle: habilitar
              ? "Los rifadores la podrán elegir cuando otra persona apruebe."
              : `${abiertas ? `Hay ${rifas(abiertas)} con esta lotería y ${abiertas === 1 ? "sigue" : "siguen"} igual; las nuevas no la podrán elegir.` : "Las rifas nuevas no la podrán elegir."} Sigue habilitada hasta que otra persona apruebe.`,
            nuevo: String(habilitar),
          }
        : {
            titulo: `¿Cambiar el día o la hora de la ${nombre}?`,
            detalle: abiertas
              ? `Hay ${rifas(abiertas)} con esta lotería. Sus fechas no cambian solas: hay que reprogramarlas.`
              : `Hoy juega el ${DIA[l.dia].toLowerCase()} a las ${l.hora}. Sigue así hasta que otra persona apruebe.`,
            loteria: { dia: l.dia, hora: l.hora },
          };
    } else {
      const t = cfg.tamanos.find((x) => x.boletos === o.boletos);
      if (!t) return null;
      const habilitar = nuevo ? nuevo === "habilitado" : t.estado !== "habilitado";
      props = habilitar
        ? {
            titulo: `¿Habilitar rifas de ${numero(t.boletos)} boletos?`,
            detalle: `Los rifadores podrán crearlas cuando otra persona apruebe. Cómo sale el ganador: ${t.regla.charAt(0).toLowerCase()}${t.regla.slice(1)}.`,
            nuevo: "habilitado",
            confirmar: "La autoridad confirmó esta regla por escrito.",
          }
        : {
            titulo: `¿Pasar ${numero(t.boletos)} boletos a «Por validar»?`,
            detalle: `Nadie podrá crear rifas nuevas de este tamaño. ${t.rifasAbiertas ? `Hay ${rifas(t.rifasAbiertas)} y ${t.rifasAbiertas === 1 ? "sigue" : "siguen"} igual.` : "No hay rifas abiertas."}`,
            nuevo: "por_validar",
          };
    }
    return <DialogoProponer key={codificarObjeto(o)} {...comun} {...props} {...(cfg.faltaSegunda && o.tipo !== "ventas" ? { aviso: cfg.faltaSegunda } : {})} />;
  }
}

const SUFIJO = { porcentaje: "%", pesos: "$", dias: "días", rifas: "rifas", boletos: "boletos", mb: "MB", si_no: "" } as const;

/** La segunda aprobación: la da otra persona, después de confirmar que lo revisó. */
function Aprobar({ c, abierto, hrefCerrar, hoy, nuevo }: { c: CambioConfiguracion; abierto: boolean; hrefCerrar: string; hoy: string; nuevo: string }) {
  const ventas = c.objeto.tipo === "ventas";
  const pasarela = c.objeto.tipo === "ajuste" && c.objeto.clave === "pasarela";
  const casilla = ventas ? "Revisé el motivo de la suspensión." : c.comunicado ? "Leí el comunicado de la pasarela." : "Revisé el cambio y su motivo.";
  return (
    <DialogoDinero
      titulo={ventas ? "¿Reanudar las ventas?" : `¿Aprobar ${queCambia(c)}?`}
      abierto={abierto}
      hrefCerrar={hrefCerrar}
      accion={aprobarCambioConfiguracion}
      ocultos={{ id: c.id, casilla_texto: casilla }}
      textoBoton={ventas ? "Reanudar las ventas" : "Aprobar el cambio"}
      tono="aprobar"
      texto={
        ventas
          ? "Eres la segunda aprobación. Las personas pueden comprar otra vez en todas las rifas a la venta."
          : `Pasa de ${hoy} a ${nuevo} ${pasarela ? "para los pagos " : ""}desde el ${aDia(c.vigenteDesde)}. Con tu aprobación se completan las dos.${pasarela ? " Lo ya cobrado no cambia." : ""}`
      }
      casilla={{ nombre: "leido", texto: casilla }}
      despues={
        <label className="cl-campo">
          <span className="cl-campo__etiqueta">
            Comentario <span className="pn-rotulo-nota">(opcional)</span>
          </span>
          <span className="cl-entrada">
            <textarea name="comentario" rows={2} maxLength={500} />
          </span>
        </label>
      }
    />
  );
}
