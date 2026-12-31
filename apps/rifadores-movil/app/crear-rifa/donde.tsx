/**
 * «¿Dónde se vende?»: un municipio, uno o varios departamentos (o algunos municipios de uno) o todo el país.
 * Quién la puede autorizar solo se dice en las rifas con autorización: una «Verificada por Clover» no nombra autoridades.
 *
 * Variantes: vacio, municipio, depto, municipios, deptos, pais, buscar, hoja-deptos, hoja-paises, error.
 */
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { FALTA_LUGAR, eleccionDe, lugarDe, quienAutoriza, quienesCompran, type Departamento, type EleccionLugar, type LugarVenta } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { Bloque, CajaIcono, Cargando, Enlace, Icono, Segmentado, Separador, Texto } from "@/locales";
import { claro, color, espacio, esquina, radio, sombra } from "@/tema";
import { Encabezado, ErrorCampo, MarcoPaso, Radio, useAvisoBreve } from "@/flujos/f5/componentes";
import { HojaDepartamentos, HojaMunicipio, HojaPaises, cuantosMunicipios } from "@/flujos/f5/lugar";
import { CajaTrazo } from "@/flujos/f5/trazos";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";

const ANTIOQUIA = { codigo: "05", nombre: "Antioquia", departamento: "Antioquia" };
const MEDELLIN = { codigo: "05001", nombre: "Medellín", departamento: "Antioquia" };
const lugar = (tipo: LugarVenta["tipo"], ...lugares: { codigo: string; nombre: string; departamento: string }[]): LugarVenta => ({ tipo, codigos: lugares.map((l) => l.codigo), lugares });
const DE_VARIANTE: Record<string, LugarVenta | undefined> = {
  pais: lugar("pais"),
  "hoja-paises": lugar("pais"),
  municipio: lugar("municipio", MEDELLIN),
  buscar: lugar("municipio", MEDELLIN),
  depto: lugar("departamento", ANTIOQUIA),
  "hoja-deptos": lugar("departamento", ANTIOQUIA),
  deptos: lugar("departamento", ANTIOQUIA, { codigo: "17", nombre: "Caldas", departamento: "Caldas" }),
  municipios: lugar("municipio", MEDELLIN, { codigo: "05266", nombre: "Envigado", departamento: "Antioquia" }, { codigo: "05360", nombre: "Itagüí", departamento: "Antioquia" }),
};

