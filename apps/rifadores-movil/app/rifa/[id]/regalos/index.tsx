/**
 * Regalos de una rifa: el próximo, los anteriores y cuántas rondas quedan.
 * Tableros: Regalos, RegalosVacio, RegalosSinCompradores, RegalosLimite, RegalosCerrados, RegalosCargando y RegalosError.
 * `?variante=` (ejemplo): vacio · sin-compradores · limite · cerradas · atrasado · cargando · error.
 */
import { escenaRegalos, type RondaRegalo } from "@clover/datos-rifadores";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, View } from "react-native";
import { useAlVolver } from "@/datos/alVolver";
import { useCarga } from "@/datos/repositorio";
import { sinCorte } from "@/flujos/f6/partes";
import { FilasEsqueleto } from "@/flujos/f7/comun";
import { Aviso, Bloque, Boton, CajaIcono, ErrorCarga, Etiqueta, Fila, Grupo, Icono, Pantalla, Seccion, Texto, TituloGrande, Vacio } from "@/locales";
import { ComoFunciona, DosCifras, NotaRegalo, RondasDeLaRifa, rutaRegalo, rutaRegalos } from "@/pantallas/regalos/comun";
import { diaYHora, etiquetaRonda, personas, separarRondas, soloDia } from "@/pantallas/regalos/logica";
import { color, espacio } from "@/tema";

export default function Regalos() {
  const { id, variante = "" } = useLocalSearchParams<{ id: string; variante?: string }>();
  const carga = useCarga(
    async (r) => {
      const leidos = await r.obtenerRegalos(id);
      const de = r.origen === "ejemplo" ? escenaRegalos(variante, leidos) : leidos;
      // Al cierre, el balance sale de las personas de cada ronda (son cinco como máximo).
      let balance: { recibieron: number; aTiempo: number } | null = null;
      if (de.impedimento?.codigo === "RIFA_NO_EN_VENTA" && de.rondas.length) {
        const todas = await Promise.all(de.rondas.filter((x) => x.estado !== "cancelado").map((x) => r.obtenerRegalo(x.codigo)));
        const hechos = todas.flatMap((d) => d.ganadores.filter((g) => g.estado === "cumplido"));
        balance = { recibieron: hechos.length, aTiempo: hechos.filter((g) => g.aTiempo).length };
      }
      return { de, balance };
    },
    [id, variante],
  );
  useAlVolver(carga.recargar);

  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={{}}>
        <TituloGrande>Regalos</TituloGrande>
        <FilasEsqueleto bloque={190} filas={3} etiqueta="Cargando tus regalos" />
      </Pantalla>
    );
  }
  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={{}}>
        <ErrorCarga titulo="No pudimos cargar tus regalos" mensaje="Los que programaste siguen en pie." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  const { de, balance } = carga.datos;
  const codigo = de.impedimento?.codigo;
  const crear = () => router.push(`${rutaRegalos(id)}/nuevo`);

  if (codigo === "REGALO_SIN_COMPRADORES") {
    return (
      <Pantalla cabecera={{}}>
        <Vacio
          icono="perfil"
          titulo="Primero necesitas compradores"
          texto="Cuando alguien compre, podrás hacerle un regalo."
          accion={<Boton bloque variante="compra" icono="compartir" texto="Compartir la rifa" onPress={() => router.push({ pathname: "/rifa/[id]/panel", params: { id, seccion: "compartir" } })} />}
        />
      </Pantalla>
    );
  }
  const cerradas = codigo === "RIFA_NO_EN_VENTA";
  if (!de.rondas.length) {
    return (
      <Pantalla cabecera={{}} onActualizar={carga.recargar} actualizando={carga.actualizando}>
        <Vacio
          icono="regalo"
          titulo={cerradas ? "Esta rifa no tuvo regalos" : "Regala algo a quienes te compran"}
          texto={de.impedimento?.mensaje ?? "Dinero, un bono o un producto. Tú decides cuánto y cuándo; el sistema elige al azar."}
          accion={de.puedeCrear ? <Boton bloque variante="compra" texto="Crear un regalo" onPress={crear} /> : undefined}
        />
      </Pantalla>
    );
  }
  const [proximo, siguen, anteriores] = separarRondas(de.rondas);
  const abrir = (r: RondaRegalo) => router.push(rutaRegalo(id, r.codigo));
  return (
    <Pantalla cabecera={{}} onActualizar={carga.recargar} actualizando={carga.actualizando} accion={de.puedeCrear ? <Boton bloque variante="compra" icono="mas" texto="Nuevo regalo" onPress={crear} /> : undefined}>
      <TituloGrande detalle={cerradas ? "Las ventas cerraron. Ya no se pueden crear más." : "Sorpresas para quienes ya compraron."}>Regalos</TituloGrande>
      {proximo ? <Proximo r={proximo} onPress={() => abrir(proximo)} /> : null}
      {siguen.length ? (
        <Seccion titulo="Los que siguen">
          <Rondas rondas={siguen} fecha={diaYHora} onAbrir={abrir} />
        </Seccion>
      ) : null}
      {balance ? (
        <DosCifras
          pares={[
            { rotulo: "Recibieron algo", valor: String(balance.recibieron) },
            { rotulo: "A tiempo", valor: `${balance.aTiempo} de ${balance.recibieron}` },
          ]}
        />
      ) : null}
      {codigo && !cerradas ? (
        <View style={{ gap: 10 }}>
          <RondasDeLaRifa de={de} />
          <Aviso
            icono={codigo === "REGALO_ATRASADO" ? "alerta" : "info"}
            tipo={codigo === "REGALO_ATRASADO" ? "alerta" : "info"}
            texto={
              codigo === "REGALOS_LIMITE"
                ? `Ya hiciste las ${de.maximo} rondas de esta rifa. En la próxima puedes hacer otras ${de.maximo}.`
                : codigo === "REGALO_ATRASADO"
                  ? "Tienes un regalo sin entregar. Cuando subas la prueba, podrás crear otro."
                  : de.impedimento?.mensaje
            }
          />
        </View>
      ) : null}
      {anteriores.length || de.puedeCrear ? (
        <Seccion titulo={cerradas || !anteriores.length ? undefined : "Rondas anteriores"}>
          {anteriores.length ? (
            <Rondas rondas={anteriores} fecha={soloDia} onAbrir={abrir} />
          ) : null}
          {de.puedeCrear ? <RondasDeLaRifa de={de} /> : null}
        </Seccion>
      ) : null}
      {de.puedeCrear ? (
        <Seccion titulo="Cómo funciona">
          <ComoFunciona />
        </Seccion>
      ) : null}
      <NotaRegalo />
    </Pantalla>
  );
}

