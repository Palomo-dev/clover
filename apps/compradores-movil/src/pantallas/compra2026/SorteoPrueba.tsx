/**
 * La prueba del sorteo con número al azar (tablero PruebaSorteo): cómo salió el boleto, a qué horas y los datos para
 * comprobarlo. Es pública. Antes de que salga el número dice cuándo se publica. Lo que la fuente no trae no se muestra.
 */
import { fecha, fechaHora, hora, horaConSegundos, huellaEnGrupos, miles, type SorteoRifa } from "@clover/datos-compradores";
import { Bloque, CifraMonumental } from "@clover/ui-movil";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Share, View } from "react-native";
import { useDocumento } from "@/datos/documentos";
import { codigoError, useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Enlace, Fila, Grupo, Icono, Seccion, Tarjeta, Texto, TituloGrande, useTema } from "@/locales";
import { espacio } from "@/tema";
import { Centrado, Esperando, MarcoCuenta, NoCargo } from "../cuenta/piezas";
import { NumeroAzar } from "./sorteo-piezas";

const hay = (v: string | undefined): v is string => Boolean(v && v !== "No disponible");

function Prueba({ sorteo }: { sorteo: SorteoRifa }) {
  const tema = useTema();
  const { avisar } = useApp();
  const abrirDocumento = useDocumento();
  const [bajando, setBajando] = useState(false);
  const [completo, setCompleto] = useState(false);
  const r = sorteo.resultado;
  if (!r) return null;
  const n = r.numeroAleatorio;
  const lista = sorteo.listaSellada;
  const codigo = encodeURIComponent(sorteo.rifa.codigo ?? sorteo.rifa.id);
  const registro = n.fuente.enlaceExplorador;
  const hecho = <Icono nombre="check" tamano={20} color={tema.textoSecundario} etiqueta="Hecho" />;
  const datos: [string, string | undefined][] = [
    ["Huella de la lista", lista ? huellaEnGrupos(lista.huella) : undefined],
    ["Transacción", n.fuente.ensayo ? undefined : n.fuente.transaccion],
    ["Servicio de azar", n.fuente.ensayo ? undefined : n.fuente.servicio],
    ["Red pública", n.fuente.ensayo ? undefined : n.fuente.red],
  ];
  const visibles = datos.filter((d): d is [string, string] => hay(d[1]));
  const compartir = () => void Share.share({ message: `Así salió el sorteo de ${sorteo.rifa.nombre}. https://goclover.app/rifas/${codigo}/sorteo/prueba` }).catch(() => undefined);
  const descargar = async () => {
    setBajando(true);
    try {
      await abrirDocumento(`/rifas/${codigo}/prueba-sorteo.pdf`);
    } finally {
      setBajando(false);
    }
  };
  return (
    <MarcoCuenta
      titulo="La prueba"
      respaldo={`/rifa/${sorteo.rifa.id}/sorteo`}
      acciones={<BotonIcono variante="relleno" icono="compartir" etiqueta="Compartir" onPress={compartir} />}
      testID="sorteo-prueba"
    >
      <TituloGrande>{r.vendido ? "Así salió el número ganador" : "Así salió el número de este intento"}</TituloGrande>
      <Bloque tono="pino">
        <Texto nivel="pieFuerte">{r.vendido ? "Ganó el boleto" : "Número sorteado, sin vender"}</Texto>
        <CifraMonumental tamano="numero" valor={r.numero} />
        <Texto nivel="pieFuerte" tono="verde">{`${sorteo.rifa.nombre} · ${fecha(sorteo.horaAutorizada)}`}</Texto>
      </Bloque>
      <Grupo>
        {lista ? <Fila icono="candado" titulo="La lista se cerró antes" detalle={`${fecha(lista.cerradaEn)} · ${horaConSegundos(lista.cerradaEn)} · ${miles(lista.vendidos)} boletos`} derecha={hecho} /> : null}
        <Fila icono="reloj" titulo="Se pidió el número" detalle={horaConSegundos(n.solicitadoEn)} derecha={hecho} />
        <Fila icono="azar" titulo="El número llegó de afuera" detalle={horaConSegundos(n.recibidoEn)} derecha={hecho} />
        <Fila
          icono={r.vendido ? "ganador" : "info"}
          titulo={r.vendido ? `Gana el boleto ${r.numero}` : "Sin ganador en este intento"}
          detalle={r.vendido ? `Son las ${n.cifras} últimas cifras` : `El ${r.numero} no se vendió`}
          derecha={hecho}
          linea={false}
        />
      </Grupo>
      <Seccion titulo="Número al azar">
        <Tarjeta style={{ gap: espacio[2] }}>
          <NumeroAzar numero={n} completo={completo} />
          <Texto nivel="pie" tono="2">{`Sus ${n.cifras} últimas cifras dan el boleto ${r.numero}.`}</Texto>
          {completo ? null : <Enlace onPress={() => setCompleto(true)}>Ver el número completo</Enlace>}
        </Tarjeta>
      </Seccion>
      {visibles.length ? (
        <Seccion titulo="Datos técnicos">
          <Tarjeta style={{ gap: espacio[3] }}>
            {visibles.map(([rotulo, valor]) => (
              <View key={rotulo}>
                <Texto nivel="pieFuerte">{rotulo}</Texto>
                <Texto nivel="datoPie" selectable>
                  {valor}
                </Texto>
              </View>
            ))}
          </Tarjeta>
        </Seccion>
      ) : null}
      <Texto nivel="pie" tono="2">
        La lista se cierra antes de pedir el número y después ya no cambia.
      </Texto>
      {/* El documento es del número ganador: un intento sin vender no lo tiene. */}
      {r.vendido ? (
        <Boton bloque variante="secundario" icono="descargar" cargando={bajando} onPress={() => void descargar()}>
          Descargar la prueba
        </Boton>
      ) : null}
      {registro && !n.fuente.ensayo && /^https:\/\//.test(registro) ? (
        <Enlace onPress={() => void Linking.openURL(registro).catch(() => avisar("No pudimos abrir el enlace.", "falla"))}>Ver en el registro público</Enlace>
      ) : null}
    </MarcoCuenta>
  );
}

