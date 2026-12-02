/**
 * R11 · Póliza. Cotización con la aseguradora aliada (simulada; la prima sale de
 * `reglas.porcentajes.poliza`) o póliza propia con su PDF, aseguradora, número, valor asegurado
 * y vigencia (calendario de marca en hoja). Valida cobertura y vigencia contra el premio y el sorteo.
 * El archivo va solo en los tipos de `LIMITES_ARCHIVO.poliza` (A-13: solo PDF), dicho antes de subir.
 *
 * Variantes: cotizacion, elegida, cotizando, sin-elegir, error-cotizar, propia, propia-error.
 */
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { agruparMiles, aplicarPorcentaje, formatearFecha, formatearPesos, formatearPorcentaje, textoArchivosPermitidos, type FechaISO } from "@clover/datos-rifadores";
import { useBorrador } from "@/estado/borrador";
import { Boton, Campo, Cargando, Hoja, Icono, Tarjeta, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";
import { archivoLista, cambiarF5, nuevoIdArchivo, simularSubida, useDatosF5, type ArchivoLocal } from "@/flujos/f5/almacen";
import { Calendario, mesDe, type Mes } from "@/flujos/f5/Calendario";
import {
  CampoSeleccion,
  CargaArchivo,
  ChipOrigenF5,
  Encabezado,
  Enlace,
  ErrorCampo,
  Esqueleto,
  FilaDato,
  MarcoPaso,
  Radio,
  Verificado,
  useIrAError,
} from "@/flujos/f5/componentes";
import { revisarArchivo, tiposSelector } from "@/flujos/f5/coljuegos";
import { MESES_VIGENCIA_POLIZA, sumarMeses } from "@/flujos/f5/datos";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";

type Opcion = "aliada" | "propia";
type Errores = Partial<Record<"opcion" | "pdf" | "aseguradora" | "numero" | "valor" | "vigencia", string>>;

export default function PolizaR11() {
  const { variante, desde } = useParametrosF5();
  const { borrador, reglas, hoy, cambiar, guardar } = useBorrador();
  const f5 = useDatosF5();
  const scroll = useRef<ScrollViewInstance | null>(null);
  const { registrar, irA } = useIrAError(scroll);
  const [opcion, setOpcion] = useState<Opcion | null>(null);
  const [cotizacion, setCotizacion] = useState<"cotizando" | "lista" | "error">("lista");
  const [errores, setErrores] = useState<Errores>({});
  const [hojaFecha, setHojaFecha] = useState(false);
  const [mes, setMes] = useState<Mes | null>(null);
  const [condiciones, setCondiciones] = useState(false);
  const [valorTexto, setValorTexto] = useState<string | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iniciada = useRef(false);

  useSembrar(variante, ({ ejemplo }) => {
    const propia = (valor: number) => {
      ejemplo({ poliza: { modo: "propia", numero: "000000", valorAsegurado: valor, costo: 0, vigente: true } });
      cambiarF5((d) => ({
        cotizacionElegida: false,
        cargas: { ...d.cargas, poliza: archivoLista("poliza-moto.pdf", 860 * 1024) },
        polizaPropia: { aseguradora: "Aseguradora (marcador)", numero: "000000", vigenteHasta: "2027-05-15" },
      }));
      setOpcion("propia");
      setValorTexto(agruparMiles(valor));
    };
    switch (variante) {
      case "elegida":
        ejemplo();
        return setOpcion("aliada");
      case "cotizando":
        ejemplo({ poliza: undefined });
        cambiarF5({ cotizacionElegida: false });
        setOpcion("aliada");
        return setCotizacion("cotizando");
      case "sin-elegir":
        ejemplo({ poliza: undefined });
        cambiarF5({ cotizacionElegida: false });
        return setOpcion(null);
      case "error-cotizar":
        ejemplo({ poliza: undefined });
        cambiarF5({ cotizacionElegida: false });
        setOpcion("aliada");
        return setCotizacion("error");
      case "propia":
        return propia(32_000_000);
      case "propia-error":
        propia(25_000_000);
        return setErrores({ valor: "La póliza cubre $ 25.000.000. Debe cubrir al menos $ 32.000.000, el valor del premio." });
      default:
        ejemplo({ poliza: undefined });
        cambiarF5({ cotizacionElegida: false });
        return setOpcion("aliada");
    }
  });

  useEffect(() => {
    if (!borrador || iniciada.current || variante) return;
    iniciada.current = true;
    setOpcion(borrador.poliza?.modo ?? null);
  }, [borrador, variante]);
  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    },
    [],
  );

  if (!borrador || !reglas) {
    return (
      <MarcoPaso paso={5}>
        <Cargando />
      </MarcoPaso>
    );
  }

  const valorPremio = borrador.premio.valor ?? 0;
  const pct = reglas.porcentajes.poliza;
  const prima = aplicarPorcentaje(valorPremio, pct.valor);
  const vigenciaMinima: FechaISO | null = borrador.fechaSorteo ? sumarMeses(borrador.fechaSorteo, MESES_VIGENCIA_POLIZA) : null;
  const elegida = borrador.poliza?.modo === "aliada" && f5.cotizacionElegida;
  const pp = f5.polizaPropia;
  const pdf = f5.cargas.poliza;
  const valorAsegurado = borrador.poliza?.modo === "propia" ? borrador.poliza.valorAsegurado : 0;

  const marcar = (o: Opcion) => {
    setErrores({});
    setOpcion(o);
    if (o === "aliada") {
      if (borrador.poliza?.modo !== "aliada") {
        cambiar({ poliza: undefined });
        cambiarF5({ cotizacionElegida: false });
      }
      setCotizacion("cotizando");
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => setCotizacion("lista"), 900);
    } else {
      cambiarF5({ cotizacionElegida: false });
      cambiar({ poliza: { modo: "propia", valorAsegurado, costo: 0, vigente: false, ...(pp.numero ? { numero: pp.numero } : {}) } });
    }
  };

  const elegirAliada = () => {
    cambiar({ poliza: { modo: "aliada", valorAsegurado: valorPremio, costo: prima, vigente: true } });
    cambiarF5({ cotizacionElegida: true });
  };

  const cambiarPropia = (c: { numero?: string; valor?: number; vigente?: string }) => {
    const numero = c.numero ?? pp.numero;
    const valor = c.valor ?? valorAsegurado;
    const vigenteHasta = c.vigente ?? pp.vigenteHasta;
    cambiarF5({ polizaPropia: { ...pp, numero, vigenteHasta } });
    cambiar({
      poliza: {
        modo: "propia",
        valorAsegurado: valor,
        costo: 0,
        vigente: Boolean(vigenteHasta && vigenciaMinima && vigenteHasta >= vigenciaMinima),
        ...(numero ? { numero } : {}),
      },
    });
  };

  const subirPdf = async () => {
    // A-13: solo los tipos de `LIMITES_ARCHIVO.poliza` (hoy, PDF), revisados con `validarArchivo`.
    const r = await DocumentPicker.getDocumentAsync({ type: tiposSelector("poliza"), copyToCacheDirectory: true });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    const base: ArchivoLocal = { id: nuevoIdArchivo(), nombre: a.name, bytes: a.size ?? 0, uri: a.uri, estado: "subiendo", progreso: 0 };
    setErrores((e) => ({ ...e, pdf: undefined }));
    const revision = revisarArchivo("poliza", { nombre: a.name, tipo: a.mimeType, bytes: base.bytes });
    if (revision) return cambiarF5((d) => ({ cargas: { ...d.cargas, poliza: { ...base, estado: revision.estado, mensaje: revision.mensaje } } }));
    cambiarF5((d) => ({ cargas: { ...d.cargas, poliza: base } }));
    simularSubida((progreso, fin) =>
      cambiarF5((d) => (d.cargas.poliza?.id === base.id ? { cargas: { ...d.cargas, poliza: { ...base, progreso, estado: fin ? "lista" : "subiendo" } } } : {})),
    );
  };

  const validarPropia = (): Errores => {
    const e: Errores = {};
    if (!pdf || pdf.estado !== "lista") e.pdf = "Sube la póliza en PDF.";
    if (!pp.aseguradora.trim()) e.aseguradora = "Escribe el nombre de la aseguradora.";
    if (!pp.numero.trim()) e.numero = "Escribe el número de póliza.";
    if (!valorAsegurado || valorAsegurado < valorPremio)
      e.valor = `La póliza cubre ${formatearPesos(valorAsegurado)}. Debe cubrir al menos ${formatearPesos(valorPremio)}, el valor del premio.`;
    if (!pp.vigenteHasta || (vigenciaMinima && pp.vigenteHasta < vigenciaMinima))
      e.vigencia = `La póliza vence el ${pp.vigenteHasta ? formatearFecha(pp.vigenteHasta) : "—"}. Debe estar vigente al menos hasta el ${vigenciaMinima ? formatearFecha(vigenciaMinima) : "—"}.`;
    return e;
  };

  const siguiente = () => {
    let e: Errores = {};
    if (!opcion) e.opcion = "Elige cómo vas a asegurar el premio.";
    else if (opcion === "aliada") {
      if (cotizacion !== "lista") e.opcion = "Elige cómo vas a asegurar el premio.";
      else if (!elegida) elegirAliada();
    } else e = validarPropia();
    setErrores(e);
    const primero = (["opcion", "pdf", "aseguradora", "numero", "valor", "vigencia"] as const).find((k) => e[k]);
    if (primero) return irA(primero === "opcion" ? "opcion" : primero);
    cambiar({ paso: Math.max(borrador.paso, 6) });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/resumen");
  };

  const hasta = vigenciaMinima ? formatearFecha(vigenciaMinima) : "—";

  return (
    <MarcoPaso paso={5} scrollRef={scroll} siguiente={{ texto: desde === "resumen" ? "Volver al resumen" : "Siguiente", onPress: siguiente }}>
      <Encabezado titulo="Póliza del premio" bajada="La póliza respalda que el ganador reciba su premio." />

      <Tarjeta variante="gris">
        <View style={estilos.fila}>
          <Icono nombre="check-circulo" tamano={20} />
          <Texto style={{ flex: 1 }}>
            Debe cubrir al menos el valor del premio: <Texto mono>{formatearPesos(valorPremio)}</Texto>.
          </Texto>
        </View>
        <View style={estilos.fila}>
          <Icono nombre="check-circulo" tamano={20} />
          <View style={{ flex: 1, gap: espacio[2] }}>
            <Texto>
              Debe estar vigente hasta el <Texto mono>{hasta}</Texto>, cuatro meses después del sorteo.
            </Texto>
            <ChipOrigenF5 origen="supuesto" />
          </View>
        </View>
      </Tarjeta>

      <View onLayout={registrar("opcion")} style={{ gap: espacio[3] }} accessibilityRole="radiogroup" accessibilityLabel="Elige una opción">
        <Texto nivel="h3">Elige una opción</Texto>
        <OpcionRadio
          marcada={opcion === "aliada"}
          titulo="Cotizar con la aseguradora aliada"
          detalle="La pagas aquí, junto con los derechos y la comisión."
          onPress={() => marcar("aliada")}
        />
        <OpcionRadio marcada={opcion === "propia"} titulo="Subir una póliza propia" detalle="Si ya tienes una que cumple el requisito." onPress={() => marcar("propia")} />
        {errores.opcion ? <ErrorCampo texto={errores.opcion} /> : null}
      </View>

      {opcion === "aliada" ? (
        cotizacion === "cotizando" ? (
          <Tarjeta style={{ borderColor: color.tinta }}>
            <View accessibilityLiveRegion="polite" style={{ gap: espacio[3] }}>
              <Texto tono="secundario">Cotizando con la aseguradora aliada…</Texto>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={{ gap: 6 }}>
                  <Esqueleto ancho={96} alto={12} />
                  <Esqueleto ancho="80%" alto={16} />
                </View>
              ))}
            </View>
          </Tarjeta>
        ) : cotizacion === "error" ? (
          <View style={estilos.avisoGris} accessibilityRole="alert">
            <Texto>No pudimos cotizar en este momento. Intenta de nuevo o sube una póliza propia.</Texto>
            <Boton texto="Intentar de nuevo" variante="secundario" onPress={() => marcar("aliada")} style={{ alignSelf: "flex-start" }} />
          </View>
        ) : (
          <Tarjeta style={{ borderColor: color.tinta }}>
            <Texto nivel="rotulo" mono>
              COTIZACIÓN
            </Texto>
            <Texto nivel="cuerpoFuerte">Aseguradora aliada</Texto>
            <FilaDato etiqueta="Tipo" valor="Póliza de cumplimiento para la entrega del premio" />
            <FilaDato etiqueta="Valor asegurado" valor={formatearPesos(valorPremio)} mono />
            <FilaDato etiqueta="Vigencia" valor={`Desde la expedición hasta el ${hasta}`} extra={<ChipOrigenF5 origen="supuesto" />} />
            <View style={{ gap: 4 }} accessible accessibilityLabel={`Prima, ${formatearPorcentaje(pct.valor)} del valor del premio: ${formatearPesos(prima)}`}>
              <View style={estilos.fila}>
                <Texto nivel="pie" tono="secundario">
                  Prima
                </Texto>
                <ChipOrigenF5 origen={pct.origen} />
              </View>
              <Texto nivel="pie" tono="secundario">
                {formatearPorcentaje(pct.valor)} del valor del premio
              </Texto>
              <Texto nivel="h3" mono>
                {formatearPesos(prima)}
              </Texto>
            </View>
            <Texto nivel="pie" tono="secundario">
              La aseguradora la expide cuando confirmemos tu pago. La prima no se devuelve.
            </Texto>
            <Enlace texto="Ver condiciones de la póliza" onPress={() => setCondiciones(true)} />
            {elegida ? (
              <View style={{ gap: espacio[2] }} accessibilityLiveRegion="polite">
                <Verificado texto="Elegiste esta póliza. La pagas en el resumen." verde={false} />
                <Boton
                  texto="Cambiar"
                  variante="texto"
                  style={{ alignSelf: "flex-start" }}
                  onPress={() => {
                    cambiarF5({ cotizacionElegida: false });
                    cambiar({ poliza: undefined });
                  }}
                />
              </View>
            ) : (
              <Boton texto="Elegir esta póliza" variante="secundario" bloque onPress={elegirAliada} />
            )}
          </Tarjeta>
        )
      ) : null}

      {opcion === "propia" ? (
        <View style={{ gap: espacio[5] }}>
          <View onLayout={registrar("pdf")} style={{ gap: espacio[2] }}>
            <Texto nivel="pie">Póliza en PDF</Texto>
            <CargaArchivo
              archivo={pdf}
              textoAgregar="Agregar póliza en PDF"
              ayuda={textoArchivosPermitidos("poliza")}
              nombreAccesible="póliza"
              onAgregar={() => void subirPdf()}
              onCambiar={() => void subirPdf()}
              onVer={() => undefined}
              onReintentar={() => void subirPdf()}
              onCancelar={() => cambiarF5((d) => ({ cargas: { ...d.cargas, poliza: undefined } }))}
              error={errores.pdf ?? null}
            />
            {pdf?.estado === "lista" ? (
              <Texto nivel="pie" tono="secundario">
                {textoArchivosPermitidos("poliza")}
              </Texto>
            ) : null}
          </View>
          <View onLayout={registrar("aseguradora")}>
            <Campo
              etiqueta="Aseguradora"
              placeholder="Aseguradora (marcador)"
              value={pp.aseguradora}
              onChangeText={(t) => {
                cambiarF5({ polizaPropia: { ...pp, aseguradora: t } });
                setErrores((e) => ({ ...e, aseguradora: undefined }));
              }}
              error={errores.aseguradora}
            />
          </View>
          <View onLayout={registrar("numero")}>
            <Campo
              etiqueta="Número de póliza"
              placeholder="000000"
              mono
              value={pp.numero}
              onChangeText={(t) => {
                cambiarPropia({ numero: t });
                setErrores((e) => ({ ...e, numero: undefined }));
              }}
              ayuda={pp.numero ? `Se muestra como «Póliza N.º ${pp.numero}».` : undefined}
              error={errores.numero}
            />
          </View>
          <View onLayout={registrar("valor")}>
            <Campo
              etiqueta="Valor asegurado"
              prefijo="$"
              mono
              keyboardType="number-pad"
              inputMode="numeric"
              value={valorTexto ?? (valorAsegurado ? agruparMiles(valorAsegurado) : "")}
              onChangeText={(t) => {
                const n = Number(t.replace(/\D/g, ""));
                setValorTexto(n ? agruparMiles(n) : "");
                cambiarPropia({ valor: n });
                setErrores((e) => ({ ...e, valor: undefined }));
              }}
              onBlur={() => {
                if (valorAsegurado && valorAsegurado < valorPremio) setErrores((e) => ({ ...e, valor: validarPropia().valor }));
              }}
              error={errores.valor}
            />
          </View>
          <View onLayout={registrar("vigencia")}>
            <CampoSeleccion
              etiqueta="Vigente hasta"
              valor={pp.vigenteHasta ? formatearFecha(pp.vigenteHasta) : null}
              vacio="DD/MM/AAAA"
              error={errores.vigencia}
              onPress={() => {
                setMes(mesDe(pp.vigenteHasta ?? vigenciaMinima ?? hoy));
                setHojaFecha(true);
              }}
            />
          </View>
          <View style={estilos.avisoGris}>
            <Texto nivel="pie">Revisamos la póliza con la aseguradora antes de autorizar la rifa. No pagas póliza en Clover.</Texto>
          </View>
        </View>
      ) : null}

      <Hoja visible={hojaFecha} onCerrar={() => setHojaFecha(false)} titulo="Vigente hasta">
        <Calendario
          mes={mes ?? mesDe(hoy)}
          onCambiarMes={setMes}
          estadoDia={(f) => (f > hoy ? { disponible: true } : { disponible: false, motivo: "ya pasó" })}
          elegida={pp.vigenteHasta}
          onElegir={(f) => {
            cambiarPropia({ vigente: f });
            setErrores((e) => ({ ...e, vigencia: undefined }));
            setHojaFecha(false);
          }}
          minimo={mesDe(hoy)}
        />
      </Hoja>

      <Hoja visible={condiciones} onCerrar={() => setCondiciones(false)} titulo="Condiciones de la póliza" accion={<Boton texto="Cerrar" variante="secundario" bloque onPress={() => setCondiciones(false)} />}>
        <Texto>Póliza de cumplimiento para la entrega del premio, expedida por la aseguradora aliada (marcador).</Texto>
        <Texto>
          Cubre <Texto mono>{formatearPesos(valorPremio)}</Texto> si el premio no se entrega al ganador, desde la expedición hasta el <Texto mono>{hasta}</Texto>.
        </Texto>
        <Texto nivel="pie" tono="secundario">
          Cotización simulada en el entorno de ensayo. Las condiciones reales las entrega la aseguradora.
        </Texto>
      </Hoja>
    </MarcoPaso>
  );
}

function OpcionRadio({ marcada, titulo, detalle, onPress }: { marcada: boolean; titulo: string; detalle: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: marcada }}
      accessibilityLabel={`${titulo}. ${detalle}`}
      style={[estilos.opcion, marcada && { borderColor: color.tinta, borderWidth: 2 }]}
    >
      <Radio marcado={marcada} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        <Texto nivel="pie" tono="secundario">
          {detalle}
        </Texto>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", gap: espacio[2], alignItems: "flex-start", flexWrap: "wrap" },
  opcion: { ...esquina.m, flexDirection: "row", alignItems: "center", gap: espacio[3], padding: espacio[4], borderWidth: 1, borderColor: claro.linea, minHeight: 72 },
  avisoGris: { ...esquina.m, gap: espacio[3], padding: espacio[4], backgroundColor: claro.superficie },
});
