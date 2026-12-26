/** Autoexclusión: qué es, por cuánto tiempo, qué pasa hoy y el código del correo. Al final, la constancia y con quién hablar. */
import { cantidad, diaLargo, lineaDeAyuda, NOMBRE_DOCUMENTO, plazosParaAlargar, type OpcionPlazo, type TuControl } from "@clover/datos-compradores";
import { Icono as IconoBase } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useCarga } from "@/datos/repositorio";
import { BarraPasos, Boton, Casilla, Desplazable, Enlace, Grupo, Pantalla, Seccion, Texto, TituloGrande, useAtrasAndroid } from "@/locales";
import { color, espacio, esquina } from "@/tema";
import { Centrado, FilaRadio, MarcoCuenta, NotaIcono } from "../cuenta/piezas";
import { compra } from "../f1/comun/compra";
import { CampoCodigo, useCodigo } from "./Codigo";
import { useConstancia } from "./Parada";
import { conControl, Frase, Puntos, RUTA, SiFalla, TarjetaLinea, useAccion } from "./piezas";

type Paso = "que" | "plazo" | "revisar" | "codigo" | "listo" | "fallo";
const TITULOS = { plazo: "¿Por cuánto tiempo?", revisar: "Esto pasa hoy", codigo: "Escribe el código" } as const;
const ORDEN: Paso[] = ["que", "plazo", "revisar", "codigo"];

