/**
 * Textos legales. Los da el servidor en el idioma de la app. Mientras digan «Por revisar por abogado» son borradores y
 * así se muestran; una traducción lleva su aviso y se puede leer en español, que es el que vale en Colombia.
 *
 *   const textos = useTextosPendientes();
 *   <Boton onPress={() => textos.antesDe(publicar)} … />
 *   {textos.hoja}
 *
 * No frenan lo que la persona está haciendo, salvo publicar una rifa o registrar dónde le pagan.
 */
import { formatearFecha, type ClaveTextoLegal, type CodigoIdioma, type MisTextosLegales, type TextoLegal, type TextoPendiente } from "@clover/datos-rifadores";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { codigoServidor, mensajeServidor } from "@/datos/errores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { SinTraducir, Traducida, useIdiomaApp } from "@/idiomas";
import { Aviso, Boton, Enlace, Esqueleto, Hoja, Texto } from "@/locales";
import { espacio } from "@/tema";

const version = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? formatearFecha(v) : v);

/** Lee un texto en el idioma de la app, o en español si la persona lo pide. */
export function useTextoLegal(clave: ClaveTextoLegal) {
  const idioma = useIdiomaApp();
  const [enEspanol, setEnEspanol] = useState(false);
  const pedido: CodigoIdioma = enEspanol ? "es" : idioma;
  const carga = useCarga((r) => r.leerTextoLegal(clave, pedido), [clave, pedido]);
  return { carga, leerEnEspanol: () => setEnEspanol(true) };
}

function Puntos({ puntos }: { puntos: TextoLegal["puntos"] }) {
  return (
    <SinTraducir>
      <View style={{ gap: espacio[4] }}>
        {puntos.map((p) => (
          <View key={p.titulo} style={{ gap: 2 }}>
            <Texto nivel="h3">{p.titulo}</Texto>
            <Texto tono="secundario">{p.texto}</Texto>
          </View>
        ))}
      </View>
    </SinTraducir>
  );
}

export function CuerpoTextoLegal({ texto, alLeerEnEspanol }: { texto: TextoLegal; alLeerEnEspanol: () => void }) {
  const [todo, setTodo] = useState(false);
  const mas = texto.puntos.length > texto.corto.length || texto.puntos.some((p, i) => p.texto !== texto.corto[i]?.texto);
  return (
    <View style={{ gap: espacio[4] }}>
      <Texto nivel="pie" tono="secundario">
        {`Versión del ${version(texto.version)}`}
      </Texto>
      {texto.porRevisar || !texto.vale ? (
        <Aviso icono="info">
          {texto.porRevisar ? (
            <Texto nivel="pie">
              <Texto nivel="pie">Este texto es un borrador y puede cambiar.</Texto> {texto.porRevisar.replace(/\.?$/, ".")}
            </Texto>
          ) : null}
          {!texto.vale && texto.aviso ? <Texto nivel="pie">{texto.aviso}</Texto> : null}
          {texto.vale ? null : <Enlace onPress={alLeerEnEspanol}>Leer en español</Enlace>}
        </Aviso>
      ) : null}
      <Puntos puntos={todo ? texto.puntos : texto.corto} />
      {mas && !todo ? <Enlace onPress={() => setTodo(true)}>Leer el texto completo</Enlace> : null}
    </View>
  );
}

/** Carga, falla y texto. */
export function VistaTextoLegal({ lectura }: { lectura: ReturnType<typeof useTextoLegal> }): ReactNode {
  const { carga, leerEnEspanol } = lectura;
  if (carga.estado === "cargando")
    return (
      <View accessible accessibilityRole="progressbar" accessibilityLabel="Cargando el texto" style={{ gap: espacio[4] }}>
        {[0, 1, 2].map((i) => (
          <Esqueleto key={i} alto={56} />
        ))}
      </View>
    );
  if (carga.estado === "error")
    return (
      <View accessibilityRole="alert" style={{ gap: espacio[3] }}>
        <Texto>No pudimos cargar el texto. Revisa tu conexión e intenta de nuevo.</Texto>
        <Boton texto="Reintentar" variante="secundario" bloque onPress={carga.reintentar} />
      </View>
    );
  return <CuerpoTextoLegal texto={carga.datos} alLeerEnEspanol={leerEnEspanol} />;
}

