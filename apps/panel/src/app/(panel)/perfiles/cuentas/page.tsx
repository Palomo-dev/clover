/** Perfiles · todas las cuentas, desde que alguien se registra. Estados: ?tipo=todos|rifadores|compradores|sin_terminar · ?q= · ?id=. */
import { Datos, Detalle, SeccionDetalle, Verificado } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import type { CuentaRegistrada } from "@/datos/tipos/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaVacia, DetalleVacio } from "@/locales/estados";
import { cuando, fechaHora, numero } from "@/locales/formato";
import { BotonEnlace, Cola, EnlaceTexto, Fila, Herramientas, Pagina, Pestanas } from "@/locales/marco";
import { FotoPersona } from "@/locales/moderacion/conversacion";
import { Etiq } from "@/locales/operacion/piezas";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Cuentas registradas" };

const RUTA = "/perfiles/cuentas";
const TIPOS = [
  { codigo: "todos", texto: "Todas" },
  { codigo: "rifadores", texto: "Rifadores" },
  { codigo: "compradores", texto: "Compradores" },
  { codigo: "sin_terminar", texto: "Sin terminar" },
] as const;
const TONO = { comprador: "base", sin_enviar: "neutra", en_revision_manual: "activa", aprobada: "exito", rechazada: "alerta" } as const;
const SIN_NOMBRE = "Sin nombre todavía";

const contacto = (x: { texto: string; confirmado: boolean } | undefined) => (x ? `${x.texto} · ${x.confirmado ? "confirmado" : "sin confirmar"}` : "No lo ha dado");
const cuantas = (n: number, una: string, varias: string) => (n === 0 ? "Ninguna" : `${numero(n)} ${n === 1 ? una : varias}`);

function identidad(c: CuentaRegistrada): string {
  switch (c.estado) {
    case "sin_enviar":
      return "Empezó el registro de rifador y no ha enviado su cédula y su selfie.";
    case "en_revision_manual":
      return "Ya envió sus documentos y espera que alguien los revise.";
    case "aprobada":
      return "Su identidad está aprobada.";
    case "rechazada":
      return "Su identidad se rechazó.";
    default:
      return "Compra boletos. No ha pedido ser rifador.";
  }
}

export default async function CuentasRegistradas({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A3", "perfiles.ver");
  const tipo = TIPOS.find((t) => t.codigo === param(p, "tipo"))?.codigo ?? "todos";
  const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
  const busqueda = param(p, "q")?.trim();
  const x = await obtenerRepositorio().cuentasRegistradas(token, { tipo, pagina, ...(busqueda ? { busqueda } : {}) });
  if (!x.ok) return <NoDisponible titulo="Cuentas registradas" mensaje={x.mensaje} />;
  const { elementos, total, porPagina } = x.valor;
  const c = elementos.find((q) => q.id === param(p, "id")) ?? elementos[0];
  return (
    <Pagina
      titulo="Cuentas registradas"
      descripcion={`${numero(total)} ${total === 1 ? "cuenta" : "cuentas"}${busqueda ? " con esa búsqueda" : ""} · la más nueva primero`}
      acciones={<BotonEnlace href="/perfiles">Volver a Perfiles</BotonEnlace>}
      pestanas={<Pestanas etiqueta="Tipo de cuenta" ruta={RUTA} parametros={{}} clave="tipo" actual={tipo} pestanas={[...TIPOS]} />}
      cola={
        <Cola
          etiqueta="Cuentas registradas"
          ruta={RUTA}
          parametros={p}
          rotulos={["Cuenta", "Se registró"]}
          total={total}
          pagina={pagina}
          porPagina={porPagina}
          herramientas={<Herramientas ruta={RUTA} parametros={p} buscar="Nombre, código o correo" conservar={["tipo"]} />}
          vacia={
            <ColaVacia
              titulo={busqueda ? "Ninguna cuenta con esa búsqueda" : "No hay cuentas aquí"}
              texto={busqueda ? "Prueba con el correo completo o con el código que empieza por US." : "Cada persona aparece apenas se registra en la app o en la web."}
            />
          }
        >
          {elementos.map((q) => (
            <Fila
              key={q.id}
              href={urlCon(RUTA, p, { id: q.id })}
              elegida={q.id === c?.id}
              inicio={<FotoPersona id={q.id} nombre={q.nombre} />}
              titulo={
                <>
                  {q.nombre ?? SIN_NOMBRE}
                  {q.estado === "aprobada" && <Verificado soloIcono etiqueta="Rifador verificado" />}
                </>
              }
              detalle={`${q.id} · ${q.tipo === "rifador" ? "Rifador" : "Comprador"}`}
              dato={cuando(q.creada, sesion.ahora)}
              datoDetalle={q.bloqueada ? "Bloqueada" : q.tipo === "rifador" ? q.estadoTexto : undefined}
            />
          ))}
        </Cola>
      }
    >
      {!c ? (
        <DetalleVacio titulo="Aquí ves cada cuenta" texto="Cuándo se registró, en qué va y qué ha hecho en Clover." />
      ) : (
        <Detalle
          inicio={<FotoPersona id={c.id} nombre={c.nombre} grande />}
          titulo={c.nombre ?? SIN_NOMBRE}
          referencia={[c.id, c.ciudad].filter(Boolean).join(" · ")}
          estado={
            <>
              <Etiq texto={c.estadoTexto} tono={TONO[c.estado]} />
              {c.bloqueada && <Etiq texto="Cuenta bloqueada" tono="activa" icono="candado" />}
            </>
          }
        >
          <SeccionDetalle
            titulo="Identidad"
            accion={
              c.conDocumentos ? (
                <EnlaceTexto href={`/perfiles?pestana=${c.estado === "en_revision_manual" ? "por_revisar" : c.estado === "aprobada" ? "aprobados" : c.estado === "rechazada" ? "rechazados" : "todos"}&id=${c.id}`}>
                  Ver sus documentos
                </EnlaceTexto>
              ) : undefined
            }
          >
            <p>{identidad(c)}</p>
          </SeccionDetalle>
          <SeccionDetalle titulo="La cuenta">
            <Datos
              filas={[
                { etiqueta: "Se registró", valor: fechaHora(c.creada) },
                { etiqueta: "Último ingreso", valor: c.ultimoIngreso ? fechaHora(c.ultimoIngreso) : "Sin ingresos" },
                { etiqueta: "Correo", valor: contacto(c.correo) },
                { etiqueta: "Celular", valor: contacto(c.celular) },
              ]}
            />
          </SeccionDetalle>
          <SeccionDetalle titulo="Lo que ha hecho">
            <Datos
              filas={[
                { etiqueta: "Boletos comprados", valor: c.boletos === 0 ? "Ninguno" : numero(c.boletos) },
                ...(c.tipo === "rifador"
                  ? [{ etiqueta: "Rifas", valor: `${cuantas(c.rifas, "rifa", "rifas")}${c.borradores > 0 ? ` · ${numero(c.borradores)} en borrador` : ""}` }]
                  : []),
              ]}
            />
          </SeccionDetalle>
        </Detalle>
      )}
    </Pagina>
  );
}