function Contenido({ control }: { control: TuControl }) {
  const { alargar: pedido } = useLocalSearchParams<{ alargar?: string }>();
  const repo = useRepositorio();
  const [alarga] = useState(pedido === "si" && control.estado === "autoexclusion");
  const [paso, setPaso] = useState<Paso>(alarga ? "plazo" : "que");
  const [plazo, setPlazo] = useState<OpcionPlazo | null>(null);
  const [entiende, setEntiende] = useState(false);
  const [valor, setValor] = useState("");
  const [enPausa, setEnPausa] = useState(false);
  const { ocupado, fallo, hacer, olvidarFallo } = useAccion();
  /* Lo que tenía al empezar: cuando quede activa ya no se puede volver a preguntar. */
  const [reserva] = useState(() => compra.enCurso()?.numeros.length ?? 0);
  const cual = plazo?.plazo ?? "6_meses";
  const pedir = useCallback(() => repo.pedirCodigoAutoexclusion(cual), [repo, cual]);
  const codigo = useCodigo(pedir);
  const aCodigo = () => {
    setPaso("codigo");
    void codigo.enviar();
  };
  const documento = NOMBRE_DOCUMENTO(control.moneda);

  const atras = () => {
    olvidarFallo();
    const i = ORDEN.indexOf(paso);
    if (paso === "fallo") return setPaso("codigo");
    if (i <= (alarga ? 1 : 0)) return router.canGoBack() ? router.back() : router.navigate(RUTA);
    setValor("");
    setPaso(ORDEN[i - 1] ?? "que");
  };
  useAtrasAndroid(() => {
    if (!ocupado) {
      if (paso === "listo") router.navigate("/boletos");
      else atras();
    }
    return true;
  });

  const activar = async (escrito = valor) => {
    if (!plazo || escrito.length < (codigo.enviado?.codigo.cifras ?? 6)) return;
    let explicado = true;
    const r = await hacer(async () => {
      try {
        return await repo.autoexcluirse(plazo.plazo, escrito, "app");
      } catch (e) {
        explicado = tieneMotivo(e);
        throw e;
      }
    });
    if (r) {
      compra.setEnCurso(null);
      return setPaso("listo");
    }
    setValor("");
    if (explicado) return;
    /* Fue un daño nuestro o la conexión: mientras tanto, que no pueda comprar. */
    olvidarFallo();
    const pausa = control.estado === "libre" ? await hacer(() => repo.tomarPausa(24, "app")) : null;
    olvidarFallo();
    setEnPausa(pausa !== null || control.estado === "pausa");
    setPaso("fallo");
  };

  if (paso === "listo") return <Listo control={control} hasta={plazo?.hasta} alarga={alarga} />;

  if (paso === "fallo")
    return (
      <MarcoCuenta titulo="Autoexclusión" centrada onAtras={atras} testID="excluir-fallo">
        <Centrado
          icono="alerta"
          tono="ambar"
          titulo={alarga ? "No quedó guardado" : "Todavía no quedó activa"}
          texto={
            alarga
              ? "Hubo un problema nuestro. La autoexclusión que ya tienes sigue activa."
              : enPausa
                ? "Hubo un problema nuestro. Mientras lo arreglamos te dejamos en pausa de 24 horas, para que no puedas comprar."
                : "No pudimos conectarnos. Revisa tu conexión e intenta de nuevo."
          }
          acciones={[
            { texto: "Intentar de nuevo", onPress: aCodigo },
            { texto: "Escribir a soporte", onPress: () => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "cuenta", texto: "No pude activar la autoexclusión." } }) },
          ]}
        />
      </MarcoCuenta>
    );

  if (paso === "que")
    return (
      <MarcoCuenta
        respaldo={RUTA}
        testID="excluir-que"
        pie={
          <Boton bloque onPress={() => setPaso("plazo")}>
            Elegir por cuánto tiempo
          </Boton>
        }
      >
        <TituloGrande detalle="Es para cuando comprar boletos dejó de ser un gusto.">Cierra la puerta por un tiempo</TituloGrande>
        <Puntos
          puntos={[
            { icono: "bloquear", titulo: "No puedes comprar", detalle: `Con tu ${documento}, en ninguna cuenta` },
            { icono: "ojo-tachado", titulo: "No te mostramos rifas", detalle: "Ni videos, avisos o correos" },
            { icono: "candado", titulo: "Nadie la puede acortar", detalle: "Tampoco soporte" },
            { icono: "silencio", titulo: "No se le cuenta a nadie", detalle: "Ni a rifadores ni a tus grupos" },
          ]}
        />
        <Seccion titulo="Lo que sigue igual">
          <Puntos
            puntos={[
              { icono: "boleto", titulo: "Tus boletos juegan", detalle: "Y ves el resultado" },
              { icono: "premio", titulo: "Tus premios se entregan", detalle: "Con el mismo plazo y respaldo" },
              { icono: "mensajes", titulo: "Soporte y reclamos", detalle: "Siempre abiertos" },
            ]}
          />
        </Seccion>
        {control.estado === "autoexclusion" ? null : (
          <Enlace centrado onPress={() => router.push(`${RUTA}/pausa`)}>
            Prefiero una pausa corta
          </Enlace>
        )}
      </MarcoCuenta>
    );

  const plazos = alarga ? plazosParaAlargar(control) : control.opciones.plazos;
  const n = ORDEN.indexOf(paso);
  return (
    <MarcoCuenta
      titulo={alarga ? "Alargar la autoexclusión" : "Autoexclusión"}
      onAtras={atras}
      testID={`excluir-${paso}`}
      pie={
        paso === "codigo" ? (
          <Boton bloque cargando={ocupado} deshabilitado={valor.length < (codigo.enviado?.codigo.cifras ?? 6)} onPress={() => void activar()}>
            {alarga ? "Alargar la autoexclusión" : "Activar la autoexclusión"}
          </Boton>
        ) : (
          <Boton bloque deshabilitado={paso === "plazo" ? !plazo : !entiende} onPress={paso === "plazo" ? () => setPaso("revisar") : aCodigo}>
            Continuar
          </Boton>
        )
      }
    >
      <BarraPasos total={3} actual={n} titulo={TITULOS[paso]} />
      {paso === "plazo" ? (
        <>
          <Grupo>
            {plazos.map((p, i) => (
              <FilaRadio
                key={p.plazo}
                texto={p.nombre}
                detalle={p.hasta ? `Hasta el ${diaLargo(p.hasta)}` : "Dura al menos 1 año. Después decides tú"}
                elegida={plazo?.plazo === p.plazo}
                onPress={() => {
                  setPlazo(p);
                  setEntiende(false);
                }}
                linea={i < plazos.length - 1}
              />
            ))}
          </Grupo>
          <NotaIcono icono="info">Cuando se cumpla el tiempo no vuelves a comprar por accidente: tienes que pedirlo.</NotaIcono>
        </>
      ) : paso === "revisar" ? (
        <>
          <Revisar control={control} reserva={alarga ? 0 : reserva} />
          <Casilla marcada={entiende} onCambio={setEntiende}>
            {plazo?.hasta ? (
              <Frase nivel="pie" fuerte={diaLargo(plazo.hasta)}>{`Entiendo que no puedo comprar hasta el ${diaLargo(plazo.hasta)} y que no se puede acortar.`}</Frase>
            ) : (
              <Frase nivel="pie" fuerte={diaLargo(plazo?.minimoHasta ?? new Date())}>{`Entiendo que no puedo comprar al menos hasta el ${diaLargo(plazo?.minimoHasta ?? new Date())} y que no se puede acortar.`}</Frase>
            )}
          </Casilla>
        </>
      ) : (
        <CampoCodigo codigo={codigo} valor={valor} onCambio={(v) => (olvidarFallo(), setValor(v))} error={fallo} ocupado={ocupado} />
      )}
      {paso === "codigo" ? null : <SiFalla>{fallo}</SiFalla>}
    </MarcoCuenta>
  );
}
export default conControl(Contenido, "Autoexclusión");

