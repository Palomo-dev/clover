/** «Arma tu combo»: los premios en orden, lo que suman, el nombre de la rifa y el video. */
import type { ImagePickerAsset } from "expo-image-picker";
import { router } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { PanResponder, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { conArticulo, detalleDe, enMayuscula, faltaEnPremio, formatearPesos, topesCombo, type PremioCombo } from "@clover/datos-rifadores";
import { Dialogo, Ilustracion } from "@clover/ui-movil";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { AvisoEmergente, AvisoSinRed, Bloque, Boton, BotonIcono, Campo, Cargando, Enlace, Etiqueta, Fila, Hoja, Icono, Lista, Separador, Tarjeta, Texto, dibujoCategoria } from "@/locales";
import { claro, color, espacio } from "@/tema";
import { cambiarF5, nuevoIdArchivo, subir, useDatosF5, type ArchivoLocal } from "@/flujos/f5/almacen";
import { Encabezado, ErrorCampo, MarcoPaso, sinCortar, useIrAError } from "@/flujos/f5/componentes";
import { LIMITES, formatearDuracion } from "@/flujos/f5/datos";
import { nombreDe, useMedios } from "@/flujos/f5/medios";
import { TarjetaVideo } from "@/flujos/f5/PremioUnico";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";
import { comboEjemplo } from "./ejemplo";
import { CajaAgregar, DibujoPremio } from "./piezas";

/** Lo que se puede sumar. Los grupos con varias categorías abren su propia lista. */
const GRUPOS: { titulo: string; detalle: string; de: RegExp }[] = [
  { titulo: "Vivienda", detalle: "Apartamento, casa o lote", de: /vivienda/i },
  { titulo: "Carros", detalle: "Nuevos, sin matricular a otro", de: /carro/i },
  { titulo: "Motos", detalle: "Nuevas, con factura", de: /moto/i },
  { titulo: "Tecnología", detalle: "Celular, computador, televisor", de: /celular|computador|tecnolog/i },
  { titulo: "Electrodomésticos", detalle: "Nevera, lavadora, estufa", de: /electrodom/i },
  { titulo: "Viajes", detalle: "Con las fechas y lo que incluye", de: /viaje/i },
];

function HojaAgregar({ onCerrar, onElegir }: { onCerrar: () => void; onElegir: (categoria: string) => void }) {
  const carga = useCarga((r) => r.obtenerCategorias(), []);
  const [grupo, setGrupo] = useState<{ titulo: string; categorias: string[] } | null>(null);
  const nombres = (carga.datos ?? []).filter((c) => c.disponibleParaCrear).map((c) => c.nombre as string);
  const con = GRUPOS.map((g) => ({ ...g, categorias: nombres.filter((c) => g.de.test(c)) })).filter((g) => g.categorias.length);
  const otras = nombres.filter((c) => !GRUPOS.some((g) => g.de.test(c)));
  const filas: { titulo: string; detalle?: string; categorias: string[] }[] = grupo
    ? grupo.categorias.map((c) => ({ titulo: c, categorias: [c] }))
    : [...con, ...(otras.length ? [{ titulo: "Otra cosa", detalle: "Muebles, bicicletas, herramientas y más", categorias: otras }] : [])];
  return (
    <Hoja visible onCerrar={onCerrar} titulo={grupo ? grupo.titulo : "¿Qué premio agregas?"} accion={grupo ? <Boton bloque variante="secundario" texto="Ver todas" onPress={() => setGrupo(null)} /> : undefined}>
      {carga.error ? <AvisoSinRed texto="No pudimos cargar las categorías." onReintentar={carga.recargar} /> : !carga.datos ? <Cargando /> : null}
      <Lista suelta>
        {filas.map((f) => {
          const primera = f.categorias[0] ?? "";
          const dibujo = dibujoCategoria(primera);
          return (
            <Fila
              key={f.titulo}
              titulo={f.titulo}
              detalle={f.detalle}
              izquierda={
                <View style={estilos.dibujo}>
                  {/vivienda/i.test(primera) ? <DibujoPremio premio={{ nombre: "", categoria: "Vivienda", tipo: "vivienda" }} alto={44} style={{ width: 44, borderRadius: 12 }} /> : dibujo ? <Ilustracion categoria={dibujo} tamano={40} /> : <Icono nombre="premio" tamano={24} color={claro.textoSecundario} />}
                </View>
              }
              onPress={() => (f.categorias.length > 1 ? setGrupo({ titulo: f.titulo, categorias: f.categorias }) : onElegir(primera))}
            />
          );
        })}
      </Lista>
      {grupo ? null : (
        <Texto nivel="pie" tono="secundario" style={{ marginTop: espacio[3] }}>
          La categoría nos dice a quién mostrarle tu rifa. Un combo sale en todas las que tenga.
        </Texto>
      )}
    </Hoja>
  );
}

/** Un premio de la lista. El asa se arrastra para cambiar el orden; con lector de pantalla, con sus acciones. */
function FilaPremio({ premio, lugar, total, onAbrir, onMover }: { premio: PremioCombo; lugar: number; total: number; onAbrir: () => void; onMover: (lugar: number) => void }) {
  const [dy, setDy] = useState(0);
  const alto = useRef(96);
  const mover = useRef(onMover);
  // eslint-disable-next-line react-hooks/refs
  mover.current = onMover;
  const arrastre = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => setDy(g.dy),
        onPanResponderRelease: (_e, g) => {
          setDy(0);
          const pasos = Math.round(g.dy / alto.current);
          if (pasos) mover.current(Math.max(0, Math.min(total - 1, lugar + pasos)));
        },
        onPanResponderTerminate: () => setDy(0),
      }),
    [lugar, total],
  );
  const falta = faltaEnPremio(premio);
  return (
    <View onLayout={(e) => (alto.current = e.nativeEvent.layout.height)} style={[estilos.fila, dy ? { transform: [{ translateY: dy }], zIndex: 2, backgroundColor: color.lienzo } : null]}>
      <VistaConEtiqueta
        {...arrastre.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`Mover ${conArticulo(premio)}, lugar ${lugar + 1} de ${total}`}
        accessibilityActions={[
          { name: "decrement", label: "Subir" },
          { name: "increment", label: "Bajar" },
        ]}
        onAccessibilityAction={(e) => onMover(lugar + (e.nativeEvent.actionName === "decrement" ? -1 : 1))}
        style={estilos.asa}
      >
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ flexDirection: "row", gap: 3 }}>
            <View style={estilos.punto} />
            <View style={estilos.punto} />
          </View>
        ))}
      </VistaConEtiqueta>
      <Pressable onPress={onAbrir} accessibilityRole="button" accessibilityLabel={`Editar ${premio.nombre || "el premio"}`} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <DibujoPremio premio={premio} alto={72} style={{ width: 72, borderRadius: 16, borderTopRightRadius: 0 }} />
        <View style={{ flex: 1, gap: 1 }}>
          {lugar === 0 ? <Etiqueta tipo="exito" texto="Portada" style={{ alignSelf: "flex-start" }} /> : null}
          <Texto nivel="cuerpoFuerte">{premio.nombre || "Premio sin nombre"}</Texto>
          <Texto nivel="pie" tono={falta ? "error" : "secundario"}>
            {falta ? enMayuscula(falta) : detalleDe(premio)}
          </Texto>
          <Texto nivel="dato">{premio.valor ? formatearPesos(premio.valor) : "Sin valor"}</Texto>
        </View>
      </Pressable>
      <BotonIcono icono="mas-opciones" etiqueta={`Opciones de ${premio.nombre || "el premio"}`} onPress={() => onAbrir()} />
    </View>
  );
}

