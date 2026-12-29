/**
 * Perfil → Idioma y país. Son dos cosas: el idioma es de la app; el país, de cada rifa.
 * Tableros: IdiomaPais, IdiomaCambiado, PaisElegir y PaisAviso. `?variante=`: elegir · aviso · cambiado · textos · cargando · error.
 */
import type { CodigoIdioma, PaisApp } from "@clover/datos-rifadores";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { mensajeServidor } from "@/datos/errores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { AvisoBreve, Esqueleto, FilaMarca } from "@/flujos/f7/comun";
import { fijarIdioma, idiomaActual, Traducida, useIdioma, useIdiomaApp } from "@/idiomas";
import { Boton, Enlace, ErrorCarga, Fila, Grupo, Hoja, Lista, Pantalla, Seccion, Texto, TituloGrande } from "@/locales";
import { useTextosPendientes } from "@/pantallas/cuenta/legales";
import { espacio } from "@/tema";

const DE_DONDE: Record<CodigoIdioma, string> = { es: "Español de Latinoamérica", en: "Inglés de Estados Unidos", pt: "Portugués de Brasil" };
const YA_ESTA: Record<CodigoIdioma, string> = { es: "La app ya está en español.", en: "La app ya está en inglés.", pt: "La app ya está en portugués." };
const MONEDAS: Record<string, string> = { COP: "Peso colombiano" };

const Nota = ({ children }: { children: string }) => (
  <Texto nivel="pie" tono="secundario">
    {children}
  </Texto>
);

