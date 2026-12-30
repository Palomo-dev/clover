/**
 * El sorteo antes de empezar (tablero SorteoAntes): cuándo es, cuánto falta, tus boletos, qué vas a ver y el aviso.
 * Mientras se juega (tableros SorteoVivo y SorteoCaida) muestra la transmisión y el número apenas llega. Con resultado: si es de lotería lleva a la pantalla del resultado; si es de
 * número al azar lo muestra aquí (tablero SorteoResultado).
 */
import { avancePremio, fecha, fechaHora, horaConSegundos, miles, nivelDe, pasosDelSorteo, relojSorteo, type SorteoRifa } from "@clover/datos-compradores";
import { Bloque, CifraMonumental, TEXTO_NIVEL } from "@clover/ui-movil";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Chip, Datos, Enlace, Fila, Grupo, Hoja, Pasos, Seccion, Tarjeta, Texto, TituloGrande } from "@/locales";
import { espacio, margen } from "@/tema";
import { compartirRifa } from "../f1/comun/piezas";
import { AsiSaleElGanador } from "../comun/rifa";
import { Esperando, MarcoCuenta, NoCargo } from "../cuenta/piezas";
import { FichaNumero } from "../f2/comun/componentes";
import { useAhora } from "../f2/comun/estado";
import { BotonRecordar } from "./recordar";
import { CajaTransmision, letreroTransmision, MarcadorEnVivo, NumeroAzar, useAnuncio } from "./sorteo-piezas";

/** Con muchos boletos se muestran unos pocos y el paso a la lista completa. */
const MAXIMO_A_LA_VISTA = 12;
const CUANTOS = ["", "Uno", "Dos", "Tres", "Cuatro", "Cinco", "Seis", "Siete", "Ocho", "Nueve", "Diez"];

/** Lo que se dice en voz alta cuando el sorteo cambia. */
function anuncioDe(s: SorteoRifa): string {
  if (s.tipo !== "numero_aleatorio") return "";
  if (s.resultado) return s.resultado.vendido ? `Ganó el boleto ${s.resultado.numero}.` : `El ${s.resultado.numero} no se vendió. No hubo ganador en este intento.`;
  if (s.numeroAleatorio) return `Llegó el número: ${s.numeroAleatorio.ultimasCifras}. Miramos si se vendió.`;
  if (s.transmision?.estado === "reconectando") return "La señal se cortó un momento. El sorteo sigue.";
  return s.momento === "en_vivo" ? "El sorteo empezó. Esperando el número." : "";
}