function HojaAceptar({ pendiente, faltan, alAceptar, alCerrar }: { pendiente: TextoPendiente; faltan: number; alAceptar: (m: MisTextosLegales) => void; alCerrar: () => void }) {
  const repo = useRepositorio();
  const lectura = useTextoLegal(pendiente.clave);
  const { carga } = lectura;
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState("");
  const aceptar = async () => {
    if (carga.estado !== "listo") return;
    setGuardando(true);
    setFallo("");
    try {
      const { clave, version: v, idioma } = carga.datos;
      alAceptar(await repo.aceptarTextoLegal({ clave, version: v, idioma }));
    } catch (e) {
      if (codigoServidor(e) === "TEXTO_CON_OTRA_VERSION") {
        setFallo("Acaba de salir otra versión de este texto. Léela antes de aceptar.");
        carga.reintentar();
      } else setFallo(mensajeServidor(e) ?? "No pudimos guardar tu respuesta. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setGuardando(false);
    }
  };
  return (
    <Hoja
      visible
      onCerrar={alCerrar}
      bloqueada={guardando}
      titulo={carga.estado === "listo" ? carga.datos.titulo : pendiente.titulo}
      accion={
        <>
          {fallo ? (
            <Texto nivel="pie" tono="error" accessibilityRole="alert">
              {fallo}
            </Texto>
          ) : null}
          <Boton texto="Leí y acepto" bloque cargando={guardando} deshabilitado={carga.estado !== "listo"} onPress={() => void aceptar()} />
          <Boton texto="Ahora no" variante="secundario" bloque deshabilitado={guardando} onPress={alCerrar} />
        </>
      }
    >
      <Texto>{faltan > 1 ? `Este texto cambió. Te quedan ${faltan} por aceptar.` : "Este texto cambió desde la última vez que lo aceptaste."}</Texto>
      <VistaTextoLegal lectura={lectura} />
    </Hoja>
  );
}

export interface TextosPendientes {
  pendientes: TextoPendiente[];
  /** Corre `accion` si está todo aceptado; si no, primero pide aceptar. */
  antesDe: (accion: () => void) => void;
  /** Los abre para leerlos y aceptarlos, sin nada después. */
  abrir: () => void;
  hoja: ReactNode;
}

/** `escena`: muestra uno pendiente con los datos de ejemplo. */
export function useTextosPendientes(escena = false): TextosPendientes {
  const repo = useRepositorio();
  const carga = useCarga((r) => r.misTextosLegales());
  const [aceptados, setAceptados] = useState<MisTextosLegales | null>(null);
  const [despues, setDespues] = useState<{ accion: () => void } | null>(null);
  const pendientes: TextoPendiente[] =
    escena && repo.origen === "ejemplo" && !aceptados
      ? [{ clave: "terminos-rifadores", titulo: "Términos para rifadores", version: "2026-12-01" }]
      : ((aceptados ?? (carga.estado === "listo" ? carga.datos : null))?.pendientes ?? []);
  const uno = pendientes[0];
  return {
    pendientes,
    antesDe: (accion) => (uno ? setDespues({ accion }) : accion()),
    abrir: () => setDespues({ accion: () => undefined }),
    hoja:
      despues && uno ? (
        <Traducida>
          <HojaAceptar
            key={uno.clave}
            pendiente={uno}
            faltan={pendientes.length}
            alCerrar={() => setDespues(null)}
            alAceptar={(m) => {
              setAceptados(m);
              if (m.pendientes.length > 0) return;
              setDespues(null);
              despues.accion();
            }}
          />
        </Traducida>
      ) : null,
  };
}
