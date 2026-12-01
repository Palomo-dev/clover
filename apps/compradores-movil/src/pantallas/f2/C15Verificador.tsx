/**
 * C15 · Verificador público (`/verificar` y `/verificar/[codigo]`). Funciona sin sesión: se escribe
 * el código CLV-… o se escanea el QR. Resultados: válido (con historial de la rifa), no válido y
 * anulado. Siempre consulta en línea (nunca responde con datos guardados) y limita las consultas.
 */
import {
  type EstadoBoleto,
  type EventoLinea,
  type Rifa,
  type VerificacionBoleto,
  CODIGO_BOLETO,
  fecha,
  fechaHora,
  miles,
  nombreLoteria,
  numeroBoleto,
} from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, ScrollView, View, type TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import {
  Aviso,
  Boton,
  BotonIcono,
  Campo,
  Esqueleto,
  Estado,
  Etiqueta,
  Icono,
  Logo,
  Pantalla,
  Pasos,
  ProveedorTema,
  SelloGarantias,
  Seccion,
  Texto,
  useTema,
  type PasoVisual,
} from "@/locales";
import { claro, color, esquina, espacio, margen } from "@/tema";
import { type BoletoAnulado } from "./comun/anulados";
import { ListaDatos, verificadoExtra, type FilaDato } from "./comun/componentes";
import { useEscaneo } from "./comun/estado";
import { ETIQUETA_BOLETO, codigoDeTexto, formatearCodigo } from "./comun/texto";

const LIMITE_CONSULTAS = 10;
const VENTANA_MS = 60 * 1000;

type ValidoRepo = Extract<VerificacionBoleto, { valido: true }>;
/** Boleto válido y no anulado (los anulados van por su propio resultado). */
type Valido = Omit<ValidoRepo, "boleto"> & { boleto: Omit<ValidoRepo["boleto"], "estado"> & { estado: EstadoBoleto } };
type Resultado =
  | { tipo: "nada" }
  | { tipo: "cargando" }
  | { tipo: "valido"; v: Valido; rifa: Rifa | null; consultado: Date }
  | { tipo: "no_valido" }
  | { tipo: "anulado"; a: BoletoAnulado; rifa: Rifa; historial: EventoLinea[] }
  | { tipo: "limite" }
  | { tipo: "error" };

/** Historial de la rifa (línea de tiempo) con los textos de C15. */
export function historialPasos(eventos: EventoLinea[], rifa: Pick<Rifa, "vendidos" | "cantidadBoletos" | "loteria" | "cifras" | "resultado" | "garantias"> | null, loteria: string, autorizacion: string): PasoVisual[] {
  const textos = (e: EventoLinea): string => {
    switch (e.titulo) {
      case "Rifa autorizada":
        return `${fecha(e.fecha)} · ${autorizacion}`;
      case "En venta":
        return rifa ? `Desde el ${fecha(e.fecha)} · ${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos` : `Desde el ${fecha(e.fecha)}`;
      case "Cierre de ventas":
        return fechaHora(e.fecha);
      case "Sorteo":
        return `${fechaHora(e.fecha)} · ${nombreLoteria(loteria)}`;
      case "Resultado": {
        const r = rifa?.resultado;
        if (!e.hecho || !r) return "Se publica aquí después del sorteo";
        return `Premio mayor ${r.premioMayor}${r.serie ? `, serie ${r.serie}` : ""} · ganó el ${r.numeroGanador}`;
      }
      case "Entrega del premio":
        return e.hecho ? "Entregado a la persona ganadora" : rifa?.resultado ? "En coordinación" : "Pendiente";
      default:
        return fechaHora(e.fecha);
    }
  };
  // En venta queda «actual» mientras no cierren las ventas.
  const actual = eventos.findIndex((e, i) => !e.hecho || (e.titulo === "En venta" && eventos[i + 1] && !eventos[i + 1]?.hecho));
  return eventos.map((e, i) => ({
    titulo: e.titulo,
    estado: i === actual ? "actual" : e.hecho ? "hecho" : "pendiente",
    texto: textos(e),
  }));
}

