/**
 * C10 · Detalle de boleto. El boleto nominativo (vertical, pág. 23) con QR y código, su estado,
 * cómo se elige al ganador, la línea de tiempo de la rifa y sus datos. «Verificar» abre C15 con el
 * código puesto. Guardar en fotos (react-native-view-shot + expo-media-library), compartir y copiar.
 */
import {
  type EventoLinea,
  type Reclamo,
  fecha,
  fechaHora,
  miles,
  nombreLoteria,
  numeroBoleto,
  pesos,
  porcentaje,
} from "@clover/datos-compradores";
import * as MediaLibrary from "expo-media-library";
import { router, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { useRef, useState, type ComponentRef } from "react";
import { Modal, Pressable, Share, View } from "react-native";
import { captureRef } from "react-native-view-shot";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import {
  Aviso,
  Boleto,
  Boton,
  BotonIcono,
  Cabecera,
  CajaIcono,
  Desplazable,
  Esqueleto,
  Estado,
  Etiqueta,
  Fila,
  Hoja,
  Pantalla,
  Pasos,
  PieFijo,
  Progreso,
  Qr,
  SelloGarantias,
  Seccion,
  Texto,
  useAtrasAndroid,
  type PasoVisual,
} from "@/locales";
import { PermisoPrevio, abrirAjustesTelefono, usePermiso } from "@/permisos/permisos";
import { color, esquina, espacio, fuente, margen } from "@/tema";
import { CeldaNumero, ListaDatos, TextoPartes, copiarTexto, verificadoExtra } from "./comun/componentes";
import { useAhora } from "./comun/estado";
import { ETIQUETA_BOLETO, comoSeElige, cuentaRegresiva, ganadorDe } from "./comun/texto";

export default function C10DetalleBoleto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { avisar } = useApp();
  const ahora = useAhora(1000);
  const carga = useCarga(
    async (r) => {
      const datos = await r.boleto(id);
      const [linea, comprador, reclamo] = await Promise.all([
        r.lineaTiempo(datos.rifa.id).catch((): EventoLinea[] => []),
        r.sesion().catch(() => null),
        datos.boleto.estado === "ganador" ? r.reclamo(id).catch((): Reclamo | null => null) : Promise.resolve(null),
      ]);
      return { ...datos, linea, comprador, reclamo };
    },
    [id],
  );
  const permisoFotos = usePermiso("guardarFotos");
  const refBoleto = useRef<ComponentRef<typeof View>>(null);
  const [hoja, setHoja] = useState<"cerrada" | "opciones" | "previa">("cerrada");
  const [avisoFotos, setAvisoFotos] = useState(false);
  const [qrGrande, setQrGrande] = useState(false);

  useAtrasAndroid(() => {
    if (qrGrande) {
      setQrGrande(false);
      return true;
    }
    return false;
  }, qrGrande);

  const volver = () => (router.canGoBack() ? router.back() : router.replace("/boletos"));

  if (carga.estado !== "listo") {
    return (
      <Pantalla>
        <Cabecera titulo="Tu boleto" onAtras={volver} />
        {carga.estado === "error" ? (
          <Estado icono="error-circulo" titulo="No pudimos abrir tu boleto" texto="Revisa tu conexión e intenta de nuevo." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
        ) : (
          <EsqueletoBoleto />
        )}
      </Pantalla>
    );
  }

  const { boleto, rifa, rifador, linea, comprador, reclamo } = carga.datos;
  const numero = numeroBoleto(boleto.numero, rifa.cifras);
  const etiqueta = ETIQUETA_BOLETO[boleto.estado];
  const cuenta = boleto.estado === "en_venta" || boleto.estado === "sorteo_pendiente" ? cuentaRegresiva(rifa, ahora) : null;
  const pct = porcentaje(rifa.vendidos, rifa.cantidadBoletos);
  const ganadorNumero = rifa.resultado ? ganadorDe(rifa, rifa.resultado) : null;
  const mensaje = `Mi boleto ${numero} de la rifa ${rifa.nombre}. Verifícalo con el código ${boleto.codigo}.`;
  const garantias = [rifa.garantias.rifadorVerificado, rifa.garantias.premioVerificado, true, rifa.garantias.polizaVigente, rifa.garantias.derechosPagados].filter(Boolean).length;

  const capturar = () => captureRef(refBoleto.current as Parameters<typeof captureRef>[0], { format: "png", quality: 1, result: "tmpfile" });

  async function guardarEnFotos() {
    try {
      const uri = await capturar();
      await MediaLibrary.Asset.create(uri);
      setHoja("cerrada");
      avisar("Guardamos tu boleto en tus fotos.");
    } catch {
      setHoja("cerrada");
      setAvisoFotos(true);
    }
  }

  async function pedirGuardar() {
    setAvisoFotos(false);
    if (permisoFotos.estado === "concedido") return guardarEnFotos();
    if (permisoFotos.estado === "negado" || permisoFotos.estado === "bloqueado") {
      setHoja("cerrada");
      setAvisoFotos(true);
      return;
    }
    setHoja("previa");
  }

  async function permitirFotos() {
    const nuevo = await permisoFotos.solicitar();
    if (nuevo === "concedido") return guardarEnFotos();
    setHoja("cerrada");
    setAvisoFotos(true);
  }

  async function compartir() {
    setHoja("cerrada");
    try {
      const uri = await capturar();
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { dialogTitle: mensaje, mimeType: "image/png" });
        return;
      }
    } catch {
      /* Sin captura: se comparte el texto con el código. */
    }
    try {
      await Share.share({ message: mensaje });
    } catch {
      /* La persona cerró la hoja. */
    }
  }

  async function copiar() {
    setHoja("cerrada");
    if (await copiarTexto(boleto.codigo)) avisar("Código copiado");
  }

  const pasos = pasosLinea({
    numero,
    compradoEn: boleto.compradoEn,
    rifa,
    rifador: rifador.nombre,
    estado: boleto.estado,
    linea,
    plazo: reclamo?.plazo,
    ganadorNumero,
    pct,
  });

  return (
    <Pantalla sinZonaInferior>
      <Cabecera
        titulo="Tu boleto"
        onAtras={volver}
        acciones={<BotonIcono icono="compartir" etiqueta="Guardar o compartir" onPress={() => setHoja("opciones")} />}
      />
      <Desplazable contentContainerStyle={{ paddingTop: espacio[2] }}>
        {avisoFotos ? (
          <Aviso>
            <View style={{ gap: espacio[1] }}>
              <Texto>Para guardar tu boleto, permite el acceso a tus fotos en los ajustes del teléfono.</Texto>
              <Boton variante="texto" onPress={abrirAjustesTelefono} style={{ alignSelf: "flex-start", paddingHorizontal: 0 }}>
                Abrir ajustes del teléfono
              </Boton>
            </View>
          </Aviso>
        ) : null}

        <Pressable onPress={() => setQrGrande(true)} accessibilityRole="button" accessibilityLabel={`Código QR del boleto ${numero}. Toca para ampliarlo`}>
          <View ref={refBoleto} collapsable={false} style={{ backgroundColor: color.papel, paddingVertical: espacio[1] }}>
            <Boleto
              rifa={rifa.nombre}
              numero={numero}
              codigo={boleto.codigo}
              rotulo="BOLETO DIGITAL"
              legal="Juega con responsabilidad · +18 · Aplican condiciones"
              datos={[
                { rotulo: "SORTEO", valor: fechaHora(rifa.fechaSorteo) },
                { rotulo: "LOTERÍA", valor: rifa.loteria },
                { rotulo: "VALOR", valor: pesos(boleto.valor) },
                { rotulo: "TITULAR", valor: boleto.titular },
              ]}
            />
          </View>
        </Pressable>

        <View style={{ gap: espacio[2] }} accessibilityLiveRegion="polite">
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: espacio[2] }}>
            <Etiqueta tono={etiqueta.tono} icono={etiqueta.icono}>
              {etiqueta.texto}
            </Etiqueta>
            {cuenta ? (
              <Texto accessibilityLabel={cuenta.hablado} style={{ fontFamily: fuente.mono, fontWeight: "500" }}>
                {cuenta.texto}
              </Texto>
            ) : null}
          </View>
          {boleto.estado === "ganador" ? (
            <Texto>
              Ganaste con el <Texto nivel="dato">{numero}</Texto>.
            </Texto>
          ) : boleto.estado === "no_ganador" && ganadorNumero ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Texto>
                Ganó el <Texto nivel="dato">{ganadorNumero}</Texto>.
              </Texto>
              <Boton variante="texto" onPress={() => router.push(`/rifa/${rifa.id}/resultado`)}>
                Ver resultado
              </Boton>
            </View>
          ) : (
            <Texto nivel="datoPie" tono="2">{`Sorteo ${fechaHora(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria)}`}</Texto>
          )}
        </View>

        <Seccion titulo="Tus números en esta rifa">
          <View style={{ flexDirection: "row" }}>
            <CeldaNumero numero={numero} estado={boleto.estado === "ganador" ? "ganador" : "tuyo"} />
          </View>
          <ListaDatos
            filas={[
              ...(comprador
                ? [{ rotulo: "Titular", valor: `${comprador.nombre} ${comprador.apellido} · C.C. terminada en ${comprador.documentoTerminaEn}` }]
                : [{ rotulo: "Titular", valor: boleto.titular }]),
              { rotulo: "Comprado el", valor: fecha(boleto.compradoEn), mono: true },
              { rotulo: "Pagaste", valor: pesos(boleto.valor), mono: true },
            ]}
          />
        </Seccion>

        <Seccion titulo="Cómo se elige al ganador">
          {comoSeElige(rifa, numero).map((p, i) => (
            <TextoPartes key={i} partes={p} />
          ))}
        </Seccion>

        <Seccion titulo="Línea de tiempo de la rifa">
          <Pasos pasos={pasos} />
        </Seccion>

        <Seccion titulo="Datos de la rifa">
          <ListaDatos
            filas={[
              { rotulo: "Rifador", valor: rifador.nombre, extra: verificadoExtra(rifador.verificado) },
              { rotulo: "Premio", valor: pesos(rifa.valorPremio), mono: true },
              { rotulo: "Boletos", valor: miles(rifa.cantidadBoletos), mono: true },
              { rotulo: "Precio del boleto", valor: pesos(rifa.precioBoleto), mono: true },
              { rotulo: "Autorización", valor: rifa.garantias.autorizacion, mono: true },
            ]}
          />
          <SelloGarantias cumplidas={garantias} onPress={() => router.push(`/rifa/${rifa.id}/garantias`)} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2], marginLeft: -espacio[3] }}>
            <Boton variante="texto" onPress={() => router.push(`/rifa/${rifa.id}`)}>
              Ver la rifa
            </Boton>
            <Boton variante="texto" onPress={() => router.push(`/canal/canal-${rifa.id}`)}>
              Canal de la rifa
            </Boton>
          </View>
        </Seccion>
      </Desplazable>

      <PieFijo enPestanas style={{ paddingBottom: espacio[3] }}>
        {boleto.estado === "ganador" && reclamo && !(reclamo.entrega?.recibido ?? false) ? (
          <>
            <Boton bloque onPress={() => router.push(`/premio/${boleto.id}`)}>
              Reclamar mi premio
            </Boton>
            <Boton bloque variante="secundario" onPress={() => router.push(`/verificar/${boleto.codigo}`)}>
              Verificar
            </Boton>
          </>
        ) : (
          <Boton bloque onPress={() => router.push(`/verificar/${boleto.codigo}`)}>
            Verificar
          </Boton>
        )}
        <Texto nivel="pie" tono="2" alineacion="center">
          Cualquiera puede comprobar este boleto con el QR o el código, sin cuenta.
        </Texto>
      </PieFijo>

      <Hoja visible={hoja === "opciones"} onCerrar={() => setHoja("cerrada")} titulo={`Tu boleto ${numero}`}>
        <View>
          <Fila titulo="Guardar imagen en tus fotos" izquierda={<CajaIcono icono="descargar" tamano={40} />} onPress={() => void pedirGuardar()} />
          <Fila titulo="Compartir" izquierda={<CajaIcono icono="compartir" tamano={40} />} onPress={() => void compartir()} />
          <Fila titulo="Copiar código" detalle={boleto.codigo} detalleMono izquierda={<CajaIcono icono="copiar" tamano={40} />} onPress={() => void copiar()} linea={false} />
        </View>
      </Hoja>

      <Hoja visible={hoja === "previa"} onCerrar={() => setHoja("cerrada")}>
        <View style={{ marginHorizontal: -margen }}>
          <PermisoPrevio
            forma="fotos"
            titulo="Guarda tu boleto en tus fotos"
            texto="Necesitamos permiso para guardar la imagen de tu boleto en tus fotos. Solo guardamos esa imagen."
            boton="Continuar"
            onPermitir={() => void permitirFotos()}
            onAhoraNo={() => setHoja("cerrada")}
          />
        </View>
      </Hoja>

      <Modal visible={qrGrande} animationType="fade" onRequestClose={() => setQrGrande(false)}>
        <View style={{ flex: 1, backgroundColor: color.papel, alignItems: "center", justifyContent: "center", gap: espacio[5], padding: margen }}>
          <Qr tamano={280} etiqueta={`Código QR del boleto ${numero}`} />
          <Texto nivel="dato">{boleto.codigo}</Texto>
          <Boton variante="secundario" onPress={() => setQrGrande(false)}>
            Cerrar
          </Boton>
        </View>
      </Modal>
    </Pantalla>
  );
}

