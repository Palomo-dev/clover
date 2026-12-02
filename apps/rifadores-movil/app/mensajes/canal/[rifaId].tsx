/**
 * R24 · Canal de la rifa. Novedades que reciben los 412 compradores; ideas del asistente que
 * solo ponen un borrador; revisión previa; confirmación antes de publicar. Teléfonos y enlaces
 * no se publican (se corrige antes). `?variante=` borrador · confirmar · revision · telefono ·
 * enlace · foto · vacio · ventas-cerradas · cerrado · borrar · cargando · error.
 */
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatearCantidad, type Rifa } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Avatar, Boton, BotonIcono, ErrorCarga, Hoja, Icono, Pantalla, Texto, Vacio } from "@/locales";
import { claro, color, esquina, espacio, margen } from "@/tema";
import { BarraSinEscritura, BurbujaAsistente, Compositor, FilaSugerencias, LineaSugerido, TarjetaRifaChat } from "@/flujos/f7/chat";
import { AvisoBreve, BloqueGris, Esqueleto, FilaAccion, HojaAntesDespues, useAvisoBreve } from "@/flujos/f7/comun";
import { COMPRADORES_CANAL, IDEAS_CANAL, MAX_NOVEDAD, NOVEDADES, type Novedad } from "@/flujos/f7/guion";
import { errorContacto } from "@/flujos/f7/ocultos";
import { InsigniaVerificado } from "@clover/ui-movil";

const PRESION = /(quedan pocos|se acaban|compra ya|últimos boletos)/i;
const TEXTO_PRESION = "¡Quedan pocos, compra ya que se acaban!";

export default function Canal() {
  const { rifaId = "RF-00142", variante = "" } = useLocalSearchParams<{ rifaId: string; variante?: string }>();
  const repo = useRepositorio();
  const zona = useSafeAreaInsets();
  const carga = useCarga(
    async (r) => ({ rifa: await r.obtenerRifa(rifaId), conversaciones: await r.listarConversaciones(), rifador: await r.obtenerRifador() }),
    [rifaId],
  );

  const cabecera = { titulo: "Canal de la rifa", subtitulo: carga.estado === "listo" ? carga.datos.rifa.titulo : undefined };
  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga mensaje="No pudimos cargar el canal." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera}>
        {[0, 1, 2].map((i) => (
          <Esqueleto key={i} alto={120} />
        ))}
      </Pantalla>
    );
  }
  const idCanal = carga.datos.conversaciones.find((c) => c.tipo === "canal" && c.rifaId === rifaId)?.id ?? "CV-canal";
  const autor = { nombre: carga.datos.rifador.nombre, verificado: carga.datos.rifador.verificado };
  return <CanalListo rifa={carga.datos.rifa} autor={autor} variante={variante} inferior={zona.bottom} publicar={(t) => repo.enviarMensaje(idCanal, t)} />;
}

