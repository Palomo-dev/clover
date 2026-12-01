/**
 * Hoja «¿Qué quieres crear?» de la pestaña Crear (COMUN.md → Navegación).
 * Una rifa → R7 (o «Tienes una rifa sin terminar» si hay borrador; aviso de cupo si no queda).
 * Un video → R20.
 */
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import type { BorradorRifa, ResumenInicio } from "@clover/datos-rifadores";
import { formatearFecha } from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Fila, Hoja, Lista, Texto } from "@/locales";
import { espacio } from "@/tema";

export function HojaCrear() {
  const { hojaCrearAbierta, cerrarHojaCrear } = useApp();
  const repo = useRepositorio();
  const [borrador, setBorrador] = useState<BorradorRifa | null>(null);
  const [cupo, setCupo] = useState<ResumenInicio["cupo"] | null>(null);
  const [vista, setVista] = useState<"elegir" | "borrador" | "sinCupo">("elegir");

  useEffect(() => {
    if (!hojaCrearAbierta) return;
    let vivo = true;
    void Promise.all([repo.obtenerBorrador(), repo.obtenerInicio()]).then(([b, inicio]) => {
      if (!vivo) return;
      setBorrador(b);
      setCupo(inicio.cupo);
    });
    return () => {
      vivo = false;
    };
  }, [hojaCrearAbierta, repo]);

  const cerrar = () => {
    cerrarHojaCrear();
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

  return (
    <Hoja
      visible={hojaCrearAbierta}
      onCerrar={cerrar}
      titulo={vista === "borrador" ? "Tienes una rifa sin terminar" : vista === "sinCupo" ? "Ya usaste tu cupo del mes" : "¿Qué quieres crear?"}
      accion={
        vista === "borrador" ? (
          <>
            <Boton texto="Seguir con el borrador" bloque onPress={() => ir(rutaPaso(borrador?.paso ?? 1))} />
            <Boton
              texto="Empezar otra rifa"
              variante="secundario"
              bloque
              onPress={async () => {
                await repo.descartarBorrador();
                ir("/crear-rifa/premio");
              }}
            />
          </>
        ) : vista === "sinCupo" ? (
          <>
            <Boton texto="Preparar un borrador" bloque onPress={() => ir("/crear-rifa/premio")} />
            <Boton texto="Entendido" variante="secundario" bloque onPress={cerrar} />
          </>
        ) : undefined
      }
    >
      {vista === "elegir" ? (
        <Lista>
          <Fila icono="boleto" titulo="Una rifa" detalle="Premio, boletos, sorteo, evidencias y póliza. Clover la revisa antes de publicarla." onPress={elegirRifa} />
          <Fila icono="video" titulo="Un video" detalle="Muestra el premio de una de tus rifas. Clover lo revisa antes de publicarlo." onPress={() => ir("/videos/subir")} />
        </Lista>
      ) : vista === "borrador" && borrador ? (
        <View style={{ gap: espacio[2] }}>
          <Texto>
            {borrador.premio.nombre ? `«${borrador.premio.nombre}»` : "Tu rifa"} quedó en el paso {borrador.paso} de 6.
          </Texto>
          <Texto nivel="pie" tono="secundario">
            Guardado el {formatearFecha(borrador.actualizado)}.
          </Texto>
        </View>
      ) : vista === "sinCupo" && cupo ? (
        <Aviso
          tipo="alerta"
          titulo={`Ya creaste ${cupo.maximo} rifas en ${cupo.mes}.`}
          texto={cupo.proximaFecha ? `Podrás crear otra desde el ${formatearFecha(cupo.proximaFecha)}. Mientras tanto, puedes preparar un borrador.` : undefined}
        />
      ) : null}
    </Hoja>
  );
}

export function rutaPaso(paso: number) {
  const rutas = ["/crear-rifa/premio", "/crear-rifa/numeros", "/crear-rifa/sorteo", "/crear-rifa/evidencias", "/crear-rifa/poliza", "/crear-rifa/resumen"] as const;
  return rutas[Math.min(Math.max(paso, 1), 6) - 1] ?? rutas[0];
}
