import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import type { ClavePersona, IdCaso, IdRifa } from "@/datos/tipos/comun";
import type { FilaCaso, FiltroReclamos, PestanaReclamos } from "@/datos/tipos/dinero";
import { FilasReclamos, type IngresoFila } from "@/locales/dinero/a9/ColaReclamos";
import { DetalleCaso } from "@/locales/dinero/a9/DetalleCaso";
import { casosPorPersona, PESTANA_DE_TIPO, PESTANAS, resultadoCorto, RUTA, urge, type PestanaPantalla } from "@/locales/dinero/a9/util";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { numero } from "@/locales/formato";
import { BotonEnlace, Cola, Herramientas, Pagina, PanelFiltros, Pestanas, VencenHoy, type Filtro } from "@/locales/marco";
import { evaluarFraude, liberarCorreo } from "@/acciones/servidor";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { exigirPantalla } from "@/locales/sesion";
import { PERMISOS_POR_ROL, tienePermiso } from "@/reglas/permisos";

export const metadata = { title: "Reclamos y fraude" };

const POR_PAGINA = 8;
const VACIA: Record<PestanaPantalla, { titulo: string; texto: string }> = {
  casos: { titulo: "Quedaste al día", texto: "Los casos nuevos llegan desde la ayuda de la app." },
  alertas: { titulo: "Quedaste al día", texto: "Las alertas nuevas las marca el asistente o una regla automática." },
  bloqueos: { titulo: "Quedaste al día", texto: "Aquí llega cada enlace de pago o teléfono que se bloquea en un chat." },
  cerrados: { titulo: "Todavía no hay casos cerrados", texto: "Aparecen aquí cuando se resuelve el primero." },
};
const NADA: Record<PestanaPantalla, string> = {
  casos: "Nadie está esperando respuesta",
  alertas: "Ninguna alerta por decidir",
  bloqueos: "Ningún bloqueo por decidir",
  cerrados: "Nada cerrado todavía",
};
const ROTULO: Record<PestanaPantalla, string> = { casos: "Caso", alertas: "Alerta", bloqueos: "Bloqueo", cerrados: "Caso" };
const CONTAR: Record<PestanaPantalla, [string, string]> = { casos: ["caso", "casos"], alertas: ["alerta", "alertas"], bloqueos: ["bloqueo", "bloqueos"], cerrados: ["caso", "casos"] };
const NOTA = "Las marca el asistente o una regla automática. Nada se bloquea ni se sanciona hasta que una persona decida.";

/**
 * A9 · Reclamos y fraude. Estados por URL: `?id=CS-0418` · `?pestana=alertas|bloqueos|cerrados` ·
 * `?filtros=1` · `&accion=resolver|cerrar-sin-accion|bloquear|descartar|levantar|escalar|reasignar|levantar-cuenta|datos`
 * (las dos últimas con `&usuario=`). También entiende `?pestana=alertas&segmento=cerrados`, como en enlaces de antes.
 */
