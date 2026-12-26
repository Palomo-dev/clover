/** Partes del panel que solo salen en algunas rifas: la compra mínima, dónde se vende y qué premio de un combo atrae más. */
import {
  cuantosBoletos,
  enMayuscula,
  formatearCantidad,
  formatearPesos,
  nombreCorto,
  porCompra,
  quienAutoriza,
  quienesCompran,
  textoLugar,
  type CompraMinima,
  type ResumenVentas,
  type Rifa,
} from "@clover/datos-rifadores";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { mensajeServidor } from "@/datos/errores";
import { useRepositorio } from "@/datos/repositorio";
import { MiniPremio } from "@/flujos/combo/piezas";
import { ErrorCampo, sinCortar } from "@/flujos/f5/componentes";
import { FilaMinima, OpcionTarjeta } from "@/flujos/f5/minima";
import { Bloque, Boton, Dialogo, Fila, Grupo, Hoja, Icono, Pantalla, Progreso, Seccion, Tarjeta, Texto } from "@/locales";
import { claro, espacio, esquina } from "@/tema";
import { EncabezadoRifa } from "./partes";

/** Una barra con su nombre y su cifra. `parte` va de 0 a 1. */
function Barra({ nombre, valor, parte }: { nombre: string; valor: string; parte: number }) {
  const pct = Math.max(1, Math.round(parte * 100));
  return (
    <View style={{ flex: 1, gap: 6 }} accessible accessibilityLabel={`${nombre}: ${valor}`}>
      <View style={estilos.entre}>
        <Texto nivel="pieFuerte" style={{ flex: 1 }}>
          {nombre}
        </Texto>
        <Texto nivel="dato">{valor}</Texto>
      </View>
      <Progreso valor={pct} fina etiqueta={`${nombre}: ${valor}`} />
    </View>
  );
}

// ---------------------------------------------------------------- Compra mínima

/** «7,6»: cuántos boletos lleva cada compra. */
export const promedioCompra = (boletos: number, compras: number) => (compras > 0 ? (Math.round((boletos * 10) / compras) / 10).toString().replace(".", ",") : "0");

/** Lo que dice la rifa arriba: «desde 5», «últimos 3» o «sin mínimo». */
export function estadoMinima(minima: Pick<CompraMinima, "cantidad"> | undefined, disponibles: number): string | null {
  if (!minima) return null;
  if (minima.cantidad < 2) return "sin mínimo";
  return disponibles > 0 && disponibles < minima.cantidad ? `últimos ${formatearCantidad(disponibles)}` : `desde ${formatearCantidad(minima.cantidad)}`;
}

export function MinimaPanel({ rifa, disponibles, vista, onAviso, onCambio }: { rifa: Rifa; disponibles: number; vista?: "cambiar" | "confirmar" | "quitar"; onAviso: (texto: string) => void; onCambio: (m: CompraMinima | undefined) => void }) {
  const repo = useRepositorio();
  const [abierta, setAbierta] = useState(Boolean(vista));
  const cantidad = rifa.compraMinima?.cantidad;
  if (!cantidad) return null;
  // Con menos boletos que el mínimo, los últimos se venden sueltos.
  if (cantidad > 1 && disponibles > 0 && disponibles < cantidad)
    return (
      <Tarjeta style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Fila icono="boleto" titulo="Se venden sueltos" detalle={`${disponibles === 1 ? "Queda 1" : `Quedan ${formatearCantidad(disponibles)}`}, menos que tu mínimo de ${formatearCantidad(cantidad)}`} />
      </Tarjeta>
    );
  // El servidor todavía no deja bajarlo con la rifa en venta: ahí la fila solo lo muestra.
  const seCambia = cantidad > 1 && disponibles > 0 && repo.origen === "ejemplo";
  return (
    <>
      <FilaMinima cantidad={cantidad} precio={rifa.precio} onPress={seCambia ? () => setAbierta(true) : undefined} />
      {abierta && seCambia ? (
        <BajarMinima
          precio={rifa.precio}
          cantidad={cantidad}
          confirmando={vista === "confirmar" ? 2 : vista === "quitar" ? 1 : undefined}
          onCerrar={() => setAbierta(false)}
          onBajar={async (n) => {
            const r = await repo.bajarCompraMinima(rifa.id, n);
            onCambio(r.compraMinima);
            setAbierta(false);
            onAviso(n > 1 ? `Listo. Ya se compra desde ${cuantosBoletos(n)}.` : "Listo. Ya se puede comprar 1 boleto.");
          }}
        />
      ) : null}
    </>
  );
}

