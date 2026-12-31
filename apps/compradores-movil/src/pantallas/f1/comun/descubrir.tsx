/** Descubrir: el carrete por páginas, contar lo que se vio de verdad y la pregunta «¿quieres ver más?». */
import { crearCarrete, crearMirada, type ElementoDescubrir, type EstadoCarrete, type Id, type Mirada, type PropuestaGusto, type RespuestaPropuesta } from "@clover/datos-compradores";
import { Bloque } from "@clover/ui-movil";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, AppState, Platform, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, Texto } from "@/locales";
import { espacio, esquina } from "@/tema";

/** Antes de la primera respuesta ya está cargando. */
const AL_ABRIR: EstadoCarrete = { items: [], cargando: true, error: null, hayMas: true };

export type Pestana = "para_ti" | "siguiendo";

/** Un carrete por pestaña, cada uno con su cursor. Se abre la primera vez que se entra y después sigue donde iba. */
export function useCarrete(pestana: Pestana, municipio?: string) {
  const repo = useRepositorio();
  const [estados, setEstados] = useState<Record<Pestana, EstadoCarrete>>({ para_ti: AL_ABRIR, siguiendo: AL_ABRIR });
  const carretes = useMemo(() => {
    const crear = (p: Pestana) =>
      crearCarrete(
        (cursor) => repo.descubrirPagina({ ...(p === "siguiendo" ? { pestana: p } : {}), ...(municipio ? { municipio } : {}), ...(cursor ? { cursor } : {}) }),
        (e) => setEstados((x) => ({ ...x, [p]: e })),
      );
    return { para_ti: crear("para_ti"), siguiendo: crear("siguiendo") };
  }, [repo, municipio]);
  /* Sube cuando la lista de una pestaña ya no sirve: se pide otra vez al entrar. */
  const [versiones, setVersiones] = useState<Record<Pestana, number>>({ para_ti: 0, siguiendo: 0 });
  const abiertas = useRef(new Map<Pestana, number>());
  const version = versiones[pestana];
  /* Antes de pintar, para que no se alcance a ver la lista vieja. */
  useLayoutEffect(() => {
    if (abiertas.current.get(pestana) === version) return;
    abiertas.current.set(pestana, version);
    void carretes[pestana].abrir();
  }, [carretes, pestana, version]);
  useLayoutEffect(() => {
    const ya = abiertas.current;
    return () => {
      ya.clear();
      carretes.para_ti.cerrar();
      carretes.siguiendo.cerrar();
    };
  }, [carretes]);
  return {
    carrete: carretes[pestana],
    estado: estados[pestana],
    estados,
    /** Seguir o guardar en una se ve en la otra. */
    cambiarEnTodas: useCallback(
      (f: (items: ElementoDescubrir[]) => ElementoDescubrir[]) => {
        carretes.para_ti.cambiar(f);
        carretes.siguiendo.cambiar(f);
      },
      [carretes],
    ),
    /** Empezó a seguir a alguien cuyos videos no estaban en «Siguiendo». */
    renovarSiguiendo: useCallback(() => setVersiones((v) => ({ ...v, siguiendo: v.siguiendo + 1 })), []),
  };
}

/**
 * Cuenta cada video una vez al salir de él. `mirando` es false con otra pantalla encima; guardar el celular lo ve aquí.
 * `vuelta` cambia cuando se llamó a `salir()` sin cambiar de video, para empezar otra cuenta.
 */
export function useMirada({ id, mirando, vuelta, alProponer }: { id: Id | null; mirando: boolean; vuelta: number; alProponer: (p: PropuestaGusto) => void }): Mirada {
  const repo = useRepositorio();
  const mirada = useMemo(() => crearMirada((video, vista) => repo.registrarVista(video, vista), alProponer), [repo, alProponer]);
  /* Un objeto nuevo cada vez que vuelve: así se empieza otra cuenta aunque el video sea el mismo. */
  const [app, setApp] = useState({ alFrente: true });
  useEffect(() => {
    const s = AppState.addEventListener("change", (e) => {
      if (e === "active") setApp({ alFrente: true });
      if (e !== "background") return;
      /* Aquí mismo: en segundo plano la pantalla puede no volver a pintarse. */
      mirada.salir();
      setApp({ alFrente: false });
    });
    return () => s.remove();
  }, [mirada]);
  useEffect(() => {
    if (mirando && app.alFrente) mirada.en(id);
    else mirada.salir();
  }, [mirada, id, mirando, app, vuelta]);
  useEffect(() => () => mirada.salir(), [mirada]);
  return mirada;
}

/** «Has visto varias motos, ¿quieres ver más?». En Pino y Menta: el Trébol de la vista es «Elegir números». */
export function TarjetaPropuesta({ texto, ocupado, reducido, onResponder }: { texto: string; ocupado: boolean; reducido: boolean; onResponder: (r: RespuestaPropuesta) => void }) {
  const [entrada] = useState(() => new Animated.Value(reducido ? 1 : 0));
  useEffect(() => {
    if (reducido) {
      entrada.setValue(1);
      return;
    }
    const a = Animated.timing(entrada, { toValue: 1, duration: 200, useNativeDriver: Platform.OS !== "web" });
    a.start();
    return () => a.stop();
  }, [entrada, reducido]);
  return (
    <Animated.View testID="c17-propuesta" style={{ opacity: entrada }}>
      <Bloque tono="pino" style={[esquina.tarjeta, { padding: espacio[4], paddingTop: espacio[2], paddingRight: espacio[2], gap: espacio[2] }]}>
        <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
          <Texto nivel="cuerpoFuerte" style={{ flex: 1, paddingTop: espacio[3] }}>
            {texto}
          </Texto>
          <BotonIcono icono="cerrar" tamanoIcono={20} etiqueta="Cerrar la pregunta" deshabilitado={ocupado} onPress={() => onResponder("ignorada")} />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
          <Boton variante="suave" compacto deshabilitado={ocupado} onPress={() => onResponder("si")}>
            Sí, más
          </Boton>
          <Boton variante="secundario" compacto deshabilitado={ocupado} onPress={() => onResponder("no")}>
            No, gracias
          </Boton>
        </View>
      </Bloque>
    </Animated.View>
  );
}
