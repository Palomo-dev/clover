/** C20 · Preguntas de la rifa. Preguntas públicas sobre el premio, con las respuestas del rifador marcadas. */
import { cantidad, fecha, pareceEnlace, pareceTelefono, type FiltroPreguntas, type Pregunta, type Rifa, type Rifador } from "@clover/datos-compradores";
import { router, useCanGoBack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, View, type FlatListProps } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, BotonIcono, Cabecera, Campo, Chip, Dock, ErrorCarga, Esqueleto, Estado, Etiqueta, FilaChips, Hoja, Pantalla, PieFijo, Tarjeta, Texto, useHuecoInferior, useTema } from "@/locales";
import { esquina, espacio, margen } from "@/tema";
import { iniciales } from "./comun/datos";
import { AvatarF3, MenuHoja, Nota } from "./comun/piezas";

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
  const { avisar, sesion, conCuenta } = useApp();
  const hayAtras = useCanGoBack();
  const [filtro, setFiltro] = useState<Filtro>("recientes");
  const rifa = useCarga<{ rifa: Rifa; rifador: Rifador }>((r) => r.rifa(id), [id]);
  const lista = useCarga<Pregunta[]>((r) => r.preguntas(id, { filtro }), [id, filtro]);
  const [menu, setMenu] = useState<Pregunta | null>(null);
  const [hoja, setHoja] = useState(false);
  const [texto, setTexto] = useState("");
  const [publicando, setPublicando] = useState(false);
  const [errorPublicar, setErrorPublicar] = useState(false);

  const volver = hayAtras ? () => router.back() : undefined;
  const conContacto = pareceTelefono(texto) || pareceEnlace(texto) || /\S+@\S+\.\S+/.test(texto);
  const valido = texto.trim().length >= 10 && texto.length <= 280 && !conContacto;
  const alias = sesion?.alias ?? "";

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
        <ErrorCarga
          onReintentar={() => {
            rifa.reintentar();
            lista.reintentar();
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
      <View style={{ gap: 2 }}>
        <Texto nivel="h1">{r ? cantidad(r.preguntas, "pregunta") : " "}</Texto>
        <Texto tono="2">{r?.nombre ?? " "}</Texto>
      </View>
      <FilaChips corrida>
        {FILTROS.map((f) => (
          <Chip key={f.valor} activo={filtro === f.valor} onPress={() => setFiltro(f.valor)}>
            {f.texto}
          </Chip>
        ))}
      </FilaChips>
      <Nota>Las ve todo el mundo. No escribas teléfonos, correos ni enlaces de pago: los ocultamos.</Nota>
    </View>
  );

  const vacio =
    lista.estado === "cargando" ? (
      <View style={{ gap: espacio[3] }} accessibilityRole="progressbar" accessibilityLabel="Cargando preguntas">
        {[0, 1, 2].map((i) => (
          <Esqueleto key={i} alto={140} />
        ))}
      </View>
    ) : filtro === "sin_responder" ? (
      <Estado icono="check-circulo" titulo="Todo está respondido" texto="Si te queda una duda, pregunta." />
    ) : filtro === "respondidas" ? (
      <Estado icono="preguntar" titulo="Todavía no hay respuestas" texto="Aquí verás lo que conteste el rifador." />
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
      <ListaPreguntas
        data={lista.estado === "listo" ? preguntas : []}
        keyExtractor={(p) => p.id}
        ListHeaderComponent={cabeceraLista}
        ListEmptyComponent={vacio}
        refreshControl={<RefreshControl refreshing={lista.actualizando} onRefresh={() => void lista.recargar()} />}
        renderItem={({ item }) => <FilaPregunta p={item} rifador={rifador} onMas={() => setMenu(item)} />}
      />
      {r && !abierta ? (
        <PieFijo>
          <Texto tono="2" alineacion="center">
            Las preguntas se cerraron con las ventas.
          </Texto>
        </PieFijo>
      ) : (
        <Dock>
          <Boton bloque icono="preguntar" deshabilitado={!r} onPress={() => conCuenta("Es para publicar tu pregunta con tu alias y avisarte cuando respondan.", () => setHoja(true))}>
            Hacer una pregunta
          </Boton>
        </Dock>
      )}

      <MenuHoja
        visible={menu !== null}
        onCerrar={() => setMenu(null)}
        titulo="Pregunta"
        opciones={[
          {
            texto: "Reportar pregunta",
            icono: "reportar",
            onPress: () => menu && router.push({ pathname: "/reportar", params: { tipo: "pregunta", id: menu.id, rifa: id } }),
          },
        ]}
      />
      <Hoja
        visible={hoja}
        onCerrar={() => (publicando ? undefined : setHoja(false))}
        titulo="Haz tu pregunta"
        bloqueada={publicando}
        acciones={
          <>
            <Boton bloque deshabilitado={!valido} cargando={publicando} onPress={() => void publicar()}>
              {publicando ? "Publicando…" : "Preguntar"}
            </Boton>
            <Boton variante="texto" bloque deshabilitado={publicando} onPress={() => setHoja(false)}>
              Cancelar
            </Boton>
          </>
        }
      >
        <Campo
          etiqueta="Tu pregunta"
          placeholder="Sobre el premio, la entrega o el sorteo"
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
            <Texto nivel="datoPie" tono="2" style={{ alignSelf: "flex-end", paddingTop: espacio[1] }}>
              {`${texto.length}/280`}
            </Texto>
          }
        />
        <Texto nivel="pie" tono="2">{`Se publica con tu alias, ${alias}.`}</Texto>
        {errorPublicar ? <Aviso tono="alerta">No pudimos publicar tu pregunta. Intenta de nuevo.</Aviso> : null}
      </Hoja>
    </Pantalla>
  );
}

