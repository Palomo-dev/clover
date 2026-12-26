/**
 * R24 · Canal de la rifa. Las novedades que reciben sus compradores y, aparte, la pantalla para escribir una: ideas del
 * asistente que solo ponen un borrador, foto, aviso si el texto presiona a comprar y vista previa antes de publicar.
 * Teléfonos y enlaces no se publican. `?variante=` escribir · borrador · confirmar · revision · telefono · enlace · foto ·
 * vacio · ventas-cerradas · cerrado · novedad · opciones · borrar · cargando · error.
 */
import { AreaTexto, Campo } from "@clover/ui-movil";
import { formatearBoleto, formatearCantidad, formatearFecha, formatearHora, loteria, tamanoDe, textoAyudaSorteo, type Conversacion, type Mensaje, type ReglasRifa, type Rifa } from "@clover/datos-rifadores";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Image, ScrollView, View } from "react-native";
import { useAdjuntos, type Adjunto } from "@/datos/adjuntos";
import { useAlVolver } from "@/datos/alVolver";
import { useMensajesNuevos } from "@/datos/enVivo";
import { mensajeServidor } from "@/datos/errores";
import { useFoto } from "@/datos/fotos";
import { horaBogota } from "@/datos/reloj";
import { useCarga, useRepositorio, useUltimos } from "@/datos/repositorio";
import { contenidoParaSubir } from "@/datos/subir";
import { AvatarConversacion } from "@/flujos/f7/bandeja";
import { AvisoAbajo, BarraReemplazada, FirmaAsistente, Firmante, LineaSugerido, MarcoHilo, TarjetaAsistente, TarjetaRifaChat, useAviso } from "@/flujos/f7/chat";
import { bandeja, conCambios, useAjustar, useBandeja } from "@/flujos/f7/estado-bandeja";
import { COMPRADORES_CANAL, ideasCanal, MAX_NOVEDAD, novedadesDe } from "@/flujos/f7/guion";
import { HojaAdjuntar } from "@/flujos/f7/menus";
import { errorContacto } from "@/flujos/f7/ocultos";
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
import { hoyDe } from "@/pantallas/mensajes/hilo";
import { diaDe, plural } from "@/pantallas/mensajes/logica";
import { claro, color, espacio, esquina, estiloFamilia, margen } from "@/tema";

const PRESION = /(quedan pocos|se acaban|compra ya|últimos boletos)/i;
const TEXTO_PRESION = "¡Quedan pocos, compra ya que se acaban!";
/** Variantes que abren la pantalla de escribir. */
const DE_ESCRIBIR = ["escribir", "borrador", "confirmar", "revision", "telefono", "enlace", "foto"];

interface Autor {
  nombre: string;
  verificado: boolean;
}
interface Novedad {
  id: string;
  fecha: string;
  texto: string;
  /** Sin el dato no se dice cuántos la vieron. */
  vistas?: number;
  /** Foto recién elegida, o el dibujo de los ejemplos. */
  foto?: string;
  /** Referencia de la que guarda el servidor. */
  fotoRef?: string;
  notaFoto?: string;
  /** La escribió Clover: se cerraron las ventas, hubo ganador… */
  deClover?: boolean;
}
interface Idea {
  titulo: string;
  detalle: string;
  texto: string;
}
interface DatosCanal {
  rifa: Rifa;
  canal: Conversacion | null;
  novedades: Novedad[];
  autor: Autor;
  compradores: number;
  vendidos: number;
  reglas: ReglasRifa | null;
  resultado: { numero: string; alias?: string; detalle: string } | null;
}

const inicio = <AvatarConversacion lado={44} avatar={{ tipo: "icono", icono: "canal" }} />;
const compradoresDe = (n: number) => plural(n, "comprador", "compradores");