export default function SorteoPrueba() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const c = useCarga((r) => r.sorteo(id), [id]);
  if (c.estado === "listo" && c.datos.resultado) return <Prueba sorteo={c.datos} />;
  const respaldo = `/rifa/${id}/sorteo` as const;
  if (c.estado === "cargando")
    return (
      <MarcoCuenta titulo="La prueba" respaldo={respaldo}>
        <Esperando etiqueta="Cargando la prueba del sorteo" altos={[90, 170, 260]} />
      </MarcoCuenta>
    );
  return (
    <MarcoCuenta titulo="La prueba" respaldo={respaldo} centrada>
      {c.estado === "error" && codigoError(c.error) !== "no_encontrado" ? (
        <NoCargo titulo="No pudimos cargar la prueba" onReintentar={c.reintentar} />
      ) : c.estado === "listo" && c.datos.tipo === "numero_aleatorio" ? (
        <Centrado
          icono="reloj"
          tono="gris"
          titulo="La prueba sale con el número"
          texto={c.datos.momento === "antes" ? `El número se pide el ${fecha(c.datos.horaAutorizada)} a las ${hora(c.datos.horaAutorizada)}. Apenas llegue, la ves aquí.` : "Apenas llegue el número, la ves aquí."}
          acciones={[{ texto: "Ver el sorteo", onPress: () => router.replace(respaldo) }]}
        />
      ) : c.estado === "listo" ? (
        <Centrado icono="info" tono="gris" titulo="Este sorteo va con una lotería" texto={`El resultado lo publica la lotería. Se juega el ${fechaHora(c.datos.horaAutorizada)}.`} acciones={[{ texto: "Ver el sorteo", onPress: () => router.replace(respaldo) }]} />
      ) : (
        <Centrado icono="buscar" tono="gris" titulo="No encontramos esa prueba" texto="Revisa que el enlace esté completo." />
      )}
    </MarcoCuenta>
  );
}