function Rondas({ rondas, fecha, onAbrir }: { rondas: readonly RondaRegalo[]; fecha: (iso: string) => string; onAbrir: (r: RondaRegalo) => void }) {
  return (
    <Grupo>
      {rondas.map((r, i) => {
        const e = etiquetaRonda(r);
        return (
          <Fila
            key={`${r.codigo}-${i}`}
            icono="regalo"
            titulo={r.nombre}
            detalle={`${sinCorte(r.que)} · ${fecha(r.elegirEn)}`}
            derecha={<Etiqueta tipo={e.tipo} texto={e.texto} />}
            chevron={false}
            etiqueta={`${r.nombre}, ${r.que}, ${fecha(r.elegirEn)}, ${e.texto}`}
            onPress={() => onAbrir(r)}
          />
        );
      })}
    </Grupo>
  );
}

function Proximo({ r, onPress }: { r: RondaRegalo; onPress: () => void }) {
  const programado = r.estado === "programado";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${programado ? "Próximo regalo" : "Eligiendo ahora"}: ${r.que}, ${diaYHora(r.elegirEn)}${r.participan ? `. Participan ${personas(r.participan)}` : ""}`}
      style={({ pressed }) => (pressed ? { opacity: 0.9 } : null)}
    >
      <Bloque tono="pino" style={{ gap: espacio[1] }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: espacio[3] }}>
          <CajaIcono icono="regalo" style={{ width: 52, height: 52, backgroundColor: color.protagonista }}>
            <Icono nombre="regalo" tamano={24} color={color.sobreProtagonista} />
          </CajaIcono>
          <Icono nombre="adelante" tamano={24} />
        </View>
        <Texto nivel="pieFuerte" tono="verde">
          {programado ? "Próximo regalo" : "Eligiendo ahora"}
        </Texto>
        <Texto nivel="h1" accessibilityRole="text">
          {sinCorte(r.que)}
        </Texto>
        <Texto nivel="cuerpoFuerte" tono="verde">
          {diaYHora(r.elegirEn)}
        </Texto>
        {r.participan ? (
          <Texto nivel="cuerpoFuerte" tono="verde">
            {`Participan ${personas(r.participan)}`}
          </Texto>
        ) : null}
      </Bloque>
    </Pressable>
  );
}
