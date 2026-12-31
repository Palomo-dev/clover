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
  esCodigoRespaldo,
  respaldoDeQr,
  type RespaldoPublico,
  fecha,
  fechaHora,
  miles,
  nivelDe,
  nombreLoteria,
  numeroBoleto,
} from "@clover/datos-compradores";
import { Bloque, CifraMonumental } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, View, type ScrollView, type TextInput } from "react-native";
import { useDocumento } from "@/datos/documentos";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import {
  Aviso,
  Boton,
  Cabecera,
  CajaIcono,
  Campo,
  Datos,
  Desplazable,
  Dock,
  Enlace,
  Esqueleto,
  Estado,
  Icono,
  LineaResponsable,
  Pantalla,
  Pasos,
  SelloGarantias,
  Seccion,
  Tarjeta,
  Texto,
  TituloGrande,
  type PasoVisual,
} from "@/locales";
import { espacio } from "@/tema";
import { autorizacionDe, Enlaces, FilaDeRifa } from "../comun/rifa";
import { buscarRespaldo, RespaldoNoExiste, RespaldoReal } from "../compra2026/respaldo-piezas";
import { type BoletoAnulado } from "./comun/anulados";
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
  | { tipo: "respaldo"; r: RespaldoPublico; rifa: Rifa | null; consultado: Date }
  | { tipo: "sin_respaldo" }
  | { tipo: "limite" }
  | { tipo: "error" };

/** Une con « · » lo que haya: un paso puede llegar sin fecha. */
const unir = (...partes: (string | null | undefined)[]) => partes.filter(Boolean).join(" · ");

/** Historial de la rifa (línea de tiempo) con los textos de C15. */
export function historialPasos(eventos: EventoLinea[], rifa: Pick<Rifa, "vendidos" | "cantidadBoletos" | "loteria" | "cifras" | "resultado" | "garantias"> | null, loteria: string, autorizacion?: string): PasoVisual[] {
  const textos = (e: EventoLinea): string => {
    switch (e.titulo) {
      case "Rifa autorizada":
        return unir(fecha(e.fecha), autorizacion);
      case "Revisada y aprobada por Clover":
        return unir(fecha(e.fecha), "Rifador y premio verificados");
      case "En venta":
        return unir(e.fecha && `Desde el ${fecha(e.fecha)}`, rifa && `${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos`);
      case "Cierre de ventas":
        return fechaHora(e.fecha);
      case "Sorteo":
        return unir(fechaHora(e.fecha), nombreLoteria(loteria));
      case "Resultado": {
        const r = rifa?.resultado;
        if (!e.hecho || !r) return "Se publica aquí después del sorteo";
        return loteria ? `Premio mayor ${r.premioMayor}${r.serie ? `, serie ${r.serie}` : ""} · ganó el ${r.numeroGanador}` : `Ganó el ${r.numeroGanador}`;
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
    // Sin autorización de operador, quien aprobó la rifa fue Clover.
    titulo: e.titulo === "Rifa autorizada" && !autorizacion ? "Rifa aprobada por Clover" : e.titulo,
    estado: i === actual ? "actual" : e.hecho ? "hecho" : "pendiente",
    texto: textos(e),
  }));
}

