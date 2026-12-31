/** Las hojas de «¿Dónde se vende?»: buscar municipios, elegir departamentos y por qué todavía no es internacional. */
import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { Buscador } from "@clover/ui-movil";
import type { Departamento, Municipio } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, CajaIcono, Casilla, Esqueleto, Hoja, Icono, Separador, Texto } from "@/locales";
import { claro, espacio } from "@/tema";
import { Radio } from "./componentes";

export const cuantosMunicipios = (n: number) => `${n} ${n === 1 ? "municipio" : "municipios"}`;

function Falla({ texto, onReintentar }: { texto: string; onReintentar: () => void }) {
  return (
    <View style={{ gap: espacio[3], paddingVertical: espacio[4] }} accessibilityRole="alert">
      <Texto>{texto}</Texto>
      <Boton compacto variante="secundario" texto="Reintentar" onPress={onReintentar} style={{ alignSelf: "flex-start" }} />
    </View>
  );
}

const Filas = () => (
  <VistaConEtiqueta style={{ gap: espacio[4], paddingVertical: espacio[4] }} accessibilityLabel="Cargando" accessibilityLiveRegion="polite">
    {[0, 1, 2, 3].map((i) => (
      <Esqueleto key={i} alto={40} />
    ))}
  </VistaConEtiqueta>
);

/** Fila de una opción con su radio o su casilla. */
function Opcion({ titulo, detalle, marcada, varias, onPress, primera }: { titulo: string; detalle?: string; marcada: boolean; varias?: boolean; onPress: () => void; primera: boolean }) {
  return (
    <View>
      {primera ? null : <Separador />}
      <Pressable
        onPress={onPress}
        accessibilityRole={varias ? "checkbox" : "radio"}
        accessibilityState={{ checked: marcada }}
        aria-checked={marcada}
        accessibilityLabel={detalle ? `${titulo}, ${detalle}` : titulo}
        style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 60, paddingVertical: espacio[2] }}
      >
        <View style={{ flex: 1 }}>
          <Texto nivel="cuerpoFuerte">{titulo}</Texto>
          {detalle ? (
            <Texto nivel="pie" tono="secundario">
              {detalle}
            </Texto>
          ) : null}
        </View>
        {varias ? (
          <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Casilla marcada={marcada} onCambiar={() => undefined} etiqueta={titulo}>
              {null}
            </Casilla>
          </View>
        ) : (
          <Radio marcado={marcada} />
        )}
      </Pressable>
    </View>
  );
}

/**
 * Uno solo (se elige y cierra) o varios de un departamento (casillas y «Usar 3 municipios»).
 * Con `departamento` solo busca dentro de él.
 */
export function HojaMunicipio({ varios, departamento, elegidos, buscar = "", onCerrar, onElegir }: { varios?: boolean; departamento?: Departamento; elegidos: readonly Municipio[]; buscar?: string; onCerrar: () => void; onElegir: (m: Municipio[]) => void }) {
  const repo = useRepositorio();
  const [texto, setTexto] = useState(buscar);
  const [marcados, setMarcados] = useState<Municipio[]>([...elegidos]);
  const [estado, setEstado] = useState<{ para: string; lista: Municipio[] | null; fallo: boolean }>({ para: "", lista: null, fallo: false });
  const [vuelta, setVuelta] = useState(0);
  const codigoDepto = departamento?.codigo;
  useEffect(() => {
    let vivo = true;
    const espera = setTimeout(
      () =>
        repo.buscarMunicipios(texto, codigoDepto).then(
          (lista) => vivo && setEstado({ para: texto, lista, fallo: false }),
          () => vivo && setEstado({ para: texto, lista: null, fallo: true }),
        ),
      texto ? 220 : 0,
    );
    return () => {
      vivo = false;
      clearTimeout(espera);
    };
  }, [repo, texto, codigoDepto, vuelta]);

  const lista = estado.lista;
  const nombres = lista?.map((m) => m.nombre) ?? [];
  const repetidos = !codigoDepto && new Set(nombres).size < nombres.length;
  const alternar = (m: Municipio) => setMarcados((x) => (x.some((y) => y.codigo === m.codigo) ? x.filter((y) => y.codigo !== m.codigo) : [...x, m]));
  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo={varios ? "¿En qué municipios?" : "¿En qué municipio?"}
      accion={
        varios ? (
          <Boton
            bloque
            deshabilitado={!marcados.length}
            texto={marcados.length ? `Usar ${marcados.length === 1 ? (marcados[0]?.nombre ?? "") : cuantosMunicipios(marcados.length)}` : "Elige al menos uno"}
            onPress={() => onElegir(marcados)}
          />
        ) : undefined
      }
    >
      <Buscador valor={texto} alCambiar={setTexto} etiqueta="Busca el municipio" ayuda={departamento ? `Busca en ${departamento.nombre}` : "Escribe el municipio"} />
      <View style={{ marginTop: espacio[2], minHeight: 220 }}>
        {estado.fallo ? (
          <Falla
            texto="No pudimos cargar los municipios. Revisa tu conexión."
            onReintentar={() => {
              setEstado({ para: "", lista: null, fallo: false });
              setVuelta((v) => v + 1);
            }}
          />
        ) : !lista ? (
          <Filas />
        ) : lista.length === 0 ? (
          <Texto tono="secundario" style={{ paddingVertical: espacio[4] }} accessibilityLiveRegion="polite">
            No encontramos «{estado.para}»{departamento ? ` en ${departamento.nombre}` : ""}. Revisa cómo lo escribiste.
          </Texto>
        ) : (
          <VistaConEtiqueta accessibilityRole={varios ? undefined : "radiogroup"} accessibilityLabel="Municipios">
            {lista.map((m, i) => (
              <Opcion
                key={m.codigo}
                primera={i === 0}
                titulo={m.nombre}
                detalle={departamento ? undefined : m.departamento}
                varias={varios}
                marcada={(varios ? marcados : elegidos).some((x) => x.codigo === m.codigo)}
                onPress={() => (varios ? alternar(m) : onElegir([m]))}
              />
            ))}
          </VistaConEtiqueta>
        )}
      </View>
      {repetidos ? (
        <Texto nivel="pie" tono="secundario" style={{ marginTop: espacio[3] }}>
          Hay municipios con el mismo nombre. Mira el departamento.
        </Texto>
      ) : null}
    </Hoja>
  );
}

