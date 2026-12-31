/**
 * El buscador: lo que buscaste antes y, al escribir, rifadores y rifas en la misma lista. Un rifador verificado sale
 * aunque hoy no tenga rifas. Sin conexión busca en lo último que cargó.
 */
import { CATEGORIAS, crearBusqueda, esCodigoRifa, sePuedeBuscar, type EstadoBusqueda, type Hallazgo } from "@clover/datos-compradores";
import { Buscador, Icono } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Keyboard, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useLugar } from "@/estado/ciudad";
import { SinTraducir, Traducida, useIdioma } from "@/idiomas";
import { Boton, BotonIcono, Chip, Desplazable, Enlace, FilaChips, Pantalla, Texto } from "@/locales";
import { espacio, esquina, fuerte, sombra } from "@/tema";
import { useSinRifas } from "../control/enCompra";
import { BorrarTodo, FilaRifa, FilaRifador, FilaTexto, GrupoBuscar, Huesos, Lista, NotaBuscar, PreguntarAsistente, RifadorSinRifas, RifaPorCodigo } from "./piezas";
import { borrarBusquedas, quitarBusqueda, recordarBusqueda, useRecientes } from "./recientes";

/** Más chico que el de una pantalla: lleva adentro lo que la persona escribió. */
const TITULO = { fontSize: 26, lineHeight: 31 };

export default function Buscar() {
  const sinRifas = useSinRifas();
  if (sinRifas) return sinRifas;
  return (
    <Traducida>
      <Vivo />
    </Traducida>
  );
}

function Vivo() {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const { elegida } = useLugar();
  const parametros = useLocalSearchParams<{ q?: string; vez?: string }>();
  const [texto, setTexto] = useState("");
  const [estado, setEstado] = useState<EstadoBusqueda>({ paso: "vacio" });
  const municipio = elegida?.municipio;
  const busqueda = useMemo(() => {
    const b = crearBusqueda(repo, () => setEstado(b.estado()), { municipio: () => municipio });
    return b;
  }, [repo, municipio]);
  useEffect(() => () => busqueda.cerrar(), [busqueda]);

  const escribir = (nuevo: string) => {
    setTexto(nuevo);
    busqueda.escribir(nuevo);
  };
  const elegir = (nuevo: string) => {
    setTexto(nuevo);
    busqueda.elegir(nuevo);
  };
  /* Desde los resultados se vuelve aquí con lo buscado, o vacío si lo borró. */
  const { q: pedida, vez } = parametros;
  const [visto, setVisto] = useState<string | undefined>(undefined);
  const pedido = pedida === undefined && vez === undefined ? undefined : `${vez ?? ""}|${pedida ?? ""}`;
  if (pedido !== visto) {
    setVisto(pedido);
    setTexto(pedida ?? "");
  }
  useEffect(() => {
    if (pedido !== undefined) busqueda.elegir(pedida ?? "");
  }, [busqueda, pedido, pedida]);

  return (
    <Pantalla testID="buscar">
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[1], paddingLeft: espacio[2], paddingRight: 20, paddingVertical: 10 }}>
        <BotonIcono icono="atras" etiqueta={t("Volver a Rifas")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/rifas"))} />
        <Buscador
          style={{ flex: 1 }}
          enfocar
          valor={texto}
          alCambiar={escribir}
          etiqueta={t("Busca un premio o un rifador")}
          ayuda={t("Busca premio o rifador")}
          alBuscar={(q) => {
            Keyboard.dismiss();
            recordarBusqueda(q);
          }}
        />
      </View>
      <Desplazable keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ gap: 22 }}>
        {estado.paso === "vacio" ? <Comienzo onElegir={elegir} onEscribir={escribir} /> : <Resultado estado={estado} busqueda={busqueda} />}
      </Desplazable>
    </Pantalla>
  );
}

