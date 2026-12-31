/** El hilo de una conversación o de un grupo: lo que dice el servidor, lo que va saliendo y su reintento. */
import type { FotoMensaje, Mensaje } from "@clover/datos-rifadores";
import { formatearHora, ocultarContactos } from "@clover/datos-rifadores";
import { router } from "expo-router";
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Image, ScrollView, View, type ScrollViewInstance } from "react-native";
import type { Adjunto } from "@/datos/adjuntos";
import { useFoto } from "@/datos/fotos";
import { ahoraBogota } from "@/datos/reloj";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { contenidoParaSubir } from "@/datos/subir";
import { AvisoBloqueo, Burbuja, NotaHilo, SeparadorFecha, TarjetaRifaChat } from "@/flujos/f7/chat";
import { partesDeMensaje, sinMarcas, textoPlano } from "@/flujos/f7/ocultos";
import { Enlace, Esqueleto, Icono, Tarjeta, Texto } from "@/locales";
import { claro, color, espacio, margen } from "@/tema";
import { avisosDe, claveDe, diaDe, lineaDe, teToca, yaOculto, type Linea } from "./logica";

type Extra = { texto: string; foto?: Adjunto; rifaId?: string };

/** Lo tuyo sale al instante, ya filtrado, y se cambia por lo que guardó el servidor. */
export function useEnvio(id: string, grupo: boolean, { iniciales = [], alFallar, alEnviar }: { iniciales?: Linea[]; alFallar: (e: unknown) => void; alEnviar?: () => void }) {
  const repo = useRepositorio();
  const [locales, setLocales] = useState<Linea[]>(iniciales);
  const extras = useRef(new Map<string, Extra>());

  const intentar = useCallback(
    async (idLocal: string, x: Extra) => {
      setLocales((ls) => ls.map((l) => (l.id === idLocal ? { ...l, estado: "enviando" } : l)));
      try {
        const m: Mensaje = await repo.enviarMensaje(id, x.texto, { ...(x.foto ? { foto: await contenidoParaSubir(x.foto) } : {}), ...(x.rifaId ? { rifaId: x.rifaId } : {}), idCliente: idLocal });
        extras.current.delete(idLocal);
        setLocales((ls) => ls.map((l) => (l.id === idLocal ? { ...lineaDe(m, grupo), idCliente: idLocal, ...(l.fotoLocal ? { fotoLocal: l.fotoLocal } : {}), ...(l.rifaId ? { rifaId: l.rifaId } : {}), estado: "enviado" } : l)));
        alEnviar?.();
      } catch (e) {
        setLocales((ls) => ls.map((l) => (l.id === idLocal ? { ...l, estado: "error" } : l)));
        alFallar(e);
      }
    },
    [repo, id, grupo, alFallar, alEnviar],
  );
  const enviar = useCallback(
    (x: Extra) => {
      const idLocal = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      const f = ocultarContactos(x.texto);
      extras.current.set(idLocal, x);
      setLocales((ls) => [
        ...ls,
        {
          id: idLocal,
          tipo: "propia",
          partes: x.texto ? partesDeMensaje(f.texto, f.avisos, x.texto) : [],
          // La hora de este celular, mientras llega la del servidor: así la burbuja no crece al confirmarse.
          instante: repo.origen === "api" ? ahoraBogota() : "",
          estado: "enviando",
          ...(x.foto ? { fotoLocal: x.foto.uri } : {}),
          ...(x.rifaId ? { rifaId: x.rifaId } : {}),
        },
      ]);
      void intentar(idLocal, x);
    },
    [intentar, repo],
  );
  const reintentar = useCallback((l: Linea) => void intentar(l.id, extras.current.get(l.id) ?? { texto: textoPlano(l.partes) }), [intentar]);
  return { locales, enviar, reintentar };
}

const FOTO = { width: 236, height: 170, borderRadius: 12 };

