/** C27 · Crear grupo (modal): foto, nombre, descripción, invitar a quienes sigue y enlace de invitación. */
import { ErrorDatos, pareceEnlace, pareceTelefono } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { codigoError, useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, Cabecera, Campo, Desplazable, Dialogo, Dock, Enlace, Grupo, Hoja, Interruptor, Pantalla, Seccion, Tarjeta, Texto, useAtrasAndroid } from "@/locales";
import { espacio } from "@/tema";
import { SelectorFoto } from "./comun/foto";
import { archivoDeFoto } from "./comun/hilo";
import { AvatarF3, FilaInvitar, Nota } from "./comun/piezas";
import { useCompradoresSeguidos } from "./comun/seguidos";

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
  const seguidos = useCompradoresSeguidos();
  const [foto, setFoto] = useState<string | null>(null);
  const [hojaFoto, setHojaFoto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [tocado, setTocado] = useState(false);
  const [descripcion, setDescripcion] = useState("");
  const [desmarcados, setDesmarcados] = useState<string[]>([]);
  const [conEnlace, setConEnlace] = useState(true);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
    setError(null);
    try {
      const g = await repo.crearGrupo(nombre.trim(), invitados, {
        enlace: conEnlace,
        ...(descripcion.trim() ? { descripcion: descripcion.trim() } : {}),
        ...(foto ? { foto: archivoDeFoto(foto) } : {}),
      });
      router.replace({ pathname: "/grupo/[id]", params: { id: g.id, nuevo: "1", ...(invitados.length ? { invitadas: String(invitados.length) } : {}), ...(conEnlace ? { enlace: "1" } : {}) } });
    } catch (e) {
      if (codigoError(e) === "bloqueado") setTocado(true);
      else setError(e instanceof ErrorDatos && e.message ? e.message : "No pudimos crear el grupo. Intenta de nuevo.");
    } finally {
      setCreando(false);
    }
  };

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Crear un grupo" iconoAtras="cerrar" onAtras={intentarCerrar} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Desplazable>
          <Pressable
            onPress={() => setHojaFoto(true)}
            accessibilityRole="button"
            accessibilityLabel={foto ? "Cambiar la foto del grupo" : "Agregar foto"}
            style={{ flexDirection: "row", alignItems: "center", gap: espacio[4], minHeight: 72 }}
          >
            <AvatarF3 tamano={72} icono="camara" foto={foto} />
            <View>
              <Texto nivel="h3">{foto ? "Cambiar foto" : "Agregar foto"}</Texto>
              <Texto nivel="pie" tono="2">
                Opcional
              </Texto>
            </View>
          </Pressable>

          <View style={{ gap: espacio[5] }}>
            <Campo
              etiqueta="Nombre del grupo"
              placeholder="Ej.: Moteros de Medellín"
              value={nombre}
              onChangeText={setNombre}
              onBlur={() => setTocado(nombre.length > 0)}
              maxLength={40}
              ayuda="Lo ven todos los miembros."
              error={mostrarError}
              sufijo={
                <Texto nivel="pie" tono="2">
                  {`${nombre.length}/40`}
                </Texto>
              }
            />
            <Campo etiqueta="Descripción (opcional)" placeholder="¿De qué se trata el grupo?" value={descripcion} onChangeText={setDescripcion} maxLength={140} multilinea ayuda={`${descripcion.length}/140`} />
          </View>

          <Seccion titulo="Invita a quienes sigues">
            {seguidos.estado === "listo" && seguidos.datos.length === 0 ? (
              <Texto tono="2">Todavía no sigues a ningún comprador. Invita con el enlace.</Texto>
            ) : (
              <Grupo>
                {(seguidos.datos ?? []).map((p, i, l) => (
                  <FilaInvitar
                    key={p.id}
                    alias={p.alias}
                    foto={p.foto}
                    recibe={p.aceptaMensajes}
                    elegida={p.aceptaMensajes && !desmarcados.includes(p.id)}
                    onCambio={(v) => setDesmarcados((x) => (v ? x.filter((y) => y !== p.id) : [...x, p.id]))}
                    linea={i < l.length - 1}
                  />
                ))}
              </Grupo>
            )}
            <Nota>Solo aparecen compradores. Entran al grupo si aceptan la invitación.</Nota>
          </Seccion>

          <Tarjeta>
            <Interruptor etiqueta="Enlace de invitación" detalle="Quien lo tenga puede pedir entrar" activo={conEnlace} onCambio={setConEnlace} />
          </Tarjeta>

          <View style={{ gap: espacio[1] }}>
            <Nota>Al crear el grupo aceptas las reglas de la comunidad: nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.</Nota>
            <Enlace onPress={() => setReglas(true)}>Ver las reglas</Enlace>
          </View>
          {error ? <Aviso tono="alerta">{error}</Aviso> : null}
        </Desplazable>
        <Dock>
          <Boton bloque deshabilitado={nombre.trim().length < 3} cargando={creando} onPress={() => void crear()}>
            {creando ? "Creando…" : "Crear grupo"}
          </Boton>
        </Dock>
      </KeyboardAvoidingView>

      <SelectorFoto
        visible={hojaFoto}
        onCerrar={() => setHojaFoto(false)}
        titulo="Foto del grupo"
        previo={{ titulo: "Usa tu cámara para la foto del grupo", texto: "Solo abrimos la cámara cuando tú tomas la foto." }}
        onFoto={setFoto}
        onQuitar={foto ? () => setFoto(null) : undefined}
      />
      <Hoja
        visible={reglas}
        onCerrar={() => setReglas(false)}
        titulo="Reglas de la comunidad"
        acciones={
          <Boton bloque onPress={() => setReglas(false)}>
            Entendido
          </Boton>
        }
      >
        {REGLAS.map((r) => (
          <Texto key={r}>{r}</Texto>
        ))}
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
