/**
 * C18 · Intereses. Primer ingreso (sin atrás, con «Omitir», termina en C17) y versión editable
 * desde Perfil (atrás, «Guardar» solo con cambios y «¿Salir sin guardar?»).
 */
import { CATEGORIAS, leerInvitado, type Categoria } from "@clover/datos-compradores";
import { TarjetaInteres } from "@clover/ui-movil";
import { router, useNavigation, usePreventRemove } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { almacenInvitado } from "@/datos/invitado";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Cabecera, Desplazable, Dialogo, Dock, Enlace, ErrorCarga, Esqueleto, Pantalla, Texto, useAtrasAndroid } from "@/locales";
import { espacio } from "@/tema";
import { CATEGORIA } from "../comun/rifa";
import { vibrarLeve } from "./comun/piezas";
import { volverAtras } from "@/navegacion/volver";

export default function C18Intereses({ editable }: { editable?: boolean }) {
  const repo = useRepositorio();
  const { terminarPrimerIngreso, avisar, setSesion, sesion } = useApp();
  const guardadas = useCarga(async (r) => (editable ? ((await r.sesion())?.intereses ?? leerInvitado(almacenInvitado.leer()).intereses) : []), [editable]);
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

  const cuantas = elegidas.length === 0 ? "Ninguno todavía" : `${elegidas.length} ${elegidas.length === 1 ? "elegido" : "elegidos"}`;

  return (
    <Pantalla sinZonaInferior testID="c18">
      {editable ? <Cabecera titulo="Intereses" onAtras={() => volverAtras()} /> : null}
      <Desplazable contentContainerStyle={{ gap: espacio[4], paddingTop: editable ? espacio[2] : espacio[3] }}>
        {editable ? (
          <Texto tono="2">Elige las categorías de premios que quieres ver primero.</Texto>
        ) : (
          <View style={{ gap: espacio[1] }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 }}>
              <Texto nivel="h1" style={{ fontSize: 28, lineHeight: 34 }}>
                ¿Qué te gusta?
              </Texto>
              <View style={{ justifyContent: "center" }}>
                <Enlace onPress={omitir}>Omitir</Enlace>
              </View>
            </View>
            <Texto tono="2">Elige y te mostramos primero esas rifas.</Texto>
          </View>
        )}
        {guardadas.estado === "error" ? (
          <ErrorCarga onReintentar={guardadas.reintentar} />
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {CATEGORIAS.map((c) =>
              guardadas.estado === "cargando" ? (
                <View key={c} style={{ flexGrow: 1, flexBasis: "46%" }}>
                  <Esqueleto alto={100} />
                </View>
              ) : (
                <TarjetaInteres key={c} categoria={CATEGORIA[c].dibujo} texto={CATEGORIA[c].texto} elegida={elegidas.includes(c)} alAlternar={() => alternar(c)} style={{ flexGrow: 1, flexBasis: "46%" }} />
              ),
            )}
          </View>
        )}
        {error ? <Aviso tono="alerta">No pudimos guardar tus intereses. Revisa tu conexión e inténtalo de nuevo.</Aviso> : null}
        {editable ? (
          <Texto nivel="pie" tono="2">
            Solo usamos tus intereses para ordenar lo que ves.
          </Texto>
        ) : null}
      </Desplazable>

      <Dock total={cuantas} detalle={elegidas.length === 0 ? "Elige al menos uno" : editable ? "Ordenan lo que ves" : "Los cambias en Perfil"}>
        <Boton deshabilitado={!puedeGuardar} cargando={guardando} onPress={() => void guardar()} style={{ minWidth: 150 }}>
          Guardar
        </Boton>
      </Dock>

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