function Contenido() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  const { t } = useIdioma();
  const idioma = useIdiomaApp();
  const textos = useTextosPendientes(variante === "textos");
  const carga = useCarga(async (r) => {
    const [idiomas, paises, region] = await Promise.all([r.listarIdiomas(), r.listarPaises(), r.obtenerPreferenciasRegion()]);
    return { idiomas, paises, region };
  });
  const [paisNuevo, setPaisNuevo] = useState<string | null>(null);
  const [eligiendo, setEligiendo] = useState(variante === "elegir");
  const [elegido, setElegido] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState("");
  const [avisados, setAvisados] = useState<string[]>([]);
  const [aviso, setAviso] = useState<{ texto: string; antes?: CodigoIdioma } | null>(
    variante === "aviso" ? { texto: "Te avisamos cuando puedas rifar en México." } : variante === "cambiado" ? { texto: YA_ESTA[idiomaActual()], antes: "es" } : null,
  );
  const anterior = aviso?.antes;

  const cambiarIdioma = (nuevo: CodigoIdioma, conDeshacer = true) => {
    const antes = idiomaActual();
    if (nuevo === antes) return;
    // Cambia de una vez en la pantalla; si la cuenta no lo guarda, se dice y queda en este teléfono.
    fijarIdioma(nuevo);
    setAviso(conDeshacer ? { texto: YA_ESTA[nuevo], antes } : null);
    repo.guardarPreferenciasRegion({ idioma: nuevo }).catch(() => setAviso({ texto: "El idioma quedó solo en este teléfono. No pudimos guardarlo en tu cuenta." }));
  };

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={{}}>
        <TituloGrande>Idioma y país</TituloGrande>
        <ErrorCarga onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={{}}>
        <TituloGrande>Idioma y país</TituloGrande>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={t("Cargando")} style={{ gap: espacio[5] }}>
          <Esqueleto alto={200} />
          <Esqueleto alto={72} />
        </View>
      </Pantalla>
    );
  }

  const datos = carga.datos;
  const codigoPais = paisNuevo ?? datos.region.pais;
  const pais = datos.paises.find((p) => p.codigo === codigoPais);
  const cerrarPais = () => {
    if (guardando) return;
    setEligiendo(false);
    setElegido(null);
    setFallo("");
  };
  const guardarPais = async () => {
    const nuevo = elegido ?? codigoPais;
    if (nuevo === codigoPais) return cerrarPais();
    setGuardando(true);
    setFallo("");
    try {
      setPaisNuevo((await repo.guardarPreferenciasRegion({ pais: nuevo })).pais);
      setEligiendo(false);
      setElegido(null);
    } catch (e) {
      setFallo(mensajeServidor(e) ?? "No pudimos guardar el país. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setGuardando(false);
    }
  };
  // El servidor todavía no recibe a quién avisarle cuando se abra un país: «Avísame» sale solo con el ejemplo.
  const avisame = (p: PaisApp) => {
    setAvisados((a) => [...a, p.codigo]);
    cerrarPais();
    setAviso({ texto: `Te avisamos cuando puedas rifar en ${p.nombre}.` });
  };

  return (
    <Pantalla
      cabecera={{}}
      encima={
        <>
          <AvisoBreve texto={aviso?.texto ?? ""} visible={aviso !== null} onCerrar={() => setAviso(null)} {...(anterior ? { accion: "Deshacer", onAccion: () => cambiarIdioma(anterior, false) } : {})} />
          <Hoja visible={eligiendo} onCerrar={cerrarPais} titulo="Dónde vas a rifar" accion={<Boton texto="Listo" bloque cargando={guardando} onPress={() => void guardarPais()} />}>
            <View role="radiogroup" aria-label={t("Dónde vas a rifar")}>
              <Lista suelta>
                {datos.paises.map((p) =>
                  p.activo ? (
                    <FilaMarca key={p.codigo} tipo="radio" titulo={p.nombre} detalle={`Disponible · ${p.moneda}`} marcada={(elegido ?? codigoPais) === p.codigo} onPress={() => setElegido(p.codigo)} />
                  ) : (
                    <Fila
                      key={p.codigo}
                      icono="ubicacion"
                      titulo={p.nombre}
                      detalle="Todavía no disponible"
                      derecha={
                        repo.origen !== "ejemplo" ? null : avisados.includes(p.codigo) ? (
                          <Nota>Te avisamos</Nota>
                        ) : (
                          <Enlace enFila etiqueta={`${t("Avísame")}: ${t(p.nombre)}`} onPress={() => avisame(p)}>
                            Avísame
                          </Enlace>
                        )
                      }
                    />
                  ),
                )}
              </Lista>
            </View>
            <Nota>Abrimos un país cuando tenemos sus permisos. Para rifar allá, Clover te pide los documentos de ese país.</Nota>
            {fallo ? (
              <Texto nivel="pie" tono="error" accessibilityRole="alert">
                {fallo}
              </Texto>
            ) : null}
          </Hoja>
          {textos.hoja}
        </>
      }
    >
      <TituloGrande>Idioma y país</TituloGrande>
      <Seccion titulo="Idioma de la app">
        <View role="radiogroup" aria-label={t("Idioma de la app")}>
          <Grupo>
            {datos.idiomas.map((i) => (
              <FilaMarca key={i.codigo} tipo="radio" titulo={i.nombre} detalle={DE_DONDE[i.codigo]} marcada={idioma === i.codigo} onPress={() => cambiarIdioma(i.codigo)} />
            ))}
          </Grupo>
        </View>
        <Nota>Tus rifas, mensajes y videos se quedan en el idioma en que los escribiste.</Nota>
        {idioma === "es" ? null : <Nota>Por ahora están traducidos el menú, el inicio y el resumen de cada rifa. Lo demás sigue en español, igual que los correos y los documentos.</Nota>}
      </Seccion>
      <Seccion titulo="Dónde rifas">
        <Grupo>
          <Fila
            icono="ubicacion"
            titulo={pais?.nombre ?? codigoPais}
            detalle={pais ? (MONEDAS[pais.moneda] ?? pais.moneda) : undefined}
            derecha={
              <Enlace enFila etiqueta={`${t("Cambiar")}: ${t("Dónde rifas")}`} onPress={() => setEligiendo(true)}>
                Cambiar
              </Enlace>
            }
          />
        </Grupo>
        <Nota>El país de cada rifa define su moneda, su hora, su lotería y sus reglas. No cambia con el idioma.</Nota>
      </Seccion>
      {textos.pendientes.length > 0 ? (
        <Seccion titulo="Textos legales">
          <Grupo>
            <Fila
              icono="documento"
              titulo={textos.pendientes.length === 1 ? "Tienes 1 texto por aceptar" : `Tienes ${textos.pendientes.length} textos por aceptar`}
              detalle="Los pedimos antes de publicar o de cobrar."
              derecha={
                <Enlace enFila onPress={textos.abrir}>
                  Leer
                </Enlace>
              }
            />
          </Grupo>
        </Seccion>
      ) : null}
    </Pantalla>
  );
}

export default function IdiomaPais() {
  return (
    <Traducida>
      <Contenido />
    </Traducida>
  );
}
