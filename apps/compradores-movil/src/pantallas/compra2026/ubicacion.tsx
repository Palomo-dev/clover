/**
 * Dónde está la persona al comprar (tableros LugarConfirma, LugarNoEs, LugarBorde, UbicacionPermiso, UbicacionFuera y
 * UbicacionNo). La ubicación se pide solo al reservar o al pagar una rifa que la necesita; quien decide es el servidor.
 */
import { conY, minutosReservados, nombreCorto, nombreLugar, veredicto, type LugaresDeError, type LugarVenta, type Ubicacion } from "@clover/datos-compradores";
import { router, type Href } from "expo-router";
import { useCallback, useState } from "react";
import { Platform } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { ciudadDeLugar, useLugar } from "@/estado/ciudad";
import { abrirAjustesTelefono, obtenerUbicacion, usePermiso } from "@/permisos/permisos";
import { Centrado, MarcoCuenta } from "../cuenta/piezas";

export type PasoUbicacion = { tipo: "confirma" } | { tipo: "no" } | { tipo: "borde"; municipio?: string } | { tipo: "fuera"; lugares: LugaresDeError };

/** Con techo, el GPS no puede dejar la compra esperando. */
export const ubicacionConLimite = (ms: number, nueva = false): Promise<Ubicacion | null> => {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<null>((listo) => {
    reloj = setTimeout(() => listo(null), ms);
  });
  return Promise.race([obtenerUbicacion(nueva), limite]).finally(() => clearTimeout(reloj));
};

/** Solo se habla del límite entre dos lugares si son del mismo departamento; si no, basta con que llegó poco exacta. */
const vecino = (lugar: LugarVenta | undefined, codigo: string): boolean => (lugar?.codigos ?? []).some((c) => c.length === 5 && c.slice(0, 2) === codigo.slice(0, 2));

/** El «no se vende ahí» salió del municipio donde vive, no de dónde está ahora. */
export const soloPorRegistro = (l: LugaresDeError): boolean => l.tuLugar?.origen === "registro";

/** Lo que sale de mirar dónde está: `sigue` si se puede comprar (o si no se pudo consultar y decide el servidor). */
export type RespuestaLugar = { sigue: true; ubicacion?: Ubicacion } | { sigue: false; paso: PasoUbicacion };

/**
 * Confirma dónde está la persona. Pide el permiso si falta: se llama solo desde un botón que lo dice.
 * La respuesta que vale es la del servidor; esto evita cobrar y devolver.
 */
export function useConfirmarLugar() {
  const repo = useRepositorio();
  const permiso = usePermiso("ubicacion");
  const [mirando, setMirando] = useState(false);
  const { estado, solicitar } = permiso;

  const confirmar = useCallback(
    async (lugar: LugarVenta | undefined): Promise<RespuestaLugar> => {
      setMirando(true);
      try {
        if (estado !== "concedido" && (await solicitar()) !== "concedido") return { sigue: false, paso: { tipo: "no" } };
        const ubicacion = await ubicacionConLimite(15_000, true);
        if (!ubicacion) return { sigue: false, paso: { tipo: "no" } };
        try {
          const m = await repo.municipioPorUbicacion(ubicacion);
          const v = veredicto(lugar, m, ubicacion.precision);
          if (v === "borde") return { sigue: false, paso: { tipo: "borde", ...(m && vecino(lugar, m.codigoDane) ? { municipio: nombreCorto(m.nombre) } : {}) } };
          if (v !== "aqui")
            return {
              sigue: false,
              paso: {
                tipo: "fuera",
                lugares: {
                  ...(lugar ? { lugar } : {}),
                  tuLugar: { ...(m ? { municipio: m.codigoDane, municipioNombre: m.nombre, departamentoNombre: m.departamento } : {}), origen: "dispositivo" },
                },
              },
            };
        } catch {
          /* No se pudo consultar el municipio: se sigue y el servidor revisa el lugar. */
        }
        return { sigue: true, ubicacion };
      } finally {
        setMirando(false);
      }
    },
    [estado, solicitar, repo],
  );

  return { permiso: estado, mirando, confirmar };
}

