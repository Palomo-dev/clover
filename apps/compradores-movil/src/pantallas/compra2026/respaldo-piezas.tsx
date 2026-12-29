/**
 * Respaldo de entrega Clover: el certificado y lo que responde el verificador (tableros Respaldo y RespaldoReal*).
 * Nunca se llama seguro ni póliza: es un compromiso de Clover S.A.S.
 */
import { enlaceRespaldo, ErrorDatos, estadoRespaldo, fecha, pesos, RESPALDO_NO_ES_SEGURO, respuestaRespaldo, type RepositorioCompradores, type RespaldoPublico, type Rifa } from "@clover/datos-compradores";
import { Bloque, InsigniaVerificado } from "@clover/ui-movil";
import { router } from "expo-router";
import { Share, View } from "react-native";
import { Datos, Icono, Texto, type NombreIcono } from "@/locales";
import { color, esquina, espacio, mono } from "@/tema";
import { FilaDeRifa } from "../comun/rifa";
import { Centrado, Pastilla } from "../cuenta/piezas";

/** `null` si ese código no es de Clover; los demás errores siguen su camino. */
export async function buscarRespaldo(repo: RepositorioCompradores, codigo: string): Promise<RespaldoPublico | null> {
  try {
    return await repo.respaldo(codigo);
  } catch (e) {
    if (e instanceof ErrorDatos && e.codigo === "no_encontrado") return null;
    throw e;
  }
}

export async function compartirRespaldo(r: RespaldoPublico): Promise<void> {
  const url = `https://${enlaceRespaldo(r)}`;
  try {
    await Share.share({ title: `Respaldo de entrega ${r.codigo}`, message: `Respaldo de entrega ${r.codigo} de Clover: ${r.rifa.premio}. ${url}`, url });
  } catch {
    /* Cerró la hoja del sistema: no hay nada que avisar. */
  }
}

const TONO: Record<RespaldoPublico["estado"], "pino" | "negro" | "menta"> = { activo: "pino", en_uso: "negro", cerrado: "menta", anulado: "negro" };

function Dato({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View accessible accessibilityLabel={`${rotulo}: ${valor}`} style={{ flex: 1 }}>
      <Texto nivel="rotulo" tono="verde">
        {rotulo}
      </Texto>
      <Texto nivel="h3">{valor.replace(/(\S)-(?=\S)/g, "$1-\u2060")}</Texto>
    </View>
  );
}

/** El certificado: sello, estado, código grande y lo que cubre. */
export function Certificado({ r }: { r: RespaldoPublico }) {
  const tono = TONO[r.estado];
  return (
    <Bloque tono={tono} style={{ gap: espacio[2] }} testID="certificado">
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <InsigniaVerificado tamano={40} decorativo />
        <Pastilla texto={estadoRespaldo(r)} clara={tono !== "menta"} />
      </View>
      <View accessible accessibilityRole="header" accessibilityLabel={`Respaldo de entrega Clover ${r.codigo}`} style={{ marginTop: espacio[3] }}>
        <Texto nivel="pieFuerte" tono="verde">
          Respaldo de entrega Clover
        </Texto>
        <Texto adjustsFontSizeToFit numberOfLines={1} style={{ ...mono, fontSize: 46, lineHeight: 52, letterSpacing: -1.8 }}>
          {r.codigo}
        </Texto>
      </View>
      <View style={{ flexDirection: "row", gap: espacio[4] }}>
        <Dato rotulo="Premio" valor={r.rifa.premio} />
        <Dato rotulo="Cubre hasta" valor={pesos(r.cubreHasta)} />
      </View>
    </Bloque>
  );
}

const CAJA: Record<RespaldoPublico["estado"], { icono: NombreIcono; fondo: string; tinta: string }> = {
  activo: { icono: "check", fondo: color.protagonista, tinta: color.sobreProtagonista },
  en_uso: { icono: "verificado", fondo: color.estructura, tinta: color.protagonista },
  cerrado: { icono: "check", fondo: color.energia, tinta: color.sobreEnergia },
  anulado: { icono: "cerrar", fondo: color.estructura, tinta: color.lienzo },
};

/** La respuesta del verificador para un respaldo que existe. */
export function RespaldoReal({ r, rifa, consultado }: { r: RespaldoPublico; rifa: Rifa | null; consultado: Date }) {
  const c = CAJA[r.estado];
  const { titulo, texto } = respuestaRespaldo(r, consultado);
  return (
    <>
      <View accessible accessibilityRole="header" accessibilityLiveRegion="polite" accessibilityLabel={`${titulo}. ${texto}`} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={[{ width: 64, height: 64, alignItems: "center", justifyContent: "center", backgroundColor: c.fondo }, esquina.chica]}>
          <Icono nombre={c.icono} tamano={24} color={c.tinta} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Texto nivel="h2" style={{ fontSize: 26, lineHeight: 29 }}>
            {titulo}
          </Texto>
          <Texto nivel="pie" tono="2">
            {texto}
          </Texto>
        </View>
      </View>
      <Certificado r={r} />
      <FilaDeRifa rifa={rifa ?? { nombre: r.rifa.premio, categoria: "Hogar", portada: undefined }} detalle={r.rifador} onPress={() => router.push(`/rifa/${r.rifa.id}`)}>
        <Datos
          pares={[
            ...(r.estado === "activo" || !r.fechaSorteo ? [{ rotulo: "Emitido", valor: fecha(r.emitido) }] : []),
            ...(r.fechaSorteo ? [{ rotulo: "Sorteo", valor: fecha(r.fechaSorteo) }] : []),
            ...(r.estado === "en_uso" && r.enUsoDesde ? [{ rotulo: "En uso desde", valor: fecha(r.enUsoDesde) }] : []),
            ...(r.estado === "cerrado" && r.entregadoEn ? [{ rotulo: "Entregado", valor: fecha(r.entregadoEn) }] : []),
            ...(r.estado === "cerrado" && !r.entregadoEn && r.cerradoEn ? [{ rotulo: "Cerrado", valor: fecha(r.cerradoEn) }] : []),
          ]}
        />
      </FilaDeRifa>
      <Texto nivel="rotulo" tono="2">
        {RESPALDO_NO_ES_SEGURO}
      </Texto>
    </>
  );
}

/** Un código que no es de Clover: que no le paguen a quien lo mostró. */
export function RespaldoNoExiste({ codigo, onOtro }: { codigo: string; onOtro: () => void }) {
  return (
    <Centrado
      icono="alerta"
      tono="ambar"
      titulo="Ese respaldo no existe"
      texto={`El código ${codigo} no es de Clover. Si alguien te lo mostró para venderte, no le pagues.`}
      acciones={[
        { texto: "Reportarlo", onPress: () => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "venta" } }) },
        { texto: "Escribirlo de nuevo", onPress: onOtro },
      ]}
    />
  );
}
