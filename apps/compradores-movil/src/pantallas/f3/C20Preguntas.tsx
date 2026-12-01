/** C20 · Preguntas de la rifa. Preguntas públicas sobre el premio, con las respuestas del rifador marcadas. */
import { fecha, miles, pareceEnlace, pareceTelefono, pesos, type FiltroPreguntas, type Pregunta, type Rifa, type Rifador } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, BotonIcono, Cabecera, Campo, Chip, Esqueleto, Estado, Hoja, Icono, Pantalla, Texto, useTema } from "@/locales";
import { color, esquina, espacio, margen } from "@/tema";
import { iniciales } from "./comun/datos";
import { AvatarF3, CajaGris, Insignia, MenuHoja, PieSobrePestanas } from "./comun/piezas";
import { TarjetaCompacta } from "./comun/tarjetas";

type Filtro = NonNullable<FiltroPreguntas["filtro"]>;
const FILTROS: { valor: Filtro; texto: string }[] = [
  { valor: "recientes", texto: "Recientes" },
  { valor: "respondidas", texto: "Respondidas" },
  { valor: "sin_responder", texto: "Sin responder" },
];

const TEXTO_OCULTA = "Ocultamos esta pregunta porque incumplía las reglas.";
const ERROR_CONTACTO = "Quita el teléfono, correo o enlace para publicar. Aquí no se comparten datos de contacto ni de pago.";

