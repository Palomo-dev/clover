/**
 * Tu ciudad: el botón junto a «Rifas», la hoja para cambiarla y lo que significa cada lugar (tableros Lugar,
 * LugarBuscar, LugarQue y LugarViaje). La ubicación se pide solo después de tocar «Usar mi ubicación».
 */
import { nombreLugar, seCompraDesde, type LugarVenta, type Municipio } from "@clover/datos-compradores";
import { Buscador } from "@clover/ui-movil";
import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { ciudadDe, useLugar, type Ciudad } from "@/estado/ciudad";
import { AvisoEmergente, Boton, CajaIcono, Dialogo, Dock, Fila, Grupo, Hoja, Icono, Texto, useTema } from "@/locales";
import { obtenerUbicacion } from "@/permisos/permisos";
import { color, espacio, esquina, radio, sombra } from "@/tema";
import { FilaRadio } from "../cuenta/piezas";
import { CajaIconoLugar } from "./iconos";

const SUGERIDAS: Ciudad[] = [
  { municipio: "76001", nombre: "Cali", departamento: "Valle del Cauca", origen: "elegida" },
  { municipio: "11001", nombre: "Bogotá", departamento: "Bogotá, D.C.", origen: "elegida" },
  { municipio: "05001", nombre: "Medellín", departamento: "Antioquia", origen: "elegida" },
];

const apoyoDe = (c: Ciudad, registro: Ciudad | null) =>
  c.origen === "dispositivo" ? `${c.departamento} · donde estás ahora` : c.municipio === registro?.municipio ? `${c.departamento} · la de tu registro` : c.departamento;

/* ---------- Qué significa cada lugar ---------- */

function FilaQue({ caja, titulo, texto }: { caja: ReactNode; titulo: string; texto: string }) {
  const tema = useTema();
  return (
    <View accessible style={{ flexDirection: "row", gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: tema.borde }}>
      {caja}
      <View style={{ flex: 1, gap: 1 }}>
        <Texto nivel="h3">{titulo}</Texto>
        <Texto nivel="pie" tono="2">
          {texto}
        </Texto>
      </View>
    </View>
  );
}

function QueSignifica() {
  return (
    <View>
      <FilaQue caja={<CajaIcono icono="ubicacion" />} titulo="Solo un municipio" texto="La compran quienes estén en ese municipio." />
      <FilaQue caja={<CajaIconoLugar nombre="mapa" />} titulo="Un departamento" texto="La compran quienes estén en ese departamento o en los municipios que diga la rifa." />
      <FilaQue caja={<CajaIconoLugar nombre="bandera" />} titulo="Todo el país" texto="La compran quienes estén en cualquier lugar de Colombia." />
      <FilaQue caja={<CajaIconoLugar nombre="mundo" />} titulo="Internacional" texto="Todavía no. Cada país pide su propio permiso." />
      <Texto nivel="pieFuerte" style={{ paddingTop: espacio[4], fontSize: 15, lineHeight: 22 }}>
        Cuenta dónde estás al pagar, no dónde vives. Si ganas, reclamas tu premio desde donde estés.
      </Texto>
    </View>
  );
}

/** «Dónde se vende una rifa». */
export function HojaQueLugar({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      titulo="Dónde se vende una rifa"
      acciones={
        <Boton bloque grande onPress={onCerrar}>
          Entendido
        </Boton>
      }
    >
      <QueSignifica />
    </Hoja>
  );
}

/* ---------- Cambiar de ciudad ---------- */

const llano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

