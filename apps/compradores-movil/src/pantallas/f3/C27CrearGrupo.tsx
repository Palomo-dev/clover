/** C27 · Crear grupo (modal): foto, nombre, descripción, invitar a quienes sigue y enlace de invitación. */
import { pareceEnlace, pareceTelefono, type PerfilComprador } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { codigoError, useCarga, useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, Cabecera, Campo, Casilla, Dialogo, Hoja, Interruptor, Pantalla, PieFijo, Texto, useAtrasAndroid, useTema } from "@/locales";
import { espacio, margen } from "@/tema";
import { iniciales } from "./comun/datos";
import { useEstadoF3 } from "./comun/estadoLocal";
import { SelectorFoto } from "./comun/foto";
import { AvatarF3 } from "./comun/piezas";

const REGLAS = [
  "Nada de ventas por fuera de Clover: los boletos se compran solo en la app.",
  "No compartas teléfonos, correos ni enlaces de pago. Los ocultamos.",
  "Respeto: nada de insultos, acoso ni amenazas.",
];

export function errorNombreGrupo(nombre: string): string | null {
  const n = nombre.trim();
  if (pareceTelefono(n) || pareceEnlace(n) || n.includes("@")) return "El nombre no puede tener teléfonos, correos ni enlaces.";
  if (n.length < 3) return "Escribe un nombre de al menos 3 caracteres.";
  return null;
}

