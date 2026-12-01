/**
 * C16 · Abrir un reclamo (`/reclamo/nuevo?tipo=entrega&boletoId=…`). Tipo (obligatorio), rifa
 * relacionada (opcional), qué pasó (20 a 1.000 caracteres) y hasta 3 adjuntos. Si hay texto
 * escrito, salir pide confirmación. Envía con `abrirReclamo`.
 */
import { fecha, miles, numeroBoleto } from "@clover/datos-compradores";
import type * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  Aviso,
  Boton,
  Cabecera,
  Campo,
  Chip,
  Desplazable,
  Dialogo,
  Estado,
  Fila,
  FilaChips,
  Hoja,
  Icono,
  Pantalla,
  PieFijo,
  Texto,
  useAtrasAndroid,
  useTema,
} from "@/locales";
import { espacio } from "@/tema";
import { ListaDatos, ZonaCarga } from "./comun/componentes";
import { HojaArchivo, errorArchivo } from "./comun/HojaArchivo";
import { pesoArchivo } from "./comun/texto";

export const TIPOS_RECLAMO = ["Pago o cobro", "Mi boleto", "Sorteo o resultado", "Entrega del premio", "Mi cuenta", "Otro"] as const;
const PRESELECCION: Record<string, (typeof TIPOS_RECLAMO)[number]> = { entrega: "Entrega del premio", cuenta: "Mi cuenta", pago: "Pago o cobro", boleto: "Mi boleto", sorteo: "Sorteo o resultado" };
const MINIMO = 20;
const MAXIMO = 1000;
const MAX_ADJUNTOS = 3;

type Opcion = { boletoId: string; rifaId: string; texto: string };

