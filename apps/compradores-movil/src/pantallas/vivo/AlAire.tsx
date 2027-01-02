/** El en vivo mientras alguien está al aire: el video llena la pantalla y lo demás va encima. */
import { miles, minimoDe, type PaginaVivo, type PulsoAlAire, type Rifa } from "@clover/datos-compradores";
import { SobreTeclado, useTecladoAbierto } from "@clover/ui-movil";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState, type ReactNode } from "react";
import { Keyboard, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VideoDeRifador } from "@/adaptadores/video";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { SinTraducir, useIdioma } from "@/idiomas";
import { Boton, Icono, ProveedorTema, Texto } from "@/locales";
import { useZonaAbajo } from "@/navegacion/visibilidad";
import { volverAtras } from "@/navegacion/volver";
import { color, estiloFamilia, margen } from "@/tema";
import { useAnuncio } from "../compra2026/sorteo-piezas";
import { useAvisoPropio } from "../cuenta/piezas";
import { Selector } from "../f1/C4Numeros";
import { CampoComentario, ListaComentarios, PreguntaFijada } from "./comentarios";
import { HojaEntrar, HojaReportar, type ParaQue } from "./hojas";
import { IconoCorazon } from "./iconos";
import { ChipOscuro, ChipViendo, ChipVivo, compartirVivo, FotoVivo, Quien, Redondo, TarjetaPremio, textoLegal, useMotivoSinCompra } from "./piezas";
import { motivoDe, SIN_GUARDAR, type useEnVivo } from "./usar-en-vivo";

const VELO = "linear-gradient(rgba(0,0,0,0.65), rgba(0,0,0,0) 22%, rgba(0,0,0,0) 44%, rgba(0,0,0,0.85) 78%, rgb(0,0,0))";

