/** C21 · Editar perfil: foto, alias y ciudad. */
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { AYUDA_ALIAS, ErrorDatos, limpiarAlias, validarAlias as reglaDeAlias } from "@clover/datos-compradores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Cabecera, Campo, Desplazable, Dialogo, Dock, Enlace, ErrorCarga, Esqueleto, Icono, Interruptor, Pantalla, Tarjeta, Texto, useAtrasAndroid } from "@/locales";
import { color, espacio, margen } from "@/tema";
import { HojaLugar } from "../compra2026/lugar";
import { ALIAS_OCUPADOS, iniciales } from "./comun/datos";
import { cambiarEstadoF3, useEstadoF3 } from "./comun/estadoLocal";
import { SelectorFoto } from "./comun/foto";
import { archivoDeFoto } from "./comun/hilo";
import { AvatarF3 } from "./comun/piezas";

export function validarAlias(alias: string, actual: string, ocupados: readonly string[] = ALIAS_OCUPADOS): string | null {
  const a = limpiarAlias(alias);
  const error = reglaDeAlias(a);
  if (error) return error;
  if (a.toLowerCase() !== actual.toLowerCase() && ocupados.includes(a.toLowerCase())) return "Ese alias ya existe. Prueba con otro.";
  return null;
}

export default function C21Editar() {
  const app = useApp();
  const { fotoPerfil } = useEstadoF3();
  const repo = useRepositorio();
  const carga = useCarga(async (r) => {
    const sesion = await r.sesion();
    const [perfil, privacidad] = await Promise.all([sesion ? r.perfilComprador(sesion.id).catch(() => null) : null, r.privacidad().catch(() => null)]);
    return { sesion, foto: perfil?.foto ?? null, privacidad };
  }, []);
  const original = app.sesion ?? carga.datos?.sesion ?? null;
  const [alias, setAlias] = useState<string | null>(null);
  const [ciudad, setCiudad] = useState<string | null>(null);
  const [foto, setFoto] = useState<string | null | undefined>(undefined);
  const [subiendo, setSubiendo] = useState(false);
  const [errorFoto, setErrorFoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [hojaFoto, setHojaFoto] = useState(false);
  const [descartar, setDescartar] = useState(false);
  const [hojaCiudad, setHojaCiudad] = useState(false);
  const [mostrarCiudad, setMostrarCiudad] = useState<boolean | null>(null);
  const [mostrarFoto, setMostrarFoto] = useState<boolean | null>(null);
  const privacidad = carga.datos?.privacidad ?? null;
  const ciudadALaVista = mostrarCiudad ?? privacidad?.mostrarCiudad ?? false;
  const fotoALaVista = mostrarFoto ?? privacidad?.mostrarFoto ?? false;
  const cambioPrivacidad = privacidad !== null && (ciudadALaVista !== (privacidad.mostrarCiudad ?? false) || fotoALaVista !== privacidad.mostrarFoto);

  const aliasActual = alias ?? original?.alias ?? "";
  const ciudadActual = ciudad ?? original?.ciudad ?? "";
  const fotoGuardada = original && original.id in fotoPerfil ? (fotoPerfil[original.id] ?? null) : (carga.datos?.foto ?? null);
  const fotoActual = foto === undefined ? fotoGuardada : foto;
  const cambios = (alias !== null && alias !== original?.alias) || (ciudad !== null && ciudad !== original?.ciudad) || foto !== undefined || cambioPrivacidad;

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

  // La foto elegida se ve enseguida y se sube al guardar.
  useEffect(() => {
    if (!subiendo) return;
    const t = setTimeout(() => setSubiendo(false), 600);
    return () => clearTimeout(t);
  }, [subiendo]);

  const guardar = async () => {
    if (!original) return;
    const e = validarAlias(aliasActual, original.alias, repo.modo === "ejemplo" ? ALIAS_OCUPADOS : []);
    setError(e);
    if (e) return;
    setGuardando(true);
    try {
      const guardado = await repo.actualizarCuenta({
        alias: limpiarAlias(aliasActual),
        ciudad: ciudadActual.trim(),
        ...(foto !== undefined ? { foto: foto === null ? null : archivoDeFoto(foto) } : {}),
      });
      app.setSesion(guardado);
      if (privacidad && cambioPrivacidad) await repo.guardarPrivacidad({ ...privacidad, mostrarCiudad: ciudadALaVista, mostrarFoto: fotoALaVista });
    } catch (falla) {
      setGuardando(false);
      setError(falla instanceof ErrorDatos && falla.message ? falla.message : "No pudimos guardar tu perfil. Intenta de nuevo.");
      return;
    }
    if (foto !== undefined) cambiarEstadoF3((s) => ({ ...s, fotoPerfil: { ...s.fotoPerfil, [original.id]: foto } }));
    setGuardando(false);
    app.avisar("Guardamos tu perfil.");
    salir();
  };

  if (!original) {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera titulo="Editar perfil" onAtras={salir} />
        {carga.estado === "error" ? (
          <ErrorCarga onReintentar={carga.reintentar} />
        ) : (
          <View style={{ padding: margen, gap: espacio[4], alignItems: "center" }}>
            <Esqueleto alto={72} ancho={72} style={{ borderRadius: 36 }} />
            <Esqueleto alto={48} />
            <Esqueleto alto={48} />
          </View>
        )}
      </Pantalla>
    );
  }

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Editar perfil" iconoAtras="cerrar" onAtras={intentarSalir} />
      <>
        <Desplazable contentContainerStyle={{ gap: espacio[5] }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
            <View>
              <AvatarF3 iniciales={iniciales(aliasActual)} tamano={88} foto={fotoActual} gris={subiendo} />
              {subiendo ? (
                <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }} accessibilityRole="progressbar" accessibilityLabel="Subiendo foto">
                  <ActivityIndicator color={color.estructura} />
                </View>
              ) : null}
            </View>
            <View style={{ gap: espacio[5] }}>
              <Enlace onPress={() => setHojaFoto(true)}>{fotoActual ? "Cambiar foto" : "Agregar foto"}</Enlace>
              {fotoActual && !subiendo ? (
                <Enlace peligro onPress={() => setFoto(null)}>
                  Quitar foto
                </Enlace>
              ) : null}
            </View>
          </View>
          {errorFoto ? <Aviso tono="alerta">No pudimos subir tu foto. Intenta de nuevo.</Aviso> : null}
          <Campo
            etiqueta="Alias"
            value={aliasActual}
            onChangeText={(t) => {
              setAlias(t);
              setError(null);
            }}
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={20}
            ayuda={AYUDA_ALIAS}
            error={error}
          />
          <View style={{ gap: espacio[2] }}>
            <Texto nivel="pieFuerte">Ciudad</Texto>
            <Pressable
              onPress={() => setHojaCiudad(true)}
              accessibilityRole="button"
              accessibilityLabel={`Ciudad. ${ciudadActual || "Elige tu ciudad"}`}
              accessibilityHint="Es la de tu perfil. No cambia las rifas que ves."
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: espacio[2], minHeight: 56, paddingHorizontal: espacio[4], borderWidth: 1, borderColor: color.bordeControl, borderRadius: 16, backgroundColor: color.lienzo, opacity: pressed ? 0.7 : 1 })}
            >
              <View style={{ flex: 1 }}>
                <Texto tono={ciudadActual ? "1" : "2"}>{ciudadActual || "Elige tu ciudad"}</Texto>
              </View>
              <Icono nombre="abajo" tamano={20} />
            </Pressable>
            <Texto nivel="pie" tono="2">
              Es la de tu perfil. No cambia las rifas que ves.
            </Texto>
          </View>
          {privacidad ? (
            <Tarjeta style={{ gap: espacio[4] }}>
              {fotoActual ? <Interruptor etiqueta="Mostrar mi foto" detalle={fotoALaVista ? "En tu perfil, los chats y los grupos" : "Ahora los demás ven tus iniciales"} activo={fotoALaVista} onCambio={setMostrarFoto} /> : null}
              <Interruptor etiqueta="Mostrar mi ciudad" detalle="En tu perfil público" activo={ciudadALaVista} onCambio={setMostrarCiudad} />
            </Tarjeta>
          ) : null}
        </Desplazable>
        <Dock>
          <Boton bloque cargando={guardando} deshabilitado={subiendo} onPress={() => void guardar()}>
            {guardando ? "Guardando…" : "Guardar"}
          </Boton>
        </Dock>
      </>

      <HojaLugar visible={hojaCiudad} buscar soloElegir onCerrar={() => setHojaCiudad(false)} onElegir={(c) => setCiudad(c.nombre)} />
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
