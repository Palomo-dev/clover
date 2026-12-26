/** «Tu control» mientras no puede comprar: en pausa, con la autoexclusión activa o esperando para volver. */
import { diaLargo, diaYHora, fecha, faltaDePausa, lineaDeAyuda, plazosParaAlargar, PERIODO, pesos, type RegresoPedido, type TuControl } from "@clover/datos-compradores";
import { Bloque, Icono as IconoBase, estiloFamilia } from "@clover/ui-movil";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useDocumento } from "@/datos/documentos";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useControl } from "@/estado/control";
import { Boton, Dialogo, Fila, Grupo, Seccion, Texto } from "@/locales";
import { color, espacio } from "@/tema";
import { Aparte, Centrado, MarcoCuenta, NotaIcono } from "../cuenta/piezas";
import { pegarPesos } from "../cuenta/textos";
import { RUTA, SiFalla, TarjetaLinea, useAccion } from "./piezas";

/** Cifra enorme en Trébol con su unidad al lado: lo que falta. */
function Falta({ cifra, resto, sobre = color.protagonista }: { cifra: string; resto: string; sobre?: string }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: espacio[2] }}>
      <Texto accessibilityRole="text" maxFontSizeMultiplier={1.2} style={[estiloFamilia(800, "marca"), { fontSize: 72, lineHeight: 78, letterSpacing: -2.9, color: sobre }]}>
        {cifra}
      </Texto>
      <Texto nivel="h3">{resto}</Texto>
    </View>
  );
}

const Encabezado = ({ icono, children }: { icono: "pausa" | "bloquear" | "reloj"; children: string }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
    <IconoBase nombre={icono} tamano={20} color={color.energia} />
    <Texto nivel="cuerpoFuerte">{children}</Texto>
  </View>
);

function useRefresco() {
  const { recargar } = useControl();
  const [actualizando, setActualizando] = useState(false);
  return {
    actualizando,
    onRefresh: () => {
      setActualizando(true);
      void recargar().finally(() => setActualizando(false));
    },
  };
}

/* ---------- En pausa ---------- */

export function EnPausa({ control }: { control: TuControl }) {
  const refrescar = useRefresco();
  const hasta = control.pausa?.hasta ?? new Date().toISOString();
  const { cifra, resto } = faltaDePausa(new Date(), hasta);
  const linea = lineaDeAyuda(control.lineaAyuda);
  const mayor = control.opciones.pausas.at(-1);
  return (
    <MarcoCuenta titulo="Tu control" testID="control-pausa" refrescar={refrescar}>
      <Bloque tono="pino" style={{ gap: espacio[2] }}>
        <Encabezado icono="pausa">Estás en pausa</Encabezado>
        <Falta cifra={cifra} resto={resto} />
        <Texto nivel="pie">{`Termina el ${diaYHora(hasta)}.`}</Texto>
      </Bloque>
      <Grupo>
        <Fila icono="boleto" titulo="Tus boletos" detalle={control.porSortear > 0 ? `${control.porSortear} por sortear` : "Ninguno por sortear"} onPress={() => router.navigate("/boletos")} />
        <Fila icono="premio" titulo="Tus premios" detalle="Se reclaman igual que siempre" onPress={() => router.navigate("/boletos")} linea={control.limites.length > 0} />
        {control.limites.length > 0 ? <Fila icono="reloj" titulo="Tus límites" detalle="Siguen puestos" linea={false} /> : null}
      </Grupo>
      <Seccion titulo="¿Necesitas más tiempo?">
        <Grupo>
          {mayor ? <Fila icono="pausa" titulo="Alargar la pausa" detalle={`Hasta ${mayor.nombre} más`} onPress={() => router.push(`${RUTA}/pausa`)} /> : null}
          <Fila icono="bloquear" titulo="Autoexclusión" detalle="6 meses o más" onPress={() => router.push(`${RUTA}/autoexclusion`)} />
          <Fila icono="mensajes" titulo="Hablar con alguien" detalle={`${linea.nombre}, ${linea.corto.toLowerCase()}`} onPress={() => router.push(`${RUTA}/ayuda`)} linea={false} />
        </Grupo>
      </Seccion>
    </MarcoCuenta>
  );
}

