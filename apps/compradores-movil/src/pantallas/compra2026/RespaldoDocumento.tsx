/** El documento del respaldo (tablero RespaldoPdf): la misma hoja que se descarga, con su QR. */
import { enlaceRespaldo, estadoRespaldo, fecha, pesos, RESPALDO_NO_ES_SEGURO } from "@clover/datos-compradores";
import { FRASE_SIN_AUTORIZACION, Logo } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useDocumento } from "@/datos/documentos";
import { useCarga } from "@/datos/repositorio";
import { Boton, BotonIcono, Datos, Texto } from "@/locales";
import { color, esquina, espacio, sombra } from "@/tema";
import { Esperando, MarcoCuenta, NoCargo } from "../cuenta/piezas";
import { QrEnlace } from "./caso-piezas";
import { buscarRespaldo, compartirRespaldo, RespaldoNoExiste } from "./respaldo-piezas";

export default function RespaldoDocumento() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const abrirDocumento = useDocumento();
  const [bajando, setBajando] = useState(false);
  const carga = useCarga((repo) => buscarRespaldo(repo, codigo), [codigo]);
  const r = carga.estado === "listo" ? carga.datos : undefined;
  const descargar = async () => {
    if (!r) return;
    setBajando(true);
    await abrirDocumento(r.documento ?? `/respaldos/${encodeURIComponent(r.codigo)}/documento.pdf`);
    setBajando(false);
  };
  return (
    <MarcoCuenta
      titulo={`${r?.codigo ?? codigo}.pdf`}
      respaldo={`/respaldo/${codigo}`}
      centrada={carga.estado === "error" || r === null}
      acciones={r ? <BotonIcono variante="relleno" icono="compartir" etiqueta="Compartir" onPress={() => void compartirRespaldo(r)} /> : undefined}
      pie={
        r ? (
          <Boton bloque grande icono="descargar" cargando={bajando} onPress={() => void descargar()}>
            Descargar
          </Boton>
        ) : undefined
      }
      testID="respaldo-documento"
    >
      {carga.estado === "error" ? (
        <NoCargo titulo="No pudimos cargar el documento" onReintentar={carga.reintentar} />
      ) : r === undefined ? (
        <Esperando etiqueta="Cargando el documento" altos={[560]} />
      ) : r === null ? (
        <RespaldoNoExiste codigo={codigo} onOtro={() => router.replace("/verificar")} />
      ) : (
        <View style={[{ gap: espacio[4], padding: espacio[5], backgroundColor: color.lienzo }, esquina.bloque, sombra.tarjeta]}>
          <View style={{ marginBottom: espacio[3] }}>
            <Logo alto={26} />
          </View>
          <View style={{ gap: 2 }}>
            <Texto nivel="h2" accessibilityRole="header">
              Respaldo de entrega
            </Texto>
            <Texto nivel="pie">{r.texto}</Texto>
          </View>
          <Datos
            pares={[
              { rotulo: "Código", valor: r.codigo },
              { rotulo: "Emitido", valor: fecha(r.emitido) },
              { rotulo: "Premio", valor: r.rifa.premio },
              { rotulo: "Cubre hasta", valor: pesos(r.cubreHasta) },
              { rotulo: "Rifador", valor: r.rifador },
              { rotulo: "Estado", valor: estadoRespaldo(r) },
            ]}
          />
          {r.rifa.premios.length > 1 ? <Texto nivel="pie">{`Los ${r.rifa.premios.length} premios: ${r.rifa.premios.join(" · ")}`}</Texto> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
            <View style={[{ overflow: "hidden", borderRadius: 20 }, sombra.tarjeta]}>
              <QrEnlace enlace={`https://${enlaceRespaldo(r)}`} />
            </View>
            <Texto nivel="rotulo" tono="2" style={{ flex: 1 }}>{`Escanéalo para comprobar que sigue activo, o entra a ${enlaceRespaldo(r)}`}</Texto>
          </View>
          <Texto nivel="rotulo" tono="2">
            {r.aviso || `${RESPALDO_NO_ES_SEGURO} ${FRASE_SIN_AUTORIZACION}`}
          </Texto>
        </View>
      )}
    </MarcoCuenta>
  );
}
