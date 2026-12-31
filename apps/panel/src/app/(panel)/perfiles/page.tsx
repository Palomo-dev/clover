import { Avatar, Cifra, Datos, Detalle, ListaReglas, Pliegue, SeccionDetalle, Verificado, type ReglaPanel } from "@clover/ui-web";
import { fotoDe } from "@/locales/moderacion/conversacion";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { ClavePersona, Riesgo } from "@/datos/tipos/comun";
import type { DetallePerfil, PestanaPerfiles, PruebaIdentidad, TipoVerificacion } from "@/datos/tipos/operacion";
import { porComparar, sePuedeComparar, UMBRALES_IDENTIDAD } from "@/datos/tipos/operacion";
import { aprobarPerfil, rechazarPerfil, verDocumento } from "@/acciones/operacion";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { Historial, Razon, Sugerencia } from "@/locales/bloques";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { cuando, fecha, fechaCorta, fechaHora, hora, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import {
  BarraDecision, BotonConCandado, BotonEnlace, Cola, EnlaceTexto, Fila, Herramientas, Pagina, PanelFiltros, Pestanas, Responsable, VencenHoy, type Filtro,
} from "@/locales/marco";
import { exigirPantalla } from "@/locales/sesion";
import { PERMISOS_POR_ROL, tienePermiso } from "@/reglas/permisos";
import { ConMono, Etiq, EtiquetaRiesgo, NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";
import { DialogoPasar } from "@/locales/operacion/DialogoPasar";
import { ImagenesIdentidad, VisorComparar } from "@/locales/operacion/identidad";
import { DialogoDocumento, DialogoRechazarPerfil } from "@/locales/operacion/perfiles";
import { CuentasRepetidas, VisorDosCuentas } from "@/locales/operacion/repetidas";

import { frenada } from "@/datos/tipos/automatica";
import { bloquearCuenta } from "@/acciones/servidor";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { hrefArchivo } from "@/locales/servidor/enlaces";
import { Lectura } from "@/locales/servidor/Lectura";
import { listaDe, paraPasar } from "@/locales/servidor/lista";
import { Luz, SemaforoRevision, sinColor } from "@/locales/servidor/Semaforo";

export const metadata = { title: "Perfiles" };

const RUTA = "/perfiles";
const TIPO: Record<TipoVerificacion, string> = { rifador: "Rifador", comprador: "Comprador" };
const ESTADO = {
  por_revisar: { texto: "En revisión", tono: "activa", vence: "Vence" },
  aprobado: { texto: "Aprobado", tono: "exito", vence: "Aprobado" },
  rechazado: { texto: "Rechazado", tono: "alerta", vence: "Rechazado" },
} as const;
const PRUEBA: Record<PruebaIdentidad["codigo"], { titulo: string; corto: string; sub?: string }> = {
  rostro: { titulo: "Coincidencia del rostro con la cédula", corto: "rostro" },
  vida: { titulo: "Prueba de vida", corto: "prueba de vida" },
  documento: { titulo: "Autenticidad del documento", corto: "documento auténtico" },
  datos: { titulo: "Datos leídos y digitados", corto: "datos", sub: "Nombre, número y nacimiento" },
  edad: { titulo: "Mayoría de edad", corto: "mayoría de edad" },
  listas: { titulo: "Listas restrictivas", corto: "listas" },
};
const ESTADO_PRUEBA: Record<PruebaIdentidad["estado"], { texto: string; falla: boolean }> = {
  bajo_umbral: { texto: "Bajo el umbral", falla: true },
  supera_umbral: { texto: "Supera el umbral", falla: false },
  coinciden: { texto: "Coinciden", falla: false },
  no_coinciden: { texto: "No coinciden", falla: true },
  cumple: { texto: "Cumple", falla: false },
  no_cumple: { texto: "No cumple", falla: true },
};

const falla = (x: PruebaIdentidad) => ESTADO_PRUEBA[x.estado].falla;
const resultado = (x: PruebaIdentidad) => (x.valor !== null ? `${x.valor} %` : (x.resultadoTexto ?? "—"));
const umbral = (x: PruebaIdentidad) => (x.umbral !== null ? `${x.umbral} %` : (x.umbralTexto ?? "—"));
const dia = (f: string) => fecha(`${f}T12:00:00-05:00`);

function anios(nacimiento: string, ahora: string): number {
  const [a = 0, m = 0, d = 0] = nacimiento.split("-").map(Number);
  const [d2 = 0, m2 = 0, a2 = 0] = fecha(ahora).split("/").map(Number);
  return a2 - a - (m2 < m || (m2 === m && d2 < d) ? 1 : 0);
}

/** La cifra que decide: la prueba más lejos de su umbral si algo falló; si no, el rostro. Sin rostro, ninguna. */
function CifraQueDecide({ pruebas }: { pruebas: PruebaIdentidad[] }) {
  const con = pruebas.filter((x): x is PruebaIdentidad & { valor: number; umbral: number } => x.valor !== null && x.umbral !== null);
  const peor = [...con].sort((a, b) => a.valor - a.umbral - (b.valor - b.umbral))[0];
  const x = peor && falla(peor) ? peor : con.find((y) => y.codigo === "rostro");
  if (!x) return null;
  return (
    <SeccionDetalle>
      <Cifra
        etiqueta={x.codigo === "rostro" ? "Coincidencia del rostro" : PRUEBA[x.codigo].titulo}
        valor={`${x.valor} %`}
        detalle={`El mínimo es ${x.umbral} %`}
        medida={{ valor: x.valor, limite: x.umbral, cumple: !falla(x) }}
      />
    </SeccionDetalle>
  );
}

function Pruebas({ d, hrefCompleta }: { d: DetallePerfil; hrefCompleta: string }) {
  const regla = (x: PruebaIdentidad): ReglaPanel => ({
    clave: x.codigo,
    texto: PRUEBA[x.codigo].titulo,
    detalle: `${resultado(x)} · mínimo ${umbral(x)}`,
    estado: falla(x) ? "no-cumple" : "cumple",
  });
  if (d.pruebas.length === 0) return null;
  const mal = d.pruebas.filter(falla);
  const bien = d.pruebas.filter((x) => !falla(x));
  const nombres = bien.map((x) => PRUEBA[x.codigo].corto).join(", ").replace(/, ([^,]*)$/, " y $1");
  return (
    <SeccionDetalle titulo="Lo que revisó el proveedor" accion={<EnlaceTexto href={hrefCompleta}>Ver la respuesta completa</EnlaceTexto>}>
      {mal.length > 0 && <ListaReglas reglas={mal.map(regla)} />}
      {bien.length > 0 && (
        <Pliegue titulo={`${bien.length} ${bien.length === 1 ? "prueba cumple" : "pruebas cumplen"}`} detalle={nombres.charAt(0).toUpperCase() + nombres.slice(1)}>
          <ListaReglas reglas={bien.map(regla)} />
        </Pliegue>
      )}
    </SeccionDetalle>
  );
}

/** «3 boletos en 2 compras · $ 40.000»; en el ejemplo, «3 boletos en 2 rifas». */
function textoCompras(c: DetallePerfil["datos"]["compras"]): string {
  if (c.boletos === 0) return "Ninguna";
  const boletos = c.boletos === 1 ? "1 boleto" : `${numero(c.boletos)} boletos`;
  return c.valor === undefined ? `${boletos} en ${c.rifas} rifas` : `${boletos} en ${c.rifas === 1 ? "1 compra" : `${numero(c.rifas)} compras`} · ${pesos(c.valor)}`;
}

/** A3 · Perfiles. Estados: ?id= · ?filtros=1 · ?accion=rechazar · comparar · aprobar · pasar · documento · proveedor · umbrales. */
export default async function Perfiles({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A3", "perfiles.ver");
  const repo = obtenerRepositorio();
  const pestana = (param(p, "pestana") ?? "por_revisar") as PestanaPerfiles;
  const cola = await repo.colaPerfiles(token, {
    pestana,
    ...(param(p, "q") ? { busqueda: param(p, "q") } : {}),
    ...(param(p, "tipo") ? { tipo: param(p, "tipo") as TipoVerificacion } : {}),
    ...(param(p, "riesgo") ? { riesgo: param(p, "riesgo") as Riesgo } : {}),
    ...(param(p, "responsable") ? { responsable: param(p, "responsable") as ClavePersona } : {}),
    pagina: Number(param(p, "pagina") ?? 1),
  });
  const id = param(p, "id") ?? cola.elementos[0]?.id;
  const d = id ? await repo.detallePerfil(token, id as `US-${string}`) : null;
  const accion = param(p, "accion");
  const pasar = await paraPasar(repo, token, "perfil", accion);
  const volver = urlCon(RUTA, p, { accion: undefined, con: undefined, motivo: undefined });
  // La cuenta bancaria la confirma Finanzas: aquí solo se ve cómo va.
  const veCuentas = fuenteDeDatos() === "api" && tienePermiso(sesion, "finanzas.ver");
  const cuentas = d && veCuentas ? await repo.cuentasBancarias(token, "todas") : null;
  const cuenta = cuentas?.ok ? cuentas.valor.filas.find((x) => x.usuario === d?.id) : undefined;
  const con = (a: string) => urlCon(RUTA, p, { accion: a });
  const ahora = sesion.ahora;
  const r = cola.resumen;
  const equipo = await repo.equipo();
  const decisores = equipo.filter((x) => PERMISOS_POR_ROL[x.rol].includes("perfiles.decidir")).map((x) => x.clave);
  const ofrece = (a: string) => d?.acciones.find((x) => x.accion === a);
  const aprobar = ofrece("aprobar");
  const rechazar = ofrece("rechazar");
  const conApi = fuenteDeDatos() === "api";
  const repetidas = d?.repetidas ?? [];
  const sinComparar = porComparar(repetidas);
  const otra = accion === "comparar" ? repetidas.find((x) => x.id === param(p, "con")) : undefined;
  // El bloqueo de la cuenta es aparte de la revisión: se pone y se levanta en cualquier estado.
  const veBloqueo = conApi && tienePermiso(sesion, "reclamos.ver");
  const bloqueado = d && veBloqueo ? await repo.bloqueoVigente(token, d.id) : null;
  const bloqueo = bloqueado?.ok ? bloqueado.valor : null;
  const puedeBloquear = !!d && bloqueado?.ok === true && !bloqueo && tienePermiso(sesion, "reclamos.bloquear");

  const filtros: Filtro[] = [
    { nombre: "tipo", etiqueta: "Tipo", opciones: [{ valor: "", texto: "Todos" }, { valor: "rifador", texto: "Rifador" }, { valor: "comprador", texto: "Comprador" }] },
    { nombre: "riesgo", etiqueta: "Riesgo", opciones: [{ valor: "", texto: "Todos" }, { valor: "alto", texto: "Riesgo alto" }, { valor: "medio", texto: "Riesgo medio" }, { valor: "bajo", texto: "Riesgo bajo" }] },
    { nombre: "responsable", etiqueta: "Responsable", opciones: [{ valor: "", texto: "Cualquiera" }, ...decisores.map((c) => ({ valor: c, texto: NOMBRE_PERSONA[c] }))] },
  ];

  const lista = (
    <Cola
      etiqueta="Cola de perfiles"
      ruta={RUTA}
      parametros={p}
      rotulos={["Perfil", pestana === "aprobados" ? "Aprobado" : pestana === "rechazados" ? "Rechazado" : "Vence"]}
      total={cola.total}
      pagina={cola.pagina}
      porPagina={cola.porPagina}
      herramientas={<Herramientas ruta={RUTA} parametros={p} buscar="Nombre, alias, Id o documento" etiquetaBuscar="Buscar por nombre, alias, Id o documento" filtros={filtros} />}
      vacia={
        <ColaSinFilas
          ruta={RUTA}
          parametros={p}
          filtros={filtros}
          ninguno="Ningún perfil"
          titulo={pestana === "por_revisar" ? "Quedaste al día" : "No hay perfiles en esta pestaña."}
        />
      }
    >
      {cola.elementos.map((f) => (
        <Fila
          key={f.id}
          href={urlCon(RUTA, p, { id: f.id, accion: undefined, filtros: undefined })}
          elegida={f.id === id}
          titulo={
            <>
              {f.nombre}
              {f.estado === "aprobado" && f.tipo === "rifador" && <Verificado soloIcono etiqueta="Rifador verificado" />}
            </>
          }
          detalle={`${f.id} · ${f.empresa ?? TIPO[f.tipo]}`}
          dato={cuando(f.decidido ?? f.vence, ahora)}
          datoDetalle={conApi ? <Luz revision={f.revision} /> : `Riesgo ${f.riesgo}`}
        />
      ))}
    </Cola>
  );

  return (
    <Pagina
      titulo="Perfiles"
      marcas={<VencenHoy n={r.vencenHoy} />}
      descripcion={
        r.porRevisar > 0 ? `${r.porRevisar} por revisar · ${r.riesgoAlto} con riesgo alto · plazo de ${r.plazoHoras} horas` : `Nada por revisar · plazo de ${r.plazoHoras} horas`
      }
      acciones={<BotonEnlace href={con("umbrales")}>Ver umbrales</BotonEnlace>}
      pestanas={
        <Pestanas
          etiqueta="Estado de los perfiles"
          ruta={RUTA}
          parametros={p}
          actual={pestana}
          pestanas={[
            { codigo: "por_revisar", texto: "Por revisar", conteo: cola.pestanas.por_revisar },
            { codigo: "aprobados", texto: "Aprobados" },
            { codigo: "rechazados", texto: "Rechazados" },
            // Con el servidor, «Todos» son todas las cuentas: también quien compra y quien no terminó su registro.
            { codigo: "todos", texto: "Todos", ...(conApi ? { href: "/perfiles/cuentas" } : {}) },
            ...(conApi ? [{ codigo: "videollamadas", texto: "Videollamadas", href: "/perfiles/videollamadas" }] : []),
            ...(conApi ? [{ codigo: "certificados", texto: "Certificados", href: "/perfiles/certificados" }] : []),
            ...(conApi && tienePermiso(sesion, "reclamos.ver") ? [{ codigo: "bloqueos", texto: "Bloqueadas", href: "/perfiles/bloqueos" }] : []),
            ...(conApi && tienePermiso(sesion, "piloto.ver") ? [{ codigo: "invitados", texto: "Invitados", href: "/perfiles/invitados" }] : []),
          ]}
        />
      }
      cola={lista}
    >
      {param(p, "filtros") === "1" ? (
        <PanelFiltros ruta={RUTA} parametros={p} filtros={filtros} resultado={`${cola.total} ${cola.total === 1 ? "perfil" : "perfiles"} con estos filtros`} />
      ) : !d ? (
        cola.total === 0 && pestana === "por_revisar" && !param(p, "q") ? (
          <DetalleVacio titulo="Nada por revisar" texto="Te avisamos en la campana cuando llegue un perfil." />
        ) : (
          <DetalleVacio titulo={cola.total === 0 ? "Aquí ves cada perfil" : "Elige un perfil"} texto="Su documento, lo que falló y lo que puedes decidir." />
        )
      ) : otra ? (
        <VisorDosCuentas key={otra.id} nombre={d.nombre} imagenes={d.imagenes} otra={otra} volver={volver}>
          {rechazar && !rechazar.bloqueo && (
            <>
              <BotonEnlace tono="rechazar" href={urlCon(RUTA, p, { accion: "rechazar", con: undefined, motivo: "suplantacion" })}>
                Usa su identidad
              </BotonEnlace>
              <BotonEnlace tono="rechazar" href={urlCon(RUTA, p, { accion: "rechazar", con: undefined, motivo: "persona_con_otra_cuenta" })}>
                Es la misma persona
              </BotonEnlace>
            </>
          )}
          {aprobar && !aprobar.bloqueo && !otra.coincide.includes("documento") && (
            <BotonEnlace tono="aprobar" href={urlCon(RUTA, p, { accion: "aprobar", con: undefined })}>
              Son dos personas
            </BotonEnlace>
          )}
        </VisorDosCuentas>
      ) : accion === "comparar" ? (
        <VisorComparar
          nombre={d.nombre}
          volver={volver}
          imagenes={d.imagenes}
          puntajes={d.pruebas
            .filter((x) => x.codigo === "rostro" || x.codigo === "vida")
            .map((x) => ({ rotulo: x.codigo === "rostro" ? "Coincidencia del rostro" : "Prueba de vida", valor: x.valor ?? 0, umbral: x.umbral ?? 0 }))}
        >
          {rechazar && !rechazar.bloqueo && (
            <BotonEnlace tono="rechazar" href={con("rechazar")}>
              Rechazar
            </BotonEnlace>
          )}
          {aprobar && !aprobar.bloqueo && (
            <BotonEnlace tono="aprobar" href={con("aprobar")}>
              Aprobar
            </BotonEnlace>
          )}
        </VisorComparar>
      ) : (
        <Detalle
          inicio={
            <Avatar className="pn-avatar" decorativo nombre={d.nombre} iniciales={d.nombre.split(" ").slice(0, 2).map((x) => x.charAt(0)).join("")} {...fotoDe(d.id)} />
          }
          titulo={
            <>
              {d.nombre} {d.estado === "aprobado" && d.tipo === "rifador" && <Verificado soloIcono etiqueta="Rifador verificado" />}
            </>
          }
          referencia={[d.id, d.alias !== d.id && d.alias, d.datos.ciudad].filter(Boolean).join(" · ")}
          vence={{ etiqueta: ESTADO[d.estado].vence, valor: cuando(d.estado === "por_revisar" ? d.vence : (d.decision?.cuando ?? d.decidido ?? d.vence), ahora) }}
          estado={
            <>
              <Etiq texto={ESTADO[d.estado].texto} tono={ESTADO[d.estado].tono} />
              <EtiquetaRiesgo riesgo={d.riesgo} largo />
              {bloqueo && <Etiq texto="Cuenta bloqueada" tono="activa" icono="candado" />}
              <Etiq texto={d.estado === "por_revisar" && d.tipo === "rifador" ? "Quiere ser rifador" : TIPO[d.tipo]} tono="base" />
            </>
          }
          acciones={
            (aprobar || rechazar) && (
              <BarraDecision
                responsable={<Responsable {...(d.responsable ? { nombre: NOMBRE_PERSONA[d.responsable] } : {})} />}
                hrefPasar={con("pasar")}
                notas={
                  (aprobar?.bloqueo ?? rechazar?.bloqueo) && (
                    <Razon id="p-bloqueo-razon">
                      <ConMono texto={(aprobar?.bloqueo ?? rechazar?.bloqueo)?.texto ?? ""} />
                    </Razon>
                  )
                }
              >
                {rechazar?.bloqueo ? (
                  <BotonConCandado id="p-bloqueo">Rechazar</BotonConCandado>
                ) : (
                  <BotonEnlace tono="rechazar" href={con("rechazar")}>
                    Rechazar
                  </BotonEnlace>
                )}
                {aprobar?.bloqueo ? (
                  <BotonConCandado id="p-bloqueo">Aprobar</BotonConCandado>
                ) : (
                  <BotonEnlace tono="aprobar" href={con("aprobar")}>
                    Aprobar
                  </BotonEnlace>
                )}
              </BarraDecision>
            )
          }
        >
          {d.revisandoAhora && (
            <SeccionDetalle>
              <p className="pn-nota" role="note">
                <Icono nombre="ojo" />
                <span>
                  {NOMBRE_PERSONA[d.revisandoAhora.quien]} está revisando este perfil desde las {hora(d.revisandoAhora.desde)}.
                </span>
              </p>
            </SeccionDetalle>
          )}
          <CuentasRepetidas
            cuentas={repetidas}
            hrefComparar={Object.fromEntries(repetidas.map((x) => [x.id, urlCon(RUTA, p, { accion: "comparar", con: x.id })]))}
            hrefPerfil={Object.fromEntries(repetidas.filter((x) => x.conPerfil).map((x) => [x.id, `${RUTA}?pestana=todos&id=${x.id}`]))}
          />
          <SemaforoRevision {...(d.revision ? { revision: d.revision } : {})} enlace={sesion.permisos.includes("revision.ver")} {...(conApi ? { vacio: sinColor(d.estado === "por_revisar") } : {})} />
          <CifraQueDecide pruebas={d.pruebas} />
          <Pruebas d={d} hrefCompleta={con("proveedor")} />
          <SeccionDetalle
            titulo="Documento y selfie"
            {...(sePuedeComparar(d.imagenes)
              ? {
                  accion: (
                    <BotonEnlace compacto icono="ojo" href={con("comparar")}>
                      Comparar lado a lado
                    </BotonEnlace>
                  ),
                }
              : {})}
          >
            <ImagenesIdentidad imagenes={d.imagenes} />
          </SeccionDetalle>
          {d.certificado && (
            <SeccionDetalle titulo="Certificado de Cámara de Comercio">
              <a className="cl-enlace" href={hrefArchivo(d.certificado)} target="_blank" rel="noopener noreferrer">
                Abrir el archivo
              </a>
            </SeccionDetalle>
          )}
          <Lectura lineas={d.lecturaCertificado} />
          {d.sugerencia && (
            <SeccionDetalle>
              <Sugerencia sugerencia={d.sugerencia} />
            </SeccionDetalle>
          )}
          <SeccionDetalle titulo="Datos del perfil">
            <Datos
              filas={[
                { etiqueta: "Nombre completo", valor: d.datos.nombreCompleto },
                {
                  etiqueta: "Documento",
                  valor: (
                    <>
                      {d.datos.documentoTipo} •••• {d.datos.documentoFinal}{" "}
                      {(!conApi || d.acciones.some((a) => a.accion === "ver_documento")) && <EnlaceTexto href={con("documento")}>Ver completo</EnlaceTexto>}
                    </>
                  ),
                },
                { etiqueta: "Nacimiento", valor: d.datos.nacimiento ? `${dia(d.datos.nacimiento)} · ${anios(d.datos.nacimiento, ahora)} años` : "Sin dato" },
                { etiqueta: "Celular", valor: d.datos.celularVerificado ? `Verificado el ${dia(d.datos.celularVerificado)}` : "Sin verificar" },
                { etiqueta: "Correo", valor: d.datos.correoVerificado ? `Verificado el ${dia(d.datos.correoVerificado)}` : "Sin verificar" },
                ...(conApi ? [] : [{ etiqueta: "Cuenta creada", valor: dia(d.datos.cuentaCreada) }]),
                { etiqueta: "Pide ser", valor: d.datos.pideSer },
                { etiqueta: "Compras", valor: textoCompras(d.datos.compras) },
                { etiqueta: "Reportes en su contra", valor: d.datos.reportes },
              ]}
            />
          </SeccionDetalle>
          {conApi && (
            <SeccionDetalle titulo="Cuenta bancaria" {...(cuenta ? { accion: <EnlaceTexto href={`/finanzas/cuentas?estado=todas&id=${cuenta.id}`}>{cuenta.estado === "por_confirmar" ? "Revisarla" : "Ver la cuenta"}</EnlaceTexto> } : {})}>
              {cuenta ? (
                <Datos
                  filas={[
                    { etiqueta: "Estado", valor: cuenta.estadoTexto },
                    { etiqueta: "Cuenta", valor: `${cuenta.banco} •••• ${cuenta.ultimos4}` },
                    { etiqueta: "Titular", valor: cuenta.titularCoincide ? cuenta.titular : `${cuenta.titular} · no es el del perfil` },
                  ]}
                />
              ) : (
                <p className="pn-tenue">{veCuentas ? "Todavía no la registra." : "La confirma Finanzas."}</p>
              )}
            </SeccionDetalle>
          )}
          {(bloqueo || puedeBloquear) && (
            <SeccionDetalle
              titulo="Acceso a la cuenta"
              accion={
                bloqueo ? (
                  <EnlaceTexto href={`/perfiles/bloqueos?id=${bloqueo.id}`}>Ver el bloqueo</EnlaceTexto>
                ) : (
                  <BotonEnlace compacto tono="rechazar" href={con("bloquear")} scroll={false}>
                    Bloquear la cuenta
                  </BotonEnlace>
                )
              }
            >
              <p className="pn-tenue">{bloqueo ? `Bloqueada desde el ${fechaHora(bloqueo.bloqueo.cuando)}. ${bloqueo.detalle}` : "Puede entrar y usar Clover."}</p>
            </SeccionDetalle>
          )}
          <SeccionDetalle titulo="Señales del caso">
            <Datos
              filas={[
                { etiqueta: "Intento", valor: conApi ? d.intento.numero : `${d.intento.numero} de ${d.intento.maximo}` },
                { etiqueta: "Recibido", valor: fechaCorta(d.recibido) },
                ...d.senales.map((s) => ({ etiqueta: s.rotulo, valor: s.valor })),
              ]}
            />
          </SeccionDetalle>
          <Historial eventos={d.historial} hrefBitacora={`/bitacora?usuario_codigo=${d.id}`} />
        </Detalle>
      )}

      <Dialogo
        titulo="Cuándo un perfil llega a esta cola"
        detalle="Si cualquiera de estos puntajes queda por debajo, lo revisa una persona."
        abierto={accion === "umbrales"}
        hrefCerrar={volver}
        ancho={460}
      >
        <table className="cl-tabla cl-tabla--estatica pn-tabla">
          <thead>
            <tr>
              <th scope="col">Prueba</th>
              <th scope="col">Umbral</th>
            </tr>
          </thead>
          <tbody>
            {(["rostro", "vida", "documento"] as const).map((k) => (
              <tr key={k}>
                <td>{k === "rostro" ? "Coincidencia del rostro" : PRUEBA[k].titulo}</td>
                <td>
                  <b>{UMBRALES_IDENTIDAD[k]} %</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="pn-tenue">Se cambian en Configuración con doble aprobación.</p>
        <PieDialogo hrefCerrar={volver} cancelar="Entendido" />
      </Dialogo>

      {d && (
        <>
          <Dialogo
            titulo="Respuesta del proveedor de identidad"
            detalle={`Consulta ${d.consulta.id} · ${fechaHora(d.consulta.cuando)} · ${d.consulta.proveedor}`}
            abierto={accion === "proveedor"}
            hrefCerrar={volver}
            ancho={640}
          >
            <table className="cl-tabla cl-tabla--estatica pn-tabla">
              <thead>
                <tr>
                  <th scope="col">Prueba</th>
                  <th scope="col">Resultado</th>
                  <th scope="col">Umbral</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {d.pruebas.map((x) => (
                  <tr key={x.codigo}>
                    <td>
                      {PRUEBA[x.codigo].titulo}
                      {PRUEBA[x.codigo].sub && <span className="cl-tabla__sub">{PRUEBA[x.codigo].sub}</span>}
                    </td>
                    <td>{resultado(x)}</td>
                    <td>{umbral(x)}</td>
                    <td className={falla(x) ? "pn-rojo" : undefined}>{ESTADO_PRUEBA[x.estado].texto}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PieDialogo hrefCerrar={volver} cancelar="Cerrar" />
          </Dialogo>
          <DialogoDocumento
            key={`documento-${d.id}`}
            abierto={accion === "documento" && (!conApi || d.acciones.some((a) => a.accion === "ver_documento"))}
            hrefCerrar={volver}
            accion={verDocumento}
            id={d.id}
            tipo={d.datos.documentoTipo}
            final={d.datos.documentoFinal}
            {...(conApi ? { motivos: accion === "documento" ? await listaDe(repo, token, "ver_documento") : [] } : {})}
          />
          <DialogoServidor
            titulo="¿Bloquear esta cuenta?"
            detalle={`${d.nombre} no podrá entrar, comprar ni publicar. Le avisamos, y se puede levantar después.`}
            abierto={accion === "bloquear" && puedeBloquear}
            hrefCerrar={volver}
            accion={bloquearCuenta}
            ocultos={{ id: d.id }}
            textoBoton="Bloquear"
            tono="rechazar"
            motivo={{ opciones: accion === "bloquear" ? await listaDe(repo, token, "bloquear_cuenta") : [] }}
          />
          <DialogoRechazarPerfil
            key={`rechazar-${d.id}-${param(p, "motivo") ?? ""}`}
            {...(param(p, "motivo") ? { motivo: param(p, "motivo") as string } : {})}
            abierto={accion === "rechazar" && !!rechazar && !rechazar.bloqueo}
            hrefCerrar={volver}
            accion={rechazarPerfil}
            id={d.id}
            nombre={d.nombre}
            intento={d.intento.numero}
            maximo={d.intento.maximo}
          />
          <DialogoAccion
            titulo="¿Aprobar este perfil?"
            detalle={
              d.tipo === "rifador"
                ? `${d.nombre} queda verificado como rifador y puede crear su primera rifa. El sello de verificado aparece en su perfil.`
                : `${d.nombre} queda verificado como comprador y puede comprar boletos a su nombre.`
            }
            abierto={accion === "aprobar" && !!aprobar && !aprobar.bloqueo}
            hrefCerrar={volver}
            accion={aprobarPerfil}
            ocultos={{ id: d.id }}
            textoBoton="Aprobar"
            tono="aprobar"
          >
            {frenada(d.revision) && !d.bajoUmbral && (
              <div className="cl-campo">
                <label className="cl-campo__etiqueta" htmlFor="a3-nota-freno">
                  Por qué lo apruebas aunque el sistema lo frenó <span className="pn-rotulo-nota">(mínimo 20 caracteres)</span>
                </label>
                <span className="cl-entrada">
                  <textarea id="a3-nota-freno" name="nota" rows={3} required minLength={20} maxLength={500} />
                </span>
              </div>
            )}
            {d.bajoUmbral && (
              <>
                <p className="pn-nota">
                  <Icono nombre="alerta" />
                  <span>
                    {d.pruebas.every((x) => !falla(x)) ? "El sistema no la aprobó." : d.pruebas.filter(falla).length === 1 ? "Hay 1 prueba que no cumple." : `Hay ${d.pruebas.filter(falla).length} pruebas que no cumplen.`} Tienes que explicar por qué apruebas.
                  </span>
                </p>
                <div className="cl-campo">
                  <label className="cl-campo__etiqueta" htmlFor="a3-nota-aprobar">
                    Por qué apruebas aunque haya puntajes bajo el umbral <span className="pn-rotulo-nota">(mínimo 20 caracteres)</span>
                  </label>
                  <span className="cl-entrada">
                    <textarea id="a3-nota-aprobar" name="nota" rows={3} required minLength={20} maxLength={500} />
                  </span>
                </div>
              </>
            )}
            {sinComparar.length > 0 && (
              <>
                {!frenada(d.revision) && !d.bajoUmbral && (
                  <div className="cl-campo">
                    <label className="cl-campo__etiqueta" htmlFor="a3-nota-distintas">
                      Por qué son dos personas <span className="pn-rotulo-nota">(mínimo 20 caracteres)</span>
                    </label>
                    <span className="cl-entrada">
                      <textarea id="a3-nota-distintas" name="nota" rows={3} required minLength={20} maxLength={500} />
                    </span>
                  </div>
                )}
                <label className="cl-casilla">
                  <input type="checkbox" name="personas_distintas" required />
                  <span className="cl-casilla__texto">Comparé las fotos con las de {sinComparar.map((x) => x.nombre).join(" y ")}: se parecen, pero son dos personas.</span>
                </label>
              </>
            )}
            <label className="cl-casilla">
              <input type="checkbox" name="revision" required />
              <span className="cl-casilla__texto">Revisé la cédula y la selfie, y confirmo que son de la misma persona, tomada en vivo.</span>
            </label>
          </DialogoAccion>
          <DialogoPasar
            abierto={accion === "pasar"}
            hrefCerrar={volver}
            pantalla="A3"
            id={d.id}
            que="este perfil"
            personas={pasar?.personas ?? decisores}
            {...(pasar ? { motivos: pasar.motivos } : {})}
            {...(d.responsable ? { actual: d.responsable } : {})}
          />
        </>
      )}
    </Pagina>
  );
}
