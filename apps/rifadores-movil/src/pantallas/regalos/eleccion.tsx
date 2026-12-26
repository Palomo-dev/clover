/** «Nadie pudo escoger»: cómo se eligió, con la lista sellada para que cualquiera repita la cuenta. Tablero RegaloPrueba. */
import type { DetalleRegalo, InstanteISO } from "@clover/datos-rifadores";
import { Share } from "react-native";
import { useBajar } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { FilasEsqueleto } from "@/flujos/f7/comun";
import { Aviso, Bloque, Boton, ErrorCarga, Fila, Grupo, Icono, Pantalla, Texto, TituloGrande } from "@/locales";
import { espacio } from "@/tema";
import { NotaRegalo } from "./comun";
import { enLista, personas, soloDia, vigentes } from "./logica";

const conSegundos = (i: InstanteISO) => `${soloDia(i)} · ${i.slice(11, 19)}`;

export function Eleccion({ r, onSalir }: { r: DetalleRegalo; onSalir: () => void }) {
  const repo = useRepositorio();
  const carga = useCarga((x) => x.pruebaEleccionRegalo(r.codigo), [r.codigo]);
  const { bajar, bajando, fallo } = useBajar();
  if (carga.estado !== "listo") {
    return <Pantalla cabecera={{ atras: onSalir }}>{carga.estado === "cargando" ? <FilasEsqueleto bloque={110} filas={3} etiqueta="Abriendo la prueba" /> : <ErrorCarga titulo="No pudimos abrir la prueba" onReintentar={carga.reintentar} />}</Pantalla>;
  }
  const p = carga.datos;
  const puestos = p.puestos.length === 1 ? `Salió el puesto ${p.puestos[0]}` : `Salieron los puestos ${enLista(p.puestos.map(String))}`;
  const compartir = () =>
    void Share.share({ message: [`Regalo ${p.codigo}`, `Participaron ${personas(p.participaron)}`, ...(p.puestos.length ? [puestos] : []), ...(p.huella ? [`Huella de la lista: ${p.huella}`] : [])].join("\n") }).catch(() => undefined);
  const hecho = <Icono nombre="check" tamano={20} />;
  return (
    <Pantalla
      cabecera={{ atras: onSalir }}
      accion={
        <>
          <Boton bloque icono="compartir" texto="Compartir la prueba" onPress={compartir} />
          <Boton bloque variante="secundario" icono="descargar" cargando={bajando !== null} texto="Descargar la lista sellada" onPress={() => void bajar("lista", async () => ({ nombre: `lista-sellada-${r.codigo}.json`, tipo: "application/json", contenido: await repo.listaSelladaRegalo(r.codigo) }))} />
        </>
      }
    >
      <TituloGrande>Nadie pudo escoger</TituloGrande>
      <Bloque tono="pino" style={{ gap: espacio[1] }}>
        <Texto nivel="pieFuerte" tono="verde">
          Código de la prueba
        </Texto>
        <Texto nivel="display" accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit>
          {p.codigo}
        </Texto>
      </Bloque>
      <Grupo>
        <Fila icono="candado" titulo="La lista se cerró" detalle={`${p.listaSellada ? `${conSegundos(p.listaSellada)} · ` : ""}${personas(p.participaron)}`} derecha={p.listaSellada ? hecho : undefined} />
        <Fila icono="azar" titulo="Llegó el número al azar" detalle={p.numeroAlAzar ? conSegundos(p.numeroAlAzar) : "Está por salir"} derecha={p.numeroAlAzar ? hecho : undefined} />
        {p.puestos.length ? <Fila icono="check" titulo={puestos} detalle={enLista(vigentes(r).map((g) => g.alias))} derecha={hecho} /> : null}
      </Grupo>
      {p.daLoMismo === false ? <Aviso tipo="alerta" texto="Al repetir la cuenta no dio lo mismo. Una persona de Clover lo está revisando." /> : null}
      <NotaRegalo>La lista se guarda antes de pedir el número y después ya no cambia. Con los dos datos, cualquiera repite la cuenta y le da lo mismo.</NotaRegalo>
      {fallo ? (
        <Texto nivel="pie" tono="error">
          {fallo}
        </Texto>
      ) : null}
    </Pantalla>
  );
}
