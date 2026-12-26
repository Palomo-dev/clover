/** «Falta la escritura»: los pasos para que la vivienda quede a nombre de quien ganó (tablero ComboEscritura). */
import { citaIcs, fecha, tituloEscritura, type Reclamo } from "@clover/datos-compradores";
import { useState } from "react";
import { entregar } from "@/datos/documentos";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, Enlace, Fila, Grupo, Pasos, Seccion, Tarjeta, TituloGrande } from "@/locales";
import { useApp } from "@/estado/app";
import { MarcoCuenta, NotaIcono } from "../cuenta/piezas";
import { useChatRifador } from "./caso-piezas";
import type { DatosEntrega } from "./entrega-combo";

export function EscrituraVivienda({ datos }: { datos: DatosEntrega & { reclamo: Reclamo & { vivienda: NonNullable<Reclamo["vivienda"]> } } }) {
  const { boleto, rifa, reclamo } = datos;
  const { vivienda, combo, premioId } = reclamo;
  const { modo } = useRepositorio();
  const { avisar } = useApp();
  const escribir = useChatRifador(rifa.rifadorId);
  const [guardando, setGuardando] = useState(false);
  const nombre = combo?.premios.find((x) => x.id === premioId)?.nombre ?? rifa.nombre;
  const titulo = tituloEscritura(vivienda);
  const firmado = titulo !== "Falta la escritura";
  const cita = firmado ? undefined : vivienda.cita;
  const quienPaga = vivienda.gastos?.quienPaga === "ganador" ? (vivienda.gastos.texto ?? "") : "No pagas nada.";

  const alCalendario = async () => {
    if (!cita) return;
    setGuardando(true);
    try {
      await entregar({ nombre: "firma-en-la-notaria.ics", tipo: "text/calendar", contenido: new Blob([citaIcs(cita, `Firma de la escritura: ${nombre}`, `${boleto.id}-${premioId ?? "premio"}`)], { type: "text/calendar", lastModified: Date.now() }) });
    } catch {
      avisar("No pudimos crear la cita. Anótala en tu calendario.", "falla");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <MarcoCuenta
      titulo={nombre}
      respaldo={`/premio/${boleto.id}/entrega`}
      pie={
        cita ? (
          <Boton bloque grande icono="fecha" cargando={guardando} onPress={() => void alCalendario()}>
            Agregar al calendario
          </Boton>
        ) : (
          <Boton bloque grande icono="mensajes" onPress={() => void escribir()}>
            Escribirle al rifador
          </Boton>
        )
      }
      testID="escritura"
    >
      <TituloGrande detalle={titulo === "Ya es tuyo" ? "Quedó registrado a tu nombre." : `Queda a tu nombre cuando se registre. ${quienPaga}`.trim()}>{titulo}</TituloGrande>
      <Tarjeta>
        <Pasos pasos={vivienda.pasos.map((x) => ({ titulo: x.texto, estado: x.estado, texto: [x.fecha ? fecha(x.fecha) : null, x.detalle].filter(Boolean).join(" · ") }))} />
      </Tarjeta>
      {firmado ? null : (
        <Seccion titulo="Qué llevar a la notaría">
          <Grupo>
            <Fila icono="perfil" titulo="Tu cédula original" />
            <Fila
              icono="documento"
              titulo="La minuta"
              detalle="Léela antes de firmar"
              /* El servidor todavía no entrega la minuta: se le pide al rifador por el chat. */
              derecha={<Enlace onPress={() => (modo === "api" ? void escribir() : avisar("El visor de documentos todavía no está disponible."))}>{modo === "api" ? "Pedirla" : "Leer"}</Enlace>}
              linea={false}
            />
          </Grupo>
        </Seccion>
      )}
      {cita ? <Enlace onPress={() => void escribir()}>Escribirle al rifador</Enlace> : null}
      <NotaIcono icono="verificado" menta>
        Nadie te puede pedir plata para la escritura. Si pasa, avísanos.
      </NotaIcono>
    </MarcoCuenta>
  );
}