/** Nada escrito: lo que buscó, las categorías y qué más se puede buscar. */
function Comienzo({ onElegir, onEscribir }: { onElegir: (q: string) => void; onEscribir: (q: string) => void }) {
  const recientes = useRecientes();
  const { ciudad } = useLugar();
  const lugar = ciudad?.nombre ?? "Cali";
  const categorias = (
    <GrupoBuscar titulo="Por categoría">
      <FilaChips>
        {[...CATEGORIAS, "Combos" as const].map((c) => (
          <Chip key={c} onPress={() => router.dismissTo({ pathname: "/rifas", params: { ...(c === "Combos" ? { grupo: "combos" } : { categoria: c }), vez: String(Date.now()) } })}>
            {c}
          </Chip>
        ))}
      </FilaChips>
    </GrupoBuscar>
  );
  const pistas = (
    <GrupoBuscar titulo="También puedes buscar por">
      <Lista
        filas={[
          <FilaTexto key="ciudad" icono="ubicacion" texto={lugar} detalle="Una ciudad" onPress={() => onElegir(lugar)} />,
          <FilaTexto key="loteria" icono="balota" texto="Lotería de Medellín" detalle="Una lotería" onPress={() => onElegir("Lotería de Medellín")} />,
          <FilaTexto key="codigo" icono="boleto" texto="RF-00142" detalle="El código de una rifa" onPress={() => onEscribir("RF-")} />,
        ]}
      />
    </GrupoBuscar>
  );
  if (recientes.length === 0)
    return (
      <>
        {pistas}
        {categorias}
      </>
    );
  return (
    <>
      <GrupoBuscar titulo="Lo que buscaste" accion={<BorrarTodo onPress={borrarBusquedas} />}>
        <Lista filas={recientes.map((q) => <FilaTexto key={q} icono="reloj" texto={q} onPress={() => onElegir(q)} onQuitar={() => quitarBusqueda(q)} />)} />
      </GrupoBuscar>
      {categorias}
      {pistas}
      <NotaBuscar icono="candado">
        <Texto nivel="pie" tono="2">
          Lo que buscas se guarda solo en este celular.
        </Texto>
      </NotaBuscar>
    </>
  );
}