const novedadDe = (m: Mensaje, hoy: string): Novedad => {
  const foto = m.fotos?.[0];
  return {
    id: m.id,
    texto: m.texto,
    fecha: `${diaDe(m.instante.slice(0, 10), hoy)} · ${formatearHora(m.instante)}`,
    ...(m.autor === "sistema" ? { deClover: true } : {}),
    ...(m.vistas === undefined ? {} : { vistas: m.vistas }),
    ...(foto ? { fotoRef: foto.referencia, ...(foto.estado === "publicada" ? {} : { notaFoto: foto.nota ?? "Estamos revisando la foto. Por ahora solo la ves tú." }) } : {}),
  };
};

export default function Canal() {
  const { rifaId = "RF-00142", variante = "" } = useLocalSearchParams<{ rifaId: string; variante?: string }>();
  return <AbrirCanal key={rifaId} rifaId={rifaId} variante={variante} />;
}

function AbrirCanal({ rifaId, variante }: { rifaId: string; variante: string }) {
  const carga = useCarga(async (r): Promise<DatosCanal> => {
    const api = r.origen === "api";
    const [conversaciones, rifa, rifador, ventas, reglas] = await Promise.all([r.listarConversaciones(), r.obtenerRifa(rifaId), r.obtenerRifador(), r.obtenerVentas(rifaId).catch(() => null), r.obtenerReglas().catch(() => null)]);
    const canal = conversaciones.find((c) => c.tipo === "canal" && c.rifaId === rifaId) ?? null;
    const sorteada = variante === "cerrado" || ["Premio entregado", "Liquidada"].includes(rifa.estado);
    const [mensajes, sorteo] = await Promise.all([api && canal ? r.listarMensajes(canal.id) : [], api && sorteada ? r.obtenerResultado(rifaId).catch(() => null) : null]);
    const alias = sorteo?.ganador?.alias ?? sorteo?.ganadorEntrega?.nombrePublico;
    return {
      rifa,
      canal,
      novedades: api ? mensajes.map((m) => novedadDe(m, hoyDe(r.origen))).reverse() : variante === "vacio" ? [] : novedadesDe(rifa).map(({ vistas, ...n }) => ({ ...n, ...(vistas === null ? {} : { vistas }) })),
      autor: { nombre: rifador.nombre, verificado: rifador.verificado },
      compradores: api ? (ventas?.compradoresDistintos ?? 0) : COMPRADORES_CANAL,
      vendidos: ventas?.vendidos ?? rifa.vendidos,
      reglas,
      resultado: !sorteada
        ? null
        : api
          ? sorteo && {
              numero: formatearBoleto(sorteo.boletoGanador, sorteo.cifras).replace("N.º ", ""),
              ...(alias ? { alias } : {}),
              detalle: rifa.tipoSorteo === "aleatorio" ? "Número aleatorio en vivo" : `Premio mayor ${sorteo.numeroPremioMayor} · ${loteria(rifa.loteria).nombre}`,
            }
          : { numero: "0427", alias: "laura.r", detalle: "Premio mayor 5427 · Lotería de Medellín" },
    };
  }, [rifaId]);
  const d = useUltimos(carga.datos);
  useMensajesNuevos(carga.recargar);
  useAlVolver(carga.recargar);

  const cabecera = { titulo: "Canal de la rifa", inicio };
  if (variante === "error" || (!d && carga.estado === "error")) {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga titulo="No pudimos cargar el canal" mensaje="Lo que publicaste sigue ahí. Vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  if (variante === "cargando" || !d) {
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
  if (!d.canal && variante !== "vacio") {
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio icono="canal" titulo={"El canal se abre\ncuando vendas"} texto="Se crea solo cuando empiezan las ventas de esta rifa." />
      </Pantalla>
    );
  }
  return <CanalListo d={d} variante={variante} recargar={carga.recargar} actualizando={carga.actualizando} />;
}

