/** «Quién respalda la entrega» de un combo: responde Clover hasta el tope; más arriba, la póliza de una aseguradora. */
import { router } from "expo-router";
import { View } from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { enMayuscula, formatearPesos, nombreCorto, plazosDe, unir } from "@clover/datos-rifadores";
import { useCarga } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { AvisoSinRed, Bloque, Boton, Enlace, Esqueleto, Icono, Separador, Tarjeta, Texto } from "@/locales";
import { color, espacio } from "@/tema";
import { Encabezado, MarcoPaso, sinCortar } from "@/flujos/f5/componentes";
import { MosaicoCombo } from "./piezas";

export function GarantiaCombo({ desde }: { desde?: string }) {
  const { borrador, cambiar, guardar } = useBorrador();
  const b = borrador;
  const premios = b?.combo?.premios ?? [];
  const suma = b?.combo?.suma ?? 0;
  const respaldo = useCarga(async (r) => (b?.id && suma ? r.obtenerRespaldo(b.id) : null), [b?.id, suma]);
  const r = respaldo.datos;
  const tope = r?.tope ?? 0;
  const pasa = Boolean(r?.topeSuperado && !r.cumple);
  const enRevision = r?.poliza ? "Recibimos tu póliza y la estamos revisando." : r?.topePedido ? "Le avisamos al equipo de Clover. Te escribe una persona." : null;
  const nombres = enMayuscula(unir(premios.map(nombreCorto)));
  const seguir = () => {
    cambiar({ paso: Math.max(b?.paso ?? 1, 6) });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/resumen");
  };
  const ver = (paso?: string) => router.push({ pathname: "/rifa/[id]/respaldo", params: { id: b?.id ?? "", ...(paso ? { paso } : {}) } });
  const texto = desde === "resumen" ? "Volver al resumen" : "Siguiente";
  return (
    <MarcoPaso
      paso="garantia"
      barra={
        pasa && !enRevision ? (
          <>
            <Boton bloque variante="compra" texto="Ver qué puedes hacer" onPress={() => ver("tope")} />
            <Boton bloque variante="secundario" texto="Seguir y resolverlo después" onPress={seguir} />
          </>
        ) : (
          <Boton bloque variante="compra" texto={texto} onPress={seguir} />
        )
      }
    >
      <Encabezado titulo={"Quién respalda\nla entrega"} />
      {respaldo.error ? (
        <View style={{ gap: espacio[2] }}>
          <AvisoSinRed texto="No pudimos consultar el respaldo." onReintentar={respaldo.recargar} />
          <Texto nivel="pie" tono="secundario">
            Puedes seguir: lo volvemos a mirar antes de publicar la rifa.
          </Texto>
        </View>
      ) : respaldo.estado === "cargando" ? (
        <Esqueleto alto={220} />
      ) : (
        <>
          {pasa ? (
            <Bloque tono="menta" style={{ padding: 20, gap: espacio[2] }}>
              <Icono nombre="poliza" tamano={32} color={color.sobreEnergia} />
              <Texto nivel="h2" tono="verde" style={{ marginTop: espacio[3] }}>
                {sinCortar(`Tu combo vale más de ${formatearPesos(tope)}`)}
              </Texto>
              <Texto tono="verde">{enRevision ?? `Hasta ese valor responde Clover. Para el tuyo hace falta la póliza de una aseguradora, que cubra los ${premios.length} premios, o que te acompañe una persona de Clover.`}</Texto>
            </Bloque>
          ) : (
            <>
              <MosaicoCombo premios={premios} alto={150} />
              <Bloque tono="pino" style={{ padding: 20, gap: espacio[2] }}>
                <Icono nombre="verificado" tamano={48} color={color.protagonista} />
                <Texto nivel="h2" tono="sobreTinta" style={{ marginTop: espacio[3] }}>
                  {r?.cumple === "poliza" ? "Responde tu póliza" : "Responde Clover"}
                </Texto>
                <Texto nivel="cuerpoFuerte" style={{ color: color.energia }}>
                  {r?.cumple === "poliza"
                    ? `Cubre los ${premios.length} premios. Ya la revisamos.`
                    : `Si falta alguno de los ${premios.length} premios en ${plazosDe(premios)}, lo entregamos nosotros y te cobramos lo que cueste.`}
                </Texto>
              </Bloque>
            </>
          )}
          <Tarjeta style={{ gap: 0 }}>
            <Monto etiqueta="Tu combo vale" detalle={nombres} valor={formatearPesos(suma)} linea />
            {tope ? <Monto etiqueta={pasa ? "Clover cubre hasta" : "Cubrimos hasta"} valor={formatearPesos(tope)} linea={!pasa} /> : null}
            {pasa ? null : <Monto etiqueta="Cuesta" detalle="Dentro de la comisión" valor="Incluido" />}
          </Tarjeta>
          {pasa ? null : <Enlace onPress={() => ver("compromiso")}>Cómo funciona</Enlace>}
        </>
      )}
    </MarcoPaso>
  );
}

function Monto({ etiqueta, detalle, valor, linea }: { etiqueta: string; detalle?: string; valor: string; linea?: boolean }) {
  return (
    <View>
      <VistaConEtiqueta style={{ paddingVertical: espacio[3], gap: 2 }} accessible accessibilityLabel={`${etiqueta}: ${valor}${detalle ? `. ${detalle}` : ""}`}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: espacio[3] }}>
          <Texto>{etiqueta}</Texto>
          <Texto nivel="dato">{sinCortar(valor)}</Texto>
        </View>
        {detalle ? (
          <Texto nivel="pie" tono="secundario">
            {detalle}
          </Texto>
        ) : null}
      </VistaConEtiqueta>
      {linea ? <Separador /> : null}
    </View>
  );
}