export default function Donde() {
  const repo = useRepositorio();
  const { variante, desde } = useParametrosF5();
  const { borrador, reglas, cambiar, guardar } = useBorrador();
  const [propia, setPropia] = useState<EleccionLugar | null>(null);
  const [falta, setFalta] = useState<keyof typeof FALTA_LUGAR | null>(null);
  const [hoja, setHoja] = useState<null | "municipio" | "agregar" | "departamentos" | "paises">(null);
  const departamentos = useCarga((r) => r.listarDepartamentos(), []).datos;
  const aviso = useAvisoBreve();

  useSembrar(variante, ({ ejemplo }) => {
    const l = DE_VARIANTE[variante ?? ""];
    ejemplo({ lugar: l });
    setPropia(eleccionDe(l));
    if (variante === "buscar") setHoja("municipio");
    if (variante === "hoja-deptos") setHoja("departamentos");
    if (variante === "hoja-paises") setHoja("paises");
    if (variante === "error") {
      setPropia({ ...eleccionDe(undefined), opcion: "municipio" });
      setFalta("municipio");
    }
  });

  if (!borrador || !reglas) {
    return (
      <MarcoPaso paso="donde">
        <Cargando />
      </MarcoPaso>
    );
  }

  const e = propia ?? eleccionDe(borrador.lugar);
  const listo = lugarDe(e);
  const conAutoridad = !reglas.porcentajes.sinPagoPrevio;
  const deLista = (codigo: string): Departamento | undefined => departamentos?.find((d) => d.codigo === codigo);
  const primero = e.departamentos.length === 1 ? e.departamentos[0] : undefined;
  const uno: Departamento | undefined = primero ? (deLista(primero.codigo) ?? { codigo: primero.codigo, nombre: primero.nombre, municipios: 0 }) : undefined;
  const totalMunicipios = e.departamentos.reduce((s, d) => s + (deLista(d.codigo)?.municipios ?? 0), 0);
  const detalleDepto = !totalMunicipios ? undefined : e.municipios ? `${e.municipios.length} de ${cuantosMunicipios(totalMunicipios)}` : cuantosMunicipios(totalMunicipios);

  const poner = (nueva: EleccionLugar) => {
    setPropia(nueva);
    setFalta(null);
    const l = lugarDe(nueva);
    if ("lugar" in l) cambiar({ lugar: l.lugar });
  };
  const elegir = (opcion: "municipio" | "departamento" | "pais") => {
    poner({ ...e, opcion });
    if (opcion === "municipio" && !e.municipio) setHoja("municipio");
    if (opcion === "departamento" && !e.departamentos.length) setHoja("departamentos");
  };

  const siguiente = () => {
    if (!("lugar" in listo)) return setFalta(listo.falta);
    cambiar({ lugar: listo.lugar, paso: Math.max(borrador.paso, 3) });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/sorteo");
  };

  return (
    <MarcoPaso
      paso="donde"
      siguiente={{ texto: desde === "resumen" ? "Volver al resumen" : "Siguiente", onPress: siguiente }}
      encima={
        <>
          {aviso.nodo}
          {hoja === "municipio" ? (
            <HojaMunicipio
              elegidos={e.municipio ? [e.municipio] : []}
              buscar={variante === "buscar" ? "San Pedro" : ""}
              onCerrar={() => setHoja(null)}
              onElegir={([m]) => {
                if (m) poner({ ...e, opcion: "municipio", municipio: m });
                setHoja(null);
              }}
            />
          ) : hoja === "agregar" && uno ? (
            <HojaMunicipio
              varios
              departamento={uno}
              elegidos={e.municipios ?? []}
              onCerrar={() => setHoja(null)}
              onElegir={(lista) => {
                poner({ ...e, municipios: lista });
                setHoja(null);
              }}
            />
          ) : hoja === "departamentos" ? (
            <HojaDepartamentos
              elegidos={e.departamentos.map((d) => d.codigo)}
              conAutoridad={conAutoridad}
              onCerrar={() => setHoja(null)}
              onElegir={(lista) => {
                const mismo = lista.length === 1 && lista[0]?.codigo === uno?.codigo;
                poner({ ...e, opcion: "departamento", departamentos: lista.map((d) => ({ codigo: d.codigo, nombre: d.nombre, departamento: d.nombre })), municipios: mismo ? e.municipios : null });
                setHoja(null);
              }}
            />
          ) : hoja === "paises" ? (
            <HojaPaises
              onCerrar={() => setHoja(null)}
              onAvisar={
                repo.origen === "ejemplo"
                  ? () => {
                      setHoja(null);
                      aviso.mostrar("Listo. Te avisamos cuando se pueda.");
                    }
                  : undefined
              }
            />
          ) : null}
        </>
      }
    >
      <Encabezado titulo="¿Dónde se vende?" bajada="Solo la compran quienes estén en ese lugar. Después de publicarla no se cambia." />

      <VistaConEtiqueta style={{ gap: espacio[2] }} accessibilityRole="radiogroup" accessibilityLabel="Dónde se vende">
        <Opcion
          caja={<CajaIcono icono="ubicacion" style={e.opcion === "municipio" ? { backgroundColor: color.protagonista } : undefined} />}
          titulo="Un municipio"
          detalle="Por ejemplo, solo Medellín"
          elegida={e.opcion === "municipio"}
          mal={falta === "municipio"}
          onPress={() => elegir("municipio")}
        >
          <FilaElegida titulo={e.municipio?.nombre} detalle={e.municipio?.departamento} vacio="Elige el municipio" que="el municipio" onPress={() => setHoja("municipio")} />
          {falta === "municipio" ? <ErrorCampo texto={FALTA_LUGAR.municipio} /> : null}
        </Opcion>
        <Opcion
          caja={<CajaTrazo nombre="mapa" elegida={e.opcion === "departamento"} />}
          titulo="Por departamento"
          detalle="Uno, varios o algunos municipios"
          elegida={e.opcion === "departamento"}
          mal={falta === "departamento" || falta === "municipios"}
          onPress={() => elegir("departamento")}
        >
          <FilaElegida titulo={e.departamentos.map((d) => d.nombre).join(", ")} detalle={detalleDepto} vacio="Elige el departamento" que="el departamento" onPress={() => setHoja("departamentos")} />
          {uno && uno.municipios !== 1 ? (
            <Segmentado
              etiqueta="Qué parte del departamento"
              valor={e.municipios ? "algunos" : "todo"}
              onCambiar={(v) => poner({ ...e, municipios: v === "todo" ? null : (e.municipios ?? []) })}
              opciones={[
                { valor: "todo", texto: "Todo" },
                { valor: "algunos", texto: "Elegir municipios" },
              ]}
            />
          ) : null}
          {uno && e.municipios ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
              {e.municipios.map((m) => (
                <Pressable
                  key={m.codigo}
                  onPress={() => poner({ ...e, municipios: (e.municipios ?? []).filter((x) => x.codigo !== m.codigo) })}
                  accessibilityRole="button"
                  accessibilityLabel={`Quitar ${m.nombre}`}
                  hitSlop={2}
                  style={[estilos.ficha, { backgroundColor: color.energia }]}
                >
                  <Texto nivel="pieFuerte" tono="verde">
                    {m.nombre}
                  </Texto>
                  <Icono nombre="cerrar" tamano={16} color={color.sobreEnergia} />
                </Pressable>
              ))}
              <Pressable onPress={() => setHoja("agregar")} accessibilityRole="button" accessibilityLabel="Agregar municipios" hitSlop={2} style={estilos.ficha}>
                <Icono nombre="mas" tamano={16} />
                <Texto nivel="pieFuerte">Agregar</Texto>
              </Pressable>
            </View>
          ) : null}
          {falta === "departamento" || falta === "municipios" ? <ErrorCampo texto={FALTA_LUGAR[falta]} /> : null}
        </Opcion>
        <Opcion caja={<CajaTrazo nombre="bandera" elegida={e.opcion === "pais"} />} titulo="Todo el país" detalle="Cualquier persona en Colombia" elegida={e.opcion === "pais"} onPress={() => elegir("pais")} />
        <Pressable onPress={() => setHoja("paises")} accessibilityRole="button" accessibilityLabel="Internacional. Todavía no se puede. Ver por qué" style={[estilos.opcion, sombra.tarjeta, estilos.cabeza]}>
          <CajaTrazo nombre="globo" />
          <View style={{ flex: 1 }}>
            <Texto nivel="cuerpoFuerte">Internacional</Texto>
            <Texto nivel="pie" tono="secundario">
              Todavía no se puede. Ver por qué
            </Texto>
          </View>
          <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} />
        </Pressable>
      </VistaConEtiqueta>
      {falta === "opcion" ? <ErrorCampo texto={FALTA_LUGAR.opcion} /> : null}

      {"lugar" in listo ? (
        <View accessibilityLiveRegion="polite">
          <Bloque tono="menta" style={{ padding: 20, gap: espacio[2] }}>
            <Texto nivel="pieFuerte" tono="verde">
              La podrán comprar
            </Texto>
            <Texto nivel="h1" tono="verde">
              {quienesCompran(listo.lugar)}
            </Texto>
            {conAutoridad ? (
              <View style={estilos.autoriza}>
                <Texto nivel="pieFuerte" tono="verde">
                  Le corresponde autorizarla a {quienAutoriza(listo.lugar)}.
                </Texto>
              </View>
            ) : null}
          </Bloque>
        </View>
      ) : null}
      <Texto nivel="pie" tono="secundario">
        Clover confirma la ubicación de cada persona al pagar. Quien esté por fuera puede ver tu rifa, pero no comprarla.
      </Texto>
    </MarcoPaso>
  );
}

