/** Piezas del pago: el reloj de la reserva, el resumen, lo que se juega en un combo y dónde está la persona (tableros PagoMinimo y PagoCombo). */
import { cantidad, cuantosPremios, DURACION_RESERVA_MS, fecha, hora, nombreCorto, nombreLoteria, nombreLugar, pesos, seCompraDesde, temporizador, temporizadorHablado, type LugarVenta, type Municipio, type Reserva, type Rifa } from "@clover/datos-compradores";
import { Bloque, CeldaNumero, useReducirMovimiento } from "@clover/ui-movil";
import { View } from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { SinTraducir } from "@/idiomas";
import { Boton, CajaIcono, Icono, Tarjeta, Texto, useTema } from "@/locales";
import type { EstadoPermisoApp } from "@/permisos/permisos";
import { color, espacio, esquina, mono } from "@/tema";
import { FotoRifa } from "../comun/rifa";
import { dibujoDe, DibujoPremio, MosaicoCombo } from "./dibujos";
import { TarjetaPremios } from "./combo";

const loteriaCorta = (rifa: Rifa) => nombreLoteria(rifa.loteria).replace(/^Lotería de(l)? /, "");

/** «Tu reserva vence en 09:22», con la barra que baja. En el último minuto pasa a ámbar. */
export function ReservaVence({ segundos, cuantos }: { segundos: number; cuantos: number }) {
  const tema = useTema();
  const urgente = segundos <= 60;
  const despues = cuantos === 1 ? "Después, el número queda libre" : "Después, los números quedan libres";
  const tinta = urgente ? color.sobreReserva : tema.texto;
  return (
    <VistaConEtiqueta
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`${urgente ? "Último minuto para pagar" : "Tu reserva vence"} en ${temporizadorHablado(segundos)}. ${despues}.`}
      style={[{ gap: espacio[3], padding: espacio[4], backgroundColor: urgente ? color.reserva : tema.superficieElevada }, esquina.tarjeta]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
        <View style={{ flex: 1 }}>
          <Texto nivel="cuerpoFuerte" style={{ color: tinta }}>
            {urgente ? "Último minuto para pagar" : "Tu reserva vence en"}
          </Texto>
          <Texto nivel="pie" style={{ color: tinta, fontSize: 13 }}>
            {despues}
          </Texto>
        </View>
        <SinTraducir>
          <Texto maxFontSizeMultiplier={1.3} style={{ ...mono, fontSize: 34, lineHeight: 40, letterSpacing: -1.4, color: tinta }}>
            {temporizador(segundos)}
          </Texto>
        </SinTraducir>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: urgente ? "rgba(0,0,0,.18)" : tema.superficieHundida }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: color.estructura, width: `${Math.min(100, (segundos * 100_000) / DURACION_RESERVA_MS)}%` }} />
      </View>
    </VistaConEtiqueta>
  );
}

/** Foto chica de la rifa: la suya, el dibujo del premio o el mosaico del combo. */
export function MiniRifa({ rifa, lado = 56 }: { rifa: Rifa; lado?: number }) {
  const clave = rifa.portada ? null : dibujoDe(rifa.nombre);
  return (
    <View style={[{ width: lado, height: lado, overflow: "hidden" }, esquina.chica]}>
      {cuantosPremios(rifa) > 1 ? <MosaicoCombo rifa={rifa} chico /> : clave ? <DibujoPremio clave={clave} /> : <FotoRifa rifa={rifa} proporcion="1:1" />}
    </View>
  );
}

const A_LA_VISTA = 12;

/** El bloque negro: qué rifa es, cuánto pagas y con qué números. */
export function ResumenPago({ rifa, reserva }: { rifa: Rifa; reserva: Reserva }) {
  const reducir = useReducirMovimiento();
  const total = pesos(reserva.total, reserva.moneda);
  const numeros = reserva.numeros.slice(0, A_LA_VISTA);
  const mas = reserva.numeros.length - numeros.length;
  return (
    <Bloque tono="negro">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <MiniRifa rifa={rifa} />
        <View style={{ flex: 1 }}>
          <Texto nivel="h3">{rifa.nombre}</Texto>
          <Texto nivel="pie" tono="2" style={{ color: color.energia }}>{`${fecha(rifa.fechaSorteo)} · ${hora(rifa.fechaSorteo)} · ${loteriaCorta(rifa)}`}</Texto>
        </View>
      </View>
      <VistaConEtiqueta accessible accessibilityLabel={`Total por ${cantidad(reserva.numeros.length, "boleto")}: ${total}`}>
        <Texto nivel="pieFuerte" style={{ color: color.energia }}>{`Total por ${cantidad(reserva.numeros.length, "boleto")}`}</Texto>
        <Texto numberOfLines={1} adjustsFontSizeToFit style={{ ...mono, fontSize: 56, lineHeight: 62, letterSpacing: -3, color: color.protagonista }}>
          {total}
        </Texto>
      </VistaConEtiqueta>
      <VistaConEtiqueta accessibilityLabel={`Tus números: ${reserva.numeros.join(", ")}`} style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
        {numeros.map((n) => (
          <CeldaNumero key={n} estatico reducir={reducir} numero={n} estado="ganador" etiqueta={`Número ${n}, reservado para ti`} ancho={92} />
        ))}
        {mas > 0 ? (
          <Texto nivel="pieFuerte" style={{ alignSelf: "center" }}>{`y ${mas} más`}</Texto>
        ) : null}
      </VistaConEtiqueta>
      <Texto nivel="pieFuerte">{`${pesos(rifa.precioBoleto, rifa.moneda)} cada uno`}</Texto>
    </Bloque>
  );
}

