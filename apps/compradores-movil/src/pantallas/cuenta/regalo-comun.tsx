/** Lo que comparten las pantallas de un regalo: cómo se carga, la rifa de la que sale y las hojas que explican. */
import { PLAZOS_REGALO, type Regalo } from "@clover/datos-compradores";
import { router, useIsFocused } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState, View } from "react-native";
import { codigoError, useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Fila, Hoja, Icono, Tarjeta, Texto, type NombreIcono } from "@/locales";
import { FotoRifa } from "@/pantallas/comun/rifa";
import { espacio, esquina } from "@/tema";
import { Esperando, MarcoCuenta, NoCargo, NotaIcono, Centrado } from "./piezas";

/** Abre la conversación con esa persona o ese rifador; si no existe, una nueva. */
export function useEscribirA() {
  const repo = useRepositorio();
  const { avisar } = useApp();
  return async (id: string | undefined) => {
    if (!id) return router.push("/mensajes");
    try {
      const conv = (await repo.conversaciones()).find((c) => c.contraparteId === id);
      if (conv) router.push(`/chat/${conv.id}`);
      else router.push({ pathname: "/chat/[id]", params: { id: "nuevo", con: id } });
    } catch {
      avisar("No pudimos abrir la conversación. Intenta otra vez.", "falla");
    }
  };
}

export const useRegalo = (id: string) => {
  const { sesion } = useApp();
  return useCarga((r) => r.regalo(id), [id, sesion?.id]);
};

/** La rifa de la que sale el regalo. La foto y el rifador llegan aparte: si fallan, queda el dibujo. */
export function useRifaDelRegalo(regalo: Regalo) {
  const c = useCarga(async (r) => {
    const [ficha, boletos] = await Promise.all([r.rifa(regalo.rifa.id).catch(() => null), r.boletos().catch(() => [])]);
    return { rifa: ficha?.rifa ?? null, rifadorId: ficha?.rifador.id, boleto: boletos.find((b) => b.rifa.id === regalo.rifa.id)?.boleto ?? null };
  }, [regalo.rifa.id]);
  return c.estado === "listo" ? c.datos : { rifa: null, rifadorId: undefined, boleto: null };
}
export type RifaDelRegalo = ReturnType<typeof useRifaDelRegalo>;

export const abrirBoleto = (de: RifaDelRegalo) => (de.boleto ? router.push(`/boleto/${de.boleto.id}`) : router.push("/boletos"));

export function TarjetaRifaRegalo({ regalo, de }: { regalo: Regalo; de: RifaDelRegalo }) {
  return (
    <Tarjeta onPress={() => (de.boleto ? router.push(`/boleto/${de.boleto.id}`) : router.push(`/rifa/${regalo.rifa.id}`))} etiqueta={`${regalo.rifa.nombre}. ${regalo.rifador}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <FotoRifa rifa={de.rifa ?? { categoria: "Tecnología", nombre: regalo.rifa.nombre, portada: undefined }} proporcion="1:1" style={[{ width: 56 }, esquina.chica]} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto nivel="h3">{regalo.rifa.nombre}</Texto>
          <Texto nivel="pie" tono="2">
            {regalo.rifador}
          </Texto>
        </View>
        <Icono nombre="adelante" tamano={20} />
      </View>
    </Tarjeta>
  );
}

/** Mientras llega el regalo, si no existe o si no cargó. */
export function EsperaRegalo({ carga }: { carga: { estado: string; error?: unknown; reintentar: () => void } }) {
  const error = carga.estado === "error";
  return (
    <MarcoCuenta respaldo="/regalos" centrada={error}>
      {!error ? (
        <Esperando etiqueta="Cargando tu regalo" altos={[264, 90, 220]} />
      ) : codigoError(carga.error) === "no_encontrado" ? (
        <Centrado
          icono="buscar"
          tono="gris"
          titulo="No encontramos ese regalo"
          texto="Mira en Tus regalos: ahí están todos los que te salieron y los que vienen."
          acciones={[{ texto: "Ver mis regalos", onPress: () => router.replace("/regalos") }]}
        />
      ) : (
        <NoCargo titulo="No pudimos cargar tu regalo" onReintentar={carga.reintentar} />
      )}
    </MarcoCuenta>
  );
}

/** Vuelve a pedir lo mismo cada tanto mientras `activo`, con la pantalla a la vista y la app abierta. */
export function useSondeo(activo: boolean, cada: number, hacer: () => void) {
  const enFoco = useIsFocused();
  const ref = useRef(hacer);
  useEffect(() => {
    ref.current = hacer;
  });
  useEffect(() => {
    if (!activo || !enFoco) return;
    const i = setInterval(() => AppState.currentState !== "background" && ref.current(), cada);
    return () => clearInterval(i);
  }, [activo, enFoco, cada]);
}

const Explica = ({ filas }: { filas: [NombreIcono, string, string][] }) => (
  <View>
    {filas.map(([icono, titulo, detalle], i) => (
      <Fila key={titulo} icono={icono} titulo={titulo} detalle={detalle} linea={i < filas.length - 1} />
    ))}
  </View>
);
const Entendido = ({ onPress }: { onPress: () => void }) => (
  <Boton bloque onPress={onPress}>
    Entendido
  </Boton>
);

/** RegaloAzar */
export function HojaAzar({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Nadie puede escoger" acciones={<Entendido onPress={onCerrar} />}>
      <View style={{ gap: espacio[4] }}>
        <Explica
          filas={[
            ["candado", "Se cierra la lista", "Quienes compraron hasta un minuto antes"],
            ["azar", "Llega un número al azar", "Sale después de cerrar la lista"],
            ["check", "El número dice quién gana", "Cualquiera puede repetir la cuenta"],
          ]}
        />
        <NotaIcono icono="bloquear" menta>
          El rifador, su equipo y quienes comparten su cuenta bancaria o dirección no participan.
        </NotaIcono>
      </View>
    </Hoja>
  );
}

/** RegaloReglas */
export function HojaReglas({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Reglas de los regalos" acciones={<Entendido onPress={onCerrar} />}>
      <Explica
        filas={[
          ["boleto", "Son para quien ya compró", "No hay que pagar nada más"],
          ["tarjeta", "Lo paga el rifador", "Clover no recibe ni guarda esa plata"],
          ["reloj", `Tiene ${PLAZOS_REGALO.entrega} días para entregarlo`, "Y sube la prueba a Clover"],
          ["alerta", "Si no cumple, no puede seguir rifando", "Hasta que entregue o lo revise una persona"],
          ["perfil", `Tienes ${PLAZOS_REGALO.confirmar} días para responder`, "Si no lo haces y la prueba está bien, se cierra solo"],
        ]}
      />
    </Hoja>
  );
}

