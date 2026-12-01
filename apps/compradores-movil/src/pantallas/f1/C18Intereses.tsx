/**
 * C18 · Intereses. Primer ingreso (sin atrás, con «Omitir», termina en C17) y versión editable
 * desde Perfil (atrás, «Guardar» solo con cambios y «¿Salir sin guardar?»).
 */
import { CATEGORIAS, type Categoria } from "@clover/datos-compradores";
import { router, useNavigation, usePreventRemove } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Cabecera, Desplazable, Dialogo, ErrorCarga, Esqueleto, Icono, Pantalla, PieFijo, Texto, useAtrasAndroid, useTema } from "@/locales";
import { esquina, espacio } from "@/tema";
import { vibrarLeve } from "./comun/piezas";
import { volverAtras } from "@/navegacion/volver";

export default function C18Intereses({ editable }: { editable?: boolean }) {
  const repo = useRepositorio();
  const { terminarPrimerIngreso, avisar, setSesion, sesion } = useApp();
  const guardadas = useCarga(async (r) => (editable ? ((await r.sesion())?.intereses ?? []) : []), [editable]);
  const [editadas, setElegidas] = useState<Categoria[] | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(false);
  const [preguntarSalir, setPreguntarSalir] = useState(false);
  /* Acción de salida que quedó esperando la respuesta de «¿Salir sin guardar?». */
  const salida = useRef<(() => void) | null>(null);
  const [dejarSalir, setDejarSalir] = useState(false);
  const navegacion = useNavigation();

  const iniciales = guardadas.estado === "listo" ? guardadas.datos : [];
  const elegidas = editadas ?? iniciales;

  const cambiado = elegidas.length !== iniciales.length || elegidas.some((c) => !iniciales.includes(c));
  const puedeGuardar = elegidas.length > 0 && (!editable || cambiado) && guardadas.estado === "listo";

  /* Editable con cambios: atrás, deslizar desde el borde o atrás de Android preguntan antes de salir. */
  usePreventRemove(Boolean(editable) && cambiado && !dejarSalir, ({ data }) => {
    salida.current = () => navegacion.dispatch(data.action);
    setPreguntarSalir(true);
  });
  useEffect(() => {
    if (!dejarSalir) return;
    const salir = salida.current;
    salida.current = null;
    if (salir) salir();
    else volverAtras();
  }, [dejarSalir]);

  const irADescubrir = () => {
    terminarPrimerIngreso();
    router.replace("/descubrir");
  };

  const omitir = () => {
    avisar("Puedes elegir tus intereses después en Perfil.");
    irADescubrir();
  };

  /* Primer ingreso: atrás de Android equivale a «Omitir». */
  useAtrasAndroid(() => {
    omitir();
    return true;
  }, !editable);

  const alternar = (c: Categoria) => {
    vibrarLeve();
    setError(false);
    setElegidas(elegidas.includes(c) ? elegidas.filter((x) => x !== c) : [...elegidas, c]);
  };

  const guardar = async () => {
    if (!puedeGuardar) return;
    setGuardando(true);
    setError(false);
    try {
      await repo.guardarIntereses(elegidas);
      if (sesion) setSesion({ ...sesion, intereses: elegidas });
      if (editable) {
        avisar("Guardamos tus intereses.");
        setDejarSalir(true);
      } else {
        irADescubrir();
      }
    } catch {
      setError(true);
      setGuardando(false);
    }
  };

  const guardarYSalir = () => {
    setPreguntarSalir(false);
    void guardar();
  };

  const cuantas = `${elegidas.length} ${elegidas.length === 1 ? "elegida" : "elegidas"}`;

  return (
    <Pantalla sinZonaInferior testID="c18">
      {editable ? (
        <Cabecera titulo="Intereses" onAtras={() => volverAtras()} />
      ) : (
        <View style={{ minHeight: 56, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", paddingHorizontal: espacio[1] }}>
          <Boton variante="texto" onPress={omitir}>
            Omitir
          </Boton>
        </View>
      )}

      {guardadas.estado === "error" ? (
        <View style={{ flex: 1 }}>
          <ErrorCarga onReintentar={guardadas.reintentar} />
        </View>
      ) : (
        <Desplazable contentContainerStyle={{ gap: espacio[5], paddingTop: editable ? espacio[2] : 0 }}>
          {editable ? null : <Texto nivel="h2">¿Qué premios te interesan?</Texto>}
          <Texto tono="2">
            {editable
              ? "Elige las categorías de premios que quieres ver primero."
              : "Elige al menos una categoría. Con eso ordenamos las rifas que ves. Puedes cambiarlo cuando quieras en Perfil."}
          </Texto>
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: espacio[4], rowGap: 12 }}>
            {CATEGORIAS.map((c) =>
              guardadas.estado === "cargando" ? (
                <Esqueleto key={c} alto={64} ancho="47%" style={{ flexGrow: 1, flexBasis: "40%", ...esquina.m }} />
              ) : (
                <TarjetaInteres key={c} texto={c} elegida={elegidas.includes(c)} onPress={() => alternar(c)} />
              ),
            )}
          </View>
          {editable ? null : (
            <Texto nivel="pie" tono="2">
              Solo usamos tus intereses para ordenar lo que ves.
            </Texto>
          )}
        </Desplazable>
      )}

      <PieFijo enPestanas={Boolean(editable)}>
        {error ? (
          <Aviso tono="alerta" style={{ marginBottom: espacio[1] }}>
            No pudimos guardar tus intereses. Revisa tu conexión e inténtalo de nuevo.
          </Aviso>
        ) : null}
        <Texto nivel="dato" accessibilityLiveRegion="polite">
          {cuantas}
        </Texto>
        {elegidas.length === 0 ? (
          <Texto nivel="pie" tono="2">
            Elige al menos una categoría.
          </Texto>
        ) : null}
        <Boton bloque deshabilitado={!puedeGuardar} cargando={guardando} onPress={() => void guardar()}>
          Guardar
        </Boton>
      </PieFijo>

      <Dialogo
        visible={preguntarSalir}
        titulo="¿Salir sin guardar?"
        texto="Tus cambios en intereses se pierden."
        confirmar={{ texto: "Guardar", onPress: guardarYSalir }}
        cancelar={{
          texto: "Salir sin guardar",
          onPress: () => {
            setPreguntarSalir(false);
            setDejarSalir(true);
          },
        }}
      />
    </Pantalla>
  );
}

/** Tarjeta de interés (nuevo): 171 × 64, esquina ganadora. Elegida: negra con visto bueno. */
function TarjetaInteres({ texto, elegida, onPress }: { texto: string; elegida: boolean; onPress: () => void }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: elegida, selected: elegida }}
      accessibilityLabel={texto}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: "40%",
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        gap: espacio[2],
        paddingHorizontal: espacio[4],
        paddingVertical: espacio[2],
        backgroundColor: elegida ? tema.accion : tema.fondo,
        borderWidth: 1,
        borderColor: elegida ? tema.accion : tema.linea,
        opacity: pressed ? 0.85 : 1,
        ...esquina.m,
      })}
    >
      <Texto nivel="cuerpoFuerte" style={{ flex: 1, color: elegida ? tema.sobreAccion : tema.texto }}>
        {texto}
      </Texto>
      {elegida ? <Icono nombre="check" tamano={20} color={tema.sobreAccion} /> : null}
    </Pressable>
  );
}