type Capa = { tipo: "agregar" } | { tipo: "editar" | "quitar"; premio: PremioCombo } | null;

export function ComboLista() {
  const repo = useRepositorio();
  const { variante, desde } = useParametrosF5();
  const { borrador, reglas, cambiar, guardar, enCombo, elegirTipo, guardando } = useBorrador();
  const f5 = useDatosF5();
  const scroll = useRef<ScrollViewInstance | null>(null);
  const { registrar, irA } = useIrAError(scroll);
  const [capa, setCapa] = useState<Capa>(variante === "combo-agregar" ? { tipo: "agregar" } : null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; antes: string[] } | null>(null);
  const [errores, setErrores] = useState<{ premios?: string; nombre?: string; video?: string }>({});
  const [escrito, setEscrito] = useState<string | null>(null);

  useSembrar(variante, ({ ejemplo }) => {
    const forma = variante === "combo-vacio" || variante === "combo-agregar" ? "vacio" : variante === "combo-uno" ? "uno" : variante === "combo-cinco" ? "cinco" : undefined;
    const b = comboEjemplo(forma);
    ejemplo(b);
    cambiarF5({ video: null });
    const segundo = b.combo?.premios[1];
    if (segundo && (variante === "combo-editar" || variante === "combo-quitar")) setCapa({ tipo: variante === "combo-editar" ? "editar" : "quitar", premio: segundo });
    if (segundo && variante === "combo-orden") setAviso({ texto: `${enMayuscula(conArticulo(segundo))} quedó de portada.`, antes: [] });
  });

  const medios = useMedios({
    libres: () => 1,
    alFallar: (m) => setErrores((e) => ({ ...e, video: m })),
    alRecibir: ([asset]: ImagePickerAsset[]) => {
      if (!asset) return;
      const segundos = (asset.duration ?? 0) / 1000;
      if (segundos > LIMITES.videoSegundos) return setErrores((e) => ({ ...e, video: `El video dura ${formatearDuracion(segundos)}. Súbelo de hasta ${LIMITES.videoSegundos} segundos.` }));
      if (asset.width > asset.height) return setErrores((e) => ({ ...e, video: "El video debe ser vertical." }));
      setErrores((e) => ({ ...e, video: undefined }));
      const v: ArchivoLocal = { id: nuevoIdArchivo(), nombre: nombreDe(asset, "video"), bytes: asset.fileSize ?? 0, uri: asset.uri, estado: "subiendo", progreso: 0, duracion: segundos };
      cambiarF5({ video: v });
      subir(repo, "video_premio", v, asset.mimeType, (cambio) => {
        if (cambio.mensaje) setErrores((e) => ({ ...e, video: cambio.mensaje }));
        cambiarF5((d) => ({ video: d.video?.id === v.id ? { ...d.video, ...cambio } : d.video }));
      });
    },
  });

  if (!borrador || !reglas || (variante && !borrador.combo)) {
    return (
      <MarcoPaso paso="premio" nombrePaso="Combo" scrollRef={scroll}>
        <Cargando />
      </MarcoPaso>
    );
  }

  const plan = borrador.combo;
  const premios = plan?.premios ?? [];
  const n = premios.length;
  const topes = topesCombo(reglas, plan);
  const suma = plan?.suma ?? 0;
  // El nombre automático cambia con la lista; el campo lo sigue mientras no se haya escrito otro.
  const nombre = escrito ?? borrador.premio.nombre ?? plan?.nombre ?? "";

  const hacer = async (fn: Parameters<typeof enCombo>[0]) => {
    setError(null);
    const e = await enCombo(fn);
    setError(e);
    return !e;
  };
  const ordenar = async (ids: string[], texto: string) => {
    const antes = premios.map((p) => p.id);
    if (ids.join() === antes.join()) return;
    if (await hacer((r, id) => r.ordenarPremios(id, ids))) setAviso({ texto, antes });
  };
  const alLugar = (p: PremioCombo, lugar: number) => {
    if (lugar < 0 || lugar >= n) return;
    const ids = premios.map((x) => x.id).filter((x) => x !== p.id);
    ids.splice(lugar, 0, p.id);
    void ordenar(ids, lugar === 0 ? `${enMayuscula(conArticulo(p))} quedó de portada.` : `${enMayuscula(conArticulo(p))} quedó en el lugar ${lugar + 1}.`);
  };
  const abrir = (p: PremioCombo) => {
    setCapa(null);
    router.push({ pathname: "/crear-rifa/premio-combo", params: { id: p.id } });
  };
  const siguiente = () => {
    const incompleto = premios.find((p) => faltaEnPremio(p));
    const e = {
      ...(incompleto ? { premios: `${incompleto.nombre || "Un premio"}: ${faltaEnPremio(incompleto)}.` } : {}),
      ...(nombre.trim() ? {} : { nombre: "Escribe el nombre de la rifa." }),
      ...(f5.video?.estado === "subiendo" ? { video: "Espera a que termine de subir el video." } : {}),
    };
    setErrores(e);
    const primero = (["premios", "nombre", "video"] as const).find((k) => e[k]);
    if (primero) return irA(primero);
    const videoRef = f5.video?.estado === "lista" ? f5.video.referencia : undefined;
    cambiar({ paso: Math.max(borrador.paso, 1), premio: { ...borrador.premio, nombre: nombre.trim(), tieneVideo: f5.video?.estado === "lista", ...(videoRef ? { videoRef } : {}) } });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/gastos");
  };

  return (
    <MarcoPaso
      paso="premio"
      nombrePaso="Combo"
      scrollRef={scroll}
      siguiente={{ texto: desde === "resumen" ? "Volver al resumen" : "Siguiente", onPress: siguiente, deshabilitado: n < topes.minimo }}
      encima={
        <>
          {aviso ? (
            <AvisoEmergente
              visible
              texto={aviso.texto}
              accion={<Enlace onPress={() => (aviso.antes.length ? void hacer((r, id) => r.ordenarPremios(id, aviso.antes)).then(() => setAviso(null)) : setAviso(null))}>Deshacer</Enlace>}
              alCerrar={() => setAviso(null)}
            />
          ) : null}
          {capa?.tipo === "agregar" ? (
            <HojaAgregar
              onCerrar={() => setCapa(null)}
              onElegir={(categoria) => {
                setCapa(null);
                router.push({ pathname: "/crear-rifa/premio-combo", params: { categoria } });
              }}
            />
          ) : null}
          {capa?.tipo === "editar" ? (
            <Hoja visible onCerrar={() => setCapa(null)} titulo={capa.premio.nombre || "Premio sin nombre"}>
              <Lista suelta>
                <Fila icono="editar" titulo="Editar" onPress={() => abrir(capa.premio)} />
                {premios[0]?.id === capa.premio.id ? null : (
                  <Fila
                    icono="imagen"
                    titulo="Ponerlo de portada"
                    detalle="Es la foto grande de la rifa"
                    onPress={() => {
                      setCapa(null);
                      alLugar(capa.premio, 0);
                    }}
                  />
                )}
                <Fila icono="eliminar" titulo="Quitar del combo" onPress={() => setCapa({ tipo: "quitar", premio: capa.premio })} />
              </Lista>
            </Hoja>
          ) : null}
          <Dialogo
            abierto={capa?.tipo === "quitar"}
            alCerrar={() => setCapa(null)}
            titulo={capa?.tipo === "quitar" ? `¿Quitar ${conArticulo(capa.premio)}?` : ""}
            descripcion={capa?.tipo === "quitar" ? sinCortar(n > 1 ? `El combo queda en ${formatearPesos(suma - capa.premio.valor)}. Tus cuentas cambian y tendrás que revisar el precio.` : "El combo queda sin premios.") : ""}
            acciones={
              capa?.tipo === "quitar" ? (
                <>
                  <Boton
                    bloque
                    variante="destructivo"
                    texto={`Quitar ${conArticulo(capa.premio)}`}
                    cargando={guardando}
                    onPress={() =>
                      void hacer((r, id) => r.quitarPremio(id, capa.premio.id)).then(() => {
                        setAviso(null);
                        setCapa(null);
                      })
                    }
                  />
                  <Boton bloque variante="secundario" texto="Dejarlo" onPress={() => setCapa(null)} />
                </>
              ) : null
            }
          />
        </>
      }
    >
      <Encabezado titulo="Arma tu combo" bajada={n > 1 ? `Una sola persona gana los ${n}.` : undefined} />
      {error ? <ErrorCampo texto={error} /> : null}

      <View onLayout={registrar("premios")} style={{ gap: espacio[3] }}>
        {n ? (
          <Tarjeta style={{ gap: 0, paddingVertical: 4 }}>
            {premios.map((p, i) => (
              <View key={p.id}>
                {i > 0 ? <Separador /> : null}
                <FilaPremio premio={p} lugar={i} total={n} onAbrir={() => setCapa({ tipo: "editar", premio: p })} onMover={(l) => alLugar(p, l)} />
              </View>
            ))}
          </Tarjeta>
        ) : (
          <CajaAgregar texto="Agregar el primer premio" onPress={() => setCapa({ tipo: "agregar" })} />
        )}
        {n < topes.maximo ? <CajaAgregar texto={n < 2 ? "Agregar el segundo premio" : "Agregar otro premio"} onPress={() => setCapa({ tipo: "agregar" })} /> : null}
        {errores.premios ? (
          <ErrorCampo texto={errores.premios} />
        ) : n < topes.minimo ? (
          <Texto nivel="pie" tono="secundario">
            Necesitas al menos {topes.minimo}. Puedes poner hasta {topes.maximo}.
          </Texto>
        ) : n >= topes.maximo ? (
          <Texto nivel="pie" tono="secundario">
            Llegaste a los {topes.maximo} premios, el máximo.
          </Texto>
        ) : null}
      </View>

      {n < topes.minimo ? (
        <View style={{ gap: espacio[3] }}>
          <Texto nivel="h2">Así funciona</Texto>
          <Lista>
            <Fila icono="ganador" titulo="Gana una sola persona" detalle="Se lleva todos los premios" />
            <Fila icono="autorizacion" titulo="Revisamos cada premio" detalle="Con su factura o su certificado" />
            <Fila icono="regalo" titulo="Entregas cada uno por aparte" detalle="Cada premio tiene su acta" />
          </Lista>
          {n === 0 ? <Fila icono="premio" titulo="Mejor un solo premio" onPress={() => elegirTipo(false)} /> : null}
        </View>
      ) : (
        <>
          <Bloque tono="pino" style={{ padding: 18, flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
            <View style={{ flex: 1 }}>
              <Texto nivel="pieFuerte" style={{ color: color.energia }}>
                Los {n} premios suman
              </Texto>
              <Texto nivel="display" tono="sobreTinta" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 36, lineHeight: 42 }}>
                {formatearPesos(suma)}
              </Texto>
            </View>
            <Icono nombre="ganador" tamano={24} color={color.protagonista} />
          </Bloque>
          <View onLayout={registrar("nombre")}>
            <Campo
              etiqueta="Nombre de la rifa"
              value={nombre}
              maxLength={LIMITES.nombreMax}
              ayuda="Lo armamos solo. Puedes cambiarlo."
              error={errores.nombre}
              onChangeText={(t) => {
                setEscrito(t);
                if (errores.nombre) setErrores((e) => ({ ...e, nombre: undefined }));
              }}
              onBlur={() => {
                // Vacío vuelve al automático.
                cambiar({ premio: { ...borrador.premio, nombre: nombre.trim() || plan?.nombre } });
                setEscrito(null);
              }}
            />
          </View>
          <View onLayout={registrar("video")} style={{ gap: espacio[2] }}>
            <TarjetaVideo video={f5.video} detalle={`Muestra los ${n} premios`} onAgregar={() => void medios.elegir("video")} onQuitar={() => cambiarF5({ video: null })} />
            {errores.video ? <ErrorCampo texto={errores.video} /> : null}
          </View>
        </>
      )}
      {medios.nodo}
    </MarcoPaso>
  );
}

const estilos = StyleSheet.create({
  dibujo: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[2], paddingVertical: espacio[3] },
  asa: { width: 28, minHeight: 72, marginLeft: -8, alignItems: "center", justifyContent: "center", gap: 3 },
  punto: { width: 3, height: 3, borderRadius: 2, backgroundColor: claro.textoTerciario },
});
