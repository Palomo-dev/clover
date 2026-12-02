/**
 * Raíz de la pestaña Perfil (sin código): encabezado con nombre, insignia de verificado y
 * «Ver mi perfil público»; filas en el orden de `diseno/rifa/COMUN.md` («Navegación»).
 */
import { router, type Href } from "expo-router";
import { View } from "react-native";
import { configuracion, useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Avatar, Boton, ErrorCarga, Fila, Lista, Pantalla, Texto, type NombreIcono } from "@/locales";
import { claro, espacio } from "@/tema";
import { Esqueleto } from "@/flujos/f7/comun";
import { paraAvatar } from "@/flujos/f7/perfil";
import { InsigniaVerificado } from "@clover/ui-movil";

const FILAS: { titulo: string; icono: NombreIcono; ruta: Href }[] = [
  { titulo: "Perfil público", icono: "perfil", ruta: "/cuenta/perfil-publico" },
  { titulo: "Mis videos", icono: "video", ruta: "/videos" },
  { titulo: "Historial y cuenta", icono: "historial", ruta: "/cuenta/historial" },
  { titulo: "Datos bancarios", icono: "banco", ruta: "/cuenta/datos-bancarios" },
  { titulo: "Grupos", icono: "usuarios", ruta: "/cuenta/grupos" },
  { titulo: "Respuestas automáticas", icono: "automatica", ruta: "/cuenta/respuestas-automaticas" },
  { titulo: "Notificaciones", icono: "notificaciones", ruta: "/cuenta/notificaciones" },
];

export default function Perfil() {
  const { setAltaHecha } = useApp();
  const rifador = useCarga((r) => r.obtenerRifador());

  const cerrarSesion = () => {
    setAltaHecha(false);
    router.replace("/alta/bienvenida");
  };

  return (
    <Pantalla cabecera={{ titulo: "Perfil", atras: false }} conPestanas>
      {rifador.estado === "error" ? <ErrorCarga mensaje="No pudimos cargar tu perfil." onReintentar={rifador.reintentar} /> : null}
      {rifador.estado === "cargando" ? (
        <View style={{ flexDirection: "row", gap: espacio[4], alignItems: "center" }}>
          <Esqueleto ancho={64} alto={64} />
          <View style={{ flex: 1, gap: espacio[2] }}>
            <Esqueleto ancho="70%" alto={20} />
            <Esqueleto ancho="40%" alto={12} />
          </View>
        </View>
      ) : null}
      {rifador.estado === "listo" ? (
        <View style={{ gap: espacio[3] }}>
          <View style={{ flexDirection: "row", gap: espacio[4], alignItems: "center" }}>
            <Avatar nombre={paraAvatar(rifador.datos.nombre)} tamano={64} />
            <View style={{ flex: 1, gap: espacio[1] }}>
              <Texto nivel="h3">{rifador.datos.nombre}</Texto>
              {rifador.datos.verificado ? (
                <View style={{ flexDirection: "row", gap: espacio[1], alignItems: "center" }}>
                  <InsigniaVerificado tamano={20} decorativo />
                  <Texto nivel="pie">Rifador verificado</Texto>
                </View>
              ) : (
                <Texto nivel="pie" tono="secundario">
                  Verificación pendiente
                </Texto>
              )}
              <Texto nivel="pie" tono="secundario">
                {rifador.datos.ciudad}
              </Texto>
            </View>
          </View>
          <Boton
            texto="Ver mi perfil público"
            variante="secundario"
            icono="ojo"
            onPress={() => router.push({ pathname: "/cuenta/perfil-publico", params: { variante: "completa" } })}
            bloque
          />
        </View>
      ) : null}

      <Lista>
        {FILAS.map((f) => (
          <Fila key={f.titulo} titulo={f.titulo} icono={f.icono} onPress={() => router.push(f.ruta)} />
        ))}
        <Fila titulo="Cerrar sesión" icono="salir" onPress={cerrarSesion} chevron={false} />
        {configuracion.ensayo ? <Fila titulo="Recorrido de pantallas" detalle="Solo en ensayo" icono="tablero" onPress={() => router.push("/recorrido" as Href)} /> : null}
      </Lista>
      <Texto nivel="pie" tono="secundario" style={{ color: claro.texto2 }}>
        Clover Rifadores · Juega con responsabilidad · +18 · Aplican condiciones
      </Texto>
    </Pantalla>
  );
}