export default function C20Preguntas() {
  const { id = "moto-yamaha-mt03" } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const { avisar, sesion } = useApp();
  const [filtro, setFiltro] = useState<Filtro>("recientes");
  const rifa = useCarga<{ rifa: Rifa; rifador: Rifador }>((r) => r.rifa(id), [id]);
  const lista = useCarga<Pregunta[]>((r) => r.preguntas(id, { filtro }), [id, filtro]);
  const [menu, setMenu] = useState<Pregunta | null>(null);
  const [hoja, setHoja] = useState(false);
  const [texto, setTexto] = useState("");
  const [publicando, setPublicando] = useState(false);
  const [errorPublicar, setErrorPublicar] = useState(false);

  const volver = router.canGoBack() ? () => router.back() : undefined;
  const conContacto = pareceTelefono(texto) || pareceEnlace(texto) || /\S+@\S+\.\S+/.test(texto);
  const valido = texto.trim().length >= 10 && texto.length <= 280 && !conContacto;
  const alias = sesion?.alias ?? "laura.r";

  const publicar = async () => {
    setPublicando(true);
    setErrorPublicar(false);
    try {
      const nueva = await repo.preguntar(id, texto);
      lista.actualizar((l) => [nueva, ...l]);
      rifa.actualizar((x) => ({ ...x, rifa: { ...x.rifa, preguntas: x.rifa.preguntas + 1 } }));
      setHoja(false);
      setTexto("");
      avisar("Publicamos tu pregunta. Te avisamos cuando el rifador responda.");
    } catch {
      setErrorPublicar(true);
    } finally {
      setPublicando(false);
    }
  };

  if (rifa.estado === "error" || lista.estado === "error") {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera titulo="Preguntas" onAtras={volver} />
        <Estado
          icono="error-circulo"
          titulo="No pudimos cargar las preguntas."
          accion={{
            texto: "Reintentar",
            onPress: () => {
              rifa.reintentar();
              lista.reintentar();
            },
          }}
        />
      </Pantalla>
    );
  }

  const r = rifa.datos?.rifa;
  const rifador = rifa.datos?.rifador;
  const abierta = r?.estado === "en_venta";
  const preguntas = lista.datos ?? [];

  const cabeceraLista = (
    <View style={{ gap: espacio[4], paddingTop: espacio[2], paddingBottom: espacio[4] }}>
      {r ? (
        <TarjetaCompacta
          titulo={r.nombre}
          lineas={[`${pesos(r.precioBoleto)} · ${miles(r.cantidadBoletos)} boletos · Sorteo ${fecha(r.fechaSorteo)}`]}
          onPress={() => router.push(`/rifa/${r.id}`)}
        />
      ) : (
        <Esqueleto alto={82} />
      )}
      <CajaGris>
        <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center" }}>
          <Icono nombre="preguntar" tamano={20} />
          <Texto nivel="cuerpoFuerte">Antes de preguntar</Texto>
        </View>
        {[
          "Pregunta sobre el premio, la entrega o el sorteo.",
          "Tu pregunta y la respuesta las ve todo el mundo.",
          "No escribas teléfonos, correos ni enlaces de pago: los ocultamos.",
          "Nada de insultos ni ventas. Las preguntas que incumplan se ocultan.",
        ].map((t) => (
          <Texto key={t} nivel="pie">{`· ${t}`}</Texto>
        ))}
      </CajaGris>
      <View style={{ gap: espacio[3] }}>
        <Texto nivel="dato">{r ? `${miles(r.preguntas)} preguntas` : " "}</Texto>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
          {FILTROS.map((f) => (
            <Chip key={f.valor} activo={filtro === f.valor} onPress={() => setFiltro(f.valor)}>
              {f.texto}
            </Chip>
          ))}
        </View>
      </View>
    </View>
  );

  const vacio =
    lista.estado === "cargando" ? (
      <View style={{ gap: espacio[5] }} accessibilityRole="progressbar" accessibilityLabel="Cargando preguntas">
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ gap: espacio[2] }}>
            <Esqueleto alto={16} ancho="40%" />
            <Esqueleto alto={40} />
            <Esqueleto alto={48} ancho="85%" style={{ marginLeft: espacio[4] }} />
          </View>
        ))}
      </View>
    ) : filtro === "sin_responder" ? (
      <Estado icono="check-circulo" titulo="Todas las preguntas tienen respuesta." />
    ) : filtro === "respondidas" ? (
      <Estado icono="preguntar" titulo="Todavía no hay preguntas respondidas." />
    ) : (
      <Estado
        icono="preguntar"
        titulo="Todavía no hay preguntas"
        texto="Pregunta lo que necesites saber del premio, la entrega o el sorteo. El rifador responde aquí, a la vista de todos."
      />
    );

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Preguntas" onAtras={volver} />
      <FlatList
        data={lista.estado === "listo" ? preguntas : []}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={cabeceraLista}
        ListEmptyComponent={vacio}
        contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: espacio[6] }}
        ItemSeparatorComponent={() => <View style={{ height: espacio[5] }} />}
        refreshControl={<RefreshControl refreshing={lista.actualizando} onRefresh={() => void lista.recargar()} />}
        renderItem={({ item }) => <FilaPregunta p={item} rifador={rifador} onMas={() => setMenu(item)} />}
      />
      <PieSobrePestanas>
        {r && !abierta ? (
          <Texto tono="2" alineacion="center">
            Las preguntas se cerraron con las ventas.
          </Texto>
        ) : (
          <Boton bloque deshabilitado={!r} onPress={() => setHoja(true)}>
            Preguntar
          </Boton>
        )}
      </PieSobrePestanas>

      <MenuHoja
        visible={menu !== null}
        onCerrar={() => setMenu(null)}
        opciones={[
          {
            texto: "Reportar pregunta",
            icono: "reportar",
            onPress: () => menu && router.push({ pathname: "/reportar", params: { tipo: "pregunta", id: menu.id, rifa: id } }),
          },
        ]}
      />
      <Hoja visible={hoja} onCerrar={() => (publicando ? undefined : setHoja(false))} titulo="Tu pregunta" bloqueada={publicando}>
        <Campo
          etiqueta="Pregunta"
          placeholder="Escribe tu pregunta sobre el premio, la entrega o el sorteo"
          multilinea
          autoFocus
          maxLength={280}
          value={texto}
          onChangeText={(t) => {
            setTexto(t);
            setErrorPublicar(false);
          }}
          error={conContacto ? ERROR_CONTACTO : null}
          deshabilitado={publicando}
          sufijo={
            <Texto nivel="datoPie" tono="2" style={{ alignSelf: "flex-end", paddingBottom: espacio[2] }}>
              {`${texto.length}/280`}
            </Texto>
          }
        />
        <Texto nivel="pie" tono="2">{`Se publica con tu alias, ${alias}.`}</Texto>
        {errorPublicar ? <Aviso tono="alerta">No pudimos publicar tu pregunta. Intenta de nuevo.</Aviso> : null}
        <Boton bloque deshabilitado={!valido} cargando={publicando} onPress={() => void publicar()}>
          {publicando ? "Publicando…" : "Preguntar"}
        </Boton>
        <Boton variante="texto" bloque deshabilitado={publicando} onPress={() => setHoja(false)}>
          Cancelar
        </Boton>
      </Hoja>
    </Pantalla>
  );
}