/** El combo que pagas: su mosaico, tu número y por qué juegas. */
export function ResumenPagoCombo({ rifa, rifador, reserva }: { rifa: Rifa; rifador: string; reserva: Reserva }) {
  const reducir = useReducirMovimiento();
  return (
    <>
      <Tarjeta>
        <View style={{ gap: espacio[3] }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <MiniRifa rifa={rifa} lado={64} />
            <View style={{ flex: 1 }}>
              <Texto nivel="h3">{`Combo de ${cuantosPremios(rifa)} premios`}</Texto>
              <Texto nivel="pie" tono="2">
                {rifador}
              </Texto>
            </View>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            {reserva.numeros.slice(0, A_LA_VISTA).map((n) => (
              <CeldaNumero key={n} estatico reducir={reducir} numero={n} estado="seleccionado" ancho={72} />
            ))}
            <Texto nivel="pie" tono="2" style={{ flex: 1, minWidth: 150 }}>
              {`${reserva.numeros.length > A_LA_VISTA ? `y ${reserva.numeros.length - A_LA_VISTA} más. ` : ""}Sortea el ${fecha(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria)}`}
            </Texto>
          </View>
        </View>
      </Tarjeta>
      <View style={{ gap: espacio[3], marginTop: espacio[3] }}>
        <Texto nivel="h2" accessibilityRole="header">
          Juegas por
        </Texto>
        <TarjetaPremios premios={rifa.premios ?? []} abren={false} lado={52} />
      </View>
    </>
  );
}

/** «Estás en Cali · Esta rifa se vende solo ahí», o el permiso por dar. Solo en rifas de un lugar. */
export function TarjetaUbicacion({ permiso, lugar, municipio, mirando, onUsar }: { permiso: EstadoPermisoApp; lugar: LugarVenta; municipio: Pick<Municipio, "codigoDane" | "nombre"> | null; mirando: boolean; onUsar: () => void }) {
  const donde = nombreLugar(lugar);
  const negado = permiso === "negado" || permiso === "bloqueado";
  const dado = permiso === "concedido";
  const sirve = municipio !== null && seCompraDesde(lugar, municipio.codigoDane) !== false;
  /* Con varios municipios en la lista se nombra el de la persona, no «5 municipios». */
  const aqui = lugar.lugares.length > 1 && municipio ? nombreCorto(municipio.nombre) : donde;
  const titulo = dado ? (sirve ? `Estás en ${aqui}` : municipio ? `Estás en ${nombreCorto(municipio.nombre)}` : "Tu ubicación está lista") : negado ? "No pudimos ver tu ubicación" : `Confirma que estás en ${donde}`;
  const detalle = dado ? (municipio && !sirve ? `Esta rifa solo se vende en ${donde}` : "Esta rifa se vende solo ahí") : negado ? "Actívala en los ajustes del celular y vuelve a intentarlo." : "Esta rifa se vende solo ahí. Miramos tu ubicación al pagar.";
  return (
    <Tarjeta>
      <View style={{ gap: espacio[3] }} accessibilityLiveRegion="polite">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <CajaIcono icono={negado ? "alerta" : "ubicacion"} />
          <View style={{ flex: 1 }}>
            <Texto nivel="cuerpoFuerte">{titulo}</Texto>
            <Texto nivel="pie" tono="2">
              {detalle}
            </Texto>
          </View>
          {dado ? <Icono nombre={municipio && !sirve ? "alerta" : "check"} tamano={24} color={municipio && !sirve ? undefined : color.protagonista} /> : null}
        </View>
        {dado ? null : (
          <Boton compacto variante="secundario" cargando={mirando} onPress={onUsar}>
            {negado ? "Reintentar" : "Usar mi ubicación"}
          </Boton>
        )}
      </View>
    </Tarjeta>
  );
}
