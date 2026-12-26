/**
 * Hoja «¿Qué quieres crear?» de la pestaña Crear.
 * Una rifa → R7 (o «Tienes una rifa a medias» si hay borrador; aviso de cupo si no queda). Un video → R20.
 */
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import type { BorradorRifa, ResumenInicio } from "@clover/datos-rifadores";
import { formatearFecha } from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, CajaIcono, Dialogo, FotoPremio, Hoja, Icono, Texto, type NombreIcono } from "@/locales";
import { claro, espacio, esquina } from "@/tema";

type Vista = "elegir" | "borrador" | "sinCupo";

export function HojaCrear() {
  const { hojaCrearAbierta, cerrarHojaCrear } = useApp();
  const repo = useRepositorio();
  const [borrador, setBorrador] = useState<BorradorRifa | null>(null);
  const [cupo, setCupo] = useState<ResumenInicio["cupo"] | null>(null);
  const [error, setError] = useState(false);
  const [vista, setVista] = useState<Vista>("elegir");
  const [borrar, setBorrar] = useState(false);

  const cargar = useCallback(() => {
    let vivo = true;
    void Promise.all([repo.obtenerBorrador(), repo.obtenerInicio()])
      .then(([b, inicio]) => {
        if (!vivo) return;
        setBorrador(b);
        setCupo(inicio.cupo);
        setError(false);
      })
      .catch(() => {
        if (vivo) setError(true);
      });
    return () => {
      vivo = false;
    };
  }, [repo]);

  useEffect(() => (hojaCrearAbierta ? cargar() : undefined), [hojaCrearAbierta, cargar]);

  const cerrar = () => {
    cerrarHojaCrear();
    setBorrar(false);
    setVista("elegir");
  };

  const ir = (ruta: Parameters<typeof router.push>[0]) => {
    cerrar();
    router.push(ruta);
  };

  const elegirRifa = () => {
    if (cupo && cupo.usadas >= cupo.maximo) return setVista("sinCupo");
    if (borrador) return setVista("borrador");
    ir("/crear-rifa/premio");
  };

  const video = <Opcion icono="video" titulo="Un video" detalle="Muestra tu premio en Descubrir." onPress={() => ir("/videos/subir")} />;

  return (
    <>
      <Hoja
        visible={hojaCrearAbierta && !borrar}
        onCerrar={cerrar}
        titulo={vista === "borrador" ? "Tienes una rifa a medias" : vista === "sinCupo" && cupo ? `Ya creaste ${cupo.maximo} rifas en ${cupo.mes}` : "¿Qué quieres crear?"}
      >
        {vista === "elegir" ? (
          <View style={{ gap: 10 }}>
            {error ? (
              <View style={[{ flexDirection: "row", alignItems: "center", gap: 14, padding: espacio[4], backgroundColor: claro.pagina }, esquina.tarjeta]}>
                <Icono nombre="alerta" tamano={24} />
                <View style={{ flex: 1 }}>
                  <Texto nivel="h3">No pudimos revisar tu cupo</Texto>
                  <Texto nivel="pie" tono="secundario">
                    Intenta de nuevo para crear una rifa.
                  </Texto>
                </View>
                <Boton texto="Reintentar" compacto onPress={cargar} />
              </View>
            ) : (
              <Opcion icono="premio" titulo="Una rifa" detalle="Clover revisa el premio y la aprueba antes de publicarla." onPress={elegirRifa} />
            )}
            {video}
          </View>
        ) : vista === "borrador" && borrador ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], paddingBottom: espacio[2] }}>
              <FotoPremio proporcion="1:1" style={{ width: 48, height: 48 }} />
              <View style={{ flex: 1 }}>
                <Texto nivel="h3">{borrador.premio.nombre || "Tu rifa"}</Texto>
                <Texto nivel="pie" tono="secundario">
                  Quedó en el paso {borrador.paso} de 6 · {formatearFecha(borrador.actualizado)}
                </Texto>
              </View>
            </View>
            <Boton texto="Seguir con el borrador" variante="compra" bloque onPress={() => ir(rutaPaso(borrador.paso ?? 1))} />
            <Boton texto="Empezar otra rifa" variante="secundario" bloque onPress={() => setBorrar(true)} />
            {video}
          </View>
        ) : vista === "sinCupo" && cupo ? (
          <View style={{ gap: 10 }}>
            <Texto style={{ paddingBottom: 10 }}>
              {cupo.proximaFecha ? `Podrás enviar otra desde el ${formatearFecha(cupo.proximaFecha)}. ` : ""}Mientras tanto, déjala lista como borrador.
            </Texto>
            <Boton texto="Preparar un borrador" variante="compra" bloque onPress={() => ir("/crear-rifa/premio")} />
            <Boton texto="Entendido" variante="secundario" bloque onPress={cerrar} />
          </View>
        ) : null}
      </Hoja>
      <Dialogo
        visible={hojaCrearAbierta && borrar}
        titulo="¿Empezar otra rifa?"
        texto={`Se borra el borrador de «${borrador?.premio.nombre || "tu rifa"}». No se puede recuperar.`}
        confirmar={{
          texto: "Borrar y empezar",
          peligro: true,
          onPress: () => void repo.descartarBorrador().then(() => ir("/crear-rifa/premio")),
        }}
        cancelar={{ texto: "Seguir con el borrador", onPress: () => ir(rutaPaso(borrador?.paso ?? 1)) }}
        onCerrar={() => setBorrar(false)}
      />
    </>
  );
}

function Opcion({ icono, titulo, detalle, onPress }: { icono: NombreIcono; titulo: string; detalle: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}, ${detalle}`}
      style={({ pressed }) => [
        { flexDirection: "row", alignItems: "center", gap: espacio[4], padding: espacio[4], backgroundColor: pressed ? claro.superficieHundida : claro.pagina },
        esquina.tarjeta,
      ]}
    >
      <CajaIcono icono={icono} style={{ width: 56, height: 56 }} />
      <View style={{ flex: 1 }}>
        <Texto nivel="h3">{titulo}</Texto>
        <Texto nivel="pie" tono="secundario">
          {detalle}
        </Texto>
      </View>
      <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} />
    </Pressable>
  );
}

export function rutaPaso(paso: number) {
  const rutas = ["/crear-rifa/premio", "/crear-rifa/numeros", "/crear-rifa/sorteo", "/crear-rifa/evidencias", "/crear-rifa/poliza", "/crear-rifa/resumen"] as const;
  return rutas[Math.min(Math.max(paso, 1), 6) - 1] ?? rutas[0];
}
