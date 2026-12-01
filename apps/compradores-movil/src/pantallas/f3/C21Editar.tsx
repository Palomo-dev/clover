/** C21 · Editar perfil (hoja alta): foto, alias y ciudad. */
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Cabecera, Campo, Dialogo, Esqueleto, Estado, Pantalla, PieFijo, useAtrasAndroid } from "@/locales";
import { color, espacio, margen } from "@/tema";
import { ALIAS_OCUPADOS, iniciales } from "./comun/datos";
import { cambiarEstadoF3, useEstadoF3 } from "./comun/estadoLocal";
import { SelectorFoto } from "./comun/foto";
import { AvatarF3 } from "./comun/piezas";

const AYUDA_ALIAS = "Entre 3 y 20 caracteres: letras, números, punto o guion bajo.";

export function validarAlias(alias: string, actual: string): string | null {
  const a = alias.trim();
  if (!/^[A-Za-z0-9._]{3,20}$/.test(a)) return "Usa entre 3 y 20 caracteres: letras, números, punto o guion bajo.";
  if (a.toLowerCase() !== actual.toLowerCase() && ALIAS_OCUPADOS.includes(a.toLowerCase())) return "Ese alias ya existe. Prueba con otro.";
  return null;
}

export default function C21Editar() {
  const app = useApp();
  const { fotoPerfil } = useEstadoF3();
  const carga = useCarga((r) => r.sesion(), []);
  const original = app.sesion ?? carga.datos ?? null;
  const [alias, setAlias] = useState<string | null>(null);
  const [ciudad, setCiudad] = useState<string | null>(null);
  const [foto, setFoto] = useState<string | null | undefined>(undefined);
  const [subiendo, setSubiendo] = useState(false);
  const [errorFoto, setErrorFoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [hojaFoto, setHojaFoto] = useState(false);
  const [descartar, setDescartar] = useState(false);

  const aliasActual = alias ?? original?.alias ?? "";
  const ciudadActual = ciudad ?? original?.ciudad ?? "";
  const fotoActual = foto === undefined ? fotoPerfil : foto;
  const cambios = (alias !== null && alias !== original?.alias) || (ciudad !== null && ciudad !== original?.ciudad) || foto !== undefined;

  const salir = () => (router.canGoBack() ? router.back() : router.replace("/perfil"));
  const intentarSalir = () => (cambios && !guardando ? setDescartar(true) : salir());
  useAtrasAndroid(() => {
    if (guardando) return true;
    if (cambios) {
      setDescartar(true);
      return true;
    }
    return false;
  });

  // Simula la subida de la foto elegida (el repositorio aún no tiene «subir foto de perfil»).
  useEffect(() => {
    if (!subiendo) return;
    const t = setTimeout(() => setSubiendo(false), 600);
    return () => clearTimeout(t);
  }, [subiendo]);

  const guardar = async () => {
    if (!original) return;
    const e = validarAlias(aliasActual, original.alias);
    setError(e);
    if (e) return;
    setGuardando(true);
    await new Promise((r) => setTimeout(r, 300));
    app.setSesion({ ...original, alias: aliasActual.trim(), ciudad: ciudadActual.trim() });
    if (foto !== undefined) cambiarEstadoF3((s) => ({ ...s, fotoPerfil: foto }));
    setGuardando(false);
    app.avisar("Guardamos tu perfil.");
    salir();
  };

  if (!original) {
    return (
      <Pantalla>
        <Cabecera titulo="Editar perfil" iconoAtras="cerrar" onAtras={salir} />
        {carga.estado === "error" ? (
          <Estado icono="error-circulo" titulo="No pudimos cargar tu perfil." accion={{ texto: "Reintentar", onPress: carga.reintentar }} />
        ) : (
          <View style={{ padding: margen, gap: espacio[4] }}>
            <Esqueleto alto={88} ancho={88} style={{ borderRadius: 44 }} />
            <Esqueleto alto={48} />
            <Esqueleto alto={48} />
          </View>
        )}
      </Pantalla>
    );
  }

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Editar perfil" iconoAtras="cerrar" etiquetaAtras="Cerrar" onAtras={intentarSalir} linea />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: margen, gap: espacio[5] }}>
          <View style={{ alignItems: "center", gap: espacio[2] }}>
            <View>
              <AvatarF3 iniciales={iniciales(aliasActual)} tamano={88} foto={fotoActual} />
              {subiendo ? (
                <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }} accessibilityRole="progressbar" accessibilityLabel="Subiendo foto">
                  <ActivityIndicator color={color.tinta} />
                </View>
              ) : null}
            </View>
            <Boton variante="texto" onPress={() => setHojaFoto(true)} deshabilitado={subiendo}>
              Cambiar foto
            </Boton>
          </View>
          {errorFoto ? <Aviso tono="alerta">No pudimos subir tu foto. Intenta de nuevo.</Aviso> : null}
          <Campo
            etiqueta="Alias"
            value={aliasActual}
            onChangeText={(t) => {
              setAlias(t);
              setError(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
            ayuda={AYUDA_ALIAS}
            error={error}
          />
          <Campo etiqueta="Ciudad" value={ciudadActual} onChangeText={setCiudad} autoCapitalize="words" />
        </ScrollView>
        <PieFijo enPestanas>
          <Boton bloque cargando={guardando} deshabilitado={subiendo} onPress={() => void guardar()}>
            {guardando ? "Guardando…" : "Guardar"}
          </Boton>
          <Boton variante="texto" bloque deshabilitado={guardando} onPress={intentarSalir}>
            Cancelar
          </Boton>
        </PieFijo>
      </KeyboardAvoidingView>

      <SelectorFoto
        visible={hojaFoto}
        onCerrar={() => setHojaFoto(false)}
        titulo="Foto de perfil"
        previo={{ titulo: "Usa tu cámara para la foto", texto: "Solo abrimos la cámara cuando tú tomas la foto de tu perfil. No grabamos nada más." }}
        onFoto={(uri) => {
          setErrorFoto(false);
          setFoto(uri);
          setSubiendo(true);
        }}
        onQuitar={fotoActual ? () => setFoto(null) : undefined}
      />
      <Dialogo
        visible={descartar}
        titulo="¿Descartar los cambios?"
        texto="Perderás lo que escribiste."
        confirmar={{
          texto: "Descartar",
          onPress: () => {
            setDescartar(false);
            salir();
          },
        }}
        cancelar={{ texto: "Seguir editando", onPress: () => setDescartar(false) }}
      />
    </Pantalla>
  );
}