function FotoDelServidor({ foto, propia }: { foto: FotoMensaje; propia: boolean }) {
  const { uri, fallo } = useFoto(`mensaje:${foto.referencia}`, (r) => r.leerFotoMensaje(foto.referencia));
  if (uri) return <Image source={{ uri }} style={FOTO} accessibilityLabel={propia ? "Foto que enviaste" : "Foto que te enviaron"} />;
  if (!fallo) return <Esqueleto alto={FOTO.height} ancho={FOTO.width} style={{ borderRadius: 12, borderTopRightRadius: 12 }} />;
  return (
    <View style={[FOTO, { alignItems: "center", justifyContent: "center", backgroundColor: claro.superficieHundida }]}>
      <Texto nivel="pie" tono="secundario">
        No pudimos abrir la foto
      </Texto>
    </View>
  );
}

/** Una rifa dentro del chat, por su código. Si es de otra persona, solo se dice cuál. */
function RifaEnviada({ id, propia }: { id: string; propia: boolean }) {
  const rifa = useCarga((r) => r.obtenerRifa(id), [id]);
  return (
    <View style={{ width: 284, alignSelf: propia ? "flex-end" : "flex-start" }}>
      {rifa.estado === "listo" ? (
        <TarjetaRifaChat rifa={rifa.datos} onPress={() => router.push({ pathname: "/rifa/[id]/panel", params: { id } })} />
      ) : rifa.estado === "error" ? (
        <Tarjeta>
          <Texto nivel="cuerpoFuerte">Rifa {id}</Texto>
        </Tarjeta>
      ) : (
        <Esqueleto alto={66} tarjeta />
      )}
    </View>
  );
}

const NOTA_FOTO = { en_revision: "La estamos revisando. Por ahora solo la ves tú.", rechazada: "No la publicamos.", publicada: "" };

/** Por qué no contestó sola: sale del registro del asistente. */
function TeToca({ pregunta }: { pregunta: string }) {
  const repo = useRepositorio();
  const registro = useCarga((r) => r.listarRespuestasAutomaticas(), [pregunta]);
  const suya = registro.estado === "listo" ? registro.datos.find((x) => sinMarcas(x.pregunta) === pregunta) : undefined;
  const porQue = suya?.porQue ?? (repo.origen === "ejemplo" ? "El asistente no contesta sobre pagos por fuera." : "El asistente no contestó esta pregunta.");
  return (
    <Tarjeta variante="menta" style={{ flexDirection: "row", gap: 10 }}>
      <Icono nombre="info" tamano={20} color={color.sobreEnergia} />
      <Texto nivel="pieFuerte" style={{ flex: 1 }}>
        {porQue} Te toca a ti.
      </Texto>
    </Tarjeta>
  );
}

