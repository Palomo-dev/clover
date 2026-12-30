/** «Así se eligió» (tablero RegaloPrueba). Es pública: cualquiera con el enlace puede repetir la cuenta. */
import { fechaHora, miles, unirNombres, type PruebaRegalo } from "@clover/datos-compradores";
import { Bloque } from "@clover/ui-movil";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Share, View } from "react-native";
import { entregar } from "@/datos/documentos";
import { codigoError, useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, Enlace, Fila, Grupo, Icono, Tarjeta, Texto, TituloGrande, useTema, type NombreIcono } from "@/locales";
import { espacio } from "@/tema";
import { Aparte, Centrado, Esperando, Fallo, MarcoCuenta, NoCargo, useAvisoPropio } from "./piezas";
import { mensajeError } from "./textos";

const ICONOS: NombreIcono[] = ["candado", "azar", "check"];

function Prueba({ prueba }: { prueba: PruebaRegalo }) {
  const repo = useRepositorio();
  const tema = useTema();
  const { mostrar, nodo } = useAvisoPropio();
  const [ocupado, setOcupado] = useState<"lista" | "documento" | null>(null);
  const [datos, setDatos] = useState(false);
  const descargar = async (que: "lista" | "documento") => {
    if (ocupado) return;
    setOcupado(que);
    try {
      await entregar(await repo.descargarPruebaRegalo(prueba.id, que));
    } catch (e) {
      mostrar(mensajeError(e, "No pudimos descargarla. Intenta otra vez."), "falla");
    } finally {
      setOcupado(null);
    }
  };
  const compartir = () => void Share.share({ message: `Así se eligió: ${prueba.nombre}. https://goclover.app/perfil/regalos/${encodeURIComponent(prueba.id)}/prueba` }).catch(() => undefined);
  const suplentes = prueba.ganadores.filter((g) => g.suplente).map((g) => g.alias);
  return (
    <MarcoCuenta
      respaldo={`/regalos/${encodeURIComponent(prueba.id)}`}
      testID="regalo-prueba"
      capas={nodo}
      pie={
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Boton variante="secundario" icono="descargar" style={{ flex: 1 }} cargando={ocupado === "lista"} etiqueta="Descargar la lista sellada" onPress={() => void descargar("lista")}>
            Descargar
          </Boton>
          <Boton icono="compartir" style={{ flex: 1 }} onPress={compartir}>
            Compartir
          </Boton>
        </View>
      }
    >
      <TituloGrande detalle={`${prueba.nombre} · ${prueba.rifa}`}>Así se eligió</TituloGrande>
      <Bloque tono="pino" style={{ padding: 20, gap: 2 }}>
        <Texto nivel="rotulo" tono="verde">
          Código de la prueba
        </Texto>
        <Texto nivel="h1" selectable style={{ fontSize: 36, lineHeight: 42 }} adjustsFontSizeToFit numberOfLines={1}>
          {prueba.id}
        </Texto>
      </Bloque>
      <Grupo>
        {prueba.pasos.map((p, i) => (
          <Fila
            key={p.titulo}
            icono={ICONOS[i] ?? "check"}
            titulo={p.titulo}
            detalle={[p.cuando ? fechaHora(p.cuando) : "", p.texto ?? "", i === 0 && !p.texto ? `${miles(prueba.participantes)} personas` : ""].filter(Boolean).join(" · ") || undefined}
            derecha={p.hecho ? <Icono nombre="check" tamano={20} color={tema.textoSecundario} etiqueta="Hecho" /> : undefined}
            linea={i < prueba.pasos.length - 1}
          />
        ))}
      </Grupo>
      {prueba.daLoMismo === false ? <Fallo>La cuenta no dio lo mismo. Ya lo está mirando una persona de Clover.</Fallo> : null}
      {suplentes.length ? <Aparte>{`${unirNombres(suplentes)} ${suplentes.length === 1 ? "quedó" : "quedaron"} de suplente, por si alguien no deja sus datos.`}</Aparte> : null}
      <Texto nivel="pie" tono="2">
        La lista se guarda antes de pedir el número y después ya no cambia. Con los dos datos, cualquiera repite la cuenta y le da lo mismo.
      </Texto>
      {datos ? (
        <Tarjeta>
          <View style={{ gap: espacio[3] }}>
            {prueba.numeroAleatorio ? (
              <View>
                <Texto nivel="pieFuerte">Número al azar</Texto>
                <Texto nivel="datoPie" selectable>
                  {prueba.numeroAleatorio}
                </Texto>
              </View>
            ) : null}
            {prueba.huellaLista ? (
              <View>
                <Texto nivel="pieFuerte">Huella de la lista</Texto>
                <Texto nivel="datoPie" selectable>
                  {prueba.huellaLista}
                </Texto>
              </View>
            ) : null}
            {prueba.comoRepetir ? <Texto nivel="pie">{prueba.comoRepetir}</Texto> : null}
          </View>
        </Tarjeta>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 20 }}>
        {!datos && (prueba.numeroAleatorio || prueba.huellaLista || prueba.comoRepetir) ? (
          <Enlace enFila onPress={() => setDatos(true)}>
            Ver los dos datos
          </Enlace>
        ) : null}
        <Enlace enFila onPress={() => void descargar("documento")}>
          Descargar la prueba en PDF
        </Enlace>
      </View>
    </MarcoCuenta>
  );
}

export default function RegaloPrueba() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const c = useCarga((r) => r.pruebaRegalo(id), [id]);
  if (c.estado === "listo") return <Prueba prueba={c.datos} />;
  const respaldo = `/regalos/${encodeURIComponent(id)}` as const;
  if (c.estado === "cargando")
    return (
      <MarcoCuenta respaldo={respaldo}>
        <TituloGrande>Así se eligió</TituloGrande>
        <Esperando etiqueta="Cargando la prueba" altos={[110, 240]} />
      </MarcoCuenta>
    );
  const codigo = codigoError(c.error);
  return (
    <MarcoCuenta respaldo={respaldo} centrada>
      {codigo === "no_encontrado" ? (
        <Centrado icono="buscar" tono="gris" titulo="No encontramos esa prueba" texto="Revisa que el código esté completo." />
      ) : codigo === "paso_no_disponible" ? (
        <Centrado icono="reloj" tono="gris" titulo="Todavía no se elige" texto="La prueba sale aquí apenas se elija el regalo." acciones={[{ texto: "Volver a mirar", variante: "secundario", onPress: c.reintentar }]} />
      ) : (
        <NoCargo titulo="No pudimos cargar la prueba" onReintentar={c.reintentar} />
      )}
    </MarcoCuenta>
  );
}