export default function Sorteo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const { avisar } = useApp();
  const ahora = useAhora(30_000);
  const [como, setComo] = useState(false);
  const [vivo, setVivo] = useState<SorteoRifa | null>(null);
  const carga = useCarga(
    async (r) => {
      const [sorteo, { rifa }, boletos] = await Promise.all([r.sorteo(id), r.rifa(id).catch(() => ({ rifa: null })), r.boletos().catch(() => [])]);
      // Con lotería el resultado confirmado puede llegar antes de que el sorteo cambie de momento.
      const confirmado = sorteo.tipo !== "numero_aleatorio" && Date.parse(sorteo.horaAutorizada) <= Date.now() ? await r.resultado(id).catch(() => null) : null;
      const premiado = boletos.find((b) => b.rifa.id === id && b.boleto.estado === "ganador");
      const avance = avancePremio(premiado ? await r.reclamo(premiado.boleto.id).catch(() => null) : null);
      return { sorteo, avance, confirmado: Boolean(confirmado), rifa, boletos: boletos.filter((b) => b.rifa.id === id).map((b) => b.boleto) };
    },
    [id],
  );
  const listo = carga.estado === "listo";
  useEffect(() => (listo ? repo.suscribirSorteo(id, setVivo) : undefined), [repo, id, listo]);

  const actual = vivo ?? (listo ? carga.datos.sorteo : null);
  useAnuncio(actual ? anuncioDe(actual) : "");

  if (carga.estado !== "listo")
    return (
      <MarcoCuenta titulo="El sorteo" respaldo={`/rifa/${id}`} centrada={carga.estado === "error"} testID="sorteo">
        {carga.estado === "error" ? <NoCargo titulo="No pudimos abrir el sorteo" onReintentar={carga.reintentar} /> : <Esperando etiqueta="Cargando el sorteo" altos={[220, 172, 76, 240]} />}
      </MarcoCuenta>
    );

  const { rifa, boletos, avance } = carga.datos;
  const s = vivo ?? carga.datos.sorteo;
  const aleatorio = s.tipo === "numero_aleatorio";
  if ((s.momento === "resultado" || carga.datos.confirmado) && !aleatorio) return <Redirect href={`/rifa/${id}/resultado`} />;

  const antes = s.momento === "antes";
  const sinVender = s.momento === "sin_vender" || s.momento === "reprogramar";
  const reloj = relojSorteo(ahora, s.horaAutorizada);
  const partes: [number | string, string][] = [...(reloj.dias ? [[reloj.dias, "d"] as [number, string]] : []), ...(reloj.dias || reloj.horas ? [[reloj.horas, "h"] as [number, string]] : []), ...(reloj.dias ? [] : [[reloj.minutos || (reloj.horas ? 0 : "<1"), "min"] as [number, string]])];
  const redes = s.transmision?.redes ?? [];
  const n = s.tusBoletos.length;
  const pasos = pasosDelSorteo(s, ahora);
  const salio = s.momento === "resultado" ? s.resultado : undefined;
  const mio = salio?.vendido && s.tusBoletos.includes(salio.numero) ? boletos.find((b) => b.numero === salio.numero) : undefined;
  const gane = Boolean(salio?.vendido && s.tusBoletos.includes(salio.numero));
  const sinDueno = sinVender && s.resultado && !s.resultado.vendido ? s.resultado : undefined;
  const enVivo = aleatorio && s.momento === "en_vivo";
  const reconectando = enVivo && s.transmision?.estado === "reconectando";
  const letrero = aleatorio ? letreroTransmision(s) : null;
  const [titulo, texto] = letrero
    ? [letrero.titulo, letrero.texto]
    : salio
    ? ["Terminó", `${fechaHora(s.horaAutorizada)}, hora de Colombia`]
    : sinDueno
      ? ["Terminó", `${fechaHora(sinDueno.numeroAleatorio.recibidoEn)}, hora de Colombia`]
    : sinVender
    ? [s.reprogramacion?.estadoTexto ?? s.estadoTexto, s.reprogramacion?.nuevaFecha ? `Nueva fecha: ${fechaHora(s.reprogramacion.nuevaFecha)}` : (s.reprogramacion?.nuevaFechaTexto ?? "")]
    : [antes && !reloj.terminado ? "Aún no empieza" : aleatorio ? "Se está jugando" : "Esperando el resultado", `${fechaHora(s.horaAutorizada)}, hora de Colombia`];

  const abrirRed = (enlace: string) => {
    if (!/^https:\/\//.test(enlace)) return avisar("Ese enlace todavía no está disponible.");
    void Linking.openURL(enlace).catch(() => avisar("No pudimos abrir el enlace.", "falla"));
  };

  const dondeMas = redes.length > 0 ? (
    <Seccion titulo={reconectando ? "Míralo mientras tanto en" : "También en"}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
        {redes.map((r) => (
          <Chip key={r.red} onPress={() => abrirRed(r.enlace)}>
            {r.nombre}
          </Chip>
        ))}
      </View>
    </Seccion>
  ) : null;

  return (
    <MarcoCuenta
      titulo={aleatorio ? "Sorteo en vivo" : "El sorteo"}
      subtitulo={s.rifa.nombre}
      respaldo={`/rifa/${id}`}
      acciones={rifa ? <BotonIcono variante="relleno" icono="compartir" etiqueta="Compartir" onPress={() => void compartirRifa(rifa)} /> : undefined}
      refrescar={{ actualizando: carga.actualizando, onRefresh: () => void carga.recargar() }}
      pie={
        antes && !reloj.terminado ? (
          <BotonRecordar rifaId={id} inicial={s.recordatorio} />
        ) : sinDueno && !s.reprogramacion?.nuevaFecha ? (
          <BotonRecordar nuevaFecha rifaId={id} inicial={s.recordatorio} />
        ) : gane ? (
          <Boton bloque grande iconoFinal="adelante" onPress={() => router.push(mio ? `/premio/${mio.id}` : "/boletos")}>
            {avance === "por_reclamar" ? "Reclamar mi premio" : "Ver mi premio"}
          </Boton>
        ) : aleatorio ? undefined : (
          <Boton bloque grande onPress={() => router.push(`/rifa/${id}/resultado`)}>
            Ver el resultado
          </Boton>
        )
      }
      capas={
        <Hoja visible={como} onCerrar={() => setComo(false)} titulo="Cómo se elige al ganador">
          {s.comoSeElige ? (
            <>
              <Texto>{s.comoSeElige.explicacion}</Texto>
              {s.comoSeElige.pasos.map((p) => (
                <View key={p.titulo} style={{ gap: 2 }}>
                  <Texto nivel="cuerpoFuerte">{p.titulo}</Texto>
                  <Texto nivel="pie" tono="2">
                    {p.detalle}
                  </Texto>
                </View>
              ))}
              <Texto nivel="pie" tono="2">
                {s.comoSeElige.sinVender.texto}
              </Texto>
            </>
          ) : (
            <>
              {s.conLoteria ? <Texto>{s.conLoteria.explicacion}</Texto> : null}
              {rifa ? <AsiSaleElGanador rifa={rifa} /> : null}
            </>
          )}
        </Hoja>
      }
      testID="sorteo"
    >
      <View style={{ marginHorizontal: -margen }}>
        <CajaTransmision sorteo={s} titulo={titulo} texto={texto} franja={[rifa ? TEXTO_NIVEL[nivelDe(rifa)] : "", s.avisoLegal].filter(Boolean).join(" · ")} onGrabacion={abrirRed} />
        {antes && !reloj.terminado ? (
          <Bloque tono="pino" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}>
            <View accessible accessibilityRole="timer" accessibilityLabel={reloj.etiqueta}>
              <Texto nivel="pieFuerte">Empieza en</Texto>
              <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: espacio[2] }}>
                {partes.map(([v, u]) => (
                  <View key={u} style={{ flexDirection: "row", alignItems: "baseline", gap: 2 }}>
                    <Texto nivel="display" style={{ fontSize: 76, lineHeight: 84 }}>
                      {String(v)}
                    </Texto>
                    <Texto nivel="h1">{u}</Texto>
                  </View>
                ))}
              </View>
            </View>
            <Texto nivel="pieFuerte">{`Cierre de ventas: ${fechaHora(s.rifa.cierreVentas)}`}</Texto>
          </Bloque>
        ) : null}
        {enVivo ? <MarcadorEnVivo sorteo={s} /> : null}
        {salio ? (
          <Bloque tono={gane ? "trebol" : "pino"} style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}>
            <Texto nivel="pieFuerte">Ganó el boleto</Texto>
            <CifraMonumental tamano="numero" valor={salio.numero} />
            <Texto nivel="pieFuerte">{`${gane ? "¡Es tuyo! · " : n > 0 ? "Esta vez no fue el tuyo · " : ""}${fecha(salio.numeroAleatorio.recibidoEn)} · ${horaConSegundos(salio.numeroAleatorio.recibidoEn)}`}</Texto>
          </Bloque>
        ) : null}
        {sinDueno ? (
          <Bloque tono="menta" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}>
            <Texto nivel="pieFuerte">Número sorteado</Texto>
            <CifraMonumental tamano="numero" valor={sinDueno.numero} />
            <Texto nivel="pieFuerte">Boleto sin vender</Texto>
          </Bloque>
        ) : null}
      </View>
      {sinDueno ? (
        <TituloGrande detalle={`${n === 1 ? "Tu boleto sigue participando." : n > 1 ? "Tus boletos siguen participando." : "Los boletos vendidos siguen participando."} ${s.reprogramacion?.nuevaFecha ? "Ya hay nueva fecha." : "Se fija una nueva fecha y te avisamos."}`}>No hubo ganador en este intento</TituloGrande>
      ) : sinVender && s.reprogramacion ? (
        <Texto>{s.reprogramacion.aviso}</Texto>
      ) : null}
      {sinDueno ? (
        <Datos
          pares={[
            { rotulo: "Nueva fecha", valor: s.reprogramacion?.nuevaFecha ? fechaHora(s.reprogramacion.nuevaFecha) : "Por definir" },
            { rotulo: "Intento", valor: String(s.intento) },
          ]}
        />
      ) : null}
      {s.falla ? <Texto>{s.falla}</Texto> : null}
      {n > 0 ? (
        <Tarjeta style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: espacio[3] }}>
          <View>
            <Texto nivel="h3">{n === 1 ? "Tu boleto" : "Tus boletos"}</Texto>
            <Texto nivel="pie" tono="2">{salio ? (gane ? "Uno ganó" : "Esta vez no ganaste") : `${CUANTOS[n] ?? miles(n)} en juego`}</Texto>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: espacio[2], maxWidth: "100%", flexShrink: 1 }}>
            {s.tusBoletos.slice(0, MAXIMO_A_LA_VISTA).map((num) => {
              const mio = boletos.find((b) => b.numero === num);
              return <FichaNumero key={num} numero={num} tono={!salio ? "normal" : salio.vendido && num === salio.numero ? "ganador" : "apagado"} onPress={mio ? () => router.push(`/boleto/${mio.id}`) : undefined} />;
            })}
            {n > MAXIMO_A_LA_VISTA ? (
              <Enlace etiqueta="Ver todos mis boletos" onPress={() => router.push("/boletos")}>
                {`y ${miles(n - MAXIMO_A_LA_VISTA)} más`}
              </Enlace>
            ) : null}
          </View>
        </Tarjeta>
      ) : null}
      {salio ? (
        <Seccion titulo="Así salió">
          <Tarjeta style={{ gap: espacio[2] }}>
            <Texto nivel="pie" tono="2">
              Número al azar
            </Texto>
            <NumeroAzar numero={salio.numeroAleatorio} />
            <Texto nivel="pie" tono="2">{`Sus ${salio.numeroAleatorio.cifras} últimas cifras dan el boleto ${salio.numero}.`}</Texto>
          </Tarjeta>
        </Seccion>
      ) : null}
      {aleatorio && s.resultado ? (
        <Grupo>
          <Fila icono="verificado" titulo={salio ? "Ver la prueba completa" : "Ver la prueba de este intento"} detalle="Horas, número y huella de la lista" linea={false} onPress={() => router.push(`/rifa/${id}/prueba`)} />
        </Grupo>
      ) : null}
      {reconectando ? dondeMas : null}
      {pasos.length > 0 ? (
        <Seccion titulo={antes ? "Qué vas a ver" : salio || sinDueno ? "Qué pasó" : "Qué está pasando"}>
          <Tarjeta>
            <Pasos pasos={pasos} />
          </Tarjeta>
          <Enlace onPress={() => setComo(true)}>Cómo se elige al ganador</Enlace>
        </Seccion>
      ) : (
        <Enlace onPress={() => setComo(true)}>Cómo se elige al ganador</Enlace>
      )}
      {reconectando ? null : dondeMas}
    </MarcoCuenta>
  );
}