export default function C15Verificador() {
  const { codigo: deEnlace } = useLocalSearchParams<{ codigo?: string }>();
  const repo = useRepositorio();
  const { sesion } = useApp();
  const abrirDocumento = useDocumento();
  const escaneo = useEscaneo();
  const [codigo, setCodigo] = useState(() => (deEnlace ? (codigoDeTexto(deEnlace) ?? respaldoDeQr(deEnlace) ?? formatearCodigo(deEnlace)) : ""));
  const [tocado, setTocado] = useState(false);
  const [resultado, setResultado] = useState<Resultado>({ tipo: "nada" });
  const consultas = useRef<number[]>([]);
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const ultimoEscaneo = useRef<number | null>(null);

  const deRespaldo = codigo.startsWith("RC");
  const completo = CODIGO_BOLETO.test(codigo) || esCodigoRespaldo(codigo);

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
        if (esCodigoRespaldo(c)) {
          const r = await buscarRespaldo(repo, c);
          if (!r) return setResultado({ tipo: "sin_respaldo" });
          const extra = await repo.rifa(r.rifa.id).catch(() => null);
          return setResultado({ tipo: "respaldo", r, rifa: extra?.rifa ?? null, consultado: new Date() });
        }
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
    if (CODIGO_BOLETO.test(inicial.current) || esCodigoRespaldo(inicial.current)) void verificar(inicial.current);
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

  const errorCampo = tocado && codigo.length > 0 && !completo ? (deRespaldo ? "Escribe el código completo: RC-00000." : "Escribe el código completo: CLV-0000-XXXX.") : null;

  if (resultado.tipo === "sin_respaldo") {
    return (
      <Pantalla>
        <Cabecera titulo="Verificador" onAtras={otro} />
        <Desplazable contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
          <RespaldoNoExiste codigo={codigo} onOtro={otro} />
        </Desplazable>
      </Pantalla>
    );
  }

  /* ---------- El boleto o el respaldo existe: su propia pantalla ---------- */
  if (resultado.tipo === "valido" || resultado.tipo === "anulado" || resultado.tipo === "respaldo") {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera titulo="Verificador" onAtras={otro} />
        <Desplazable ref={lista}>
          {resultado.tipo === "respaldo" ? <RespaldoReal {...resultado} /> : resultado.tipo === "valido" ? <BoletoValido {...resultado} codigo={codigo} /> : <BoletoAnuladoVista {...resultado} />}
        </Desplazable>
        <Dock>
          <Boton onPress={otro}>Verificar otro</Boton>
        </Dock>
      </Pantalla>
    );
  }

  return (
    <Pantalla sinZonaInferior>
      <Cabecera onAtras={volver} iconoAtras={sesion ? "atras" : "cerrar"} etiquetaAtras={sesion ? "Volver" : "Cerrar"} />
      <Desplazable ref={lista}>
        <TituloGrande detalle={deRespaldo ? "Mira qué rifa cubre, hasta cuánto y si sigue activo. No necesitas cuenta." : "Compruébalo sin cuenta: escribe el código o escanea el QR."}>
          {deRespaldo ? "¿Es real este respaldo?" : "¿Es real este boleto?"}
        </TituloGrande>

        <Campo
          ref={campo}
          etiqueta="Código de verificación"
          placeholder="CLV-0000-XXXX"
          mono
          value={codigo}
          onChangeText={(v) => setCodigo(formatearCodigo(v))}
          onBlur={() => setTocado(true)}
          onSubmitEditing={() => completo && void verificar(codigo)}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="search"
          ayuda={deRespaldo ? "Está en el documento, al lado del QR." : "Está en el talón, debajo del número. También sirve el de un respaldo: RC-00000."}
          error={errorCampo}
          testID="campo-codigo"
        />

        <View accessibilityLiveRegion="polite">
          <SinBoleto tipo={resultado.tipo} onReintentar={() => void verificar(codigo)} onReportar={() => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "venta" } })} />
        </View>

        <Texto nivel="pie" tono="2">
          Los boletos de Clover solo se venden en Clover y siempre tienen código.
        </Texto>
        <Enlaces>
          <Enlace onPress={() => void abrirDocumento("/legales/terminos.pdf")}>Términos</Enlace>
          <Enlace onPress={() => void abrirDocumento("/legales/politica-datos.pdf")}>Datos</Enlace>
          <Enlace onPress={() => router.push("/asistente")}>Ayuda</Enlace>
        </Enlaces>
      </Desplazable>
      <Dock>
        <Boton variante="secundario" icono="qr" onPress={() => router.push("/verificar/escaner")}>
          Escanear
        </Boton>
        <Boton deshabilitado={!completo} cargando={resultado.tipo === "cargando"} onPress={() => void verificar(codigo)}>
          Verificar
        </Boton>
      </Dock>
    </Pantalla>
  );
}