function CanalListo({
  rifa,
  autor,
  variante,
  inferior,
  publicar,
}: {
  rifa: Rifa;
  autor: Autor;
  variante: string;
  inferior: number;
  publicar: (t: string) => Promise<unknown>;
}) {
  const quedan = rifa.boletos - rifa.vendidos;
  const idea0 = IDEAS_CANAL[0]?.texto ?? "";
  const inicial =
    variante === "borrador" || variante === "confirmar"
      ? idea0
      : variante === "revision"
        ? TEXTO_PRESION
        : variante === "telefono"
          ? "Pueden escribirnos al 300 000 0000 para ver la moto."
          : variante === "enlace"
            ? "Más fotos en motosdelvalle.co/mt03"
            : "";
  const [texto, setTexto] = useState(inicial);
  const [deSugerencia, setDeSugerencia] = useState(variante === "borrador" || variante === "confirmar");
  const [foto, setFoto] = useState<string | null>(variante === "foto" ? "foto-moto.jpg" : null);
  const [novedades, setNovedades] = useState<Novedad[]>(variante === "vacio" ? [] : NOVEDADES);
  const [ocultarIdeas, setOcultarIdeas] = useState(false);
  const [ignorada, setIgnorada] = useState(false);
  const [hojaCambio, setHojaCambio] = useState(false);
  const [confirmar, setConfirmar] = useState(variante === "confirmar");
  const [opciones, setOpciones] = useState(false);
  const [ayuda, setAyuda] = useState(false);
  const [deNovedad, setDeNovedad] = useState<Novedad | null>(null);
  const [borrar, setBorrar] = useState<Novedad | null>(variante === "borrar" ? (NOVEDADES[2] ?? null) : null);
  const [compacto, setCompacto] = useState(variante === "borrador");
  const toast = useAvisoBreve();
  const lista = useRef<ScrollViewInstance>(null);
  const cerradas = variante === "ventas-cerradas";
  const cerrado = variante === "cerrado";

  useEffect(() => {
    const enviando = novedades.find((n) => n.vistas === null);
    if (!enviando) return;
    const t = setTimeout(() => setNovedades((ns) => ns.map((n) => (n.vistas === null ? { ...n, vistas: 0 } : n))), 1500);
    return () => clearTimeout(t);
  }, [novedades]);

  const error = errorContacto(texto, {
    telefono: "Quita el número de teléfono. Las novedades no pueden llevar datos de contacto.",
    "enlace-pago": "Quita el enlace. Los boletos solo se pagan dentro de Clover.",
  });
  const presion = !ignorada && PRESION.test(texto) ? PRESION.exec(texto) : null;
  const textoCorregido = `Quedan ${formatearCantidad(quedan)} boletos de ${formatearCantidad(rifa.boletos)}. El sorteo es el 15/01/2027.`;

  const alPublicar = async () => {
    setConfirmar(false);
    const nueva: Novedad = { id: `p${Date.now()}`, fecha: "30/11/2026 · 09:41", texto, vistas: null, ...(foto ? { foto: "Foto de la novedad" } : {}) };
    setNovedades((ns) => [...ns, nueva]);
    setTexto("");
    setFoto(null);
    setDeSugerencia(false);
    toast.mostrar("Publicamos tu novedad.");
    await publicar(nueva.texto).catch(() => undefined);
  };

  const adjuntar = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] });
      if (!r.canceled) setFoto(r.assets[0]?.uri ?? "foto.jpg");
    } catch {
      setFoto("foto.jpg");
    }
  };

  const encima = (
    <>
      {foto ? (
        <View style={{ paddingHorizontal: margen, flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
          <View style={estilos.miniFoto}>
            <Icono nombre="imagen" tamano={24} />
            <View style={{ position: "absolute", top: -12, right: -12 }}>
              <BotonIcono icono="cerrar" etiqueta="Quitar la foto" onPress={() => setFoto(null)} />
            </View>
          </View>
          <Texto nivel="pie" tono="secundario" style={{ flex: 1 }}>
            Foto: sin menores, sin dinero en efectivo y sin datos de contacto.
          </Texto>
        </View>
      ) : null}
      <Texto nivel="pie" tono="secundario" style={{ paddingHorizontal: margen }}>
        Llega a los <Texto nivel="pie" mono tono="secundario">{COMPRADORES_CANAL}</Texto> compradores de esta rifa, con notificación.
      </Texto>
      {deSugerencia && texto ? <LineaSugerido onQuitar={() => (setTexto(""), setDeSugerencia(false))} /> : null}
    </>
  );

  return (
    <Pantalla
      fija
      cabecera={{
        titulo: "Canal de la rifa",
        subtitulo: rifa.titulo,
        acciones: <BotonIcono icono="mas-opciones" etiqueta="Más opciones" onPress={() => setOpciones(true)} />,
      }}
    >
      <TarjetaRifaChat rifa={rifa} onPress={() => router.push({ pathname: "/rifa/[id]/panel", params: { id: rifa.id } })} />
      <View style={{ paddingHorizontal: margen, paddingBottom: espacio[2] }}>
        <BloqueGris
          texto={
            cerradas || cerrado
              ? "Las ventas cerraron el 15/01/2027 a las 20:00. Puedes seguir publicando novedades de la entrega."
              : compacto
                ? `Solo tú publicas aquí · ${COMPRADORES_CANAL} compradores`
                : `Solo tú publicas aquí. Los ${COMPRADORES_CANAL} compradores de esta rifa lo leen y reciben una notificación. Para preguntas, usan el chat o las preguntas de la rifa.`
          }
        />
      </View>
      <ScrollView
        ref={lista}
        onContentSizeChange={() => lista.current?.scrollToEnd({ animated: false })}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: margen, paddingTop: espacio[2], gap: espacio[3] }}
        onScrollBeginDrag={() => setCompacto(true)}
        keyboardShouldPersistTaps="handled"
      >
        {novedades.length === 0 ? (
          <Vacio icono="canal" titulo="Aún no publicas novedades" texto="Cuenta cómo va la rifa: la llegada del premio, cuántos boletos van, la fecha del sorteo." />
        ) : (
          novedades.map((n) => <TarjetaNovedad key={n.id} novedad={n} autor={autor} onOpciones={() => setDeNovedad(n)} />)
        )}
        {cerradas || cerrado ? (
          <View style={estilos.novedad}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
              <Icono nombre="sorteo" tamano={20} />
              <Texto nivel="pie" style={{ fontWeight: "600" }}>
                Publicado por Clover
              </Texto>
            </View>
            <Texto>
              Resultado del sorteo · Lotería de Medellín · <Texto mono>15/01/2027</Texto> · Premio mayor <Texto mono>5427</Texto> · Boleto ganador <Texto mono>N.º 0427</Texto>.
            </Texto>
          </View>
        ) : null}
        {presion ? (
          <BurbujaAsistente>
            <Texto>
              “{presion[0].charAt(0).toUpperCase() + presion[0].slice(1)}”{/se acaban/i.test(texto) && !/se acaban/i.test(presion[0]) ? " y “se acaban”" : ""} presionan a comprar. Quedan{" "}
              <Texto mono>{formatearCantidad(quedan)}</Texto> boletos: mejor di la cifra exacta.
            </Texto>
            <Boton texto={`Usar: “Quedan ${formatearCantidad(quedan)} boletos de ${formatearCantidad(rifa.boletos)}.”`} variante="secundario" onPress={() => setHojaCambio(true)} />
            <Boton texto="Ignorar" variante="texto" onPress={() => setIgnorada(true)} style={{ alignSelf: "flex-start" }} />
          </BurbujaAsistente>
        ) : null}
      </ScrollView>

      {cerrado ? (
        <BarraSinEscritura texto="Este canal está cerrado. Los compradores pueden seguir leyéndolo." inferior={inferior} />
      ) : (
        <>
          {!ocultarIdeas && !texto.trim() ? (
            <FilaSugerencias
              sugerencias={IDEAS_CANAL.map((i) => ({ texto: i.texto, etiqueta: i.titulo }))}
              onElegir={(t) => (setTexto(t), setDeSugerencia(true), setIgnorada(false))}
              onOcultar={() => setOcultarIdeas(true)}
            />
          ) : null}
          <Compositor
            valor={texto}
            onCambiar={(v) => (setTexto(v), setIgnorada(false), !v && setDeSugerencia(false))}
            onEnviar={() => setConfirmar(true)}
            placeholder="Escribe una novedad para tus compradores"
            textoBoton="Publicar"
            max={MAX_NOVEDAD}
            onAdjuntar={() => void adjuntar()}
            bloqueado={Boolean(error)}
            error={error}
            encima={encima}
            inferior={inferior}
          />
        </>
      )}

      <AvisoBreve texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} abajo={160 + inferior} />

      <HojaAntesDespues
        visible={hojaCambio}
        titulo="¿Cambiar el texto de la novedad?"
        antes={texto}
        despues={textoCorregido}
        onConfirmar={() => (setTexto(textoCorregido), setHojaCambio(false), setIgnorada(true))}
        onCancelar={() => setHojaCambio(false)}
      />

      <Hoja
        visible={confirmar}
        onCerrar={() => setConfirmar(false)}
        titulo="¿Publicar esta novedad?"
        accion={
          <>
            <Boton texto="Publicar" onPress={() => void alPublicar()} bloque />
            <Boton texto="Seguir editando" variante="secundario" onPress={() => setConfirmar(false)} bloque />
          </>
        }
      >
        <Texto>
          La reciben los <Texto mono>{COMPRADORES_CANAL}</Texto> compradores de {rifa.titulo}, con notificación. No se puede editar después; sí puedes borrarla.
        </Texto>
        <Texto nivel="pie" tono="secundario">
          Así saldrá
        </Texto>
        <TarjetaNovedad novedad={{ id: "previa", fecha: "30/11/2026 · 09:41", texto, vistas: 0, ...(foto ? { foto: "Foto de la novedad" } : {}) }} autor={autor} previa />
      </Hoja>

      <Hoja visible={opciones} onCerrar={() => setOpciones(false)} accion={<Boton texto="Cancelar" variante="secundario" onPress={() => setOpciones(false)} bloque />}>
        <FilaAccion icono="rifas" texto="Ver la rifa" onPress={() => (setOpciones(false), router.push({ pathname: "/rifa/[id]/panel", params: { id: rifa.id } }))} />
        <FilaAccion icono="info" texto="Cómo funciona el canal" onPress={() => (setOpciones(false), setAyuda(true))} />
      </Hoja>
      <Hoja visible={ayuda} onCerrar={() => setAyuda(false)} titulo="Cómo funciona el canal" accion={<Boton texto="Entendido" onPress={() => setAyuda(false)} bloque />}>
        <Texto>
          Cada rifa en venta tiene su canal. Solo tú publicas; los compradores de la rifa lo leen y reciben una notificación. Las novedades no pueden llevar teléfonos ni enlaces.
        </Texto>
      </Hoja>

      <Hoja visible={Boolean(deNovedad)} onCerrar={() => setDeNovedad(null)} accion={<Boton texto="Cancelar" variante="secundario" onPress={() => setDeNovedad(null)} bloque />}>
        <FilaAccion icono="eliminar" texto="Borrar novedad" onPress={() => (setBorrar(deNovedad), setDeNovedad(null))} />
      </Hoja>
      <Hoja
        visible={Boolean(borrar)}
        onCerrar={() => setBorrar(null)}
        titulo="¿Borrar esta novedad?"
        accion={
          <>
            <Boton
              texto="Borrar"
              onPress={() => {
                setNovedades((ns) => ns.filter((n) => n.id !== borrar?.id));
                setBorrar(null);
                toast.mostrar("Borramos la novedad.");
              }}
              bloque
            />
            <Boton texto="Cancelar" variante="secundario" onPress={() => setBorrar(null)} bloque />
          </>
        }
      >
        <Texto>Deja de verse en el canal. Quienes ya recibieron la notificación no la podrán abrir.</Texto>
      </Hoja>
    </Pantalla>
  );
}