export default function C15Verificador() {
  const { codigo: deEnlace } = useLocalSearchParams<{ codigo?: string }>();
  const repo = useRepositorio();
  const { sesion, avisar } = useApp();
  const zonas = useSafeAreaInsets();
  const escaneo = useEscaneo();
  const [codigo, setCodigo] = useState(() => (deEnlace ? (codigoDeTexto(deEnlace) ?? formatearCodigo(deEnlace)) : ""));
  const [tocado, setTocado] = useState(false);
  const [resultado, setResultado] = useState<Resultado>({ tipo: "nada" });
  const consultas = useRef<number[]>([]);
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const ultimoEscaneo = useRef<number | null>(null);

  const completo = CODIGO_BOLETO.test(codigo);

  const verificar = useCallback(
    async (c: string) => {
      Keyboard.dismiss();
      const ahora = Date.now();
      consultas.current = consultas.current.filter((t) => ahora - t < VENTANA_MS);
      if (consultas.current.length >= LIMITE_CONSULTAS) {
        setResultado({ tipo: "limite" });
        return;
      }
      consultas.current.push(ahora);
      setResultado({ tipo: "cargando" });
      try {
        const v = await repo.verificarBoleto(c);
        if (v.valido && v.boleto.estado === "anulado") {
          const { rifa } = await repo.rifa(v.rifa.id);
          const a: BoletoAnulado = {
            rifaId: v.rifa.id,
            numero: v.boleto.numero,
            anuladoEl: v.anulacion?.fecha ?? v.boleto.compradoEn,
            motivo: v.anulacion?.motivo ?? "Boleto anulado",
          };
          setResultado({ tipo: "anulado", a, rifa, historial: v.historial });
          return;
        }
        if (v.valido) {
          const extra = await repo.rifa(v.rifa.id).catch(() => null);
          setResultado({ tipo: "valido", v: { ...v, boleto: { ...v.boleto, estado: v.boleto.estado as EstadoBoleto } }, rifa: extra?.rifa ?? null, consultado: new Date() });
          return;
        }
        setResultado({ tipo: "no_valido" });
      } catch {
        setResultado({ tipo: "error" });
      }
    },
    [repo],
  );

  // Desde el enlace del QR (cámara del teléfono o C10): el resultado se muestra sin tocar «Verificar».
  const inicial = useRef(codigo);
  useEffect(() => {
    if (CODIGO_BOLETO.test(inicial.current)) void verificar(inicial.current);
  }, [verificar]);

  // Desde el escáner de la app.
  useEffect(() => {
    if (!escaneo || ultimoEscaneo.current === escaneo.vez) return;
    ultimoEscaneo.current = escaneo.vez;
    const c = escaneo.codigo;
    if (c) {
      setTimeout(() => {
        setCodigo(c);
        void verificar(c);
      }, 0);
    } else {
      setTimeout(() => campo.current?.focus(), 300);
    }
  }, [escaneo, verificar]);

  const volver = () => (router.canGoBack() ? router.back() : router.replace(sesion ? "/boletos" : "/"));
  const otro = () => {
    setCodigo("");
    setTocado(false);
    setResultado({ tipo: "nada" });
    lista.current?.scrollTo({ y: 0, animated: true });
    setTimeout(() => campo.current?.focus(), 200);
  };

  const errorCampo = tocado && codigo.length > 0 && !completo ? "Escribe el código completo: CLV-0000-XXXX." : null;

  return (
    <Pantalla negativa sinZonaInferior>
      <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: espacio[1], backgroundColor: color.tinta }}>
        <BotonIcono icono={sesion ? "atras" : "cerrar"} etiqueta={sesion ? "Volver" : "Cerrar"} onPress={volver} color={color.papel} />
        <View style={{ flex: 1, alignItems: "center" }}>
          <Logo nombre="horizontal_negativo_sinfondo" ancho={104} />
        </View>
        <View style={{ width: 96, alignItems: "flex-end", paddingRight: espacio[3] }}>
          <Texto nivel="rotulo" style={{ color: color.neutro[400] }}>
            Verificador
          </Texto>
        </View>
      </View>

      <ProveedorTema tema={claro}>
        <View style={{ flex: 1, backgroundColor: color.papel }}>
          <ScrollView ref={lista} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: margen, gap: espacio[5], paddingBottom: espacio[6] }}>
            <View style={{ gap: espacio[2] }}>
              <Texto nivel="h2">Verifica un boleto</Texto>
              <Texto tono="2">Comprueba que un boleto de Clover es real y a nombre de quién está. No necesitas cuenta.</Texto>
            </View>

            <View style={{ gap: espacio[4] }}>
              <Campo
                ref={campo}
                etiqueta="Código de verificación"
                placeholder="CLV-0000-XXXX"
                mono
                value={codigo}
                onChangeText={(t) => setCodigo(formatearCodigo(t))}
                onBlur={() => setTocado(true)}
                onSubmitEditing={() => completo && void verificar(codigo)}
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                returnKeyType="search"
                ayuda="Está en el talón del boleto, debajo del QR."
                error={errorCampo}
                testID="campo-codigo"
              />
              <Boton bloque deshabilitado={!completo} cargando={resultado.tipo === "cargando"} onPress={() => void verificar(codigo)}>
                {resultado.tipo === "cargando" ? "Verificando…" : "Verificar"}
              </Boton>
              <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }} importantForAccessibility="no-hide-descendants">
                <View style={{ flex: 1, height: 1, backgroundColor: color.neutro[200] }} />
                <Texto tono="2">o</Texto>
                <View style={{ flex: 1, height: 1, backgroundColor: color.neutro[200] }} />
              </View>
              <Boton bloque variante="secundario" icono="camara" onPress={() => router.push("/verificar/escaner")}>
                Escanear el QR
              </Boton>
            </View>

            <View
              accessibilityLiveRegion="polite"
              onLayout={(ev) => {
                if (resultado.tipo !== "nada") lista.current?.scrollTo({ y: ev.nativeEvent.layout.y - espacio[4], animated: true });
              }}
            >
              <BloqueResultado resultado={resultado} onOtro={otro} onReintentar={() => void verificar(codigo)} />
            </View>
          </ScrollView>

          <View style={{ backgroundColor: color.neutro[50], paddingHorizontal: margen, paddingTop: espacio[4], paddingBottom: Math.max(zonas.bottom, espacio[3]), gap: espacio[2] }}>
            <Texto nivel="pie">Los boletos de Clover solo se venden en Clover y siempre llevan este código.</Texto>
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginLeft: -espacio[3] }}>
              <Boton variante="texto" onPress={() => avisar("El visor de documentos todavía no está disponible.")}>
                Términos y condiciones
              </Boton>
              <Boton variante="texto" onPress={() => avisar("El visor de documentos todavía no está disponible.")}>
                Tratamiento de datos
              </Boton>
              <Boton variante="texto" onPress={() => router.push("/asistente")}>
                Ayuda
              </Boton>
            </View>
          </View>
        </View>
      </ProveedorTema>
    </Pantalla>
  );
}