/** La rifa no se vende donde está la persona. Si había reserva, ya se soltó; no hubo cobro. */
function NoSeVendeAqui({ lugares, rifaId, conReserva }: { lugares: LugaresDeError; rifaId: string; conReserva: boolean }) {
  const { elegir } = useLugar();
  const { lugar, tuLugar } = lugares;
  const aca = tuLugar?.municipioNombre ? nombreCorto(tuLugar.municipioNombre) : tuLugar?.departamentoNombre;
  const volver = { texto: "Volver a la rifa", onPress: () => router.navigate(`/rifa/${rifaId}`) };
  if (!aca) {
    const local = lugar && lugar.tipo !== "pais";
    return (
      <Centrado
        icono="ubicacion"
        tono="blanca"
        titulo={local ? `Esta rifa solo se vende en ${nombreLugar(lugar)}` : "Estás fuera de Colombia"}
        texto={`${local ? "Tu ubicación no está ahí" : "Esta rifa solo se puede pagar desde Colombia"}. Los boletos que ya compraste siguen siendo tuyos y participan igual.`}
        acciones={[{ texto: "Ver mis boletos", onPress: () => router.navigate("/boletos") }, volver]}
      />
    );
  }
  return (
    <Centrado
      icono="ubicacion"
      tono="blanca"
      titulo={`${tuLugar?.origen === "registro" ? "Vives" : "Estás"} en ${aca}`}
      texto={`Esta rifa solo se vende en ${lugar ? nombreLugar(lugar) : "otro lugar"}. ${conReserva ? "Soltamos tus números y no te cobramos nada." : "No apartamos números ni te cobramos nada."}`}
      acciones={[
        {
          texto: `Ver rifas para ${aca}`,
          onPress: () => {
            const c = ciudadDeLugar(tuLugar, "dispositivo");
            if (c) elegir(c);
            router.navigate("/rifas?orden=cerca");
          },
        },
        volver,
      ]}
    />
  );
}

export interface PropsPantallaUbicacion {
  paso: PasoUbicacion;
  lugar: LugarVenta | undefined;
  rifaId: string;
  /** Lo que le queda a la reserva; sin reserva todavía, nada. */
  segundos?: number | null;
  mirando: boolean;
  onUsar: () => void;
  onCerrar: () => void;
}

/** La pantalla completa de cada caso: confirmar, no se pudo ver, no es exacta o no se vende ahí. */
export function PantallaUbicacion({ paso, lugar, rifaId, segundos, mirando, onUsar, onCerrar }: PropsPantallaUbicacion) {
  const donde = lugar ? nombreLugar(lugar) : "Colombia";
  const local = lugar !== undefined && lugar.tipo !== "pais";
  const conReserva = segundos !== undefined && segundos !== null;
  const respaldo: Href = `/rifa/${rifaId}`;
  const cerrar = paso.tipo === "fuera" ? () => router.navigate(respaldo) : onCerrar;
  return (
    <MarcoCuenta centrada iconoAtras="cerrar" respaldo={respaldo} onAtras={cerrar} testID="ubicacion">
      {paso.tipo === "fuera" ? (
        <NoSeVendeAqui lugares={paso.lugares} rifaId={rifaId} conReserva={conReserva} />
      ) : paso.tipo === "confirma" ? (
        <Centrado
          icono="ubicacion"
          titulo={`Confirma que estás en ${donde}`}
          texto={local ? "Esta rifa solo se vende ahí. Miramos tu ubicación al pagar y el rifador no la ve." : "Usamos tu ubicación una sola vez, al pagar. El rifador no la ve."}
          acciones={[
            { texto: "Usar mi ubicación", onPress: onUsar, cargando: mirando },
            { texto: "Ahora no", onPress: onCerrar },
          ]}
        />
      ) : (
        <Centrado
          icono="alerta"
          tono="ambar"
          titulo={paso.tipo === "borde" ? "No sabemos en qué municipio estás" : "No pudimos ver tu ubicación"}
          texto={`${
            paso.tipo === "borde"
              ? `${paso.municipio ? `Estás cerca del límite entre ${conY(donde, paso.municipio)}` : "Tu ubicación llega con poca exactitud"}. Activa la ubicación exacta en los ajustes.`
              : "Actívala en los ajustes del celular y vuelve a intentarlo."
          }${minutosReservados(segundos)}`}
          acciones={[
            ...(Platform.OS === "web" ? [] : [{ texto: "Abrir ajustes", onPress: abrirAjustesTelefono }]),
            { texto: "Reintentar", onPress: onUsar, cargando: mirando },
          ]}
        />
      )}
    </MarcoCuenta>
  );
}