function BajarMinima({ precio, cantidad, confirmando, onCerrar, onBajar }: { precio: number; cantidad: number; confirmando?: number; onCerrar: () => void; onBajar: (n: number) => Promise<void> }) {
  const bajos = [2, 5, 10].filter((n) => n < cantidad);
  const [a, setA] = useState(confirmando ?? bajos[0] ?? 1);
  const [confirma, setConfirma] = useState(Boolean(confirmando));
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const siguiente = [5, 10, 20, 50].find((n) => n > cantidad);

  if (confirma)
    return (
      <Dialogo
        visible
        titulo={a > 1 ? `¿Bajar a ${cuantosBoletos(a)}?` : "¿Quitar el mínimo?"}
        texto={sinCortar(a > 1 ? `Quienes compren desde ahora llevarán ${formatearCantidad(a)} o más. Después no podrás volver a ${formatearCantidad(cantidad)}.` : `Cualquiera podrá comprar 1 boleto por ${formatearPesos(precio)}. Después no podrás volver a ponerlo.`)}
        confirmar={{
          texto: a > 1 ? `Sí, bajar a ${formatearCantidad(a)}` : "Sí, quitarlo",
          onPress: () => {
            if (ocupado) return;
            setOcupado(true);
            setFallo(null);
            onBajar(a).catch((e: unknown) => {
              setOcupado(false);
              setFallo(mensajeServidor(e) ?? "No pudimos cambiar el mínimo. Revisa tu conexión e intenta de nuevo.");
            });
          },
        }}
        cancelar={{ texto: `Dejar en ${formatearCantidad(cantidad)}`, onPress: onCerrar }}
      >
        {fallo ? <ErrorCampo texto={fallo} /> : null}
      </Dialogo>
    );
  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo="Cambiar el mínimo"
      accion={a === cantidad ? <Boton bloque texto="Dejarlo como está" onPress={onCerrar} /> : <Boton bloque texto={a > 1 ? `Bajar a ${cuantosBoletos(a)}` : "Quitar el mínimo"} onPress={() => setConfirma(true)} />}
    >
      <Texto tono="secundario">Con la rifa en venta solo puede bajar. Lo que ya se vendió queda igual.</Texto>
      <View accessibilityRole="radiogroup" accessibilityLabel="Compra mínima" style={{ gap: espacio[2] }}>
        <OpcionTarjeta titulo="Quitar el mínimo" detalle="Se puede comprar 1 boleto" elegida={a === 1} onPress={() => setA(1)} />
        {bajos.map((n) => (
          <OpcionTarjeta key={n} titulo={cuantosBoletos(n)} detalle={porCompra(n, precio)} elegida={a === n} onPress={() => setA(n)} />
        ))}
        <OpcionTarjeta titulo={`${cuantosBoletos(cantidad)}, como está`} detalle={porCompra(cantidad, precio)} elegida={a === cantidad} onPress={() => setA(cantidad)} />
        {siguiente ? (
          <View style={estilos.bloqueada} accessible accessibilityState={{ disabled: true }} accessibilityLabel={`${cuantosBoletos(siguiente)}. No se puede subir después de publicar`}>
            <View style={{ flex: 1 }}>
              <Texto nivel="cuerpoFuerte" tono="secundario">
                {cuantosBoletos(siguiente)}
              </Texto>
              <Texto nivel="pie" tono="secundario">
                No se puede subir después de publicar
              </Texto>
            </View>
            <Icono nombre="candado" tamano={20} color={claro.textoTerciario} />
          </View>
        ) : null}
      </View>
    </Hoja>
  );
}