/* ---------- Con la autoexclusión activa ---------- */

export function Excluida({ control }: { control: TuControl }) {
  const x = control.autoexclusion;
  if (!x) return null;
  if (x.regreso) return x.regreso.sePuedeConfirmar ? <ConfirmarRegreso regreso={x.regreso} /> : <RegresoEnEspera regreso={x.regreso} />;
  if (x.puedePedirVolver) return <Cumplida control={control} />;
  return <Activa control={control} />;
}

const DURO = { "6_meses": "Se cumplieron los 6\u00A0meses", "1_ano": "Se cumplió el año", sin_fecha: "Se cumplió el tiempo mínimo" } as const;

/** Ya podría volver, pero nada cambia hasta que lo pida. */
function Cumplida({ control }: { control: TuControl }) {
  const { avisar } = useApp();
  return (
    <MarcoCuenta titulo="Tu control" sinAtras centrada testID="control-cumplida">
      <Centrado
        icono="check"
        titulo={DURO[control.autoexclusion?.plazo ?? "6_meses"]}
        texto="Sigue activa hasta que tú decidas. No hay afán: puedes dejarla el tiempo que quieras."
        acciones={[
          { texto: "Seguir sin comprar", onPress: () => (avisar("Sigue activa. Aquí estamos si necesitas algo"), router.navigate("/boletos")) },
          { texto: "Quiero volver a comprar", onPress: () => router.push(`${RUTA}/volver`) },
        ]}
      />
    </MarcoCuenta>
  );
}

function Activa({ control }: { control: TuControl }) {
  const refrescar = useRefresco();
  const x = control.autoexclusion;
  if (!x) return null;
  const alargar = plazosParaAlargar(control);
  const lista = alargar.map((p) => (p.plazo === "sin_fecha" ? "sin fecha" : `a ${p.nombre}`)).join(" o ");
  const dias = x.diasRestantes;
  return (
    <MarcoCuenta titulo="Tu control" sinAtras testID="control-excluido" refrescar={refrescar}>
      <Bloque tono="pino" style={{ gap: espacio[2] }}>
        <Encabezado icono="bloquear">Autoexclusión activa</Encabezado>
        {x.hasta && dias !== undefined ? (
          <Falta cifra={String(dias)} resto={dias === 1 ? "día más" : "días más"} />
        ) : (
          <Texto nivel="h1" accessibilityRole="text">
            Sin fecha de fin
          </Texto>
        )}
        <Texto nivel="pie">{x.hasta ? `Del ${fecha(x.desde)} al ${fecha(x.hasta)}. No se puede acortar.` : `Desde el ${fecha(x.desde)}. Desde el ${fecha(x.volverDesde)} puedes pedir volver.`}</Texto>
      </Bloque>
      <Grupo>
        <FilaConstancia />
        {alargar.length > 0 ? <Fila icono="mas" titulo="Alargarla" detalle={lista.charAt(0).toUpperCase() + lista.slice(1)} onPress={() => router.push(`${RUTA}/autoexclusion?alargar=si`)} /> : null}
        <Fila icono="historial" titulo="En qué has gastado" onPress={() => router.push(`${RUTA}/actividad`)} linea={false} />
      </Grupo>
      <Seccion titulo="No tienes que hacerlo a solas">
        <View style={{ gap: espacio[3] }}>
          <TarjetaLinea numero={control.lineaAyuda} detalle={control.lineaAyuda === "106" ? "Salud mental, gratis y a toda hora" : "Gratis y en reserva"} />
          <Grupo>
            <Fila icono="info" titulo="Más ayuda" detalle="Señales, consejos y a quién acudir" onPress={() => router.push(`${RUTA}/ayuda`)} linea={false} />
          </Grupo>
        </View>
      </Seccion>
    </MarcoCuenta>
  );
}

/** La constancia en PDF; también se manda al correo. */
export function useConstancia() {
  const abrir = useDocumento();
  return { bajar: () => void abrir("/cuenta/control/constancia.pdf") };
}
function FilaConstancia() {
  const { bajar } = useConstancia();
  return <Fila icono="documento" titulo="Constancia" detalle="PDF · también está en tu correo" onPress={bajar} />;
}

/* ---------- Volver ---------- */