/** Uno o varios departamentos. `conAutoridad`: en las rifas autorizadas se dice a quién le toca si son dos o más. */
export function HojaDepartamentos({ elegidos, conAutoridad, onCerrar, onElegir }: { elegidos: readonly string[]; conAutoridad: boolean; onCerrar: () => void; onElegir: (d: Departamento[]) => void }) {
  const datos = useCarga((r) => r.listarDepartamentos(), []);
  const [marcados, setMarcados] = useState<string[]>([...elegidos]);
  const suyos = (datos.datos ?? []).filter((d) => marcados.includes(d.codigo));
  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo="¿En qué departamento?"
      accion={
        <View style={{ gap: espacio[3] }}>
          {conAutoridad ? (
            <Texto nivel="pie" tono="secundario">
              Si eliges dos o más, a la rifa le corresponde la autorización de Coljuegos, igual que a las de todo el país.
            </Texto>
          ) : null}
          <Boton
            bloque
            deshabilitado={!suyos.length}
            texto={suyos.length > 1 ? `Usar ${suyos.length} departamentos` : suyos[0] ? `Usar ${suyos[0].nombre}` : "Elige al menos uno"}
            onPress={() => onElegir(suyos)}
          />
        </View>
      }
    >
      {datos.error ? (
        <Falla texto="No pudimos cargar los departamentos. Revisa tu conexión." onReintentar={datos.recargar} />
      ) : !datos.datos ? (
        <Filas />
      ) : (
        datos.datos.map((d, i) => (
          <Opcion
            key={d.codigo}
            primera={i === 0}
            varias
            titulo={d.nombre}
            detalle={cuantosMunicipios(d.municipios)}
            marcada={marcados.includes(d.codigo)}
            onPress={() => setMarcados((x) => (x.includes(d.codigo) ? x.filter((y) => y !== d.codigo) : [...x, d.codigo]))}
          />
        ))
      )}
    </Hoja>
  );
}

/** «Internacional»: los países que ya venden y los que no. Con la API solo se explica: el pedido de aviso no se guarda. */
export function HojaPaises({ onCerrar, onAvisar }: { onCerrar: () => void; onAvisar?: () => void }) {
  const datos = useCarga((r) => r.listarPaises(), []);
  let cuerpo: ReactNode = <Filas />;
  if (datos.error) cuerpo = <Falla texto="No pudimos cargar los países. Revisa tu conexión." onReintentar={datos.recargar} />;
  else if (datos.datos) {
    cuerpo = datos.datos.map((p, i) => (
      <View key={p.codigo}>
        {i > 0 ? <Separador /> : null}
        <VistaConEtiqueta style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64 }} accessible accessibilityLabel={`${p.nombre}, ${p.activo ? "disponible" : "todavía no"}`}>
          <CajaIcono icono="ubicacion" />
          <View style={{ flex: 1 }}>
            <Texto nivel="cuerpoFuerte">{p.nombre}</Texto>
            <Texto nivel="pie" tono="secundario">
              {p.activo ? "Disponible" : "Todavía no"}
            </Texto>
          </View>
          {p.activo ? <Icono nombre="check" tamano={20} color={claro.textoSecundario} /> : null}
        </VistaConEtiqueta>
      </View>
    ));
  }
  return (
    <Hoja visible onCerrar={onCerrar} titulo="Vender en otros países" accion={onAvisar ? <Boton bloque texto="Avísame cuando se pueda" onPress={onAvisar} /> : <Boton bloque texto="Entendido" onPress={onCerrar} />}>
      <View style={{ gap: espacio[3] }}>
        <Texto>Cada país pide su propio permiso para vender rifas. Clover hoy solo vende en Colombia.</Texto>
        <View>{cuerpo}</View>
        <Texto nivel="pie" tono="secundario">
          Cuando abramos un país, podrás sumarlo en una rifa nueva.
        </Texto>
      </View>
    </Hoja>
  );
}
