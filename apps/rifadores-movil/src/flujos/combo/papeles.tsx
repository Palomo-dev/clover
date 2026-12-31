/** Los papeles de un premio del combo: las tarjetas y cómo se guardan. Las usan el asistente y la corrección. */
import type { ImagePickerAsset } from "expo-image-picker";
import { useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import {
  LARGO_CHASIS,
  datosDeFactura,
  resumenDeFactura,
  agruparMiles,
  conBarras,
  datosDelPapel,
  formatearPesos,
  papelCorto,
  papelDe,
  revisarPapeles,
  textoArchivosPermitidos,
  type DatosPapel,
  type ErroresPapel,
  type FalloPapel,
  type PapelPremio,
  type PremioCombo,
  type TipoPruebaPremio,
  notaDeSerial,
  serialPorEscribir,
  type LecturaSerial,
} from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import { Campo, Casilla, Logo, Texto, type NombreIcono } from "@/locales";
import { claro, color, espacio, esquina } from "@/tema";
import { archivoLista, nuevoIdArchivo, subir, type ArchivoLocal } from "@/flujos/f5/almacen";
import { Archivo, ErrorCampo, TarjetaDocumento, sinCortar } from "@/flujos/f5/componentes";
import { nombreDe, revisarFoto, useMedios } from "@/flujos/f5/medios";
import { elegirDocumento } from "@/flujos/f6/archivos";
import { IconoSorteo } from "@/flujos/f6/iconos-sorteo";
import { horaLocal } from "@/flujos/f5/datos";

type Papel = PapelPremio<ArchivoLocal>;
type Papeles = Partial<Record<TipoPruebaPremio, Papel>>;
export type PruebaParaMandar = { tipo: TipoPruebaPremio; archivo: string; datos?: DatosPapel };

const pesos = (t: string | undefined) => Number((t ?? "").replace(/\D/g, "")) || 0;
const noSirve = (a: ArchivoLocal) => a.estado.startsWith("error") || a.estado === "ilegible";
/** Lo que revisa el paquete no sabe de los estados del archivo en el celular. */
const paraRevisar = (x: Papel): PapelPremio<{ subiendo?: boolean; error?: string }> => ({
  ...x,
  archivo: x.archivo ? { subiendo: x.archivo.estado === "subiendo", ...(noSirve(x.archivo) ? { error: x.archivo.mensaje ?? "Ese archivo no sirve. Elige otro." } : {}) } : null,
});

/** Franja gris con lo que se sabe del papel. */
function Franja({ titulo, detalle }: { titulo: string; detalle: string }) {
  return (
    <View style={[esquina.chica, { flexDirection: "row", alignItems: "center", gap: espacio[3], padding: espacio[3], backgroundColor: claro.pagina }]}>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: color.estructura }}>
        <Logo variante="simbolo" negativo ancho={16} />
      </View>
      <View style={{ flex: 1 }}>
        <Texto nivel="pieFuerte">{sinCortar(titulo)}</Texto>
        <Texto nivel="rotulo" tono="secundario">
          {sinCortar(detalle)}
        </Texto>
      </View>
    </View>
  );
}

