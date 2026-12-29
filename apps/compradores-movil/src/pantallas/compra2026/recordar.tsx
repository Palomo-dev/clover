/** «Recordarme el sorteo»: prende o apaga el aviso de una rifa. Pide sesión, no boleto. */
import { ErrorDatos, fecha } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Grupo, Fila, Interruptor, Tarjeta, Texto } from "@/locales";
import { espacio } from "@/tema";

export function useRecordar(rifaId: string, inicial?: { activo: boolean; avisaEn?: string }) {
  const repo = useRepositorio();
  const [guardado, setGuardado] = useState<{ activo: boolean; avisaEn?: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actual = guardado ?? inicial ?? { activo: false };
  const alternar = async () => {
    if (ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      setGuardado(await repo.recordarSorteo(rifaId, !actual.activo));
    } catch (e) {
      setError(e instanceof ErrorDatos && e.message && (e.codigo === "no_implementado" || e.codigo === "paso_no_disponible") ? e.message : "No pudimos guardar el aviso. Intenta de nuevo.");
    } finally {
      setOcupado(false);
    }
  };
  return { activo: actual.activo, avisaEn: actual.avisaEn, ocupado, error, alternar };
}

/** `nuevaFecha`: el sorteo espera otra fecha y el aviso es de cuándo queda. */
const cuando = (avisaEn?: string, nuevaFecha?: boolean) => (nuevaFecha && !avisaEn ? "Te avisamos la nueva fecha" : cuandoAvisa(avisaEn));
const cuandoAvisa = (avisaEn?: string) => (avisaEn ? `Te avisamos el ${fecha(avisaEn)}` : "Te lo recordamos");

/** El botón del dock de la pantalla del sorteo. Sin sesión lleva a ingresar y vuelve aquí. */
export function BotonRecordar({ rifaId, inicial, nuevaFecha }: { nuevaFecha?: boolean; rifaId: string; inicial?: { activo: boolean; avisaEn?: string } }) {
  const { sesion, setDespuesDeIngresar } = useApp();
  const { activo, avisaEn, ocupado, error, alternar } = useRecordar(rifaId, inicial);
  const tocar = () => {
    if (sesion) return void alternar();
    setDespuesDeIngresar(`/rifa/${rifaId}/sorteo`);
    router.push("/ingreso");
  };
  return (
    <View style={{ gap: espacio[2] }}>
      <Boton bloque grande variante={activo ? "secundario" : nuevaFecha ? "principal" : "compra"} icono={activo ? "check" : "notificaciones"} cargando={ocupado} onPress={tocar}>
        {activo ? cuando(avisaEn, nuevaFecha) : nuevaFecha ? "Avisarme la nueva fecha" : "Recordarme el sorteo"}
      </Boton>
      {error || activo ? (
        <Texto nivel="rotulo" tono={error ? "error" : "2"} alineacion="center" accessibilityLiveRegion="polite">
          {error ?? "Toca de nuevo para quitar el aviso."}
        </Texto>
      ) : null}
    </View>
  );
}

/** En el boleto: el aviso y el paso a la pantalla del sorteo. */
export function RecordarEnBoleto({ rifaId }: { rifaId: string }) {
  const carga = useCarga((r) => r.sorteo(rifaId).catch(() => null), [rifaId]);
  const inicial = carga.estado === "listo" ? carga.datos?.recordatorio : undefined;
  const { activo, avisaEn, ocupado, error, alternar } = useRecordar(rifaId, inicial);
  return (
    <View style={{ gap: espacio[3] }}>
      <Tarjeta>
        <Interruptor
          activo={activo}
          deshabilitado={ocupado || carga.estado === "cargando"}
          onCambio={() => void alternar()}
          etiqueta="Recordarme el sorteo"
          detalle={error ?? (activo ? `${cuando(avisaEn)}.` : "Con un aviso en el teléfono y en Avisos.")}
        />
      </Tarjeta>
      <Grupo>
        <Fila icono="sorteo" titulo="Cómo va a ser el sorteo" detalle="Paso a paso, con sus horas" onPress={() => router.push(`/rifa/${rifaId}/sorteo`)} linea={false} />
      </Grupo>
    </View>
  );
}