function CanalListo({ d, variante, recargar, actualizando }: { d: DatosCanal; variante: string; recargar: () => void; actualizando: boolean }) {
  const repo = useRepositorio();
  const { rifa, autor, compradores } = d;
  const [nuevas, setNuevas] = useState<Novedad[]>([]);
  const [borradas, setBorradas] = useState<readonly string[]>([]);
  // La foto que acabas de subir se sigue viendo desde el celular.
  const novedades = [
    ...nuevas.filter((n) => !d.novedades.some((x) => x.id === n.id)),
    ...d.novedades.map((n) => {
      const foto = nuevas.find((x) => x.id === n.id)?.foto;
      return foto ? { ...n, foto } : n;
    }),
  ].filter((n) => !borradas.includes(n.id));
  const primera = novedades[0] ?? null;
  const [escribiendo, setEscribiendo] = useState(DE_ESCRIBIR.includes(variante));
  const [opciones, setOpciones] = useState(variante === "opciones");
  const [deNovedad, setDeNovedad] = useState<Novedad | null>(variante === "novedad" ? primera : null);
  const [borrar, setBorrar] = useState<Novedad | null>(variante === "borrar" ? primera : null);
  const [borrando, setBorrando] = useState(false);
  const cambios = useBandeja();
  const canal = d.canal ? conCambios(d.canal, cambios) : null;
  const { aviso, mostrar, cerrar } = useAviso();
  const ajustar = useAjustar(useCallback((m: string) => mostrar(m, { icono: "alerta" }), [mostrar]));
  const cerradas = variante === "ventas-cerradas" || ["Ventas cerradas", "Sorteada", "Ganador no vendido"].includes(rifa.estado);
  const cerrado = variante === "cerrado" || ["Liquidada", "Cancelada"].includes(rifa.estado);
  /** Con el premio entregado todavía se puede dar las gracias, pero ya no se borra nada. */
  const seBorra = !cerrado && rifa.estado !== "Premio entregado";
  const silenciado = Boolean(canal?.silenciada);
  const abrirRifa = () => router.push({ pathname: "/rifa/[id]/panel", params: { id: rifa.id } });
  const id = canal?.id;
  const instante = canal?.instante;
  useEffect(() => {
    if (id && instante !== undefined) bandeja.marcar({ id, instante }, 0);
  }, [id, instante]);

  if (escribiendo) {
    return (
      <EscribirNovedad
        d={d}
        variante={variante}
        onCerrar={() => setEscribiendo(false)}
        onPublicar={async (texto, foto, dibujo) => {
          const m = await repo.enviarMensaje(id ?? "CV-canal", texto, foto ? { foto: await contenidoParaSubir(foto) } : {});
          const dir = foto?.uri ?? dibujo;
          setNuevas((ns) => [{ id: m.id, texto: m.texto, fecha: `Hoy · ${repo.origen === "api" ? horaBogota() : "09:42"}`, vistas: 0, ...(dir ? { foto: dir } : {}) }, ...ns]);
          setEscribiendo(false);
          mostrar("Tu novedad ya les llegó.");
          recargar();
        }}
      />
    );
  }

  const con = (accion: () => void) => () => {
    setOpciones(false);
    accion();
  };
  const quitar = async (n: Novedad) => {
    setBorrando(true);
    try {
      if (repo.origen === "api") await repo.borrarNovedad(rifa.id, n.id);
      setBorradas((b) => [...b, n.id]);
      mostrar("Borraste la novedad.", { icono: "eliminar" });
    } catch (e) {
      // `NOVEDAD_NO_SE_BORRA`: lo explica el servidor.
      mostrar(mensajeServidor(e) ?? "No pudimos borrar la novedad. Inténtalo de nuevo.", { icono: "alerta" });
    }
    setBorrando(false);
    setBorrar(null);
  };
  const cabecera = {
    titulo: "Canal de la rifa",
    subtitulo: compradores ? compradoresDe(compradores) : "Aún sin compradores",
    inicio,
    acciones: <BotonIcono relleno icono="mas-opciones" etiqueta="Más opciones del canal" onPress={() => setOpciones(true)} />,
  };

  const contenido = (
    <>
      {d.resultado ? (
        <Bloque tono="trebol" style={{ gap: espacio[1] }}>
          <Texto nivel="pieFuerte">Publicado por Clover</Texto>
          <CifraMonumental tamano="numero" valor={d.resultado.numero} />
          {d.resultado.alias ? (
            <Texto nivel="h2" accessibilityRole="text">
              Ganó {d.resultado.alias}
            </Texto>
          ) : null}
          <Texto nivel="pieFuerte">{d.resultado.detalle}</Texto>
        </Bloque>
      ) : (
        <TarjetaRifaChat rifa={rifa} onPress={abrirRifa} />
      )}
      {cerrado || cerradas || !novedades.length ? null : (
        <Texto nivel="pie" tono="secundario">
          Solo publicas tú. Les llega como notificación a todos los compradores de esta rifa.
        </Texto>
      )}
      {variante === "ventas-cerradas" ? (
        <FilaNovedad
          autor={autor}
          rifa={rifa}
          novedad={{
            id: "cierre",
            deClover: true,
            fecha: `${rifa.cierreVentas ? formatearFecha(rifa.cierreVentas) : "14/01/2027"} · 23:00`,
            texto: `Se cerraron las ventas: ${formatearCantidad(rifa.vendidos)} boletos vendidos de ${formatearCantidad(rifa.boletos)}. El sorteo es el 15/01/2027 a las 23:00.`,
          }}
        />
      ) : null}
      {novedades.length === 0 ? (
        <Vacio icono="canal" titulo={"Cuéntales\ncómo va la rifa"} texto={cerrado ? "No publicaste novedades en esta rifa." : "Lo que publiques aquí les llega a todos los que compraron."} />
      ) : (
        novedades.map((n) => <FilaNovedad key={n.id} novedad={n} autor={autor} rifa={rifa} onOpciones={() => setDeNovedad(n)} />)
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
          onActualizar={recargar}
          actualizando={actualizando}
        >
          {contenido}
        </Pantalla>
      )}

      <Hoja visible={opciones} onCerrar={() => setOpciones(false)} titulo="Canal de la rifa">
        <Lista suelta>
          <Fila
            icono="usuarios"
            titulo="Ver compradores"
            detalle={compradores ? plural(compradores, "persona", "personas") : undefined}
            onPress={con(() => router.push({ pathname: "/rifa/[id]/panel", params: { id: rifa.id, seccion: "compradores" } }))}
          />
          {canal ? (
            <Fila
              icono={silenciado ? "volumen" : "silencio"}
              titulo={silenciado ? "Volver a avisarme" : "Silenciar"}
              onPress={con(() => void ajustar(canal, { silenciada: !silenciado }).then((si) => si && mostrar(silenciado ? "Ya te avisamos de este canal." : "Silenciaste el canal.", { icono: silenciado ? "volumen" : "silencio" })))}
            />
          ) : null}
          <Fila icono="rifas" titulo="Ir a la rifa" onPress={con(abrirRifa)} />
        </Lista>
      </Hoja>

      <Hoja visible={Boolean(deNovedad)} onCerrar={() => setDeNovedad(null)} titulo="Esta novedad">
        {deNovedad ? (
          <Lista suelta>
            {deNovedad.vistas === undefined ? null : (
              <Fila
                icono="ojo"
                titulo={deNovedad.vistas ? (compradores >= deNovedad.vistas ? `Lo ${deNovedad.vistas === 1 ? "vio" : "vieron"} ${formatearCantidad(deNovedad.vistas)} de ${formatearCantidad(compradores)}` : `Lo ${deNovedad.vistas === 1 ? "vio" : "vieron"} ${plural(deNovedad.vistas, "persona", "personas")}`) : "Aún nadie la ha visto"}
                detalle={`Hasta hoy a las ${repo.origen === "api" ? horaBogota() : "09:41"}`}
              />
            )}
            <Fila
              icono="copiar"
              titulo="Copiar el texto"
              onPress={() => {
                void Clipboard.setStringAsync(deNovedad.texto).then(
                  () => mostrar("Copiaste el texto.", { icono: "copiar" }),
                  () => mostrar("No pudimos copiar el texto.", { icono: "alerta" }),
                );
                setDeNovedad(null);
              }}
            />
            {seBorra && !deNovedad.deClover ? (
              <Fila
                icono="eliminar"
                titulo="Borrar"
                onPress={() => {
                  setBorrar(deNovedad);
                  setDeNovedad(null);
                }}
              />
            ) : null}
          </Lista>
        ) : null}
      </Hoja>
      <Dialogo
        visible={Boolean(borrar)}
        titulo="¿Borrar esta novedad?"
        texto={`Deja de verse para todos.${borrar?.vistas ? (borrar.vistas === 1 ? " 1 persona ya la vio." : ` ${formatearCantidad(borrar.vistas)} personas ya la vieron.`) : ""}`}
        confirmar={{ texto: "Borrar", peligro: true, onPress: () => borrar && !borrando && void quitar(borrar) }}
        cancelar={{ texto: "Cancelar", onPress: () => setBorrar(null) }}
      />
    </>
  );
}