/** La señal. Hasta que se ve de verdad, y mientras vuelve, va la foto del premio: nunca un cuadro negro. */
function Senal({ ahora, ficha, pagina, silenciado }: { ahora: PulsoAlAire; ficha: Rifa | null; pagina: PaginaVivo; silenciado: boolean }) {
  const [seVe, setSeVe] = useState(false);
  /* Al volver a la app la señal se engancha de nuevo: ya no «va a empezar». */
  const [yaSeVio, setYaSeVio] = useState(false);
  if (seVe && !yaSeVio) setYaSeVio(true);
  const volviendo = ahora.estado === "reconectando";
  const tapada = !seVe || !ahora.llegaVideo || volviendo;
  const texto = volviendo || yaSeVio ? "Reconectando…" : "Ya casi empieza";
  const { t } = useIdioma();
  useAnuncio(tapada ? t(texto) : "");
  return (
    <View style={StyleSheet.absoluteFill}>
      {ahora.video && (ahora.llegaVideo || volviendo) ? <VideoDeRifador rifaId={pagina.rifa.id} unoDe={ahora.unoDe} fuente={ahora.video} respaldo={ahora.videoRespaldo} sinSenal={ahora.sinSenal} silenciado={silenciado} onSeVe={setSeVe} etiqueta={t(`En vivo de ${pagina.rifador.nombre}`)} /> : null}
      {tapada ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", paddingBottom: "42%", backgroundColor: color.autoridad }]}>
          <FotoVivo rifa={pagina.rifa} ficha={ficha} />
          <View accessibilityLiveRegion="polite" style={{ paddingVertical: 10, paddingHorizontal: 18, borderRadius: 24, backgroundColor: "rgba(0,0,0,0.72)" }}>
            <Texto style={[estiloFamilia(700, "marca"), { fontSize: 18, lineHeight: 24, color: color.lienzo }]}>{texto}</Texto>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Lo de abajo sube con el teclado; mientras se escribe, la tarjeta del premio se quita para que quepan los comentarios. */
function Abajo({ fijado, comentarios, acciones, campo, tarjeta, legal }: { fijado: ReactNode; comentarios: ReactNode; acciones: ReactNode; campo: ReactNode; tarjeta: ReactNode; legal: string }) {
  const escribiendo = useTecladoAbierto();
  const zona = useZonaAbajo();
  const { height } = useWindowDimensions();
  return (
    <View pointerEvents="box-none" style={{ flex: 1, justifyContent: "flex-end", gap: 12, paddingHorizontal: margen, paddingTop: 12, paddingBottom: escribiendo ? 10 : Math.max(18, zona + 4) }}>
      <View pointerEvents="box-none" style={{ flexShrink: 1, flexDirection: "row", alignItems: "flex-end", gap: 16 }}>
        <View pointerEvents="box-none" style={{ flex: 1, flexShrink: 1, gap: 10, maxHeight: Math.min(320, Math.round(height * 0.38)) }}>
          {fijado}
          {comentarios}
        </View>
        {escribiendo ? null : <View style={{ alignItems: "center", gap: 14 }}>{acciones}</View>}
      </View>
      {campo}
      {escribiendo ? null : tarjeta}
      <Texto nivel="rotulo" alineacion="center" style={{ color: color.lienzo }}>
        {legal}
      </Texto>
    </View>
  );
}

export function AlAire({ vivo, pagina, ahora, ficha }: { vivo: ReturnType<typeof useEnVivo>; pagina: PaginaVivo; ahora: PulsoAlAire; ficha: Rifa | null }) {
  const { rifador, mio } = pagina;
  const rifa = { ...pagina.rifa, disponibles: ahora.disponibles, vendidos: ahora.vendidos, enVenta: ahora.enVenta ?? pagina.rifa.enVenta };
  const { top } = useSafeAreaInsets();
  const { t } = useIdioma();
  const repo = useRepositorio();
  const conCuenta = useApp().sesion !== null;
  const [silenciado, setSilenciado] = useState(false);
  const [hoja, setHoja] = useState<"reportar" | "elegir" | null>(null);
  /* La hoja de los números queda armada desde la primera vez: guarda por dónde iba. */
  const [eligio, setEligio] = useState(false);
  const [entrar, setEntrar] = useState<ParaQue | null>(null);
  const { mostrar, nodo: aviso } = useAvisoPropio({ arriba: true });
  const cerrar = () => setHoja(null);
  const elegir = () => {
    setEligio(true);
    setHoja("elegir");
  };

  // Sin cuenta, a quién sigue está en este teléfono: llega con la página, o lo sabe el perfil del rifador.
  const falta = !mio && !pagina.mioPendiente && pagina.loSigo === undefined;
  const perfil = useCarga(async (r) => (falta ? (await r.rifador(rifador.id)).loSigo : undefined), [rifador.id, falta]);
  const [siguiendo, setSiguiendo] = useState<boolean | null>(null);
  const sigue = siguiendo ?? mio?.sigue ?? pagina.loSigo ?? perfil.datos ?? false;
  const seguir = async () => {
    setSiguiendo(!sigue);
    try {
      await repo.seguir(rifador.id, !sigue);
    } catch (e) {
      setSiguiendo(sigue);
      mostrar(motivoDe(e, SIN_GUARDAR), "falla");
    }
  };
  const conMeGusta = async () => {
    if (!conCuenta) return setEntrar("me_gusta");
    if (vivo.leGusta) return;
    try {
      await vivo.darMeGusta();
    } catch (e) {
      mostrar(motivoDe(e, SIN_GUARDAR), "falla");
    }
  };

  const motivo = useMotivoSinCompra(rifa, ficha);
  const eligiendo = hoja === "elegir" && !motivo;
  const fijado = ahora.fijado ? ahora.comentarios.find((c) => c.id === ahora.fijado) : undefined;
  const legal = textoLegal(ficha);
  const icono = (nombre: "cerrar" | "silencio" | "volumen" | "compartir" | "mas-opciones") => <Icono nombre={nombre} tamano={24} color={color.lienzo} />;

  return (
    <ProveedorTema nombre="negativo">
      <View testID="en-vivo" style={{ flex: 1, backgroundColor: color.autoridad }}>
        <StatusBar style="light" />
        <Senal ahora={ahora} ficha={ficha} pagina={pagina} silenciado={silenciado} />
        {/* Tocar el video guarda el teclado. */}
        <View style={[StyleSheet.absoluteFill, { backgroundImage: VELO }]} onStartShouldSetResponder={() => true} onResponderRelease={() => Keyboard.dismiss()} />
        <SobreTeclado pointerEvents="box-none">
          <View pointerEvents="box-none" style={{ gap: 10, paddingTop: top + 8, paddingHorizontal: margen }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Quien
                rifador={rifador}
                apoyo={
                  eligiendo ? (
                    <Texto style={[estiloFamilia(500), { fontSize: 13, lineHeight: 17 }]}>Te sigue hablando</Texto>
                  ) : (
                    <SinTraducir>
                      <Texto numberOfLines={1} style={[estiloFamilia(500), { fontSize: 13, lineHeight: 17 }]}>
                        {rifa.nombre}
                      </Texto>
                    </SinTraducir>
                  )
                }
              />
              {mio?.esMio || eligiendo ? null : (
                <ProveedorTema nombre="claro">
                  <Boton compacto variante="secundario" onPress={() => void seguir()} style={{ paddingHorizontal: 13 }}>
                    {sigue ? "Siguiendo" : "Seguir"}
                  </Boton>
                </ProveedorTema>
              )}
              <Redondo etiqueta="Salir del en vivo" onPress={() => volverAtras(`/rifa/${encodeURIComponent(rifa.id)}`)}>
                {icono("cerrar")}
              </Redondo>
            </View>
            <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              {vivo.sinSenal || ahora.estado === "reconectando" ? <ChipOscuro>Reconectando…</ChipOscuro> : <ChipVivo />}
              <ChipViendo cuantos={ahora.conectados} />
              <View pointerEvents="none" style={{ flex: 1 }} />
              <Redondo etiqueta={silenciado ? "Activar el sonido" : "Silenciar"} onPress={() => setSilenciado(!silenciado)}>
                {icono(silenciado ? "silencio" : "volumen")}
              </Redondo>
            </View>
          </View>
          <Abajo
            fijado={fijado ? <PreguntaFijada comentario={fijado} /> : null}
            comentarios={<ListaComentarios comentarios={vivo.comentarios} />}
            acciones={
              <>
                <Redondo etiqueta={`Me gusta, ${miles(vivo.meGusta)}`} texto={miles(vivo.meGusta)} activo={vivo.leGusta} onPress={() => void conMeGusta()}>
                  <IconoCorazon lleno={vivo.leGusta} />
                </Redondo>
                <Redondo etiqueta="Compartir este en vivo" texto="Enviar" onPress={() => compartirVivo(pagina, t)}>
                  {icono("compartir")}
                </Redondo>
                {mio?.esMio ? null : (
                  <Redondo etiqueta="Reportar este en vivo" texto="Más" onPress={() => (conCuenta ? setHoja("reportar") : setEntrar("reportar"))}>
                    {icono("mas-opciones")}
                  </Redondo>
                )}
              </>
            }
            campo={<CampoComentario conCuenta={conCuenta} puede={mio?.puedeComentar ?? true} alEnviar={vivo.comentar} alPedirCuenta={() => setEntrar("comentar")} />}
            tarjeta={
              <TarjetaPremio rifa={rifa} ficha={ficha}>
                {motivo ? (
                  <Texto nivel="pieFuerte" alineacion="right" style={{ maxWidth: "45%" }}>
                    {motivo}
                  </Texto>
                ) : vivo.verRifa !== "si" ? null : (
                  // Sin la ficha no hay con qué armar la hoja: se elige en la pantalla de siempre.
                  <Boton compacto variante="compra" onPress={ficha ? elegir : () => router.push(`/numeros/${encodeURIComponent(rifa.id)}`)}>
                    Elegir boleto
                  </Boton>
                )}
              </TarjetaPremio>
            }
            legal={legal}
          />
        </SobreTeclado>
        {aviso}
        <HojaEntrar para={entrar} onCerrar={() => setEntrar(null)} />
        <HojaReportar
          visible={hoja === "reportar"}
          rifaId={rifa.id}
          motivos={pagina.motivosReporte}
          onCerrar={cerrar}
          onEnviado={() => {
            cerrar();
            mostrar("Recibimos tu reporte");
          }}
        />
        {eligio && ficha ? (
          <ProveedorTema nombre="claro">
            <Selector rifa={ficha} minimo={minimoDe(ficha, ahora.disponibles)} sobreVivo={{ abierta: eligiendo, alAbrir: elegir, alCerrar: cerrar, legal }} />
          </ProveedorTema>
        ) : null}
      </View>
    </ProveedorTema>
  );
}