interface Autor {
  nombre: string;
  verificado: boolean;
}

function TarjetaNovedad({ novedad, autor, onOpciones, previa }: { novedad: Novedad; autor: Autor; onOpciones?: () => void; previa?: boolean }) {
  return (
    <View style={estilos.novedad}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
        <Avatar nombre={autor.nombre} tamano={32} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Texto nivel="pie" style={{ fontWeight: "600" }} numberOfLines={1}>
              {autor.nombre}
            </Texto>
            {autor.verificado ? <InsigniaVerificado tamano={16} /> : null}
          </View>
          <Texto nivel="pie" mono tono="secundario">
            {novedad.fecha}
          </Texto>
        </View>
        {onOpciones && !previa ? <BotonIcono icono="mas-opciones" etiqueta="Opciones de la novedad" onPress={onOpciones} /> : null}
      </View>
      {novedad.foto ? (
        <View style={estilos.foto} accessible accessibilityRole="image" accessibilityLabel={novedad.foto}>
          <Icono nombre="premio" tamano={32} />
        </View>
      ) : null}
      <Texto>{novedad.texto}</Texto>
      {!previa ? (
        <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
          {novedad.vistas === null ? (
            <>Enviando a <Texto nivel="pie" mono tono="secundario">{COMPRADORES_CANAL}</Texto> compradores…</>
          ) : (
            <>Lo vieron <Texto nivel="pie" mono tono="secundario">{novedad.vistas}</Texto> compradores</>
          )}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  novedad: { ...esquina.m, borderWidth: 1, borderColor: claro.linea, padding: espacio[4], gap: espacio[3], backgroundColor: color.papel },
  foto: { ...esquina.s, height: 200, backgroundColor: claro.superficie2, alignItems: "center", justifyContent: "center" },
  miniFoto: { ...esquina.s, width: 64, height: 64, backgroundColor: claro.superficie2, alignItems: "center", justifyContent: "center" },
});