/** Línea de tiempo de C10: Compra, Cierre de ventas, Sorteo, Resultado y Entrega del premio. */
export function pasosLinea(d: {
  numero: string;
  compradoEn: string;
  rifa: { id: string; estado: string; cierreVentas: string; fechaSorteo: string; loteria: string; vendidos: number; cantidadBoletos: number; resultado?: { premioMayor: string; serie?: string } };
  rifador: string;
  estado: "en_venta" | "sorteo_pendiente" | "ganador" | "no_ganador";
  linea: EventoLinea[];
  plazo?: string;
  ganadorNumero: string | null;
  pct: number;
}): PasoVisual[] {
  const { rifa } = d;
  const hecho = (titulo: string) => d.linea.find((e) => e.titulo === titulo)?.hecho ?? false;
  const cierreHecho = rifa.estado !== "en_venta" || hecho("Cierre de ventas");
  const sorteoHecho = rifa.estado === "sorteada" || hecho("Sorteo");
  const resultadoHecho = Boolean(rifa.resultado);
  const entregado = hecho("Entrega del premio");
  const r = rifa.resultado;
  const lista: { titulo: string; hecho: boolean; texto: string; accion?: PasoVisual["accion"] }[] = [
    { titulo: "Compra", hecho: true, texto: `Compraste el ${d.numero} el ${fecha(d.compradoEn)}.` },
    {
      titulo: "Cierre de ventas",
      hecho: cierreHecho,
      texto: !cierreHecho
        ? `Ventas abiertas hasta el ${fechaHora(rifa.cierreVentas)}.`
        : rifa.vendidos >= rifa.cantidadBoletos
          ? `Se vendieron los ${miles(rifa.cantidadBoletos)} boletos.`
          : `Ventas cerradas · ${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos.`,
      accion: !cierreHecho ? (
        <View style={{ marginTop: espacio[2] }}>
          <Progreso valor={d.pct} fina izquierda={`${d.pct} % vendido`} derecha={`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos`} />
        </View>
      ) : undefined,
    },
    { titulo: "Sorteo", hecho: sorteoHecho, texto: `${fechaHora(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria)}.` },
    {
      titulo: "Resultado",
      hecho: resultadoHecho,
      texto: r && d.ganadorNumero
        ? `Premio mayor ${r.premioMayor}${r.serie ? `, serie ${r.serie}` : ""}. Ganó el ${d.ganadorNumero}.`
        : "Lo publicamos aquí cuando lo confirmemos en dos fuentes oficiales.",
    },
    {
      titulo: "Entrega del premio",
      hecho: entregado,
      texto:
        d.estado === "ganador"
          ? entregado
            ? "Recibiste tu premio."
            : d.plazo
              ? `Reclama tu premio antes del ${fecha(d.plazo)}.`
              : "Reclama tu premio."
          : resultadoHecho
            ? entregado
              ? "Entregado a la persona ganadora"
              : "En coordinación"
            : `La coordina ${d.rifador} con la persona ganadora.`,
    },
  ];
  const actual = lista.findIndex((p) => !p.hecho);
  return lista.map((p, i) => ({
    titulo: p.titulo,
    estado: p.hecho ? "hecho" : i === actual ? "actual" : "pendiente",
    texto: p.texto,
    accion: p.accion,
  }));
}

function EsqueletoBoleto() {
  return (
    <View style={{ paddingHorizontal: margen, gap: espacio[4], paddingTop: espacio[2] }} accessible accessibilityLabel="Cargando tu boleto">
      <View style={{ height: 230, backgroundColor: color.neutro[900], borderTopLeftRadius: 16 }} />
      <View style={{ height: 260, backgroundColor: color.neutro[100], ...esquina.m, borderTopLeftRadius: 0 }} />
      <Esqueleto alto={24} ancho={160} />
      <Esqueleto alto={16} ancho="80%" />
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ flexDirection: "row", gap: espacio[3] }}>
          <Esqueleto alto={24} ancho={24} />
          <View style={{ flex: 1, gap: espacio[1] }}>
            <Esqueleto alto={16} ancho="40%" />
            <Esqueleto alto={14} ancho="70%" />
          </View>
        </View>
      ))}
    </View>
  );
}
