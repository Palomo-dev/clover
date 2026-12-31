/** El mismo enlace cuando nadie está al aire: sale tal día, ya terminó, Clover lo cerró o no hay nada programado. */
import { fichaGrabacion, tituloEspera, type GrabacionVivo, type PaginaVivo, type Rifa } from "@clover/datos-compradores";
import { Bloque } from "@clover/ui-movil";
import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { VideoGrabado } from "@/adaptadores/video";
import { useApp } from "@/estado/app";
import { SinTraducir, useIdioma } from "@/idiomas";
import { Boton, BotonIcono, Icono, Seccion, Texto } from "@/locales";
import { color } from "@/tema";
import { MarcoCuenta, useAvisoPropio } from "../cuenta/piezas";
import { useAhora } from "../f2/comun/estado";
import { HojaEntrar, type ParaQue } from "./hojas";
import { compartirVivo, FotoVivo, ganadora, Quien, Redondo, TarjetaPremio, textoLegal, VerLaRifa } from "./piezas";
import { useRecordarVivo } from "./usar-en-vivo";

const TITULO = { terminado: "El en vivo terminó", cortado: "Clover cerró este en vivo", nada: "No hay nadie en vivo" } as const;

function Anterior({ grabacion, pagina, ficha }: { grabacion: GrabacionVivo; pagina: PaginaVivo; ficha: Rifa | null }) {
  const [viendo, setViendo] = useState(false);
  const [seVe, setSeVe] = useState(false);
  const { height } = useWindowDimensions();
  const { t } = useIdioma();
  return (
    <Seccion titulo="El anterior">
      <View style={[{ height: viendo ? Math.min(560, Math.round(height * 0.6)) : 206, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: viendo ? color.autoridad : color.energia }, ganadora(20)]}>
        {seVe ? null : <FotoVivo rifa={pagina.rifa} ficha={ficha} />}
        {viendo ? (
          <VideoGrabado fuente={grabacion.video} etiqueta={t("Grabación del en vivo anterior")} onSeVe={setSeVe} />
        ) : (
          <>
            <Redondo etiqueta="Ver la grabación" onPress={() => setViendo(true)}>
              <Icono nombre="reproducir" tamano={24} color={color.lienzo} />
            </Redondo>
            <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 40, paddingHorizontal: 16, paddingBottom: 14, backgroundImage: "linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0.72))" }}>
              <Texto nivel="pieFuerte" style={{ color: color.lienzo }}>
                {fichaGrabacion(grabacion.fecha, grabacion.duracionSegundos)}
              </Texto>
            </View>
          </>
        )}
      </View>
    </Seccion>
  );
}

export function SinAire({ pagina, estado, ficha }: { pagina: PaginaVivo; estado: "terminado" | "cortado" | "nada"; ficha: Rifa | null }) {
  const { rifa, rifador, mio, programadoPara, anterior } = pagina;
  const { sesion } = useApp();
  const { t } = useIdioma();
  const ahora = useAhora(30_000);
  const recordar = useRecordarVivo(rifa.id, mio?.recordar ?? false);
  const [entrar, setEntrar] = useState<ParaQue | null>(null);
  const { mostrar, nodo: aviso } = useAvisoPropio();
  const conRecordar = Boolean(programadoPara) && !mio?.esMio;
  const alRecordar = async () => {
    if (!sesion) return setEntrar("recordar");
    const fallo = await recordar.alternar();
    if (fallo) mostrar(fallo, "falla");
  };
  return (
    <MarcoCuenta
      titulo="En vivo"
      respaldo={`/rifa/${encodeURIComponent(rifa.id)}`}
      acciones={<BotonIcono variante="relleno" icono="compartir" etiqueta="Compartir este en vivo" onPress={() => compartirVivo(pagina, t)} />}
      capas={
        <>
          {aviso}
          <HojaEntrar para={entrar} onCerrar={() => setEntrar(null)} />
        </>
      }
      testID="en-vivo-sin-aire"
    >
      <Bloque tono="pino" style={{ gap: 10, paddingVertical: 22 }}>
        <Quien rifador={rifador} enPino />
        <Texto nivel="h1" accessibilityLiveRegion="polite" style={{ marginTop: 8, fontSize: 30, lineHeight: 34 }}>
          {programadoPara ? tituloEspera(programadoPara, ahora) : TITULO[estado]}
        </Texto>
        <SinTraducir>
          <Texto tono="verde">{rifa.nombre}</Texto>
        </SinTraducir>
        {conRecordar ? (
          <Boton bloque variante={recordar.activo ? "suave" : "compra"} icono={recordar.activo ? "check" : "notificaciones"} deshabilitado={recordar.ocupado} onPress={() => void alRecordar()} style={{ marginTop: 8 }}>
            {recordar.activo ? "Te lo recordamos" : "Recordarme"}
          </Boton>
        ) : null}
      </Bloque>
      {anterior ? <Anterior grabacion={anterior} pagina={pagina} ficha={ficha} /> : null}
      <TarjetaPremio rifa={rifa} ficha={ficha}>
        <VerLaRifa rifaId={rifa.id} principal={!conRecordar} />
      </TarjetaPremio>
      <Texto nivel="rotulo" tono="2">
        {textoLegal(ficha)}
      </Texto>
    </MarcoCuenta>
  );
}