export default function C16Reclamo() {
  const { tipo: tipoParam, boletoId } = useLocalSearchParams<{ tipo?: string; boletoId?: string }>();
  const repo = useRepositorio();
  const carga = useCarga(async (r) => {
    const [boletos, cuenta] = await Promise.all([r.boletos().catch(() => []), r.cuenta().catch(() => null)]);
    const opciones: Opcion[] = boletos.map((b) => ({ boletoId: b.boleto.id, rifaId: b.rifa.id, texto: `${b.rifa.nombre} · ${numeroBoleto(b.boleto.numero, b.rifa.cifras)}` }));
    return { opciones, correo: cuenta?.comprador.correo ?? null };
  });
  const [tipo, setTipo] = useState<string | null>(tipoParam ? (PRESELECCION[tipoParam] ?? null) : null);
  const [rifa, setRifa] = useState<string | null | undefined>(undefined);
  const [texto, setTexto] = useState("");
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
  const conTexto = texto.trim().length > 0;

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
      const { id } = await repo.abrirReclamo(tipo, texto.trim(), rifaElegida?.rifaId);
      const cuenta = await repo.cuenta().catch(() => null);
      setEnviado({ id, antes: cuenta?.reclamos.find((r) => r.id === id)?.respuestaAntesDe });
    } catch {
      setErrorEnvio(true);
    } finally {
      setEnviando(false);
    }
  }

  function agregar(asset: ImagePicker.ImagePickerAsset) {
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
          <Estado
            icono="verificado"
            titulo="Recibimos tu reclamo"
            texto={`Tu número es ${enviado.id}. Te respondemos${correo ? ` a ${correo}` : ""} en máximo 15 días hábiles${enviado.antes ? `, antes del ${fecha(enviado.antes)}` : ""}.`}
            accion={{ texto: "Volver a Cuenta y soporte", onPress: () => router.replace("/perfil/cuenta") }}
          />
        </Desplazable>
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <Cabecera titulo="Abrir un reclamo" onAtras={intentarCerrar} iconoAtras="cerrar" etiquetaAtras="Cerrar" />
      <Desplazable contentContainerStyle={{ paddingTop: espacio[2] }}>
        <Texto>Cuéntanos qué pasó. Te respondemos por correo y aquí en máximo 15 días hábiles.</Texto>

        <View style={{ gap: espacio[2] }}>
          <Texto nivel="pieFuerte">Tipo de reclamo</Texto>
          <FilaChips>
            {TIPOS_RECLAMO.map((t) => (
              <Chip key={t} activo={tipo === t} onPress={() => setTipo(t)}>
                {t}
              </Chip>
            ))}
          </FilaChips>
          {tocado && !tipo ? (
            <Texto nivel="pieFuerte" tono="error" accessibilityLiveRegion="polite">
              Elige el tipo de reclamo.
            </Texto>
          ) : null}
        </View>

        <CampoSeleccion etiqueta="Rifa relacionada (opcional)" valor={rifaElegida?.texto ?? "Ninguna"} onPress={() => setHoja("rifa")} />

        <View style={{ gap: 4 }}>
          <Campo
            etiqueta="Qué pasó"
            multilinea
            placeholder="Describe el problema con fechas y montos si los tienes."
            value={texto}
            onChangeText={(t) => setTexto(t.slice(0, MAXIMO))}
            onBlur={() => setTocado(true)}
            maxLength={MAXIMO}
            error={tocado && largo < MINIMO ? "Cuéntanos un poco más: escribe al menos 20 caracteres." : null}
            testID="campo-que-paso"
          />
          <Texto nivel="datoPie" tono="2" alineacion="right">{`${miles(texto.length)} / ${miles(MAXIMO)}`}</Texto>
        </View>

        <View style={{ gap: espacio[2] }}>
          <Texto nivel="pieFuerte">Adjuntos (opcional)</Texto>
          {adjuntos.map((a, i) => (
            <FilaAdjunto key={`${a.uri}-${i}`} nombre={a.nombre} peso={a.peso} onQuitar={() => setAdjuntos((l) => l.filter((_, j) => j !== i))} />
          ))}
          {adjuntos.length < MAX_ADJUNTOS ? (
            <ZonaCarga titulo="Agregar archivo" ayuda="Hasta 3 archivos · PDF, JPG o PNG · máximo 10 MB cada uno" onPress={() => setHoja("archivo")} />
          ) : null}
          {errorAdjunto ? (
            <Texto nivel="pieFuerte" tono="error" accessibilityLiveRegion="polite">
              {errorAdjunto}
            </Texto>
          ) : null}
        </View>

        {carga.estado === "listo" && carga.datos.correo ? <ListaDatos filas={[{ rotulo: "Te respondemos a", valor: carga.datos.correo }]} /> : null}
        {errorEnvio ? <Aviso tono="alerta">No pudimos enviar tu reclamo. Tu texto sigue aquí; intenta de nuevo.</Aviso> : null}
      </Desplazable>

      <PieFijo>
        <Boton bloque deshabilitado={!valido} cargando={enviando} onPress={() => void enviar()} testID="enviar-reclamo">
          Enviar el reclamo
        </Boton>
      </PieFijo>

      <Hoja visible={hoja === "rifa"} onCerrar={() => setHoja("nada")} titulo="Rifa relacionada">
        <View>
          {opciones.map((o) => (
            <Fila
              key={o.boletoId}
              titulo={o.texto}
              derecha={rifaElegida?.boletoId === o.boletoId ? <Icono nombre="check" tamano={20} /> : null}
              onPress={() => {
                setRifa(o.boletoId);
                setHoja("nada");
              }}
            />
          ))}
          <Fila
            titulo="Ninguna"
            derecha={!rifaElegida ? <Icono nombre="check" tamano={20} /> : null}
            onPress={() => {
              setRifa(null);
              setHoja("nada");
            }}
            linea={false}
          />
        </View>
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

/** Campo de selección (nuevo): abre una Hoja inferior con opciones de selección única. */
function CampoSeleccion({ etiqueta, valor, onPress }: { etiqueta: string; valor: string; onPress: () => void }) {
  const tema = useTema();
  return (
    <View style={{ gap: 6 }}>
      <Texto nivel="pieFuerte">{etiqueta}</Texto>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta}: ${valor}`}
        style={{ minHeight: 48, borderWidth: 1, borderColor: tema.lineaControl, borderRadius: 8, paddingHorizontal: espacio[4], flexDirection: "row", alignItems: "center", gap: espacio[2] }}
      >
        <Texto style={{ flex: 1 }} numberOfLines={1}>
          {valor}
        </Texto>
        <Icono nombre="abajo" tamano={20} color={tema.texto2} />
      </Pressable>
    </View>
  );
}

function FilaAdjunto({ nombre, peso, onQuitar }: { nombre: string; peso?: number; onQuitar: () => void }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[2], borderBottomWidth: 1, borderBottomColor: tema.linea }}>
      <Icono nombre="documento" tamano={20} />
      <View style={{ flex: 1 }}>
        <Texto numberOfLines={1}>{nombre}</Texto>
        {peso ? <Texto nivel="datoPie" tono="2">{pesoArchivo(peso)}</Texto> : null}
      </View>
      <Boton variante="texto" onPress={onQuitar} etiqueta={`Quitar ${nombre}`}>
        Quitar
      </Boton>
    </View>
  );
}