export function Mensajes({ lineas, hoy, alias, grupo, onReintentar }: { lineas: readonly Linea[]; hoy: string; alias: string; grupo?: boolean; onReintentar: (l: Linea) => void }) {
  const dia = (l: Linea) => l.instante.slice(0, 10) || hoy;
  return (
    <>
      {lineas.map((m, i) => {
        const ultimo = i === lineas.length - 1;
        const antes = lineas[i - 1];
        const propia = m.tipo === "propia";
        const nota = propia ? m.fotos?.find((f) => f.estado !== "publicada") : undefined;
        const leido = m.leido ?? (propia && !m.estado && lineas.slice(i + 1).some((x) => x.tipo === "ajena"));
        // «Leído» y «Enviado», solo en el último de los tuyos: debajo de cada uno sería ruido.
        const ultimaTuya = propia && !lineas.slice(i + 1).some((x) => x.tipo === "propia");
        const pie = m.estado === "enviando" ? "Enviando…" : nota ? (nota.nota ?? NOTA_FOTO[nota.estado]) : ultimaTuya ? (leido ? "Leído" : m.estado === "enviado" && ultimo ? "Enviado" : undefined) : undefined;
        const foto = m.fotoLocal ? (
          <Image source={{ uri: m.fotoLocal }} style={FOTO} accessibilityLabel="Foto que enviaste" />
        ) : m.fotos ? (
          <View style={{ gap: espacio[2] }}>
            {m.fotos.map((f) => (
              <FotoDelServidor key={f.referencia} foto={f} propia={propia} />
            ))}
          </View>
        ) : undefined;
        return (
          <Fragment key={claveDe(m)}>
            {!antes || dia(antes) !== dia(m) ? <SeparadorFecha texto={diaDe(dia(m), hoy)} /> : null}
            <View style={{ gap: espacio[2] }}>
              {m.tipo === "nota" ? (
                <NotaHilo>{textoPlano(m.partes)}</NotaHilo>
              ) : (
                <>
                  {m.rifaId ? <RifaEnviada id={m.rifaId} propia={propia} /> : null}
                  {m.rifaId && !textoPlano(m.partes) && !foto ? (
                    m.estado === "error" || pie ? <Burbujita linea={m} pie={pie} onReintentar={() => onReintentar(m)} /> : null
                  ) : (
                    <Burbuja
                      tipo={m.tipo}
                      autor={grupo ? m.autor : undefined}
                      fotoAutor={m.fotoAutor}
                      partes={m.partes}
                      hora={m.instante ? formatearHora(m.instante) : undefined}
                      foto={foto}
                      pie={pie}
                      error={m.estado === "error"}
                      onReintentar={() => onReintentar(m)}
                    />
                  )}
                </>
              )}
              {m.tipo === "automatica" && !grupo && !teToca(m) ? (
                <View style={{ alignSelf: "flex-end" }}>
                  <Enlace etiqueta="Corregir esta respuesta automática" onPress={() => router.push("/cuenta/respuestas-automaticas")}>
                    Corregir esta respuesta
                  </Enlace>
                </View>
              ) : null}
              {avisosDe(m.partes).map((a) => (
                <AvisoBloqueo key={a} aviso={a} propio={propia} texto={propia ? yaOculto(m.partes, a, alias) : undefined} />
              ))}
              {ultimo && teToca(m) ? <TeToca pregunta={textoPlano(lineas.slice(0, i).findLast((x) => x.tipo === "ajena")?.partes ?? [])} /> : null}
            </View>
          </Fragment>
        );
      })}
    </>
  );
}

/** Debajo de una rifa enviada no hay burbuja: solo cómo va. */
function Burbujita({ linea, pie, onReintentar }: { linea: Linea; pie?: string; onReintentar: () => void }) {
  return (
    <View style={{ alignSelf: "flex-end" }}>
      {linea.estado === "error" ? (
        <Enlace onPress={onReintentar}>No se envió. Toca para reintentar</Enlace>
      ) : (
        <Texto nivel="datoPie" tono="secundario">
          {pie}
        </Texto>
      )}
    </View>
  );
}

/** El desplazamiento del hilo: empieza abajo y baja con cada mensaje nuevo. */
export function Desplazable({ cuantos, hueco, children }: { cuantos: number; hueco: number; children: ReactNode }) {
  const ref = useRef<ScrollViewInstance>(null);
  const abajo = useRef(true);
  const bajar = () => ref.current?.scrollToEnd({ animated: false });
  useEffect(() => {
    abajo.current = true;
    const t = setTimeout(bajar, 50);
    return () => clearTimeout(t);
  }, [cuantos]);
  // Si estás leyendo más arriba, una foto que termina de cargar no te mueve.
  const alCambiar = () => abajo.current && bajar();
  return (
    <ScrollView
      ref={ref}
      style={{ flex: 1 }}
      onContentSizeChange={alCambiar}
      onLayout={alCambiar}
      onScroll={(e) => {
        const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
        abajo.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 80;
      }}
      scrollEventThrottle={64}
      contentContainerStyle={{ paddingHorizontal: margen, paddingTop: 10, gap: 14 }}
      keyboardShouldPersistTaps="handled"
    >
      {children}
      {/* Un bloque y no relleno: en web el relleno no avisa que cambió el alto y el último mensaje quedaría tapado. */}
      <View style={{ height: Math.max(0, hueco - 14) }} />
    </ScrollView>
  );
}

/** El día de hoy según de dónde salen los datos. */
export const hoyDe = (origen: "api" | "ejemplo") => (origen === "api" ? ahoraBogota().slice(0, 10) : "2026-11-30");
