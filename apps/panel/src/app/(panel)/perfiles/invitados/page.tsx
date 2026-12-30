/** Perfiles · invitados: quién puede entrar mientras Clover solo abre con invitación. Estados: ?estado=vigente|retirado · ?id= · ?accion=invitar|retirar|volver. */
import { Datos, Detalle, SeccionDetalle } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import { invitarPersona, retirarInvitado } from "@/acciones/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaVacia, DetalleVacio } from "@/locales/estados";
import { cuando, fechaHora, numero } from "@/locales/formato";
import { BarraDecision, BotonEnlace, Cola, Fila, Pagina, Pestanas } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Invitados" };

const RUTA = "/perfiles/invitados";
const ESTADOS = [
  { codigo: "vigente", texto: "Pueden entrar" },
  { codigo: "retirado", texto: "Retirados" },
] as const;

export default async function Invitados({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A3", "piloto.ver");
  const estado = ESTADOS.find((e) => e.codigo === param(p, "estado"))?.codigo ?? "vigente";
  const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
  const x = await obtenerRepositorio().invitados(token, estado, pagina);
  if (!x.ok) return <NoDisponible titulo="Invitados" mensaje={x.mensaje} />;
  const { elementos, total, porPagina, puede } = x.valor;
  const i = elementos.find((q) => q.id === param(p, "id")) ?? elementos[0];
  const base: Parametros = i ? { ...p, id: i.id } : p;
  const volver = urlCon(RUTA, base, { accion: undefined });
  const accion = puede ? param(p, "accion") : undefined;
  const alDia = estado === "vigente";
  return (
    <Pagina
      titulo="Invitados"
      descripcion={alDia ? (total === 0 ? "Nadie invitado todavía" : `${numero(total)} ${total === 1 ? "puede" : "pueden"} entrar`) : `${numero(total)} ${total === 1 ? "retirado" : "retirados"}`}
      acciones={
        <>
          <BotonEnlace href="/perfiles">Volver a Perfiles</BotonEnlace>
          {puede && (
            <BotonEnlace tono="negro" href={urlCon(RUTA, base, { accion: "invitar" })}>
              Invitar a alguien
            </BotonEnlace>
          )}
        </>
      }
      pestanas={<Pestanas etiqueta="Estado de la invitación" ruta={RUTA} parametros={{}} clave="estado" actual={estado} pestanas={[...ESTADOS]} />}
      cola={
        <Cola
          etiqueta="Invitados"
          ruta={RUTA}
          parametros={p}
          rotulos={["Correo o celular", alDia ? "Invitado" : "Retirado"]}
          total={total}
          pagina={pagina}
          porPagina={porPagina}
          nota="El equipo del panel entra sin invitación."
          vacia={<ColaVacia titulo={alDia ? "Nadie invitado todavía" : "No has retirado a nadie"} texto={alDia ? "Invita a alguien con su correo o su celular." : "Aquí queda a quien le quites la invitación."} />}
        >
          {elementos.map((q) => (
            <Fila
              key={q.id}
              href={urlCon(RUTA, { estado, pagina: param(p, "pagina") }, { id: q.id })}
              elegida={q.id === i?.id}
              titulo={q.contacto}
              detalle={q.nota ?? "Sin nota"}
              dato={cuando(q.retirado ?? q.invitado, sesion.ahora)}
              datoDetalle={q.tieneCuenta ? "Ya tiene cuenta" : "Sin cuenta"}
            />
          ))}
        </Cola>
      }
    >
      {!i ? (
        <DetalleVacio titulo={alDia ? "Invita a la primera persona" : "Nada que ver aquí"} texto={alDia ? "Por ahora, a Clover solo entra quien invites." : "Cuando le quites la invitación a alguien, aparece aquí."} />
      ) : (
        <Detalle
          titulo={i.contacto}
          estado={<Etiq texto={i.retirado ? "Retirado" : "Puede entrar"} tono={i.retirado ? "neutra" : "exito"} />}
          {...(puede
            ? {
                acciones: (
                  <BarraDecision responsable={i.retirado ? "No recibe códigos para entrar." : `Entra a la app o a la web con este ${i.medio} y el código que le llega.`}>
                    <BotonEnlace {...(i.retirado ? { tono: "negro" as const } : {})} href={urlCon(RUTA, base, { accion: i.retirado ? "volver" : "retirar" })}>
                      {i.retirado ? "Volver a invitar" : "Quitar la invitación"}
                    </BotonEnlace>
                  </BarraDecision>
                ),
              }
            : {})}
        >
          <SeccionDetalle titulo="La invitación">
            <Datos
              filas={[
                { etiqueta: "Nota", valor: i.nota ?? "Sin nota" },
                { etiqueta: "Invitado", valor: fechaHora(i.invitado) },
                ...(i.retirado ? [{ etiqueta: "Retirado", valor: fechaHora(i.retirado) }] : []),
                { etiqueta: "Cuenta", valor: i.tieneCuenta ? "Ya la creó" : "Todavía no la crea" },
                { etiqueta: "Permiso para usar sus datos", valor: i.aceptoDatos ? "Lo aceptó" : "Todavía no lo acepta" },
              ]}
            />
          </SeccionDetalle>
        </Detalle>
      )}
      <DialogoServidor
        titulo="Invitar a alguien"
        detalle="Podrá crear su cuenta con ese correo o ese celular. No le escribimos: avísale tú."
        abierto={accion === "invitar"}
        hrefCerrar={volver}
        accion={invitarPersona}
        ocultos={{ id: "invitar" }}
        textoBoton="Invitar"
        campos={[
          { tipo: "texto", nombre: "contacto", etiqueta: "Correo o celular", ayuda: "nombre@correo.com o 300 123 4567", maximo: 254 },
          { tipo: "texto", nombre: "nota", etiqueta: "Nota", ayuda: "Solo la ve el equipo. Por ejemplo: rifador de Cali.", opcional: true, maximo: 160 },
        ]}
      />
      {i && !i.retirado && (
        <DialogoServidor
          titulo="¿Quitar esta invitación?"
          detalle={`${i.contacto} deja de recibir códigos y se cierran sus sesiones. Su cuenta no se borra.`}
          abierto={accion === "retirar"}
          hrefCerrar={volver}
          accion={retirarInvitado}
          ocultos={{ id: i.id, contacto: i.contacto }}
          textoBoton="Quitar la invitación"
        />
      )}
      {i?.retirado && (
        <DialogoServidor
          titulo="¿Volver a invitar?"
          detalle={`${i.contacto} podrá entrar otra vez con su cuenta de siempre.`}
          abierto={accion === "volver"}
          hrefCerrar={volver}
          accion={invitarPersona}
          ocultos={{ id: i.id, contacto: i.contacto }}
          textoBoton="Volver a invitar"
        />
      )}
    </Pagina>
  );
}
