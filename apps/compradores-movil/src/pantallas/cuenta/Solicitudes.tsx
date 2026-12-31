/** Todas las personas que quieren escribirle. Se responden dentro de cada chat, con el mensaje a la vista. */
import { fechaBandeja } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useCarga } from "@/datos/repositorio";
import { Fila, Grupo, TituloGrande } from "@/locales";
import { iniciales } from "@/pantallas/f3/comun/datos";
import { AvatarF3 } from "@/pantallas/f3/comun/piezas";
import { useAlVolver } from "./gustos-comun";
import { Aparte, Centrado, ConSesion, Esperando, MarcoCuenta, NoCargo } from "./piezas";

function Contenido() {
  const c = useCarga((r) => r.solicitudesMensajes(), []);
  useAlVolver(() => void c.refrescar());
  return (
    <MarcoCuenta respaldo="/mensajes" testID="solicitudes" refrescar={{ actualizando: c.actualizando, onRefresh: () => void c.recargar() }}>
      <TituloGrande>Solicitudes</TituloGrande>
      {c.estado === "cargando" ? (
        <Esperando etiqueta="Cargando tus solicitudes" altos={[80, 80]} />
      ) : c.estado === "error" ? (
        <NoCargo titulo="No cargaron tus solicitudes" onReintentar={c.reintentar} />
      ) : c.datos.length === 0 ? (
        <Centrado icono="mensajes" titulo="Nada por responder" texto="No tienes solicitudes por responder." />
      ) : (
        <>
          <Grupo>
            {c.datos.map((s, i) => (
              <Fila
                key={s.id}
                izquierda={<AvatarF3 iniciales={iniciales(s.nombre)} foto={s.foto} tamano={48} />}
                titulo={s.nombre}
                detalle={`${s.vistaPrevia} · ${fechaBandeja(s.fecha, new Date())}`}
                linea={i < c.datos.length - 1}
                onPress={() => router.push(`/chat/${encodeURIComponent(s.id)}`)}
              />
            ))}
          </Grupo>
          <Aparte>No saben que los leíste hasta que aceptes.</Aparte>
        </>
      )}
    </MarcoCuenta>
  );
}

export default function PantallaSolicitudes() {
  return (
    <ConSesion ruta="/solicitudes" texto="Ingresa para ver quién quiere escribirte.">
      <Contenido />
    </ConSesion>
  );
}
