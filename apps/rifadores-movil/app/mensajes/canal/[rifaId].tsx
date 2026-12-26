/**
 * R24 · Canal de la rifa. Las novedades que reciben sus compradores y, aparte, la pantalla para escribir una: ideas del
 * asistente que solo ponen un borrador, foto, aviso si el texto presiona a comprar y vista previa antes de publicar.
 * Teléfonos y enlaces no se publican. `?variante=` escribir · borrador · confirmar · revision · telefono · enlace · foto ·
 * vacio · ventas-cerradas · cerrado · novedad · opciones · borrar · cargando · error.
 */
import { AreaTexto, Campo } from "@clover/ui-movil";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Image, ScrollView, View } from "react-native";
import { formatearCantidad, formatearFecha, formatearHora, type Rifa } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  Bloque,
  Boton,
  BotonIcono,
  CifraMonumental,
  Dialogo,
  dibujoCategoria,
  ErrorCarga,
  Esqueleto,
  Fila,
  FotoPremio,
  Hoja,
  Icono,
  Lista,
  Pantalla,
  Separador,
  Tarjeta,
  Texto,
  Vacio,
} from "@/locales";
import { claro, color, espacio, esquina, estiloFamilia, margen } from "@/tema";
import { AvatarConversacion } from "@/flujos/f7/bandeja";
import { AvisoAbajo, BarraReemplazada, FirmaAsistente, Firmante, LineaSugerido, MarcoHilo, TarjetaAsistente, TarjetaRifaChat, useAviso } from "@/flujos/f7/chat";
import { bandeja, useBandeja } from "@/flujos/f7/estado-bandeja";
import { COMPRADORES_CANAL, ideasCanal, MAX_NOVEDAD, novedadesDe, type Novedad } from "@/flujos/f7/guion";
import { HojaAdjuntar } from "@/flujos/f7/menus";
import { errorContacto } from "@/flujos/f7/ocultos";

const PRESION = /(quedan pocos|se acaban|compra ya|últimos boletos)/i;
const TEXTO_PRESION = "¡Quedan pocos, compra ya que se acaban!";
const AHORA = "Hoy · 09:42";
/** Variantes que abren la pantalla de escribir. */
const DE_ESCRIBIR = ["escribir", "borrador", "confirmar", "revision", "telefono", "enlace", "foto"];

interface Autor {
  nombre: string;
  verificado: boolean;
}

const inicio = <AvatarConversacion lado={44} avatar={{ tipo: "icono", icono: "canal" }} />;

export default function Canal() {
  const { rifaId = "RF-00142", variante = "" } = useLocalSearchParams<{ rifaId: string; variante?: string }>();
  const repo = useRepositorio();
  const api = repo.origen === "api";
  const carga = useCarga(async (r) => {
    const conversaciones = await r.listarConversaciones();
    const canal = conversaciones.find((c) => c.tipo === "canal" && c.rifaId === rifaId);
    // Con la API, lo publicado de verdad; el servidor no dice cuántas personas vieron cada novedad.
    const publicadas: Novedad[] =
      r.origen === "api" && canal
        ? (await r.listarMensajes(canal.id)).map((m) => ({ id: m.id, fecha: `${formatearFecha(m.instante)} · ${formatearHora(m.instante)}`, texto: m.texto, vistas: 0 })).reverse()
        : [];
    return { rifa: await r.obtenerRifa(rifaId), canal, publicadas, rifador: await r.obtenerRifador() };
  }, [rifaId]);

  const cabecera = { titulo: "Canal de la rifa", ...(api ? {} : { subtitulo: `${COMPRADORES_CANAL} compradores` }), inicio };
  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga titulo="No pudimos cargar el canal" mensaje="Lo que publicaste sigue ahí. Vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado !== "listo") {
    return (
      <Pantalla cabecera={cabecera}>
        <View style={{ gap: espacio[5] }} accessibilityLabel="Cargando el canal" accessibilityRole="progressbar">
          <Esqueleto alto={66} tarjeta />
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ gap: 10 }}>
              <Esqueleto alto={40} ancho="60%" />
              <Esqueleto alto={72} />
            </View>
          ))}
        </View>
      </Pantalla>
    );
  }
  const { rifa, rifador, canal, publicadas } = carga.datos;
  if (api && !canal) {
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio icono="canal" titulo={"El canal se abre\ncuando vendas"} texto="Se crea solo cuando empiezan las ventas de esta rifa." />
      </Pantalla>
    );
  }
  const idCanal = canal?.id ?? "CV-canal";
  return <CanalListo servidor={api ? { publicadas, compradores: canal?.miembros } : null} rifa={rifa} idCanal={idCanal} autor={{ nombre: rifador.nombre, verificado: rifador.verificado }} variante={variante} publicar={(t) => repo.enviarMensaje(idCanal, t)} />;
}