/** El servidor dijo por qué: el código no es, venció o ya no aplica. */
const tieneMotivo = (e: unknown): boolean => {
  const codigo = (e as { codigo?: string } | null)?.codigo;
  return Boolean(codigo) && codigo !== "sin_conexion" && codigo !== "desconocido";
};

function Revisar({ control, reserva }: { control: TuControl; reserva: number }) {
  const carga = useCarga((r) => r.boletos());
  const nombres = carga.estado === "listo" ? [...new Set(carga.datos.filter((b) => (b.boleto.estado === "en_venta" || b.boleto.estado === "sorteo_pendiente")).map((b) => b.rifa.nombre))] : [];
  const n = control.porSortear;
  return (
    <Puntos
      puntos={[
        ...(n > 0 ? [{ icono: "boleto" as const, titulo: n === 1 ? "Tu boleto sigue en juego" : `Tus ${n} boletos siguen en juego`, detalle: nombres.length > 0 ? nombres.slice(0, 3).join(", ") : "Y si ganas, el premio es tuyo" }] : []),
        ...(reserva > 0 ? [{ icono: "reloj" as const, titulo: "Tu reserva queda libre", detalle: cantidad(reserva, "número") }] : []),
        { icono: "sin-notificaciones", titulo: "Dejas de recibir promociones", detalle: "Solo resultados, premios y soporte" },
        { icono: "silencio", titulo: "Tus grupos y canales se silencian", detalle: "Puedes seguir leyendo tus chats" },
      ]}
    />
  );
}

function Listo({ control, hasta, alarga }: { control: TuControl; hasta?: string; alarga: boolean }) {
  const { bajar } = useConstancia();
  const linea = lineaDeAyuda(control.lineaAyuda);
  const mensaje = hasta ? `Hasta el ${diaLargo(hasta)} no puedes comprar en Clover. Te mandamos la constancia al correo.` : "No puedes comprar en Clover hasta que tú decidas volver. Te mandamos la constancia al correo.";
  return (
    <Pantalla testID="excluir-listo" style={{ backgroundColor: color.energia }}>
      <Desplazable contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: espacio[5], paddingVertical: espacio[8] }}>
        <View style={[{ width: 96, height: 96, alignItems: "center", justifyContent: "center", backgroundColor: color.sobreEnergia }, esquina.bloque]}>
          <IconoBase nombre="check" tamano={48} color={color.energia} />
        </View>
        <View style={{ gap: espacio[2] }} accessibilityLiveRegion="polite">
          <Texto nivel="h1">{alarga ? "Listo. Quedó alargada" : "Listo. Quedó activa"}</Texto>
          <Frase fuerte={hasta ? diaLargo(hasta) : "hasta que tú decidas volver"}>{mensaje}</Frase>
        </View>
        <View style={{ gap: 10 }}>
          <Boton bloque onPress={() => router.navigate("/boletos")}>
            Ir a mis boletos
          </Boton>
          <Boton bloque variante="secundario" icono="descargar" onPress={bajar}>
            Descargar la constancia
          </Boton>
        </View>
        <TarjetaLinea numero={control.lineaAyuda} detalle={linea.marcar === "tel:106" ? "Gratis, en reserva, a toda hora" : linea.corto} />
      </Desplazable>
    </Pantalla>
  );
}
