/**
 * C16 · Abrir un reclamo (`/reclamo/nuevo?tipo=entrega&boletoId=…`). Tipo (obligatorio), rifa
 * relacionada (opcional), qué pasó (20 a 1.000 caracteres) y hasta 3 adjuntos. Si hay texto
 * escrito, salir pide confirmación. Envía con `abrirReclamo`.
 */
import { fecha, miles, numeroBoleto } from "@clover/datos-compradores";
import { CargaArchivo } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  Aviso,
  Boton,
  Cabecera,
  Campo,
  Chip,
  Desplazable,
  Dialogo,
  Dock,
  Fila,
  Grupo,
  Hoja,
  Icono,
  Pantalla,
  Seccion,
  Texto,
  TituloGrande,
  useAtrasAndroid,
} from "@/locales";
import { espacio } from "@/tema";
import { MensajePaso } from "./comun/componentes";
import { HojaArchivo, errorArchivo, type ArchivoElegido } from "./comun/HojaArchivo";
import { pesoArchivo } from "./comun/texto";

export const TIPOS_RECLAMO = ["Pago o cobro", "Mi boleto", "Sorteo o resultado", "Entrega del premio", "Mi cuenta", "Otro"] as const;
const PRESELECCION: Record<string, (typeof TIPOS_RECLAMO)[number]> = { entrega: "Entrega del premio", cuenta: "Mi cuenta", pago: "Pago o cobro", boleto: "Mi boleto", sorteo: "Sorteo o resultado", venta: "Otro", regalo: "Otro" };
const MINIMO = 20;
const MAXIMO = 1000;
const MAX_ADJUNTOS = 3;

type Opcion = { boletoId: string; rifaId: string; texto: string };