/** Tarjeta con su radio; elegida, muestra adentro lo que falta escoger. */
function Opcion({ caja, titulo, detalle, elegida, mal, onPress, children }: { caja: ReactNode; titulo: string; detalle: string; elegida: boolean; mal?: boolean; onPress: () => void; children?: ReactNode }) {
  return (
    <View style={[estilos.opcion, sombra.tarjeta, elegida ? { borderColor: mal ? color.alerta : claro.accion } : null]}>
      <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: elegida }} accessibilityLabel={`${titulo}, ${detalle}`} style={estilos.cabeza}>
        {caja}
        <View style={{ flex: 1 }}>
          <Texto nivel="cuerpoFuerte">{titulo}</Texto>
          <Texto nivel="pie" tono="secundario">
            {detalle}
          </Texto>
        </View>
        <Radio marcado={elegida} />
      </Pressable>
      {elegida && children ? (
        <View style={{ gap: espacio[3], marginTop: espacio[3] }}>
          <Separador />
          {children}
        </View>
      ) : null}
    </View>
  );
}

function FilaElegida({ titulo, detalle, vacio, que, onPress }: { titulo?: string; detalle?: string; vacio: string; que: string; onPress: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
      <View style={{ flex: 1 }}>
        <Texto nivel="cuerpoFuerte" tono={titulo ? "primario" : "secundario"}>
          {titulo || vacio}
        </Texto>
        {titulo && detalle ? (
          <Texto nivel="pie" tono="secundario">
            {detalle}
          </Texto>
        ) : null}
      </View>
      <Enlace onPress={onPress} etiqueta={`${titulo ? "Cambiar" : "Elegir"} ${que}`}>
        {titulo ? "Cambiar" : "Elegir"}
      </Enlace>
    </View>
  );
}

const estilos = StyleSheet.create({
  opcion: { ...esquina.tarjeta, backgroundColor: color.lienzo, padding: espacio[4], borderWidth: 2, borderColor: "transparent" },
  cabeza: { flexDirection: "row", alignItems: "center", gap: 14 },
  ficha: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: espacio[4], borderRadius: radio.pildora },
  autoriza: { borderTopWidth: 1, borderTopColor: "rgba(6, 61, 38, 0.18)", paddingTop: espacio[3], marginTop: espacio[2] },
});