function SinBoleto({ tipo, onReintentar, onReportar }: { tipo: Resultado["tipo"]; onReintentar: () => void; onReportar: () => void }) {
  if (tipo === "cargando") {
    return (
      <View style={{ gap: espacio[3] }} accessible accessibilityLabel="Verificando…">
        <Esqueleto alto={48} ancho={200} />
        <Esqueleto alto={16} />
        <Esqueleto alto={16} ancho="80%" />
      </View>
    );
  }
  if (tipo === "limite") return <Aviso>Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo.</Aviso>;
  if (tipo === "error") {
    return <Estado error icono="alerta" titulo="No pudimos verificarlo ahora" texto="Revisa tu conexión e intenta de nuevo." accion={{ texto: "Intentar de nuevo", onPress: onReintentar }} />;
  }
  if (tipo !== "no_valido") return null;
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <CajaIcono icono="alerta" tono="gris" />
      <Texto nivel="h3" accessibilityRole="header">
        No encontramos ese código
      </Texto>
      <Texto tono="2">Son CLV, cuatro cifras y cuatro letras o números. Compáralo con el talón.</Texto>
      <Texto nivel="cuerpoFuerte">Si alguien te vendió un boleto por fuera de Clover, no es válido.</Texto>
      <Enlace onPress={onReportar}>Reportar una venta sospechosa</Enlace>
    </Tarjeta>
  );
}

function BoletoValido({ v, rifa, consultado, codigo }: Extract<Resultado, { tipo: "valido" }> & { codigo: string }) {
  const { boleto, rifador } = v;
  const sorteada = boleto.estado === "ganador" || boleto.estado === "no_ganador";
  const estado = boleto.estado === "ganador" ? "Es el boleto ganador" : boleto.estado === "no_ganador" ? "No ganó el sorteo" : "Participa en el sorteo";
  const autorizacion = autorizacionDe(v.rifa);
  return (
    <>
      <Bloque tono="trebol" style={{ gap: espacio[2] }}>
        <Icono nombre="verificado" tamano={48} />
        <Texto nivel="h1" accessibilityRole="header">
          Es real
        </Texto>
        <Texto nivel="cuerpoFuerte">{`${codigo} · ${estado}`}</Texto>
        <CifraMonumental tamano="numero" valor={numeroBoleto(boleto.numero, v.rifa.cifras)} />
      </Bloque>
      <FilaDeRifa rifa={rifa ?? { nombre: v.rifa.nombre, categoria: "Hogar", portada: undefined }} detalle={rifador.nombre} onPress={() => router.push(`/rifa/${v.rifa.id}`)}>
        <Datos
          pares={[
            { rotulo: "Titular", valor: boleto.titular },
            { rotulo: "Rifa", valor: sorteada ? "Sorteada" : ETIQUETA_BOLETO[boleto.estado].texto },
            { rotulo: "Sorteo", valor: fecha(v.rifa.fechaSorteo) },
            v.rifa.loteria ? { rotulo: "Lotería", valor: v.rifa.loteria } : { rotulo: "Se elige con", valor: "Número aleatorio" },
          ]}
        />
      </FilaDeRifa>
      <SelloGarantias nivel={nivelDe(v.rifa)} resolucion={autorizacion} />
      <Historia pasos={historialPasos(v.historial, rifa, v.rifa.loteria, autorizacion)} />
      <Texto nivel="datoPie" tono="2">{`Consultado el ${fechaHora(consultado)}`}</Texto>
      <LineaResponsable />
    </>
  );
}

function BoletoAnuladoVista({ a, rifa, historial }: Extract<Resultado, { tipo: "anulado" }>) {
  return (
    <>
      <Bloque tono="negro" style={{ gap: espacio[2] }}>
        <Texto nivel="h1" accessibilityRole="header">
          Está anulado
        </Texto>
        <Texto>Ya no participa. Ese número no se vuelve a vender.</Texto>
        <View style={{ opacity: 0.55 }}>
          <CifraMonumental tamano="numero" valor={numeroBoleto(a.numero, rifa.cifras)} />
        </View>
      </Bloque>
      <Tarjeta>
        <Datos
          pares={[
            { rotulo: "Rifa", valor: rifa.nombre },
            { rotulo: "Anulado el", valor: fecha(a.anuladoEl) },
          ]}
        />
        <View style={{ marginTop: 14 }}>
          <Datos columnas={1} pares={[{ rotulo: "Motivo", valor: a.motivo }]} />
        </View>
      </Tarjeta>
      <Historia pasos={historialPasos(historial, rifa, rifa.loteria, autorizacionDe(rifa))} />
      <LineaResponsable />
    </>
  );
}

function Historia({ pasos }: { pasos: PasoVisual[] }) {
  return (
    <Seccion titulo="Historia de la rifa">
      <Tarjeta>
        <Pasos pasos={pasos} />
      </Tarjeta>
    </Seccion>
  );
}