const FORMA_FOTO = (alto: number) => [esquina.celda, { width: "100%" as const, height: alto, aspectRatio: undefined }];

/** Foto de la novedad: la que se eligió o, en los ejemplos, el marcador del premio. */
function FotoNovedad({ foto, rifa, alto = 190 }: { foto: string; rifa: Rifa; alto?: number }) {
  const forma = FORMA_FOTO(alto);
  if (/^(file|content|blob|data|https?|ph|assets-library):/.test(foto)) return <Image source={{ uri: foto }} style={forma} resizeMode="cover" accessibilityLabel="Foto de la novedad" />;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={foto}>
      <FotoPremio categoria={dibujoCategoria(rifa.premio.categoria)} style={forma} />
    </View>
  );
}

/** La que guarda el servidor, que se pide con la sesión. */
function FotoGuardada({ referencia, rifa }: { referencia: string; rifa: Rifa }) {
  const { uri, fallo } = useFoto(`mensaje:${referencia}`, (r) => r.leerFotoMensaje(referencia));
  if (uri) return <FotoNovedad foto={uri} rifa={rifa} />;
  return fallo ? (
    <Texto nivel="pie" tono="secundario">
      No pudimos abrir la foto.
    </Texto>
  ) : (
    <Esqueleto alto={190} tarjeta />
  );
}

