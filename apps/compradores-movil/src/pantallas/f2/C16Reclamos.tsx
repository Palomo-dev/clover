/** C16 · «Mis reclamos» (`/reclamo`): la lista, del más nuevo al más viejo. */
import { type ReclamoCuenta, fecha } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useCarga } from "@/datos/repositorio";
import { BotonIcono, Etiqueta, Fila, Grupo, type NombreIcono } from "@/locales";
import { useAlVolver } from "../cuenta/gustos-comun";
import { Centrado, Esperando, MarcoCuenta, NoCargo } from "../cuenta/piezas";

export const estadoReclamo = (r: Pick<ReclamoCuenta, "estado">) => (r.estado === "cerrado" ? "Resuelto" : r.estado === "respondido" ? "Te respondimos" : "En revisión");
export const tonoReclamo = (r: Pick<ReclamoCuenta, "estado">) => (r.estado === "cerrado" ? "activa" : "exito");
const cuando = (r: ReclamoCuenta) => (r.estado === "cerrado" && r.cerradoEn ? fecha(r.cerradoEn) : fecha(r.fecha));

const ICONOS: [RegExp, NombreIcono][] = [
  [/pago|cobro/i, "tarjeta"],
  [/entrega|premio/i, "regalo"],
  [/boleto/i, "boleto"],
  [/sorteo|resultado/i, "premio"],
  [/cuenta/i, "perfil"],
];
const iconoDe = (tema: string): NombreIcono => ICONOS.find(([q]) => q.test(tema))?.[1] ?? "reportar";

export default function C16Reclamos() {
  const c = useCarga(async (r) => (await r.cuenta()).reclamos);
  useAlVolver(() => void c.refrescar());
  const nuevo = () => router.push("/reclamo/nuevo");
  const lista = c.estado === "listo" ? c.datos : null;
  return (
    <MarcoCuenta
      titulo="Mis reclamos"
      respaldo="/perfil/cuenta"
      testID="reclamos"
      centrada={c.estado === "error" || lista?.length === 0}
      acciones={lista?.length ? <BotonIcono variante="relleno" icono="mas" etiqueta="Abrir un reclamo" onPress={nuevo} /> : undefined}
    >
      {c.estado === "cargando" ? (
        <Esperando etiqueta="Cargando tus reclamos" altos={[160]} />
      ) : c.estado === "error" ? (
        <NoCargo titulo="No pudimos cargar tus reclamos" onReintentar={c.reintentar} />
      ) : c.datos.length === 0 ? (
        <Centrado icono="reportar" titulo="No tienes reclamos" texto="Si algo sale mal con un pago, un boleto o un premio, cuéntanos." acciones={[{ texto: "Abrir un reclamo", onPress: nuevo }]} />
      ) : (
        <Grupo>
          {c.datos.map((r, i, l) => (
            <Fila
              key={r.id}
              icono={iconoDe(r.tema)}
              titulo={r.tema}
              detalle={`${r.id} · ${cuando(r)}`}
              derecha={<Etiqueta tono={tonoReclamo(r)}>{estadoReclamo(r)}</Etiqueta>}
              sinFlecha
              onPress={() => router.push(`/reclamo/${encodeURIComponent(r.id)}`)}
              linea={i < l.length - 1}
              etiqueta={`${r.tema}, ${r.id}, ${cuando(r)}, ${estadoReclamo(r)}`}
            />
          ))}
        </Grupo>
      )}
    </MarcoCuenta>
  );
}