function CanalListo({ servidor, rifa, idCanal, autor, variante, publicar }: { servidor: { publicadas: Novedad[]; compradores: number | undefined } | null; rifa: Rifa; idCanal: string; autor: Autor; variante: string; publicar: (t: string) => Promise<unknown> }) {
  const [novedades, setNovedades] = useState<Novedad[]>(() => (servidor ? servidor.publicadas : variante === "vacio" ? [] : novedadesDe(rifa)));
  const [escribiendo, setEscribiendo] = useState(DE_ESCRIBIR.includes(variante));
  const [opciones, setOpciones] = useState(variante === "opciones");
  const [ayuda, setAyuda] = useState(false);
  const [deNovedad, setDeNovedad] = useState<Novedad | null>(variante === "novedad" ? (novedades[0] ?? null) : null);
  const [borrar, setBorrar] = useState<Novedad | null>(variante === "borrar" ? (novedades[0] ?? null) : null);
  const cuantos = servidor ? servidor.compradores : COMPRADORES_CANAL;
  const silenciado = useBandeja().silenciadas.includes(idCanal);
  const { aviso, mostrar, cerrar } = useAviso();
  const cerradas = variante === "ventas-cerradas";
  const cerrado = variante === "cerrado";
  const abrirRifa = () => router.push({ pathname: "/rifa/[id]/panel", params: { id: rifa.id } });

  useEffect(() => {
    if (!novedades.some((n) => n.vistas === null)) return;
    const t = setTimeout(() => setNovedades((ns) => ns.map((n) => (n.vistas === null ? { ...n, vistas: 0 } : n))), 1500);
    return () => clearTimeout(t);
  }, [novedades]);

  if (escribiendo) {
    return (
      <EscribirNovedad
        rifa={rifa}
        autor={autor}
        variante={variante}
        cuantos={cuantos}
        conFoto={!servidor}
        onCerrar={() => setEscribiendo(false)}
        onPublicar={async (texto, foto) => {
          const nueva: Novedad = { id: `p${novedades.length}-${texto.length}`, fecha: servidor ? "Ahora" : AHORA, texto, vistas: null, ...(foto ? { foto } : {}) };
          await publicar(texto);
          setNovedades((ns) => [nueva, ...ns]);
          setEscribiendo(false);
          mostrar("Tu novedad ya les llegó.");
        }}
      />
    );
  }

  const deOpciones = (accion: () => void) => () => {
    setOpciones(false);
    accion();
  };
  const cabecera = {
    titulo: "Canal de la rifa",
    subtitulo: novedades.length ? (cuantos ? `${cuantos} compradores` : "") : "Aún sin novedades",
    inicio,
    acciones: <BotonIcono relleno icono="mas-opciones" etiqueta="Más opciones del canal" onPress={() => setOpciones(true)} />,
  };

  const contenido = (
    <>
      {cerrado ? (
        <Bloque tono="trebol" style={{ gap: espacio[1] }}>
          <Texto nivel="pieFuerte">Publicado por Clover</Texto>
          <CifraMonumental tamano="numero" valor="0427" />
          <Texto nivel="h2" accessibilityRole="text">
            Ganó laura.r
          </Texto>
          <Texto nivel="pieFuerte">Premio mayor 5427 · Lotería de Medellín</Texto>
        </Bloque>
      ) : (
        <TarjetaRifaChat rifa={rifa} onPress={abrirRifa} />
      )}
      {cerrado || cerradas || !novedades.length ? null : (
        <Texto nivel="pie" tono="secundario">
          Solo publicas tú. Les llega como notificación a todos los compradores de esta rifa.
        </Texto>
      )}
      {cerradas ? (
        <View style={{ gap: 18 }}>
          <View style={{ gap: 10 }}>
            <Firmante
              nombre="Clover"
              verificado
              detalle={`${rifa.cierreVentas ? formatearFecha(rifa.cierreVentas) : "14/01/2027"} · 23:00`}
              izquierda={
                <View style={[esquina.celda, { width: 40, height: 40, alignItems: "center", justifyContent: "center", backgroundColor: color.protagonista }]}>
                  <Icono nombre="autorizacion" tamano={20} color={color.sobreProtagonista} />
                </View>
              }
            />
            <Texto style={estiloFamilia(500)}>
              Se cerraron las ventas: {formatearCantidad(rifa.vendidos)} boletos vendidos de {formatearCantidad(rifa.boletos)}. El sorteo es el 15/01/2027 a las 23:00.
            </Texto>
          </View>
          <Separador />
        </View>
      ) : null}
      {novedades.length === 0 ? (
        <Vacio icono="canal" titulo={"Cuéntales\ncómo va la rifa"} texto="Lo que publiques aquí les llega a todos los que compraron." />
      ) : (
        novedades.map((n) => <FilaNovedad key={n.id} sinVistas={Boolean(servidor)} novedad={n} autor={autor} rifa={rifa} onOpciones={() => setDeNovedad(n)} />)
      )}
    </>
  );

  return (
    <>
      {cerrado ? (
        <Pantalla fija cabecera={cabecera}>
          <MarcoHilo pie={<BarraReemplazada texto="Este canal está cerrado. Tus compradores pueden seguir leyéndolo." />} aviso={(abajo) => <AvisoAbajo aviso={aviso} onCerrar={cerrar} abajo={abajo} />}>
            {(hueco) => <ScrollView contentContainerStyle={{ paddingHorizontal: margen, paddingTop: 10, paddingBottom: hueco, gap: 18 }}>{contenido}</ScrollView>}
          </MarcoHilo>
        </Pantalla>
      ) : (
        <Pantalla
          cabecera={cabecera}
          contenidoStyle={{ gap: 18, paddingTop: 10 }}
          accion={<Boton bloque icono="editar" texto="Escribir una novedad" onPress={() => setEscribiendo(true)} />}
          encima={<AvisoAbajo aviso={aviso} onCerrar={cerrar} />}
        >
          {contenido}
        </Pantalla>
      )}

      <Hoja visible={opciones} onCerrar={() => setOpciones(false)} titulo="Canal de la rifa">
        <Lista suelta>
          <Fila
            icono="usuarios"
            titulo="Ver compradores"
            detalle={cuantos ? `${cuantos} personas` : undefined}
            onPress={deOpciones(() => router.push({ pathname: "/rifa/[id]/panel", params: { id: rifa.id, seccion: "compradores" } }))}
          />
          <Fila
            icono="silencio"
            titulo={silenciado ? "Volver a avisarme" : "Silenciar"}
            onPress={deOpciones(() => {
              bandeja.silenciar(idCanal, !silenciado);
              mostrar(silenciado ? "Ya te avisamos de este canal." : "Silenciaste el canal.");
            })}
          />
          <Fila icono="rifas" titulo="Ir a la rifa" onPress={deOpciones(abrirRifa)} />
          <Fila icono="info" titulo="Cómo funciona el canal" onPress={deOpciones(() => setAyuda(true))} />
        </Lista>
      </Hoja>
      <Hoja visible={ayuda} onCerrar={() => setAyuda(false)} titulo="Cómo funciona el canal" accion={<Boton bloque texto="Entendido" onPress={() => setAyuda(false)} />}>
        <Lista suelta>
          <Fila icono="canal" titulo="Cada rifa tiene el suyo" detalle="Se crea solo cuando empiezan las ventas." />
          <Fila icono="editar" titulo="Solo publicas tú" detalle="Tus compradores lo leen y reciben una notificación." />
          <Fila icono="ojo-tachado" titulo="Sin teléfonos ni enlaces" detalle="Si alguien quiere preguntarte algo, te escribe por el chat." />
        </Lista>
      </Hoja>

      <Hoja visible={Boolean(deNovedad)} onCerrar={() => setDeNovedad(null)} titulo="Esta novedad">
        {deNovedad ? (
          <Lista suelta>
            {servidor ? null : <Fila icono="ojo" titulo={deNovedad.vistas ? `Lo vieron ${deNovedad.vistas} de ${COMPRADORES_CANAL}` : "Aún nadie la ha visto"} detalle="Hasta hoy a las 09:41" />}
            <Fila
              icono="copiar"
              titulo="Copiar el texto"
              onPress={() => {
                void Clipboard.setStringAsync(deNovedad.texto);
                setDeNovedad(null);
                mostrar("Copiaste el texto.");
              }}
            />
            {/* Borrar una novedad todavía no sale del equipo: con la API no se ofrece. */}
            {servidor ? null : <Fila
              icono="eliminar"
              titulo="Borrar"
              onPress={() => {
                setBorrar(deNovedad);
                setDeNovedad(null);
              }}
            />}
          </Lista>
        ) : null}
      </Hoja>
      <Dialogo
        visible={Boolean(borrar)}
        titulo="¿Borrar esta novedad?"
        texto={`Deja de verse para todos.${borrar?.vistas ? ` ${borrar.vistas} compradores ya la vieron.` : ""}`}
        confirmar={{
          texto: "Borrar",
          peligro: true,
          onPress: () => {
            setNovedades((ns) => ns.filter((n) => n.id !== borrar?.id));
            setBorrar(null);
            mostrar("Borraste la novedad.");
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setBorrar(null) }}
      />
    </>
  );
}

/** Foto de la novedad: la que se eligió o, en los ejemplos, el marcador del premio. */
function FotoNovedad({ foto, rifa, alto = 190 }: { foto: string; rifa: Rifa; alto?: number }) {
  const forma = [esquina.celda, { width: "100%" as const, height: alto, aspectRatio: undefined }];
  if (/^(file|content|blob|data|https?|ph|assets-library):/.test(foto)) return <Image source={{ uri: foto }} style={forma} resizeMode="cover" accessibilityLabel="Foto de la novedad" />;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={foto}>
      <FotoPremio categoria={dibujoCategoria(rifa.premio.categoria)} style={forma} />
    </View>
  );
}