// ---------------------------------------------------------------- Dónde se vende

export function PantallaDonde({ rifa, porDepartamento, atras, accion }: { rifa: Rifa; porDepartamento: ResumenVentas["porDepartamento"]; atras: () => void; accion?: React.ReactNode }) {
  const pais = !rifa.lugar || rifa.lugar.tipo === "pais";
  const lugares = (porDepartamento ?? []).filter((x) => x.boletos > 0);
  const total = lugares.reduce((s, x) => s + x.boletos, 0);
  return (
    <Pantalla cabecera={{ titulo: "Dónde se vende", atras }} accion={accion} contenidoStyle={{ gap: 14 }}>
      <EncabezadoRifa rifa={rifa} />
      <Bloque tono="pino" style={{ gap: espacio[1] }}>
        <Texto nivel="pieFuerte" tono="verde">
          Se vende en
        </Texto>
        <Texto nivel="h1" style={{ fontSize: 36, lineHeight: 40 }}>
          {textoLugar(rifa.lugar)}
        </Texto>
        <Texto nivel="pieFuerte">{`La compran ${quienesCompran(rifa.lugar).replace(/^Q/, "q")}.${rifa.nivelGarantias === "verificada" ? "" : ` Le corresponde autorizarla a ${quienAutoriza(rifa.lugar)}.`}`}</Texto>
      </Bloque>
      {total ? (
        <Seccion titulo="Desde dónde compran" style={{ marginTop: espacio[3] }}>
          <Tarjeta style={{ gap: 14 }}>
            {lugares.map((x) => (
              <View key={x.nombre} style={{ flexDirection: "row" }}>
                <Barra nombre={x.nombre} valor={formatearCantidad(x.boletos)} parte={x.boletos / total} />
              </View>
            ))}
          </Tarjeta>
          <Texto nivel="pie" tono="secundario">
            Son boletos por departamento. No ves la ubicación de ninguna persona.
          </Texto>
        </Seccion>
      ) : null}
      <Grupo>
        <Fila icono="candado" titulo="Ya no se puede cambiar" detalle="Quedó fijo al publicar. Para vender en otro lugar, crea otra rifa." />
        <Fila icono="compartir" titulo="Si la compartes por fuera" detalle={`Quien esté en otro ${pais ? "país" : "lugar"} la ve, pero no la puede comprar.`} />
      </Grupo>
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Combos

export function QuePremioAtrae({ rifa, porPremio, video }: { rifa: Rifa; porPremio: ResumenVentas["porPremio"]; video?: React.ReactNode }) {
  const filas = (porPremio ?? []).flatMap((x) => {
    const premio = rifa.combo?.premios.find((p) => p.id === x.premioId);
    return premio ? [{ premio, porcentaje: x.porcentaje }] : [];
  });
  if (!filas.length) return null;
  return (
    <Seccion titulo="Qué premio atrae más" accion={video} style={{ marginTop: espacio[3] }}>
      <Tarjeta style={{ gap: 14 }}>
        {filas.map(({ premio, porcentaje }) => (
          <View key={premio.id} style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
            <MiniPremio premio={premio} lado={40} />
            <Barra nombre={enMayuscula(nombreCorto(premio))} valor={`${formatearCantidad(porcentaje)} %`} parte={porcentaje / 100} />
          </View>
        ))}
        <Texto nivel="pie" tono="secundario">
          Por qué premio llegaron quienes compraron.
        </Texto>
      </Tarjeta>
    </Seccion>
  );
}

const estilos = StyleSheet.create({
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] },
  bloqueada: { ...esquina.tarjeta, flexDirection: "row", alignItems: "center", gap: espacio[3], padding: espacio[4], backgroundColor: claro.superficieHundida },
});