function FilaNovedad({ novedad: n, autor, rifa, onOpciones }: { novedad: Novedad; autor: Autor; rifa: Rifa; onOpciones?: () => void }) {
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 10 }}>
        <Firmante
          nombre={n.deClover ? "Clover" : autor.nombre}
          verificado={n.deClover || autor.verificado}
          detalle={n.fecha}
          izquierda={
            n.deClover ? (
              <View style={[esquina.celda, { width: 40, height: 40, alignItems: "center", justifyContent: "center", backgroundColor: color.protagonista }]}>
                <Icono nombre="autorizacion" tamano={20} color={color.sobreProtagonista} />
              </View>
            ) : undefined
          }
          derecha={onOpciones ? <BotonIcono icono="mas-opciones" tamanoIcono={20} etiqueta={`Opciones de la novedad: ${n.fecha}`} onPress={onOpciones} /> : undefined}
        />
        {n.foto ? <FotoNovedad foto={n.foto} rifa={rifa} /> : n.fotoRef ? <FotoGuardada referencia={n.fotoRef} rifa={rifa} /> : null}
        {n.notaFoto ? (
          <Texto nivel="datoPie" tono="secundario">
            {n.notaFoto}
          </Texto>
        ) : null}
        <Texto style={estiloFamilia(500)}>{n.texto}</Texto>
        {n.vistas === undefined ? null : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icono nombre="ojo" tamano={16} color={claro.textoTerciario} />
            <Texto nivel="datoPie" tono="secundario" accessibilityLiveRegion="polite">
              {n.vistas === 0 ? "Aún nadie la ha visto" : `Lo ${n.vistas === 1 ? "vio" : "vieron"} ${compradoresDe(n.vistas)}`}
            </Texto>
          </View>
        )}
      </View>
      <Separador />
    </View>
  );
}