export default async function Reclamos({ searchParams }: { searchParams: Promise<Parametros> }) {
  const pedidos = await searchParams;
  const { token, sesion } = await exigirPantalla("A9", "reclamos.ver");
  const repo = obtenerRepositorio();

  const filtrando = param(pedidos, "filtros") === "1";
  const idPedido = filtrando ? undefined : (param(pedidos, "id") as IdCaso | undefined);
  const pedido = idPedido ? await repo.detalleCaso(token, idPedido) : null;

  // Sin pestaña en la URL, manda el caso que se abre.
  const enUrl = param(pedidos, "pestana");
  const cerradosDeAntes = param(pedidos, "segmento") === "cerrados";
  const deTipo = PESTANAS.find((x) => x === enUrl);
  let pestana: PestanaPantalla = enUrl === "cerrados" || cerradosDeAntes ? "cerrados" : (deTipo ?? "casos");
  if (!enUrl && !cerradosDeAntes && pedido?.ok) pestana = pedido.valor.estado === "cerrado" ? "cerrados" : PESTANA_DE_TIPO[pedido.valor.tipo];
  const tipo = PESTANAS.find((x) => x === (cerradosDeAntes ? (deTipo ?? "casos") : param(pedidos, "tipo")));
  const p: Parametros = { ...pedidos, pestana, segmento: undefined, tipo: pestana === "cerrados" ? tipo : undefined };

  const cerrados = pestana === "cerrados";
  const leer = async (f: FiltroReclamos) => {
    const r = await repo.colaReclamos(token, f);
    if (r.ok) return r.valor;
    if (r.error === "sin_permiso") redirect("/sin-permiso");
    throw new Error(r.mensaje);
  };
  /** Todas las filas de una pestaña, sin filtros. */
  const leerTodas = async (x: PestanaReclamos, segmento: "abiertos" | "cerrados") => {
    const filas: FilaCaso[] = [];
    for (let pagina = 1; pagina <= 20; pagina++) {
      const t = await leer({ pestana: x, segmento, pagina, porPagina: 100 });
      filas.push(...t.filas.elementos);
      if (t.filas.elementos.length === 0 || filas.length >= t.filas.total) break;
    }
    return filas;
  };

  const rifa = param(p, "rifa") as IdRifa | undefined;
  const responsable = param(p, "responsable") as ClavePersona | undefined;
  const busqueda = param(p, "q");
  const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
  const filtro: FiltroReclamos = {
    ...(param(p, "mios") === "1" ? { asignadosAMi: true } : {}),
    ...(rifa ? { rifa } : {}),
    ...(responsable ? { responsable } : {}),
    ...(busqueda ? { busqueda } : {}),
  };

  const [equipo, abiertos] = await Promise.all([repo.equipo(), Promise.all(PESTANAS.map((x) => leerTodas(x, "abiertos"))).then((x) => x.flat())]);

  let resumen;
  let filas: FilaCaso[];
  let total: number;
  let conRifa: FilaCaso[];
  if (pestana === "cerrados") {
    // Cada tipo llega en su cola: se juntan, del más reciente al más antiguo.
    const tipos = tipo ? [tipo] : PESTANAS;
    const colas = await Promise.all(tipos.map((x) => leer({ ...filtro, pestana: x, segmento: "cerrados", pagina: 1, porPagina: pagina * POR_PAGINA })));
    resumen = colas[0]?.resumen;
    total = colas.reduce((n, c) => n + c.filas.total, 0);
    filas = colas
      .flatMap((c) => c.filas.elementos)
      .sort((a, b) => (b.cerrado ?? b.vence).localeCompare(a.cerrado ?? a.vence))
      .slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
    conRifa = filtrando || rifa ? (await Promise.all(PESTANAS.map((x) => leerTodas(x, "cerrados")))).flat() : [];
  } else {
    const cola = await leer({ ...filtro, pestana, segmento: "abiertos", pagina, porPagina: POR_PAGINA });
    resumen = cola.resumen;
    total = cola.filas.total;
    filas = cola.filas.elementos;
    conRifa = abiertos.filter((f) => PESTANA_DE_TIPO[f.tipo] === pestana);
  }

  const id = filtrando ? undefined : (idPedido ?? filas[0]?.id);
  const accion = param(p, "accion");
  const detalle = pedido ?? (id ? await repo.detalleCaso(token, id) : null);

  // Lo que la fila no trae se lee del detalle: cómo se cerró, y el canal y el motivo de un ingreso bloqueado (A-07).
  const resultados: Record<string, string> = {};
  const ingresos: Record<string, IngresoFila> = {};
  await Promise.all(
    filas.map(async (f) => {
      if (!cerrados && (f.clase !== "ingreso_bloqueado" || f.ingreso)) return;
      const det = f.id === id && detalle?.ok ? detalle : await repo.detalleCaso(token, f.id);
      if (!det.ok) return;
      if (det.valor.cierre) resultados[f.id] = resultadoCorto(det.valor.cierre.resultado);
      if (det.valor.tipo === "alerta" && det.valor.ingreso) ingresos[f.id] = { canal: det.valor.ingreso.canal, motivo: det.valor.ingreso.motivo };
    }),
  );

  const rifas = new Map<string, string>();
  for (const f of conRifa) if (f.rifa) rifas.set(f.rifa.id, `${f.rifa.id} · ${f.rifa.nombre}`);
  const filtros: Filtro[] = [
    ...(cerrados
      ? [
          {
            nombre: "tipo",
            etiqueta: "Tipo",
            opciones: [
              { valor: "", texto: "Todos" },
              { valor: "casos", texto: "Casos de soporte" },
              { valor: "alertas", texto: "Alertas de fraude" },
              { valor: "bloqueos", texto: "Bloqueos en chats" },
            ],
          },
        ]
      : []),
    {
      nombre: "responsable",
      etiqueta: "Responsable",
      opciones: [
        { valor: "", texto: "Cualquiera" },
        ...equipo.filter((x) => PERMISOS_POR_ROL[x.rol].includes("reclamos.resolver")).map((x) => ({ valor: x.clave, texto: x.nombre })),
      ],
    },
    {
      nombre: "rifa",
      etiqueta: "Rifa",
      opciones: [{ valor: "", texto: "Todas" }, ...[...rifas].map(([valor, texto]) => ({ valor, texto })).sort((a, b) => a.valor.localeCompare(b.valor))],
    },
    { nombre: "mios", etiqueta: "Asignados a mí", opciones: [{ valor: "", texto: "Todos los casos" }, { valor: "1", texto: "Solo asignados a mí" }] },
  ];

  const [uno, varios] = CONTAR[pestana];
  const pendientes = resumen?.pendientes ?? 0;
  const sinNada = total === 0 && !busqueda && !filtros.some((f) => param(p, f.nombre));

  const conApi = fuenteDeDatos() === "api";
  const evalua = conApi && tienePermiso(sesion, "reclamos.resolver");
  const libera = conApi && tienePermiso(sesion, "avisos.rebotes");
  const cerrarDialogo = urlCon(RUTA, p, { accion: undefined });

  let contenido: ReactNode;
  if (filtrando) {
    contenido = <PanelFiltros ruta={RUTA} parametros={p} filtros={filtros} resultado={`${numero(total)} ${total === 1 ? uno : varios}`} />;
  } else if (detalle?.ok) {
    contenido = (
      <DetalleCaso d={detalle.valor} sesion={sesion} equipo={equipo} parametros={{ ...p, id }} enCola={casosPorPersona(abiertos)} {...(accion ? { accion } : {})} />
    );
  } else if (detalle) {
    if (detalle.error === "sin_permiso") redirect("/sin-permiso");
    contenido = <DetalleVacio titulo="No encontramos ese caso" texto="Elige otro de la cola." />;
  } else {
    contenido = sinNada ? <DetalleVacio titulo={NADA[pestana]} /> : <DetalleVacio titulo="Elige un caso" texto="Aquí ves qué pasó, lo que encontramos y qué puedes hacer." />;
  }

  return (
    <Pagina
      titulo="Reclamos y fraude"
      marcas={<VencenHoy n={abiertos.filter((f) => urge(f, sesion.ahora)).length} />}
      descripcion={
        pendientes === 0 ? "Nada pendiente" : `${numero(pendientes)} ${pendientes === 1 ? "pendiente" : "pendientes"}${resumen?.asignadosAMi ? ` · ${numero(resumen.asignadosAMi)} ${resumen.asignadosAMi === 1 ? "asignado" : "asignados"} a ti` : ""}`
      }
      {...((evalua && pestana === "alertas") || (libera && pestana === "casos")
        ? {
            acciones:
              pestana === "alertas" ? (
                <BotonEnlace icono="buscar" href={urlCon(RUTA, p, { accion: "evaluar" })} scroll={false}>
                  Buscar alertas ahora
                </BotonEnlace>
              ) : (
                <BotonEnlace icono="correo" href={urlCon(RUTA, p, { accion: "liberar-correo" })} scroll={false}>
                  Liberar un correo
                </BotonEnlace>
              ),
          }
        : {})}
      pestanas={
        <Pestanas
          etiqueta="Tipos de caso"
          ruta={RUTA}
          parametros={p}
          actual={pestana}
          soltar={["q", "rifa", "responsable", "mios", "tipo", "usuario"]}
          pestanas={[
            { codigo: "casos", texto: "Casos de soporte", conteo: resumen?.pestanas.casos ?? 0 },
            { codigo: "alertas", texto: "Alertas de fraude", conteo: resumen?.pestanas.alertas ?? 0 },
            { codigo: "bloqueos", texto: "Bloqueos en chats", conteo: resumen?.pestanas.bloqueos ?? 0 },
            { codigo: "cerrados", texto: "Cerrados" },
          ]}
        />
      }
      cola={
        <Cola
          etiqueta="Cola de casos"
          ruta={RUTA}
          parametros={p}
          herramientas={<Herramientas ruta={RUTA} parametros={p} buscar="Caso, usuario o rifa" filtros={filtros} />}
          rotulos={[ROTULO[pestana], cerrados ? "Cerrado" : "Vence"]}
          total={total}
          pagina={pagina}
          porPagina={POR_PAGINA}
          {...(pestana === "alertas" || pestana === "bloqueos" ? { nota: NOTA } : {})}
          vacia={<ColaSinFilas ruta={RUTA} parametros={p} filtros={filtros} ninguno={pestana === "alertas" ? "Ninguna alerta" : pestana === "bloqueos" ? "Ningún bloqueo" : "Ningún caso"} {...VACIA[pestana]} />}
        >
          <FilasReclamos
            filas={filas}
            href={(x) => urlCon(RUTA, p, { id: x, filtros: undefined, accion: undefined, usuario: undefined })}
            ahora={sesion.ahora}
            yo={sesion.persona.clave}
            nombres={Object.fromEntries(equipo.map((x) => [x.clave, x.nombre]))}
            ingresos={ingresos}
            {...(cerrados ? { resultados } : {})}
            {...(id ? { elegida: id } : {})}
          />
        </Cola>
      }
    >
      {contenido}
      <DialogoServidor
        titulo="¿Buscar alertas ahora?"
        detalle="Pasamos todas las reglas de fraude por las cuentas y las compras. Solo crea alertas; no bloquea a nadie."
        abierto={accion === "evaluar" && evalua}
        hrefCerrar={cerrarDialogo}
        accion={evaluarFraude}
        ocultos={{}}
        textoBoton="Buscar"
      />
      <DialogoServidor
        titulo="Liberar un correo"
        detalle="Un correo se bloquea solo cuando sus mensajes rebotan o alguien los marca como no deseados. Libéralo si la persona confirma que ya lo recibe."
        abierto={accion === "liberar-correo" && libera}
        hrefCerrar={cerrarDialogo}
        accion={liberarCorreo}
        ocultos={{}}
        textoBoton="Liberar"
        campos={[{ nombre: "correo", tipo: "texto", etiqueta: "Correo", maximo: 200 }]}
      />
    </Pagina>
  );
}