export function usePapeles({ rifaId, premio, titular, hoy, observado, mandar }: { rifaId: string; premio: PremioCombo; titular: string; hoy: string; observado?: TipoPruebaPremio; mandar: (p: PruebaParaMandar) => Promise<FalloPapel | null> }) {
  const repo = useRepositorio();
  /** La lectura del documento solo existe en el ejemplo: con la API no se dice que algo coincide si nadie lo leyó. */
  const conLectura = repo.origen === "ejemplo";
  const vehiculo = premio.tipo === "vehiculo";
  const [papeles, setPapeles] = useState<Papeles>(() =>
    Object.fromEntries(premio.pruebas.map((x) => [x.tipo, papelDe(x, premio, x.archivo ? archivoLista(conLectura ? x.archivo : x.nombre, 0, { referencia: x.archivo }) : null)])),
  );
  const ultimos = useRef(papeles);
  const [errores, setErrores] = useState<ErroresPapel>({});
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [serialLeido, setSerialLeido] = useState<LecturaSerial>(null);

  const poner = (t: TipoPruebaPremio, fn: (x: Papel) => Papel) => {
    const x = ultimos.current[t];
    if (!x) return;
    ultimos.current = { ...ultimos.current, [t]: { ...fn(x), cambio: true } };
    setPapeles(ultimos.current);
  };
  const limpiar = (...k: (keyof ErroresPapel)[]) => setErrores((e) => Object.fromEntries(Object.entries(e).filter(([c]) => !k.includes(c as keyof ErroresPapel))));

  const recibir = (t: TipoPruebaPremio, a: { nombre: string; uri: string; bytes?: number; tipo?: string | null }, mal?: { estado: ArchivoLocal["estado"]; mensaje: string } | null) => {
    limpiar(t);
    const base: ArchivoLocal = { id: nuevoIdArchivo(), nombre: a.nombre, bytes: a.bytes ?? 0, uri: a.uri, estado: mal?.estado ?? "subiendo", progreso: 0, ...(mal ? { mensaje: mal.mensaje } : {}) };
    poner(t, (x) => ({ ...x, archivo: base }));
    if (t === "serial") setSerialLeido(null);
    if (mal) return;
    subir(repo, t === "serial" ? "evidencia_foto" : "evidencia", base, a.tipo, (cambio) => {
      poner(t, (x) => (x.archivo?.id === base.id ? { ...x, archivo: { ...x.archivo, ...cambio, ...(cambio.estado === "lista" ? { subida: horaLocal() } : {}) } } : x));
      if (t === "serial" && cambio.estado === "lista" && cambio.referencia) void leerDeFoto(base.id, cambio.referencia);
    });
  };
  /** Lee el número en su foto y lo escribe si el campo está vacío. Es una ayuda: si no sale, no pasa nada. */
  const leerDeFoto = async (idArchivo: string, referencia: string) => {
    const sigue = () => ultimos.current.serial?.archivo?.id === idArchivo;
    if (conLectura || !sigue()) return;
    setSerialLeido("leyendo");
    const factura = ultimos.current.factura?.archivo?.referencia;
    const leido = await repo.leerSerial(rifaId, referencia, { premioId: premio.id, ...(factura ? { factura } : {}) }).catch(() => null);
    if (!sigue()) return;
    setSerialLeido(leido);
    const { serial } = serialPorEscribir(leido, { serial: ultimos.current.serial?.texto.numero ?? "", motor: "" });
    if (!serial) return;
    poner("serial", (x) => ({ ...x, texto: { ...x.texto, numero: serial } }));
    limpiar("numero");
  };
  const elegirPdf = async (t: TipoPruebaPremio) => {
    const r = await elegirDocumento("evidencia");
    if (!r) return;
    if ("error" in r) return setErrores((e) => ({ ...e, [t]: r.error }));
    recibir(t, r);
  };
  const medios = useMedios({
    titulo: vehiculo ? "Foto del chasis" : "Foto del serial",
    texto: "Para agregar la foto del número de tu premio.",
    libres: () => 1,
    alFallar: (m) => setErrores((e) => ({ ...e, serial: m })),
    alRecibir: ([x]: ImagePickerAsset[]) => {
      if (!x) return;
      const nombre = nombreDe(x, "foto");
      recibir("serial", { nombre, uri: x.uri, bytes: x.fileSize, tipo: x.mimeType }, revisarFoto(x, nombre, 1));
    },
  });

  /** Guarda lo que cambió. `true` si todo quedó. */
  const guardar = async (): Promise<boolean> => {
    const listos = Object.fromEntries(Object.entries(ultimos.current).map(([t, x]) => [t, paraRevisar(x)]));
    const e = revisarPapeles(premio, listos, conLectura ? null : hoy);
    setErrores(e);
    if (Object.keys(e).length) return false;
    setErrorServidor(null);
    for (const { tipo } of premio.pruebas) {
      const x = ultimos.current[tipo];
      if (!x?.cambio || x.archivo?.estado !== "lista") continue;
      const datos = datosDelPapel(tipo, x, premio);
      const fallo = await mandar({ tipo, archivo: x.archivo.referencia ?? x.archivo.nombre, ...(datos ? { datos } : {}) });
      if (fallo) {
        // Si el que no sirve es el archivo, queda en rojo con el motivo y sin referencia: hay que subir otro.
        if (fallo.de === "archivo") poner(tipo, (y) => (y.archivo ? { ...y, archivo: { ...y.archivo, estado: "ilegible", mensaje: fallo.texto, referencia: undefined } } : y));
        else if (fallo.de === "numero") setErrores({ numero: fallo.texto });
        else setErrorServidor(fallo.texto);
        return false;
      }
      ultimos.current = { ...ultimos.current, [tipo]: { ...x, cambio: false } };
      setPapeles(ultimos.current);
    }
    return true;
  };

  const porCambiar = (t: TipoPruebaPremio) => observado === t && !papeles[t]?.cambio;
  const guardada = (t: TipoPruebaPremio) => premio.pruebas.some((x) => x.tipo === t && x.lista) && !papeles[t]?.cambio && !porCambiar(t);
  const conArchivo = (t: TipoPruebaPremio) => {
    const a = papeles[t]?.archivo;
    return Boolean(a && !noSirve(a)) && !porCambiar(t);
  };

  const carga = (t: TipoPruebaPremio, texto: string, titulo?: string) => {
    const a = papeles[t]?.archivo ?? undefined;
    const elegir = () => (t === "serial" ? medios.abrir() : void elegirPdf(t));
    return (
      <Archivo
        archivo={a && porCambiar(t) ? { ...a, estado: "ilegible", mensaje: "Es el que te pedimos cambiar." } : a}
        textoAgregar={texto}
        ayuda={textoArchivosPermitidos(t === "serial" ? "evidencia_foto" : "evidencia")}
        nombreAccesible={papelCorto(premio, t)}
        tituloLista={titulo}
        onAgregar={elegir}
        onCambiar={premio.puedeEditar ? elegir : undefined}
        onCancelar={() => {
          poner(t, (x) => ({ ...x, archivo: null }));
          if (t === "serial") setSerialLeido(null);
        }}
        error={errores[t] ?? null}
      />
    );
  };
  const campo = (t: TipoPruebaPremio, clave: string, error: keyof ErroresPapel, etiqueta: string, extra: { ayuda?: string; placeholder?: string; pesos?: boolean; limpia?: (v: string) => string; largo?: number; numero?: boolean } = {}) => {
    const valor = papeles[t]?.texto[clave] ?? "";
    return (
      <Campo
        etiqueta={etiqueta}
        ayuda={extra.ayuda}
        placeholder={extra.placeholder}
        prefijo={extra.pesos ? "$" : undefined}
        maxLength={extra.largo ?? 60}
        autoCorrect={false}
        autoCapitalize={clave === "numero" ? "characters" : "sentences"}
        {...(extra.pesos || extra.numero ? { keyboardType: "number-pad" as const, inputMode: "numeric" as const } : {})}
        value={extra.pesos ? (pesos(valor) ? agruparMiles(pesos(valor)) : "") : valor}
        onChangeText={(v) => {
          poner(t, (x) => ({ ...x, texto: { ...x.texto, [clave]: extra.limpia ? extra.limpia(v) : v } }));
          limpiar(error);
        }}
        error={errores[error]}
        accesorio={
          extra.largo && clave === "numero" ? (
            <Texto nivel="rotulo" tono="secundario" accessibilityLabel={`${valor.length} de ${extra.largo} caracteres`}>
              {`${valor.length}/${extra.largo}`}
            </Texto>
          ) : undefined
        }
      />
    );
  };
  const tarjeta = (t: TipoPruebaPremio, icono: NombreIcono, titulo: string, detalle: string, hijos: ReactNode, dibujo?: ReactNode) =>
    papeles[t] ? (
      <TarjetaDocumento key={t} icono={icono} titulo={titulo} detalle={detalle} {...(dibujo ? { dibujo } : {})}>
        {hijos}
      </TarjetaDocumento>
    ) : null;

  const facturaLeida = guardada("factura") ? premio.pruebas.find((x) => x.tipo === "factura")?.leida : undefined;
  const deFactura = facturaLeida
    ? resumenDeFactura(
        datosDeFactura(facturaLeida, { titular, premio: premio.nombre, valorPremio: premio.valor, esMoto: vehiculo, serial: papeles.serial?.texto.numero ?? "", motor: "" }),
        facturaLeida.total ?? premio.valor,
        premio.valor,
      )
    : null;
  const avaluo = pesos(papeles.avaluo?.texto.valor);
  const tarjetas = (
    <>
      {tarjeta(
        "factura",
        "factura",
        "Factura de compra",
        `A nombre de ${titular}`,
        <>
          {carga("factura", "Subir PDF")}
          {conLectura && guardada("factura") ? <Franja titulo={vehiculo ? "Coinciden los 6 datos" : "Coinciden los 5 datos"} detalle={vehiculo ? "Nombre, NIT, modelo, valor, chasis y fecha" : "Nombre, NIT, artículo, valor y fecha"} /> : null}
          {deFactura ? <Franja {...deFactura} /> : null}
        </>,
      )}
      {tarjeta(
        "serial",
        "etiqueta",
        vehiculo ? "Número de chasis" : "Serial",
        "Como está grabado",
        <>
          {campo("serial", "numero", "numero", vehiculo ? "Chasis" : /celular/i.test(premio.categoria) ? "IMEI" : "Número de serie", {
            ...(vehiculo ? { largo: LARGO_CHASIS, placeholder: `${LARGO_CHASIS} caracteres` } : { placeholder: "Como sale en la factura" }),
            ayuda: notaDeSerial(serialLeido, papeles.serial?.texto.numero ?? ""),
            limpia: (v) => v.toUpperCase().replace(/[^0-9A-Z]/g, ""),
          })}
          {carga("serial", vehiculo ? "Agregar foto del chasis" : "Agregar foto del serial", vehiculo ? "Foto del chasis" : "Foto del serial")}
        </>,
        <IconoSorteo nombre="en-vivo" tamano={24} color={color.sobreEnergia} />,
      )}
      {tarjeta(
        "tradicion",
        "documento",
        "Certificado de tradición",
        "De los últimos 30 días",
        <>
          {carga("tradicion", "Subir PDF")}
          {guardada("tradicion") ? (
            <Franja titulo={conLectura ? "Está a nombre de tu empresa" : `Es del ${papeles.tradicion?.texto.fecha ?? ""}`} detalle={conLectura ? "Sin hipoteca ni embargos" : "Declaraste que no tiene hipoteca ni embargos"} />
          ) : conArchivo("tradicion") ? (
            <>
              {campo("tradicion", "fecha", "fecha-tradicion", "Fecha del certificado", { placeholder: "DD/MM/AAAA", largo: 10, limpia: conBarras, numero: true })}
              <Casilla
                marcada={papeles.tradicion?.limpio ?? false}
                error={errores.limpio}
                onCambiar={(v) => {
                  poner("tradicion", (x) => ({ ...x, limpio: v }));
                  limpiar("limpio");
                }}
              >
                Dice que no tiene hipoteca, embargos ni otra limitación.
              </Casilla>
            </>
          ) : null}
        </>,
      )}
      {tarjeta(
        "avaluo",
        "inicio",
        "Avalúo comercial",
        "Firmado por un avaluador inscrito",
        <>
          {carga("avaluo", "Subir PDF")}
          {guardada("avaluo") ? (
            <Franja titulo={`Dice ${formatearPesos(avaluo)}`} detalle={avaluo === premio.valor ? "Igual al valor que escribiste" : `Escribiste ${formatearPesos(premio.valor)}: deben ser iguales`} />
          ) : conArchivo("avaluo") ? (
            <>
              {campo("avaluo", "fecha", "fecha-avaluo", "Fecha del avalúo", { placeholder: "DD/MM/AAAA", largo: 10, limpia: conBarras, numero: true })}
              {campo("avaluo", "valor", "valor", "Valor que dice", { pesos: true })}
              {campo("avaluo", "registro", "registro", "Registro del avaluador", { ayuda: "El número del Registro Abierto de Avaluadores, junto a la firma." })}
            </>
          ) : null}
        </>,
      )}
      {tarjeta(
        "paz_y_salvo",
        "factura",
        "Paz y salvo",
        premio.datos?.sin_administracion ? "Del impuesto predial" : "De administración y del impuesto predial",
        <>
          {carga("paz_y_salvo", "Subir PDF")}
          {conArchivo("paz_y_salvo") && !guardada("paz_y_salvo") && !premio.datos?.sin_administracion ? (
            <View>
              <Texto nivel="pieFuerte">De qué es</Texto>
              {(
                [
                  ["administracion", "De administración"],
                  ["predial", "Del impuesto predial"],
                ] as const
              ).map(([k, t]) => (
                <Casilla
                  key={k}
                  marcada={papeles.paz_y_salvo?.cubre.includes(k) ?? false}
                  onCambiar={(v) => {
                    poner("paz_y_salvo", (x) => ({ ...x, cubre: v ? [...x.cubre, k] : x.cubre.filter((y) => y !== k) }));
                    limpiar("cubre");
                  }}
                >
                  {t}
                </Casilla>
              ))}
              {errores.cubre ? <ErrorCampo texto={errores.cubre} /> : null}
              <Texto nivel="pie" tono="secundario">
                Si vienen en archivos distintos, guarda uno y después sube el otro.
              </Texto>
            </View>
          ) : null}
        </>,
      )}
      {errorServidor ? <ErrorCampo texto={errorServidor} /> : null}
      {Object.keys(errores).length ? <ErrorCampo texto="Revisa lo que está marcado antes de guardar." /> : null}
      {medios.nodo}
    </>
  );
  return { tarjetas, guardar, cambio: Object.values(papeles).some((x) => x.cambio && x.archivo) };
}
