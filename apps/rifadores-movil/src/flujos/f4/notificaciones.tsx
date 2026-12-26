/** Pantalla propia que explica para qué son las notificaciones, antes del diálogo del sistema. */
import { ModalCapa } from "@clover/ui-movil";
import type { ReactNode } from "react";
import { Boton, Pantalla, Vacio } from "@/locales";
import { Chulos } from "./componentes";

export function PedirNotificaciones({ visible, onContinuar, onAhoraNo, dialogo }: { visible: boolean; onContinuar: () => void; onAhoraNo: () => void; dialogo?: ReactNode }) {
  return (
    <ModalCapa visible={visible} animationType="slide" onRequestClose={onAhoraNo}>
      <Pantalla cabecera={{ cerrar: onAhoraNo }}>
        <Vacio
          icono="notificaciones"
          titulo={"Entérate de\ncada venta"}
          texto="Te avisamos cuando pasa algo que te importa. Tu celular te pedirá el permiso."
          accion={
            <>
              <Chulos textos={["Ventas y preguntas de tus rifas", "Respuestas de las revisiones", "Sorteos y desembolsos"]} />
              <Boton texto="Continuar" bloque onPress={onContinuar} />
              <Boton texto="Ahora no" variante="secundario" bloque onPress={onAhoraNo} />
            </>
          }
        />
        {dialogo}
      </Pantalla>
    </ModalCapa>
  );
}