function FilaPregunta({ p, rifador, onMas }: { p: Pregunta; rifador?: Rifador; onMas: () => void }) {
  const tema = useTema();
  if (p.oculta) {
    return (
      <View style={{ backgroundColor: color.neutro[50], padding: espacio[4], ...esquina.m }}>
        <Texto tono="2">{TEXTO_OCULTA}</Texto>
      </View>
    );
  }
  const abrirPerfil = () => router.push(`/comprador/${p.alias.replace(/\./g, "-")}`);
  return (
    <View style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", gap: espacio[3] }}>
        <Pressable onPress={abrirPerfil} accessibilityRole="button" accessibilityLabel={`Perfil de ${p.alias}`} hitSlop={8}>
          <AvatarF3 iniciales={iniciales(p.alias)} tamano={32} />
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center" }}>
            <Pressable onPress={abrirPerfil} accessibilityRole="link" hitSlop={12}>
              <Texto nivel="pieFuerte">{p.alias}</Texto>
            </Pressable>
            <Texto nivel="datoPie" tono="2">
              {fecha(p.fecha)}
            </Texto>
          </View>
          <Texto>{p.texto}</Texto>
        </View>
        <BotonIcono icono="mas-opciones" etiqueta={`Más opciones de la pregunta de ${p.alias}`} onPress={onMas} style={{ marginTop: -12, marginRight: -12 }} />
      </View>
      {p.respuesta ? (
        <View style={{ marginLeft: espacio[4], paddingLeft: espacio[3], borderLeftWidth: 2, borderLeftColor: tema.linea, gap: espacio[1] }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: espacio[2] }}>
            <AvatarF3 iniciales={rifador?.iniciales ?? "MV"} tamano={24} empresa />
            <Texto nivel="pieFuerte">{rifador?.nombre ?? ""}</Texto>
            {rifador?.verificado ? <Insignia tamano={16} /> : null}
            {p.respuesta.automatica ? (
              <View style={{ height: 24, paddingHorizontal: 8, justifyContent: "center", backgroundColor: color.neutro[100], ...esquina.s }}>
                <Texto nivel="pieFuerte">Respuesta automática</Texto>
              </View>
            ) : (
              <View style={{ height: 24, paddingHorizontal: 8, justifyContent: "center", borderWidth: 1, borderColor: color.tinta, ...esquina.s }}>
                <Texto nivel="pieFuerte">Rifador</Texto>
              </View>
            )}
            <Texto nivel="datoPie" tono="2">
              {fecha(p.respuesta.fecha)}
            </Texto>
          </View>
          <Texto>{p.respuesta.texto}</Texto>
          {p.respuesta.automatica ? (
            <Texto nivel="pie" tono="2">
              La escribió el sistema con los datos de la rifa.
            </Texto>
          ) : null}
        </View>
      ) : (
        <Texto nivel="pie" tono="2" style={{ marginLeft: espacio[4] + 32 }}>
          Sin respuesta todavía
        </Texto>
      )}
    </View>
  );
}