function FilaNovedad({ sinVistas, novedad, autor, rifa, onOpciones }: { sinVistas: boolean; novedad: Novedad; autor: Autor; rifa: Rifa; onOpciones: () => void }) {
  const { vistas } = novedad;
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 10 }}>
        <Firmante nombre={autor.nombre} verificado={autor.verificado} detalle={novedad.fecha} derecha={<BotonIcono icono="mas-opciones" tamanoIcono={20} etiqueta={`Opciones de la novedad del ${novedad.fecha}`} onPress={onOpciones} />} />
        {novedad.foto ? <FotoNovedad foto={novedad.foto} rifa={rifa} /> : null}
        <Texto style={estiloFamilia(500)}>{novedad.texto}</Texto>
        {sinVistas ? null : <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icono nombre={vistas === null ? "reloj" : "ojo"} tamano={16} color={claro.textoTerciario} />
          <Texto nivel="datoPie" tono="secundario" accessibilityLiveRegion="polite">
            {vistas === null ? `Enviando a ${COMPRADORES_CANAL} compradores…` : vistas === 0 ? "Aún nadie la ha visto" : `Lo vieron ${vistas} compradores`}
          </Texto>
        </View>}
      </View>
      <Separador />
    </View>
  );
}

/** Escribir una novedad: llega a todos, así que se revisa y se ve antes de publicar. */
function EscribirNovedad({ rifa, autor, variante, cuantos, conFoto, onCerrar, onPublicar }: { rifa: Rifa; autor: Autor; variante: string; cuantos: number | undefined; conFoto: boolean; onCerrar: () => void; onPublicar: (texto: string, foto: string | null) => Promise<void> }) {
  // Las dos últimas ideas llevan la fecha y la lotería del ejemplo: con la API solo va la de los boletos.
  const ideas = conFoto ? ideasCanal(rifa) : ideasCanal(rifa).slice(0, 1).map((i) => ({ ...i, texto: `${i.detalle} El sorteo es el ${formatearFecha(rifa.fechaSorteo)}.` }));
  const conIdea = variante === "borrador" || variante === "confirmar";
  const [texto, setTexto] = useState(
    conIdea || variante === "foto"
      ? (ideas[0]?.texto ?? "")
      : variante === "revision"
        ? TEXTO_PRESION
        : variante === "telefono"
          ? "Pueden escribirnos al 300 000 0000 para ver la moto."
          : variante === "enlace"
            ? "Más fotos en motosdelvalle.co/mt03"
            : "",
  );
  const [deSugerencia, setDeSugerencia] = useState(conIdea);
  const [foto, setFoto] = useState<string | null>(variante === "foto" || variante === "confirmar" ? "Foto de la moto" : null);
  const [ignorada, setIgnorada] = useState(false);
  const [adjuntar, setAdjuntar] = useState(false);
  const [confirmar, setConfirmar] = useState(variante === "confirmar");
  const [salir, setSalir] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const { aviso, mostrar, cerrar } = useAviso();

  const quedan = rifa.boletos - rifa.vendidos;
  const corregido = `Quedan ${formatearCantidad(quedan)} boletos de ${formatearCantidad(rifa.boletos)}. El sorteo es el ${formatearFecha(rifa.fechaSorteo)}.`;
  const error = errorContacto(texto, {
    telefono: "Quita el teléfono. Tus compradores te escriben por Clover.",
    "enlace-pago": "Quita el enlace. Los boletos solo se pagan dentro de Clover.",
  });
  const presion = !ignorada && !error && PRESION.test(texto);
  const cambiar = (v: string) => {
    setTexto(v);
    setIgnorada(false);
    if (!v) setDeSugerencia(false);
  };
  const usar = (v: string) => {
    setTexto(v);
    setDeSugerencia(true);
    setIgnorada(true);
  };

  return (
    <Pantalla
      cabecera={{ titulo: "Novedad", cerrar: () => (texto.trim() || foto ? setSalir(true) : onCerrar()) }}
      contenidoStyle={{ gap: espacio[4] }}
      accion={<Boton bloque variante="compra" texto="Publicar" deshabilitado={!texto.trim() || Boolean(error)} onPress={() => setConfirmar(true)} />}
      encima={<AvisoAbajo aviso={aviso} onCerrar={cerrar} />}
    >
      <Texto nivel="cuerpoFuerte">{cuantos ? `Llega a los ${cuantos} compradores, con notificación.` : "Llega a todos los compradores, con notificación."}</Texto>
      <Campo etiqueta="Qué les quieres contar" ayuda={`${texto.length} de ${MAX_NOVEDAD}`} error={error ?? undefined}>
        <AreaTexto valor={texto} onChangeText={cambiar} filas={5} maxLength={MAX_NOVEDAD} marcador="Escribe una novedad para tus compradores" />
      </Campo>
      {deSugerencia && texto ? (
        <LineaSugerido
          para="publicar"
          onQuitar={() => {
            setTexto("");
            setDeSugerencia(false);
          }}
        />
      ) : null}
      {foto ? (
        <View>
          <FotoNovedad foto={foto} rifa={rifa} alto={200} />
          <View style={{ position: "absolute", right: 10, bottom: 10 }}>
            <BotonIcono variante="sobre-video" icono="cerrar" etiqueta="Quitar la foto" onPress={() => setFoto(null)} />
          </View>
        </View>
      ) : !conFoto ? null : (
        <View style={{ gap: 10, alignItems: "flex-start" }}>
          <Boton compacto variante="secundario" icono="imagen" texto="Agregar foto" onPress={() => setAdjuntar(true)} />
          <Texto nivel="datoPie" tono="secundario">
            Sin menores, sin dinero en efectivo y sin datos de contacto.
          </Texto>
        </View>
      )}
      {presion ? (
        <TarjetaAsistente>
          <Texto style={estiloFamilia(500)}>Quedan {formatearCantidad(quedan)} boletos, no son los últimos. Así suena más claro:</Texto>
          <Texto style={estiloFamilia(700)}>«{corregido}»</Texto>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Boton compacto texto="Usar este texto" onPress={() => usar(corregido)} />
            <Boton compacto variante="secundario" texto="Dejar el mío" onPress={() => setIgnorada(true)} />
          </View>
        </TarjetaAsistente>
      ) : null}
      {!texto.trim() ? (
        <View style={{ gap: espacio[3], marginTop: espacio[2] }}>
          <FirmaAsistente tamano={26} texto="Ideas del asistente · Inteligencia artificial" />
          <Lista>
            {ideas.map((i) => (
              <Fila key={i.titulo} titulo={i.titulo} detalle={i.detalle} etiqueta={`Idea del asistente: ${i.titulo}. ${i.detalle} Pone un texto que puedes cambiar`} onPress={() => usar(i.texto)} />
            ))}
          </Lista>
        </View>
      ) : null}

      <HojaAdjuntar visible={adjuntar} onCerrar={() => setAdjuntar(false)} onFoto={setFoto} />
      <Hoja
        visible={confirmar}
        onCerrar={() => setConfirmar(false)}
        titulo="Así saldrá"
        bloqueada={publicando}
        accion={
          <View style={{ gap: espacio[3] }}>
            <Boton
              bloque
              variante="compra"
              texto="Publicar ahora"
              cargando={publicando}
              onPress={async () => {
                setPublicando(true);
                try {
                  await onPublicar(texto.trim(), foto);
                } catch {
                  setPublicando(false);
                  setConfirmar(false);
                  mostrar("No pudimos publicar. Tu texto sigue aquí.", { icono: "alerta" });
                }
              }}
            />
            <Boton bloque variante="secundario" texto="Seguir editando" deshabilitado={publicando} onPress={() => setConfirmar(false)} />
          </View>
        }
      >
        <Tarjeta variante="gris" style={{ gap: 10 }}>
          <Firmante nombre={autor.nombre} verificado={autor.verificado} detalle="Ahora" tamano={32} />
          {foto ? <FotoNovedad foto={foto} rifa={rifa} alto={150} /> : null}
          <Texto style={[estiloFamilia(500), { fontSize: 15, lineHeight: 22 }]}>{texto}</Texto>
        </Tarjeta>
        <Texto nivel="pie" tono="secundario">
          {cuantos ? `Les llega a ${cuantos} compradores.` : "Les llega a todos los compradores."} No se puede editar después{conFoto ? "; sí puedes borrarla" : ""}.
        </Texto>
      </Hoja>
      <Dialogo
        visible={salir}
        titulo="¿Salir sin publicar?"
        texto="Se borra lo que escribiste."
        confirmar={{ texto: "Salir", peligro: true, onPress: onCerrar }}
        cancelar={{ texto: "Seguir editando", onPress: () => setSalir(false) }}
      />
    </Pantalla>
  );
}