function Resultado({ estado, busqueda }: { estado: Exclude<EstadoBusqueda, { paso: "vacio" }>; busqueda: ReturnType<typeof crearBusqueda> }) {
  if (estado.paso === "fallo")
    return (
      <View style={{ alignItems: "center", gap: 10, paddingTop: 72 }}>
        <View style={[esquina.tarjeta, sombra.tarjeta, { width: 72, height: 72, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", marginBottom: 10 }]}>
          <Icono nombre="alerta" tamano={32} />
        </View>
        <Texto nivel="h1" alineacion="center" style={TITULO}>
          No pudimos buscar
        </Texto>
        <Texto tono="2" alineacion="center" style={{ marginBottom: 14 }}>
          Lo que escribiste sigue aquí. Inténtalo otra vez.
        </Texto>
        <Boton bloque onPress={busqueda.reintentar}>
          Volver a intentar
        </Boton>
        <Boton bloque variante="secundario" onPress={() => router.dismissTo("/rifas")}>
          Ver todas las rifas
        </Boton>
      </View>
    );
  if (estado.paso === "sin_conexion")
    return (
      <>
        <NotaBuscar icono="sin-red" alerta>
          <Texto nivel="pie">
            <Texto nivel="pie" style={fuerte}>
              Sin conexión.
            </Texto>
            {" "}
            <Texto nivel="pie">Buscamos en lo último que cargó. Los precios y boletos pueden haber cambiado.</Texto>
          </Texto>
        </NotaBuscar>
        <Hallado h={estado.hallazgo} q={estado.q} busqueda={busqueda} sinRed />
        <Boton variante="secundario" bloque onPress={busqueda.reintentar}>
          Volver a intentar
        </Boton>
      </>
    );
  if (estado.paso === "buscando" && !estado.antes)
    return (
      <View accessibilityLabel="Buscando" accessibilityState={{ busy: true }} style={{ gap: 22 }}>
        <GrupoBuscar titulo="Rifadores">
          <Huesos filas={1} />
        </GrupoBuscar>
        <GrupoBuscar titulo="Rifas">
          <Huesos filas={2} />
        </GrupoBuscar>
      </View>
    );
  const h = estado.paso === "listo" ? estado.hallazgo : estado.antes;
  if (!h) return null;
  return <Hallado h={h} q={estado.q} busqueda={busqueda} esperando={estado.paso === "buscando"} />;
}

function Hallado({ h, q, busqueda, sinRed, esperando }: { h: Hallazgo; q: string; busqueda: ReturnType<typeof crearBusqueda>; sinRed?: boolean; esperando?: boolean }) {
  const { t } = useIdioma();
  const { palabras, rifas, rifadores, parecidas } = h;
  const buscado = h.corregido ?? q;
  const abrir = (ruta: { pathname: "/rifa/[id]" | "/rifador/[id]"; params: { id: string } }) => {
    recordarBusqueda(buscado);
    router.push(ruta);
  };
  const verRifa = (id: string) => abrir({ pathname: "/rifa/[id]", params: { id } });
  const verRifador = (id: string) => abrir({ pathname: "/rifador/[id]", params: { id } });
  const filasRifas = (lista: typeof rifas.items) => lista.map((r) => <FilaRifa key={r.id} r={r} palabras={palabras} onPress={() => verRifa(r.id)} />);
  const filasRifadores = (lista: typeof rifadores.items) => lista.map((r) => <FilaRifador key={r.id} r={r} palabras={palabras} onPress={() => verRifador(r.id)} />);

  const [porCodigo] = esCodigoRifa(q) && !esperando ? rifas.items : [];
  if (porCodigo)
    return (
      <>
        <GrupoBuscar titulo={`${t("Rifa")} ${porCodigo.id}`}>
          <RifaPorCodigo r={porCodigo} onPress={() => verRifa(porCodigo.id)} />
        </GrupoBuscar>
        {rifadores.items.length ? (
          <GrupoBuscar titulo="Rifador">
            <Lista filas={filasRifadores(rifadores.items)} />
          </GrupoBuscar>
        ) : null}
      </>
    );

  const nada = rifas.total + rifadores.total === 0;
  const [unico] = rifas.total === 0 && rifadores.total === 1 ? rifadores.items : [];
  const hayMas = rifas.total > rifas.items.length || rifadores.total > rifadores.items.length;
  const deVerdad = parecidas?.son === "parecidas";
  const hayParecidas = Boolean(parecidas && parecidas.rifas.length + parecidas.rifadores.length);
  return (
    <>
      {h.corregido ? (
        <NotaBuscar icono="info">
          <SinTraducir>
            <Texto nivel="pie" tono="2">
              {`${t("Mostramos resultados de")} `}
              <Texto nivel="pie" style={fuerte}>
                {h.corregido}
              </Texto>
            </Texto>
          </SinTraducir>
        </NotaBuscar>
      ) : null}
      {nada && !esperando ? (
        <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
          <SinTraducir>
            <Texto nivel="h1" style={TITULO}>{`${t("No encontramos")} «${q}»`}</Texto>
          </SinTraducir>
          <Texto tono="2">{sinRed ? "No está en lo último que cargó en este celular." : !hayParecidas ? "Revisa cómo lo escribiste o busca por categoría." : deVerdad ? "Esto es lo más parecido." : "Mientras tanto, mira lo que se está rifando."}</Texto>
        </View>
      ) : null}
      {unico && unico.rifasEnVenta === 0 ? (
        <GrupoBuscar titulo="Rifadores">
          <RifadorSinRifas r={unico} onVer={() => verRifador(unico.id)} alSeguir={busqueda.siguiendo} />
        </GrupoBuscar>
      ) : rifadores.items.length ? (
        <GrupoBuscar titulo="Rifadores">
          <Lista filas={filasRifadores(rifadores.items)} />
        </GrupoBuscar>
      ) : null}
      {rifas.items.length ? (
        <GrupoBuscar titulo="Rifas">
          <Lista filas={filasRifas(rifas.items)} />
        </GrupoBuscar>
      ) : null}
      {parecidas?.rifas.length ? (
        <GrupoBuscar titulo={deVerdad ? "Rifas parecidas" : "Otras rifas"}>
          <Lista filas={filasRifas(parecidas.rifas)} />
        </GrupoBuscar>
      ) : null}
      {parecidas?.rifadores.length ? (
        <GrupoBuscar titulo={deVerdad ? "Rifadores parecidos" : "Otros rifadores"}>
          <Lista filas={filasRifadores(parecidas.rifadores)} />
        </GrupoBuscar>
      ) : null}
      {h.corregido && !esperando ? <Enlace onPress={busqueda.tal} etiqueta={`${t("Buscar")} «${q}» ${t("tal como está")}`}>{`${t("Buscar")} «${q}» ${t("tal como está")}`}</Enlace> : null}
      {!sinRed && !esperando && sePuedeBuscar(buscado) && (hayMas || (rifas.total > 0 && rifadores.total > 0)) ? (
        <Boton
          bloque
          iconoFinal="adelante"
          onPress={() => {
            recordarBusqueda(buscado);
            router.push({ pathname: "/resultados", params: { q: buscado, ver: rifas.total ? "rifas" : "rifadores" } });
          }}
        >
          {`${t("Ver todo lo de")} «${buscado}»`}
        </Boton>
      ) : null}
      {nada && !sinRed && !esperando ? <PreguntarAsistente /> : null}
    </>
  );
}
