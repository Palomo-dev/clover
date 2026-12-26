/** «Tus regalos» (tableros Regalos, RegalosVacio, RegalosCargando y RegalosError). */
import { agruparRegalos, etapaRegalo, fecha, type Regalo } from "@clover/datos-compradores";
import { Bloque } from "@clover/ui-movil";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Etiqueta, Fila, Grupo, Icono, Seccion, Texto, TituloGrande } from "@/locales";
import { espacio } from "@/tema";
import { useAlVolver } from "./gustos-comun";
import { Aparte, Centrado, ConSesion, Esperando, MarcoCuenta, NoCargo, Pastilla } from "./piezas";
import { FIN_REGALO, llamado, nombreCorto, pegarPesos, tituloMio } from "./textos";

const abrir = (r: Regalo) => router.push(`/regalos/${encodeURIComponent(r.id)}`);

function Pendiente({ regalo, ahora }: { regalo: Regalo; ahora: Date }) {
  const { etiqueta, titulo } = llamado(regalo, etapaRegalo(regalo, ahora));
  return (
    <Pressable onPress={() => abrir(regalo)} accessibilityRole="button" accessibilityLabel={`${etiqueta}. ${titulo} ${regalo.rifador}`} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <Bloque tono="trebol" style={{ padding: 20, gap: espacio[2] }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pastilla texto={etiqueta} icono="notificaciones" />
          <Icono nombre="adelante" tamano={24} />
        </View>
        <Texto nivel="h1">{pegarPesos(titulo)}</Texto>
        <Texto nivel="pieFuerte">{regalo.rifador}</Texto>
      </Bloque>
    </Pressable>
  );
}

function Lista({ titulo, regalos, fila }: { titulo: string; regalos: Regalo[]; fila: (r: Regalo) => { titulo: string; detalle: string; etiqueta?: string; tono?: "exito" | "neutra" } }) {
  if (regalos.length === 0) return null;
  return (
    <Seccion titulo={titulo}>
      <Grupo>
        {regalos.map((r, i) => {
          const f = fila(r);
          return (
            <Fila
              key={r.id}
              icono="regalo"
              titulo={pegarPesos(f.titulo)}
              detalle={f.detalle}
              derecha={
                f.etiqueta ? (
                  <View>
                    <Etiqueta tono={f.tono}>{f.etiqueta}</Etiqueta>
                  </View>
                ) : undefined
              }
              sinFlecha={Boolean(f.etiqueta)}
              linea={i < regalos.length - 1}
              etiqueta={[f.titulo, f.detalle, f.etiqueta].filter(Boolean).join(", ")}
              onPress={() => abrir(r)}
            />
          );
        })}
      </Grupo>
    </Seccion>
  );
}

function Contenido() {
  const { sesion } = useApp();
  const c = useCarga((r) => r.regalos(), [sesion?.id]);
  useAlVolver(() => void c.refrescar());
  if (c.estado === "error")
    return (
      <MarcoCuenta centrada>
        <NoCargo titulo="No pudimos cargar tus regalos" texto="Lo que te salió sigue siendo tuyo. Revisa tu conexión e intenta otra vez." onReintentar={c.reintentar} />
      </MarcoCuenta>
    );
  if (c.estado === "cargando")
    return (
      <MarcoCuenta>
        <TituloGrande detalle="Los que te salieron y los que vienen.">Tus regalos</TituloGrande>
        <Esperando etiqueta="Cargando tus regalos" altos={[180, 76, 76, 76]} />
      </MarcoCuenta>
    );
  const ahora = new Date();
  const { pendientes, pronto, anteriores } = agruparRegalos(c.datos, ahora);
  const refrescar = { actualizando: c.actualizando, onRefresh: () => void c.recargar() };
  if (pendientes.length + pronto.length + anteriores.length === 0)
    return (
      <MarcoCuenta centrada refrescar={refrescar}>
        <Centrado
          icono="regalo"
          titulo="Aquí van tus regalos"
          texto="Algunos rifadores regalan bonos o productos entre quienes ya les compraron. Si te sale uno, te avisamos."
          acciones={[{ texto: "Volver a mi perfil", onPress: () => router.navigate("/perfil") }]}
        />
      </MarcoCuenta>
    );
  const [primero, ...otros] = pendientes;
  return (
    <MarcoCuenta refrescar={refrescar} testID="regalos">
      <TituloGrande detalle="Los que te salieron y los que vienen.">Tus regalos</TituloGrande>
      {primero ? <Pendiente regalo={primero} ahora={ahora} /> : null}
      <Lista titulo="También están pendientes" regalos={otros} fila={(r) => ({ titulo: tituloMio(r.mio?.que ?? r.que), detalle: `${llamado(r, etapaRegalo(r, ahora)).etiqueta} · ${nombreCorto(r.rifador)}` })} />
      <Lista titulo="Vienen pronto" regalos={pronto} fila={(r) => ({ titulo: r.que, detalle: `${fecha(r.eligeEn)} · ${r.rifa.nombre}`, etiqueta: etapaRegalo(r, ahora) === "eligiendo" ? "Eligiendo" : "Participas", tono: "exito" })} />
      <Lista
        titulo="Anteriores"
        regalos={anteriores}
        fila={(r) => ({ titulo: r.mio ? tituloMio(r.mio.que) : r.que, detalle: `${nombreCorto(r.rifador)} · ${fecha(r.eligeEn)}`, etiqueta: FIN_REGALO[etapaRegalo(r, ahora)] ?? "Terminó", tono: "neutra" })}
      />
      <Aparte>Solo tú ves esta lista.</Aparte>
    </MarcoCuenta>
  );
}

export default function Regalos() {
  return (
    <ConSesion ruta="/regalos" texto="Tus regalos están en tu cuenta. Con tu celular basta.">
      <Contenido />
    </ConSesion>
  );
}