export default function C27CrearGrupo() {
  const repo = useRepositorio();
  const tema = useTema();
  const local = useEstadoF3();
  const seguidos = useCarga<PerfilComprador[]>(
    (r) => Promise.all(local.compradoresSeguidos.map((id) => r.perfilComprador(id).catch(() => null))).then((l) => l.filter((p): p is PerfilComprador => p !== null)),
    [local.compradoresSeguidos.join(",")],
  );
  const [foto, setFoto] = useState<string | null>(null);
  const [hojaFoto, setHojaFoto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [tocado, setTocado] = useState(false);
  const [descripcion, setDescripcion] = useState("");
  const [desmarcados, setDesmarcados] = useState<string[]>([]);
  const [conEnlace, setConEnlace] = useState(true);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState(false);
  const [descartar, setDescartar] = useState(false);
  const [reglas, setReglas] = useState(false);

  const conDatos = nombre.length > 0 || descripcion.length > 0 || foto !== null;
  const errorNombre = errorNombreGrupo(nombre);
  const mostrarError = errorNombre && (tocado || pareceTelefono(nombre) || pareceEnlace(nombre) || nombre.includes("@")) ? errorNombre : null;
  const cerrar = () => (router.canGoBack() ? router.back() : router.replace("/mensajes"));
  const intentarCerrar = () => (conDatos && !creando ? setDescartar(true) : cerrar());

  useAtrasAndroid(() => {
    if (creando) return true;
    if (conDatos) {
      setDescartar(true);
      return true;
    }
    return false;
  });

  const invitados = (seguidos.datos ?? []).filter((p) => p.aceptaMensajes && !desmarcados.includes(p.id)).map((p) => p.id);

  const crear = async () => {
    setTocado(true);
    if (errorNombre) return;
    setCreando(true);
    setError(false);
    try {
      const g = await repo.crearGrupo(nombre.trim(), invitados);
      router.replace({ pathname: "/grupo/[id]", params: { id: g.id, nuevo: "1", ...(conEnlace ? { enlace: "1" } : {}) } });
    } catch (e) {
      if (codigoError(e) === "bloqueado") setTocado(true);
      else setError(true);
    } finally {
      setCreando(false);
    }
  };

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Crear grupo" iconoAtras="cerrar" onAtras={intentarCerrar} linea />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: margen, gap: espacio[5] }}>
          <View style={{ alignItems: "center", gap: espacio[1] }}>
            <Pressable onPress={() => setHojaFoto(true)} accessibilityRole="button" accessibilityLabel={foto ? "Cambiar la foto del grupo" : "Agregar foto"}>
              <AvatarF3 tamano={88} icono="camara" foto={foto} />
            </Pressable>
            <Boton variante="texto" onPress={() => setHojaFoto(true)}>
              {foto ? "Cambiar foto" : "Agregar foto"}
            </Boton>
            <Texto nivel="pie" tono="2">
              Opcional.
            </Texto>
          </View>

          <Campo
            etiqueta="Nombre del grupo"
            placeholder="Ej.: Moteros de Medellín"
            value={nombre}
            onChangeText={setNombre}
            onBlur={() => setTocado(nombre.length > 0)}
            maxLength={40}
            ayuda="Lo ven todos los miembros."
            error={mostrarError}
            sufijo={<Texto nivel="datoPie" tono="2">{`${nombre.length}/40`}</Texto>}
          />
          <Campo
            etiqueta="Descripción (opcional)"
            placeholder="¿De qué se trata el grupo?"
            value={descripcion}
            onChangeText={setDescripcion}
            maxLength={140}
            multilinea
            sufijo={
              <Texto nivel="datoPie" tono="2" style={{ alignSelf: "flex-end", paddingBottom: espacio[2] }}>
                {`${descripcion.length}/140`}
              </Texto>
            }
          />

          <View style={{ gap: espacio[1] }}>
            <Texto nivel="h3" accessibilityRole="header">
              Invitar a quienes sigues
            </Texto>
            {seguidos.estado === "listo" && seguidos.datos.length === 0 ? (
              <Texto tono="2">Todavía no sigues a ningún comprador. Invita con el enlace.</Texto>
            ) : (
              (seguidos.datos ?? []).map((p) =>
                p.aceptaMensajes ? (
                  <Casilla key={p.id} marcada={!desmarcados.includes(p.id)} onCambio={(v) => setDesmarcados((l) => (v ? l.filter((x) => x !== p.id) : [...l, p.id]))}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], marginTop: -8 }}>
                      <AvatarF3 iniciales={p.iniciales || iniciales(p.alias)} tamano={40} />
                      <Texto>{p.alias}</Texto>
                    </View>
                  </Casilla>
                ) : (
                  <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56, opacity: 0.6 }} accessible accessibilityLabel={`${p.alias}. No recibe invitaciones de ti`}>
                    <AvatarF3 iniciales={p.iniciales} tamano={40} />
                    <View>
                      <Texto>{p.alias}</Texto>
                      <Texto nivel="pie" tono="2">
                        No recibe invitaciones de ti
                      </Texto>
                    </View>
                  </View>
                ),
              )
            )}
            <Texto nivel="pie" tono="2">
              Les llega una invitación. Entran al grupo solo si la aceptan.
            </Texto>
            <Texto nivel="pie" tono="2">
              Solo aparecen compradores. Los rifadores no se invitan a grupos.
            </Texto>
          </View>

          <View style={{ gap: espacio[1] }}>
            <Texto nivel="h3" accessibilityRole="header">
              Invitar con enlace
            </Texto>
            <View style={{ borderBottomWidth: 1, borderBottomColor: tema.linea }}>
              <Interruptor etiqueta="Crear enlace de invitación" activo={conEnlace} onCambio={setConEnlace} />
            </View>
            <Texto nivel="pie" tono="2">
              Quien tenga el enlace puede pedir entrar. Puedes desactivarlo cuando quieras.
            </Texto>
          </View>

          <View style={{ gap: espacio[1] }}>
            <Texto nivel="pie" tono="2">
              Al crear el grupo aceptas las reglas de la comunidad: nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.
            </Texto>
            <Boton variante="texto" style={{ alignSelf: "flex-start", marginLeft: -espacio[3] }} onPress={() => setReglas(true)}>
              Ver las reglas
            </Boton>
          </View>
          {error ? <Aviso tono="alerta">No pudimos crear el grupo. Intenta de nuevo.</Aviso> : null}
        </ScrollView>
        <PieFijo>
          <Boton bloque deshabilitado={nombre.trim().length < 3} cargando={creando} onPress={() => void crear()}>
            {creando ? "Creando…" : "Crear"}
          </Boton>
        </PieFijo>
      </KeyboardAvoidingView>

      <SelectorFoto
        visible={hojaFoto}
        onCerrar={() => setHojaFoto(false)}
        titulo="Foto del grupo"
        previo={{ titulo: "Usa tu cámara para la foto del grupo", texto: "Solo abrimos la cámara cuando tú tomas la foto." }}
        onFoto={setFoto}
        onQuitar={foto ? () => setFoto(null) : undefined}
      />
      <Hoja visible={reglas} onCerrar={() => setReglas(false)} titulo="Reglas de la comunidad">
        {REGLAS.map((r) => (
          <Texto key={r}>{`· ${r}`}</Texto>
        ))}
        <Boton bloque onPress={() => setReglas(false)}>
          Entendido
        </Boton>
      </Hoja>
      <Dialogo
        visible={descartar}
        titulo="¿Descartar el grupo?"
        texto="Perderás lo que escribiste."
        confirmar={{
          texto: "Descartar",
          onPress: () => {
            setDescartar(false);
            cerrar();
          },
        }}
        cancelar={{ texto: "Seguir editando", onPress: () => setDescartar(false) }}
      />
    </Pantalla>
  );
}