export default function C16Reclamo() {
  const { tipo: tipoParam, boletoId, texto: inicial = "" } = useLocalSearchParams<{ tipo?: string; boletoId?: string; texto?: string }>();
  const repo = useRepositorio();
  const carga = useCarga(async (r) => {
    const [boletos, cuenta] = await Promise.all([r.boletos().catch(() => []), r.cuenta().catch(() => null)]);
    const opciones: Opcion[] = boletos.map((b) => ({ boletoId: b.boleto.id, rifaId: b.rifa.id, texto: `${b.rifa.nombre} · ${numeroBoleto(b.boleto.numero, b.rifa.cifras)}` }));
    return { opciones, correo: cuenta?.comprador.correo ?? null };
  });
  const [tipo, setTipo] = useState<string | null>(tipoParam ? (PRESELECCION[tipoParam] ?? null) : null);
  const [rifa, setRifa] = useState<string | null | undefined>(undefined);
  const [texto, setTexto] = useState(inicial);
  const [tocado, setTocado] = useState(false);
  const [adjuntos, setAdjuntos] = useState<{ nombre: string; peso?: number; uri: string }[]>([]);
  const [errorAdjunto, setErrorAdjunto] = useState<string | null>(null);
  const [hoja, setHoja] = useState<"nada" | "rifa" | "archivo">("nada");
  const [salir, setSalir] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState(false);
  const [enviado, setEnviado] = useState<{ id: string; antes?: string } | null>(null);

  const opciones = carga.estado === "listo" ? carga.datos.opciones : [];
  // Preselección desde C12 o C14: la rifa del boleto.
  const rifaElegida = rifa === undefined ? (opciones.find((o) => o.boletoId === boletoId) ?? null) : (opciones.find((o) => o.boletoId === rifa) ?? null);
  const largo = texto.trim().length;
  const valido = tipo !== null && largo >= MINIMO && largo <= MAXIMO;
  const conTexto = texto.trim().length > 0 && texto !== inicial;

  const cerrar = () => (router.canGoBack() ? router.back() : router.replace("/perfil/cuenta"));
  const intentarCerrar = () => (conTexto && !enviado ? setSalir(true) : cerrar());
  useAtrasAndroid(() => {
    if (conTexto && !enviado) {
      setSalir(true);
      return true;
    }
    return false;
  });

  async function enviar() {
    if (!tipo || !valido) return;
    setEnviando(true);
    setErrorEnvio(false);
    try {
      const { id } = await repo.abrirReclamo(tipo, texto.trim(), rifaElegida?.rifaId, adjuntos.map((a) => ({ uri: a.uri, nombre: a.nombre })));
      const cuenta = await repo.cuenta().catch(() => null);
      setEnviado({ id, antes: cuenta?.reclamos.find((r) => r.id === id)?.respuestaAntesDe });
    } catch {
      setErrorEnvio(true);
    } finally {
      setEnviando(false);
    }
  }

  function agregar(asset: ArchivoElegido) {
    const error = errorArchivo(asset, { formato: "Ese formato no sirve. Sube un PDF, JPG o PNG.", peso: "El archivo pesa más de 10 MB." });
    if (error) return setErrorAdjunto(error);
    setErrorAdjunto(null);
    setAdjuntos((a) => [...a, { nombre: asset.fileName ?? `adjunto-${a.length + 1}.jpg`, peso: asset.fileSize, uri: asset.uri }].slice(0, MAX_ADJUNTOS));
  }

  if (enviado) {
    const correo = carga.estado === "listo" ? carga.datos.correo : null;
    return (
      <Pantalla>
        <Cabecera onAtras={cerrar} iconoAtras="cerrar" etiquetaAtras="Cerrar" />
        <Desplazable>
          <MensajePaso
            icono="check"
            titulo="Recibimos tu reclamo"
            texto={`Es el ${enviado.id}. Te respondemos${enviado.antes ? ` antes del ${fecha(enviado.antes)}` : " en máximo 15 días hábiles"}${correo ? ` y te avisamos a ${correo}` : ""}.`}
          >
            <Boton bloque onPress={() => router.replace(`/reclamo/${encodeURIComponent(enviado.id)}`)}>
              Ver mi reclamo
            </Boton>
            <Boton bloque variante="secundario" onPress={cerrar}>
              Volver
            </Boton>
          </MensajePaso>
        </Desplazable>
      </Pantalla>
    );
  }

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Abrir un reclamo" onAtras={intentarCerrar} iconoAtras="cerrar" etiquetaAtras="Cerrar" />
      <Desplazable>
        <TituloGrande detalle="Te respondemos en máximo 15 días hábiles.">¿Qué pasó?</TituloGrande>

        <View style={{ gap: espacio[2] }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }} accessibilityLabel="Tipo de reclamo">
            {TIPOS_RECLAMO.map((v) => (
              <Chip key={v} activo={tipo === v} onPress={() => setTipo(v)}>
                {v}
              </Chip>
            ))}
          </View>
          {tocado && !tipo ? (
            <Texto nivel="pieFuerte" tono="error" accessibilityLiveRegion="polite">
              Elige de qué se trata.
            </Texto>
          ) : null}
        </View>

        <Grupo>
          <Fila
            icono="boleto"
            titulo="Rifa o boleto"
            detalle={rifaElegida?.texto ?? "Ninguno (opcional)"}
            etiqueta={`Rifa relacionada (opcional): ${rifaElegida?.texto ?? "Ninguna"}`}
            onPress={() => setHoja("rifa")}
            linea={false}
          />
        </Grupo>

        <View style={{ gap: 4 }}>
          <Campo
            etiqueta="Cuéntanos"
            multilinea
            placeholder="Con fechas y valores, si los tienes."
            ayuda="No escribas claves ni números de tarjeta."
            value={texto}
            onChangeText={(v) => setTexto(v.slice(0, MAXIMO))}
            onBlur={() => setTocado(true)}
            maxLength={MAXIMO}
            error={tocado && largo < MINIMO ? "Cuéntanos un poco más: escribe al menos 20 caracteres." : null}
            testID="campo-que-paso"
          />
          <Texto nivel="datoPie" tono="2" alineacion="right">{`${miles(texto.length)} de ${miles(MAXIMO)}`}</Texto>
        </View>

        <Seccion titulo="Soportes (opcional)">
          {adjuntos.map((a, i) => (
            <CargaArchivo
              key={`${a.uri}-${i}`}
              titulo="Soporte"
              estado="listo"
              icono="documento"
              nombreArchivo={a.nombre}
              detalleArchivo={a.peso ? pesoArchivo(a.peso) : undefined}
              alElegir={() => setHoja("archivo")}
              alEliminar={() => setAdjuntos((l) => l.filter((_, j) => j !== i))}
            />
          ))}
          {adjuntos.length < MAX_ADJUNTOS ? (
            <CargaArchivo
              titulo="Agrega una foto o un PDF"
              ayuda="Hasta 3 archivos JPG, PNG o PDF de 10 MB."
              icono="adjuntar"
              textoAccion="Agregar archivo"
              iconoAccion="subir"
              estado={errorAdjunto ? "error" : "vacio"}
              error={errorAdjunto ?? undefined}
              alElegir={() => setHoja("archivo")}
            />
          ) : null}
        </Seccion>

        {errorEnvio ? <Aviso tono="alerta">No pudimos enviar tu reclamo. Tu texto sigue aquí; intenta de nuevo.</Aviso> : null}
      </Desplazable>

      <Dock>
        <Boton deshabilitado={!valido} cargando={enviando} onPress={() => void enviar()} testID="enviar-reclamo">
          Enviar reclamo
        </Boton>
      </Dock>

      <Hoja visible={hoja === "rifa"} onCerrar={() => setHoja("nada")} titulo="Rifa o boleto">
        <Grupo>
          {opciones.map((o) => (
            <Fila
              key={o.boletoId}
              titulo={o.texto}
              sinFlecha
              derecha={rifaElegida?.boletoId === o.boletoId ? <Icono nombre="check" tamano={20} /> : null}
              onPress={() => {
                setRifa(o.boletoId);
                setHoja("nada");
              }}
            />
          ))}
          <Fila
            titulo="Ninguno"
            sinFlecha
            derecha={!rifaElegida ? <Icono nombre="check" tamano={20} /> : null}
            onPress={() => {
              setRifa(null);
              setHoja("nada");
            }}
            linea={false}
          />
        </Grupo>
      </Hoja>

      <HojaArchivo visible={hoja === "archivo"} titulo="Agregar archivo" onCerrar={() => setHoja("nada")} onElegido={agregar} />

      <Dialogo
        visible={salir}
        titulo="¿Salir sin enviar?"
        texto="Lo que escribiste se borra."
        confirmar={{ texto: "Seguir escribiendo", onPress: () => setSalir(false) }}
        cancelar={{
          texto: "Salir",
          onPress: () => {
            setSalir(false);
            cerrar();
          },
        }}
      />
    </Pantalla>
  );
}