/** La lista pasa por detrás del botón flotante. */
function ListaPreguntas(props: FlatListProps<Pregunta>) {
  const hueco = useHuecoInferior();
  return <FlatList {...props} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: margen, gap: espacio[3], paddingBottom: hueco + espacio[6] }} />;
}

function FilaPregunta({ p, rifador, onMas }: { p: Pregunta; rifador?: Rifador; onMas: () => void }) {
  const tema = useTema();
  if (p.oculta) {
    return (
      <Tarjeta gris>
        <Texto tono="2">{TEXTO_OCULTA}</Texto>
      </Tarjeta>
    );
  }
  const abrirPerfil = () => router.push(`/comprador/${p.alias.replace(/\./g, "-")}`);
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
        <Pressable
          onPress={abrirPerfil}
          accessibilityRole="button"
          accessibilityLabel={`Perfil de ${p.alias}`}
          hitSlop={8}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: espacio[3] }}
        >
          <AvatarF3 iniciales={iniciales(p.alias)} foto={p.foto} tamano={32} />
          <Texto nivel="pie" tono="2" style={{ flex: 1 }}>
            <Texto nivel="pieFuerte">{p.alias}</Texto>
            {` · ${fecha(p.fecha)}`}
          </Texto>
        </Pressable>
        <BotonIcono icono="mas-opciones" etiqueta={`Más opciones de la pregunta de ${p.alias}`} onPress={onMas} style={{ marginVertical: -8, marginRight: -12 }} />
      </View>
      <Texto nivel="cuerpoFuerte">{p.texto}</Texto>
      {p.respuesta ? (
        <View style={[{ backgroundColor: tema.superficieHundida, padding: espacio[3], gap: espacio[2] }, esquina.chica]}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: espacio[2] }}>
            <AvatarF3 iniciales={rifador?.iniciales ?? ""} foto={rifador?.foto ?? p.respuesta.foto} tamano={32} empresa sello={rifador?.verificado} />
            <Texto nivel="pie" tono="2" style={{ flex: 1 }}>
              <Texto nivel="pieFuerte">{rifador?.nombre ?? ""}</Texto>
              {` · ${fecha(p.respuesta.fecha)}`}
            </Texto>
            {p.respuesta.automatica ? <Etiqueta icono="automatica">Automática</Etiqueta> : null}
          </View>
          <Texto>{p.respuesta.texto}</Texto>
          {p.respuesta.automatica ? <Nota>La escribió el sistema con los datos de la rifa.</Nota> : null}
        </View>
      ) : (
        <Nota>Sin respuesta todavía</Nota>
      )}
    </Tarjeta>
  );
}