/** «¿Dónde ves rifas?», que al escribir pasa a «Busca tu municipio». `buscar`: abre directo en el buscador. */
export function HojaLugar({ visible, onCerrar, onElegir, buscar = false, soloElegir }: { /** Solo dice cuál escogió: no cambia desde dónde se ven las rifas. */ soloElegir?: boolean; visible: boolean; onCerrar: () => void; onElegir?: (c: Ciudad) => void; buscar?: boolean }) {
  const repo = useRepositorio();
  const { ciudad, registro, recientes, elegir } = useLugar();
  const [texto, setTexto] = useState("");
  const [hallados, setHallados] = useState<{ q: string; lista: Municipio[]; fallo?: boolean } | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [que, setQue] = useState(false);
  const q = texto.trim();
  const buscando = q.length >= 2;

  useEffect(() => {
    if (!buscando) return;
    let vigente = true;
    const t = setTimeout(() => {
      repo.buscarMunicipios(q).then(
        (lista) => vigente && setHallados({ q, lista: lista.slice(0, 6) }),
        () => vigente && setHallados({ q, lista: [], fallo: true }),
      );
    }, 200);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [q, buscando, repo, vuelta]);

  const cerrar = () => {
    setTexto("");
    setHallados(null);
    setQue(false);
    onCerrar();
  };
  const escoger = (c: Ciudad) => {
    if (!soloElegir) elegir(c);
    cerrar();
    onElegir?.(c);
  };

  const lista: Ciudad[] = [];
  for (const c of [ciudad, registro, ...recientes, ...SUGERIDAS]) if (c && !lista.some((x) => x.municipio === c.municipio)) lista.push(c);
  /* Primero el que se llama igual, luego los que empiezan igual: «Cali» antes que «San Calixto». */
  const orden = (c: Ciudad) => (llano(c.nombre) === llano(q) ? 0 : llano(c.nombre).startsWith(llano(q)) ? 1 : 2);
  const resultados = buscando && hallados ? hallados.lista.map((m) => ciudadDe(m)).sort((x, y) => orden(x) - orden(y)) : null;
  const iguales = resultados ? resultados.length - new Set(resultados.map((c) => c.nombre)).size : 0;
  const nota = !resultados
    ? "Buscando…"
    : hallados?.fallo
      ? "No pudimos buscar. Revisa tu conexión."
      : resultados.length === 0
        ? "No encontramos ese municipio. Revisa cómo lo escribiste."
        : iguales > 0
          ? `Hay ${iguales === 1 ? "dos" : "varios"} con el mismo nombre. Mira el departamento.`
          : "";

  return (
    <Hoja
      visible={visible}
      onCerrar={que ? () => setQue(false) : cerrar}
      titulo={que ? "Dónde se vende una rifa" : buscando || buscar ? "Busca tu municipio" : "¿Dónde ves rifas?"}
      acciones={
        que ? (
          <Boton bloque grande onPress={() => setQue(false)}>
            Entendido
          </Boton>
        ) : buscando || soloElegir ? undefined : (
          <Boton bloque grande variante="secundario" onPress={() => setQue(true)}>
            Qué significa cada lugar
          </Boton>
        )
      }
      testID="hoja-lugar"
    >
      {que ? (
        <QueSignifica />
      ) : (
        <View style={{ gap: espacio[3] }}>
          <Buscador valor={texto} alCambiar={setTexto} etiqueta="Busca tu municipio" />
          {buscando ? (
            <>
              {resultados && resultados.length > 0 ? (
                <View accessibilityRole="radiogroup" accessibilityLabel="Municipios">
                  {resultados.map((c) => (
                    <FilaRadio key={c.municipio} texto={c.nombre} detalle={c.departamento} elegida={c.municipio === ciudad?.municipio} linea={false} onPress={() => escoger(c)} />
                  ))}
                </View>
              ) : null}
              {nota ? (
                <Texto nivel="pie" tono="2" accessibilityLiveRegion="polite">
                  {nota}
                </Texto>
              ) : null}
              {hallados?.fallo ? (
                <Boton variante="secundario" bloque onPress={() => setVuelta((v) => v + 1)}>
                  Intentar de nuevo
                </Boton>
              ) : null}
            </>
          ) : (
            <>
              {buscar ? null : (
                <View accessibilityRole="radiogroup" accessibilityLabel="Ciudad">
                  {lista.slice(0, 3).map((c) => (
                    <FilaRadio key={c.municipio} texto={c.nombre} detalle={apoyoDe(c, registro)} elegida={c.municipio === ciudad?.municipio} linea={false} onPress={() => escoger(c)} />
                  ))}
                </View>
              )}
              {soloElegir ? null : (
                <Texto nivel="pie" tono="2">
                  Puedes mirar las rifas de cualquier ciudad. Para comprar una local tienes que estar ahí.
                </Texto>
              )}
            </>
          )}
        </View>
      )}
    </Hoja>
  );
}

/** La ciudad, junto al título de Rifas. Sin ciudad abre la pantalla que explica para qué es. */
export function BotonCiudad({ onElegir }: { onElegir: (c: Ciudad) => void }) {
  const tema = useTema();
  const { ciudad, listo } = useLugar();
  const [abierta, setAbierta] = useState(false);
  if (!listo) return null;
  return (
    <>
      <Pressable
        onPress={() => (ciudad ? setAbierta(true) : router.push("/ciudad"))}
        accessibilityRole="button"
        accessibilityLabel={ciudad ? `Ciudad: ${ciudad.nombre}. Cambiar` : "Elige tu ciudad"}
        style={({ pressed }) => [
          { minHeight: 46, flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, borderRadius: radio.pildora, backgroundColor: tema.superficieElevada, opacity: pressed ? 0.7 : 1 },
          sombra.tarjeta,
        ]}
      >
        <Icono nombre="ubicacion" tamano={20} />
        <Texto nivel="h3" numberOfLines={1} style={{ flexShrink: 1, fontSize: 15 }}>
          {ciudad?.nombre ?? "Elige tu ciudad"}
        </Texto>
        <Icono nombre="abajo" tamano={16} />
      </Pressable>
      <HojaLugar visible={abierta} onCerrar={() => setAbierta(false)} onElegir={onElegir} />
    </>
  );
}

const DURA_CAMBIO_MS = 8000;

/** «Ahora ves las rifas de Cali. Deshacer», después de cambiar de ciudad. */
export function AvisoCiudad({ onDeshacer }: { onDeshacer?: () => void }) {
  const { cambio, deshacer, olvidarCambio } = useLugar();
  useEffect(() => {
    if (!cambio) return;
    const t = setTimeout(olvidarCambio, DURA_CAMBIO_MS);
    return () => clearTimeout(t);
    // `olvidarCambio` cambia con cada lectura; el reloj es del cambio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cambio]);
  return (
    <AvisoEmergente
      visible={cambio !== null}
      icono="ubicacion"
      texto={cambio ? `Ahora ves las rifas de ${cambio.a.nombre}.` : ""}
      accion={{
        texto: "Deshacer",
        onPress: () => {
          deshacer();
          onDeshacer?.();
        },
      }}
    />
  );
}

/* ---------- Está de viaje ---------- */

let viajePreguntado = false;
/** Solo para pruebas. */
export const olvidarViaje = () => {
  viajePreguntado = false;
};

/** «¿Estás en Cali?»: solo si el permiso ya estaba dado y está en otra ciudad. Nunca lo pide; pregunta una vez por visita. */
export function AvisoViaje({ onElegir }: { onElegir: (c: Ciudad) => void }) {
  const repo = useRepositorio();
  const { ciudad, elegir } = useLugar();
  const [aqui, setAqui] = useState<Ciudad | null>(null);
  const donde = ciudad?.municipio;

  useEffect(() => {
    if (!donde || viajePreguntado) return;
    let vigente = true;
    void (async () => {
      try {
        const u = await obtenerUbicacion();
        const m = u ? await repo.municipioPorUbicacion(u) : null;
        if (!vigente || !m) return;
        viajePreguntado = true;
        if (m.codigoDane !== donde) setAqui(ciudadDe(m, "dispositivo"));
      } catch {
        /* sin ubicación no se pregunta nada */
      }
    })();
    return () => {
      vigente = false;
    };
  }, [donde, repo]);

  if (!ciudad || !aqui || aqui.municipio === ciudad.municipio) return null;
  return (
    <Dialogo
      visible
      titulo={`¿Estás en ${aqui.nombre}?`}
      texto="Te podemos mostrar las rifas que se venden allá. Tus boletos no cambian."
      confirmar={{
        texto: `Ver rifas de ${aqui.nombre}`,
        onPress: () => {
          const c = aqui;
          setAqui(null);
          elegir(c);
          onElegir(c);
        },
      }}
      cancelar={{ texto: `Seguir en ${ciudad.nombre}`, onPress: () => setAqui(null) }}
    />
  );
}

/* ---------- En la ficha ---------- */

/** «Se vende solo en Antioquia», bajo el rifador. Abre qué significa. */
export function LineaLugar({ lugar }: { lugar: LugarVenta }) {
  const [que, setQue] = useState(false);
  const texto = lugar.tipo === "pais" ? "Se vende en todo el país" : `Se vende solo en ${nombreLugar(lugar)}`;
  return (
    <>
      <Pressable onPress={() => setQue(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel={`${texto}. Qué significa`} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
        <Icono nombre="ubicacion" tamano={20} color={color.sobreEnergia} />
        <Texto nivel="pieFuerte" tono="verde" style={{ fontSize: 15, flexShrink: 1 }}>
          {texto}
        </Texto>
      </Pressable>
      <HojaQueLugar visible={que} onCerrar={() => setQue(false)} />
    </>
  );
}

/** Si la rifa es local: dónde se vende y si la puedes comprar desde tu ciudad (tableros FichaLocal y FichaFuera). */
export function FilaLugar({ lugar, ciudad }: { lugar: LugarVenta; ciudad: Ciudad | null }) {
  const [que, setQue] = useState(false);
  if (lugar.tipo === "pais") return null;
  const puede = seCompraDesde(lugar, ciudad?.municipio);
  const detalle =
    puede === false && ciudad
      ? `Puedes verla, pero no comprarla desde ${ciudad.nombre}.`
      : !puede || !ciudad
        ? "La compran quienes estén ahí. Lo confirmamos al pagar."
        : ciudad.origen === "elegida"
          ? `Estás viendo ${ciudad.nombre}. La compras si estás ahí al pagar.`
          : `Estás en ${ciudad.nombre}: la puedes comprar.`;
  return (
    <>
      <Grupo>
        <Fila
          izquierda={
            <View style={[{ width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: color.protagonista }, esquina.celda]}>
              <Icono nombre="ubicacion" tamano={20} color={color.sobreProtagonista} />
            </View>
          }
          titulo={`Solo se vende en ${nombreLugar(lugar)}`}
          detalle={detalle}
          onPress={() => setQue(true)}
          linea={false}
        />
      </Grupo>
      <HojaQueLugar visible={que} onCerrar={() => setQue(false)} />
    </>
  );
}

/** El dock cuando la rifa no se vende en tu ciudad: por qué, y las que sí puedes comprar. */
export function DockFuera({ lugar, ciudad }: { lugar: LugarVenta; ciudad: Ciudad }) {
  return (
    <Dock>
      <View style={{ flex: 1, gap: espacio[3] }}>
        <View accessible style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
          <CajaIcono icono="ubicacion" />
          <View style={{ flex: 1 }}>
            <Texto nivel="h3" style={{ fontSize: 16 }}>{`Desde ${ciudad.nombre} no la puedes comprar`}</Texto>
            <Texto nivel="pie" tono="2">{`Solo la compran quienes estén en ${nombreLugar(lugar)}.`}</Texto>
          </View>
        </View>
        <Boton bloque grande onPress={() => router.navigate("/rifas")}>
          {`Ver rifas para ${ciudad.nombre}`}
        </Boton>
      </View>
    </Dock>
  );
}