/** Ideas con las cifras de esta rifa. Ponen un borrador; no publican nada. */
function ideasDe(d: DatosCanal): Idea[] {
  const { rifa, vendidos, reglas } = d;
  const fecha = formatearFecha(rifa.fechaSorteo);
  const azar = rifa.tipoSorteo === "aleatorio";
  const con = azar ? "con número aleatorio en vivo" : `con la ${loteria(rifa.loteria).nombre}`;
  const van = formatearCantidad(vendidos);
  const quedan = formatearCantidad(rifa.boletos - vendidos);
  let como: string | null = null;
  try {
    como = azar || !reglas ? null : textoAyudaSorteo(tamanoDe(rifa.boletos, reglas.tamanos), rifa.loteria, fecha);
  } catch {
    como = null;
  }
  return [
    {
      titulo: "Cuántos boletos quedan",
      detalle: `Van ${van} vendidos de ${formatearCantidad(rifa.boletos)}. Quedan ${quedan}.`,
      texto: `Van ${van} boletos vendidos de ${formatearCantidad(rifa.boletos)}. Quedan ${quedan}. El sorteo es el ${fecha} a las ${rifa.horaSorteo} ${con}.`,
    },
    {
      titulo: "Recordar la fecha",
      detalle: `El sorteo es el ${fecha} a las ${rifa.horaSorteo}.`,
      texto: `El sorteo es el ${fecha} a las ${rifa.horaSorteo} ${con}.${rifa.cierreVentas ? ` Las ventas cierran el ${formatearFecha(rifa.cierreVentas)} a las ${formatearHora(rifa.cierreVentas)}.` : ""}`,
    },
    ...(como ? [{ titulo: "Cómo se elige al ganador", detalle: "Con las cifras del premio mayor.", texto: como }] : []),
  ];
}

/** Escribir una novedad: llega a todos, así que se revisa y se ve antes de publicar. */
function EscribirNovedad({ d, variante, onCerrar, onPublicar }: { d: DatosCanal; variante: string; onCerrar: () => void; onPublicar: (texto: string, foto: Adjunto | null, dibujo: string | null) => Promise<void> }) {
  const repo = useRepositorio();
  const { rifa, autor, compradores } = d;
  const ideas: Idea[] = repo.origen === "api" ? ideasDe(d) : ideasCanal(rifa);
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
  const [elegida, setElegida] = useState<Adjunto | null>(null);
  /** Solo en los ejemplos: el dibujo del premio en lugar de una foto. */
  const [dibujo, setDibujo] = useState<string | null>(variante === "foto" || variante === "confirmar" ? "Foto de la moto" : null);
  const foto = elegida?.uri ?? dibujo;
  const fotos = useAdjuntos("adjunto_mensaje");
  const [ignorada, setIgnorada] = useState(false);
  const [adjuntar, setAdjuntar] = useState(false);
  const [confirmar, setConfirmar] = useState(variante === "confirmar");
  const [salir, setSalir] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const { aviso, mostrar, cerrar } = useAviso();

  const quedan = rifa.boletos - d.vendidos;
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
      <Texto nivel="cuerpoFuerte">{compradores > 1 ? `Llega a los ${compradoresDe(compradores)}, con notificación.` : "Les llega a tus compradores, con notificación."}</Texto>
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
            <BotonIcono variante="sobre-video" icono="cerrar" etiqueta="Quitar la foto" onPress={() => {
                setElegida(null);
                setDibujo(null);
              }} />
          </View>
        </View>
      ) : (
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

      <HojaAdjuntar visible={adjuntar} onCerrar={() => setAdjuntar(false)} fotos={fotos} onFoto={setElegida} />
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
                  await onPublicar(texto.trim(), elegida, dibujo);
                } catch (e) {
                  setPublicando(false);
                  setConfirmar(false);
                  mostrar(mensajeServidor(e) ?? "No pudimos publicar. Tu texto sigue aquí.", { icono: "alerta" });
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
          {compradores ? `Les llega a ${compradoresDe(compradores)}.` : "Les llega a quienes compren."} No se puede editar después; sí puedes borrarla.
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
