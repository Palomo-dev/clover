/** «¿Me conviene poner un mínimo?»: sale de las reglas y del precio de la rifa, sin preguntarle al servidor. */
import { cuantosBoletos, porCompra } from "@clover/datos-rifadores";
import { useState } from "react";
import { View } from "react-native";
import { mensajeServidor } from "@/datos/errores";
import { useRepositorio } from "@/datos/repositorio";
import { avisarCambioDeBorrador } from "@/estado/cambioDeBorrador";
import { Botones, Parrafo, RespuestaAsistente } from "@/flujos/f7/asistente";
import { Boton, CajaIcono, Icono, Tarjeta, Texto } from "@/locales";
import { claro } from "@/tema";
import { minimoSugerido, textoMinimo, type Topes } from "./escena";

export function RespuestaMinimo({ precio, topes, hayBorrador, onNumeros }: { precio: number | undefined; topes: Topes; hayBorrador: boolean; onNumeros: () => void }) {
  const repo = useRepositorio();
  /** Lo que tenía antes de ponerlo desde aquí. */
  const [antes, setAntes] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState("");
  const n = precio ? minimoSugerido(precio, topes) : 0;
  const texto = textoMinimo(precio, topes);

  /** Parte del borrador de este momento: no pisa lo que se haya cambiado mientras tanto. */
  const guardar = async (cantidad: number, seguir: (antes: number) => void) => {
    setFallo("");
    setOcupado(true);
    try {
      const b = await repo.obtenerBorrador();
      if (!b) throw new Error("sin borrador");
      await repo.guardarBorrador({ ...b, compraMinima: { cantidad } });
      avisarCambioDeBorrador();
      seguir(b.compraMinima?.cantidad ?? 1);
    } catch (e) {
      setFallo(mensajeServidor(e) ?? "No pudimos guardarlo. Tu rifa sigue como estaba.");
    }
    setOcupado(false);
  };

  if (!precio || !n)
    return (
      <RespuestaAsistente texto={texto}>
        {!precio && hayBorrador ? (
          <Botones>
            <Boton compacto texto="Poner el precio" onPress={onNumeros} />
          </Botones>
        ) : null}
      </RespuestaAsistente>
    );
  return (
    <RespuestaAsistente texto={texto}>
      <Parrafo>No le cambia el precio a nadie, y después lo puedes bajar.</Parrafo>
      <Tarjeta style={{ gap: 14 }}>
        <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <CajaIcono icono="boleto" />
          <View style={{ flex: 1 }}>
            <Texto nivel="h3" accessibilityRole="text">
              {`Desde ${cuantosBoletos(n)}`}
            </Texto>
            <Texto nivel="pie" tono="secundario">
              {porCompra(n, precio)}
            </Texto>
          </View>
        </View>
        {fallo ? (
          <Texto nivel="pie" tono="error" accessibilityRole="alert">
            {fallo}
          </Texto>
        ) : null}
        {antes !== null ? (
          <>
            <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icono nombre="check" tamano={20} color={claro.textoVerde} />
              <Texto nivel="pieFuerte" style={{ flex: 1 }}>
                Listo. Tu rifa ya tiene compra mínima.
              </Texto>
            </View>
            <Boton bloque texto="Ver números y precio" onPress={onNumeros} />
            <Boton bloque variante="secundario" texto="Deshacer" cargando={ocupado} onPress={() => void guardar(antes, () => setAntes(null))} />
          </>
        ) : hayBorrador ? (
          <>
            <Boton bloque texto="Ponerlo en mi rifa" cargando={ocupado} onPress={() => void guardar(n, setAntes)} />
            <Boton bloque variante="secundario" texto="Ver otras cantidades" onPress={onNumeros} />
          </>
        ) : null}
      </Tarjeta>
    </RespuestaAsistente>
  );
}