function BloqueResultado({ resultado, onOtro, onReintentar }: { resultado: Resultado; onOtro: () => void; onReintentar: () => void }) {
  switch (resultado.tipo) {
    case "nada":
      return null;
    case "cargando":
      return (
        <View style={{ gap: espacio[3] }} accessible accessibilityLabel="Verificando…">
          <Esqueleto alto={48} ancho={200} />
          <Esqueleto alto={16} />
          <Esqueleto alto={16} ancho="80%" />
          <Esqueleto alto={16} ancho="60%" />
        </View>
      );
    case "limite":
      return <Aviso>Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo.</Aviso>;
    case "error":
      return <Estado icono="error-circulo" titulo="No pudimos verificar el boleto ahora" texto="Revisa tu conexión e intenta de nuevo." accion={{ texto: "Intentar de nuevo", onPress: onReintentar }} />;
    case "no_valido":
      return (
        <View style={{ gap: espacio[3] }}>
          <EncabezadoResultado icono="alerta" titulo="No encontramos ese código" />
          <Texto>Revisa que esté completo: CLV, cuatro cifras y cuatro letras o números. Si lo copiaste de un mensaje, compáralo con el talón del boleto.</Texto>
          <Aviso>Si alguien te vendió un boleto por fuera de la app de Clover, no es válido.</Aviso>
        </View>
      );
    case "anulado": {
      const { a, rifa, historial } = resultado;
      return (
        <View style={{ gap: espacio[4] }}>
          <View style={{ gap: espacio[2] }}>
            <EncabezadoResultado icono="alerta" titulo="Boleto anulado" tinta />
            <Etiqueta tono="activa" icono="alerta">
              Anulado
            </Etiqueta>
          </View>
          <ListaDatos
            filas={[
              { rotulo: "Rifa", valor: rifa.nombre },
              { rotulo: "Número", valor: numeroBoleto(a.numero, rifa.cifras), mono: true },
              { rotulo: "Anulado el", valor: fecha(a.anuladoEl), mono: true },
              { rotulo: "Motivo", valor: a.motivo },
            ]}
          />
          <Texto>Este boleto ya no participa en el sorteo. El número volvió a quedar disponible.</Texto>
          <Seccion titulo="Historial de la rifa">
            <Pasos pasos={historialPasos(historial, rifa, rifa.loteria, rifa.garantias.autorizacion)} />
          </Seccion>
          <Boton variante="texto" onPress={onOtro} style={{ alignSelf: "flex-start", marginLeft: -espacio[3] }}>
            Verificar otro boleto
          </Boton>
        </View>
      );
    }
    case "valido": {
      const { v, rifa, consultado } = resultado;
      const g = v.rifa.garantias;
      const garantias = [g.rifadorVerificado, g.premioVerificado, true, g.polizaVigente, g.derechosPagados].filter(Boolean).length;
      const sorteada = v.boleto.estado === "ganador" || v.boleto.estado === "no_ganador";
      const estadoBoleto: FilaDato = sorteada
        ? {
            rotulo: "Estado del boleto",
            valor: ETIQUETA_BOLETO[v.boleto.estado].texto,
            nodo: (
              <Etiqueta tono={ETIQUETA_BOLETO[v.boleto.estado].tono} icono={ETIQUETA_BOLETO[v.boleto.estado].icono}>
                {ETIQUETA_BOLETO[v.boleto.estado].texto}
              </Etiqueta>
            ),
          }
        : { rotulo: "Estado del boleto", valor: "Participa en el sorteo" };
      const estadoRifa: FilaDato = sorteada
        ? { rotulo: "Estado de la rifa", valor: `Sorteada el ${fecha(v.rifa.fechaSorteo)}` }
        : {
            rotulo: "Estado de la rifa",
            valor: ETIQUETA_BOLETO[v.boleto.estado].texto,
            nodo: <Etiqueta tono={ETIQUETA_BOLETO[v.boleto.estado].tono} icono={ETIQUETA_BOLETO[v.boleto.estado].icono}>{ETIQUETA_BOLETO[v.boleto.estado].texto}</Etiqueta>,
          };
      return (
        <View style={{ gap: espacio[4] }}>
          <View style={{ gap: 2 }}>
            <EncabezadoResultado icono="verificado" titulo="Boleto válido" verde />
            <Texto nivel="datoPie" tono="2" style={{ marginLeft: 60 }}>{`Consultado el ${fechaHora(consultado)}`}</Texto>
          </View>
          <ListaDatos
            filas={[
              { rotulo: "Rifa", valor: v.rifa.nombre },
              { rotulo: "Número", valor: numeroBoleto(v.boleto.numero, v.rifa.cifras), mono: true },
              { rotulo: "Titular", valor: v.boleto.titular },
              estadoBoleto,
              estadoRifa,
              { rotulo: "Sorteo", valor: `${fechaHora(v.rifa.fechaSorteo)} · ${nombreLoteria(v.rifa.loteria)}`, mono: true },
              { rotulo: "Rifador", valor: v.rifador.nombre, extra: verificadoExtra(v.rifador.verificado) },
              { rotulo: "Autorización", valor: g.autorizacion, mono: true },
            ]}
          />
          <SelloGarantias cumplidas={garantias} />
          <Seccion titulo="Historial de la rifa">
            <Pasos pasos={historialPasos(v.historial, rifa, v.rifa.loteria, g.autorizacion)} />
          </Seccion>
          <Boton variante="texto" onPress={onOtro} style={{ alignSelf: "flex-start", marginLeft: -espacio[3] }}>
            Verificar otro boleto
          </Boton>
        </View>
      );
    }
  }
}

function EncabezadoResultado({ icono, titulo, verde, tinta }: { icono: "verificado" | "alerta"; titulo: string; verde?: boolean; tinta?: boolean }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
      <View style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center", backgroundColor: verde ? color.verdeTrebol : tinta ? color.tinta : tema.superficie, ...esquina.s }}>
        <Icono nombre={icono} tamano={24} color={tinta ? color.papel : color.tinta} />
      </View>
      <Texto nivel="h3" style={{ flex: 1 }} accessibilityRole="header">
        {titulo}
      </Texto>
    </View>
  );
}