function useSeguirSinComprar() {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const a = useAccion();
  return { ...a, seguir: async () => ((await a.hacer(() => repo.cancelarRegreso())) ? (avisar("Sigue activa. Aquí estamos si necesitas algo"), true) : false) };
}

function RegresoEnEspera({ regreso: r }: { regreso: RegresoPedido }) {
  const refrescar = useRefresco();
  const { ocupado, fallo, seguir } = useSeguirSinComprar();
  const [preguntando, setPreguntando] = useState(false);
  const dias = Math.max(1, Math.ceil((Date.parse(r.confirmarDesde) - new Date().getTime()) / 86_400_000));
  return (
    <MarcoCuenta
      titulo="Tu control"
      sinAtras
      testID="control-volviendo"
      refrescar={refrescar}
      capas={
        <Dialogo
          visible={preguntando}
          titulo="¿Seguir sin comprar?"
          texto="La autoexclusión sigue activa. Si después quieres volver, lo pides otra vez."
          confirmar={{ texto: "Seguir sin comprar", onPress: () => void (ocupado ? null : seguir().then((ok) => ok && setPreguntando(false))) }}
          cancelar={{ texto: "Dejar el pedido", onPress: () => setPreguntando(false) }}
        >
          <SiFalla>{fallo}</SiFalla>
        </Dialogo>
      }
    >
      <Bloque tono="menta" style={{ gap: espacio[2] }}>
        <Texto nivel="cuerpoFuerte">Pediste volver</Texto>
        <Falta cifra={String(dias)} resto={dias === 1 ? "día para confirmarlo" : "días para confirmarlo"} sobre={color.sobreEnergia} />
        <Texto nivel="pie">{`El ${diaLargo(r.confirmarDesde)}. Mientras tanto no puedes comprar.`}</Texto>
      </Bloque>
      <Grupo>
        <Fila icono="reloj" titulo="Tu límite al volver" detalle={pegarPesos(`${pesos(r.limite, r.moneda)} por ${PERIODO[r.periodo].nombre}`)} linea={false} />
      </Grupo>
      <Boton bloque variante="secundario" onPress={() => setPreguntando(true)}>
        Mejor sigo sin comprar
      </Boton>
    </MarcoCuenta>
  );
}

function ConfirmarRegreso({ regreso: r }: { regreso: RegresoPedido }) {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const { ocupado, fallo, hacer, seguir } = useSeguirSinComprar();
  const [cual, setCual] = useState<"seguir" | "volver" | null>(null);
  const volver = async () => {
    setCual("volver");
    if (!(await hacer(() => repo.confirmarRegreso()))) return;
    avisar(`Volviste con un límite de ${pesos(r.limite, r.moneda)} por ${PERIODO[r.periodo].nombre}`);
    router.navigate("/descubrir");
  };
  return (
    <MarcoCuenta titulo="Tu control" sinAtras centrada testID="control-volver">
      <Centrado
        icono="reloj"
        titulo="¿Quieres volver a comprar?"
        texto={pegarPesos(`Vuelves con un límite de ${pesos(r.limite, r.moneda)} por ${PERIODO[r.periodo].nombre}. Puedes ponerte otra pausa cuando quieras.`)}
        acciones={[
          { texto: "Seguir sin comprar", cargando: ocupado && cual === "seguir", onPress: () => (setCual("seguir"), void seguir()) },
          { texto: "Volver a comprar", cargando: ocupado && cual === "volver", onPress: () => void volver() },
        ]}
      />
      <SiFalla>{fallo}</SiFalla>
      <Aparte>{`Tienes hasta el ${fecha(r.confirmarHasta)} para responder.`}</Aparte>
    </MarcoCuenta>
  );
}

/** Con la autoexclusión activa hay cosas que ya no aplican. */
export function NoAplica({ children }: { children?: ReactNode }) {
  return (
    <MarcoCuenta titulo="Tu control" respaldo={RUTA}>
      <NotaIcono icono="info" menta>
        Tienes la autoexclusión activa. Mientras dure no necesitas límites ni pausas.
      </NotaIcono>
      {children}
      <Boton bloque onPress={() => router.navigate(RUTA)}>
        Ver tu control
      </Boton>
    </MarcoCuenta>
  );
}
