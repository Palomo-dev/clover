/** «Tu control»: cuánto lleva, sus límites y cómo parar. En pausa o con la autoexclusión activa, cuánto falta y qué sigue igual. */
import { cantidad, diaSinAno, hora, lineaDeAyuda, PERIODO, PERIODOS, pesos, rangoPausas, seRenueva, textoCambio, type LimiteGasto, type TuControl } from "@clover/datos-compradores";
import { Bloque, CifraMonumental } from "@clover/ui-movil";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { olvidarPausa, pausaPorContar, useControl } from "@/estado/control";
import { useIdioma } from "@/idiomas";
import { Boton, BotonIcono, Dialogo, Fila, Grupo, Hoja, Icono, Tarjeta, Texto, TituloGrande, useTema } from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { espacio } from "@/tema";
import { Centrado, MarcoCuenta, NotaIcono } from "../cuenta/piezas";
import { pegarPesos } from "../cuenta/textos";
import { EnPausa, Excluida } from "./Parada";
import { BarraGasto, conControl, llevas, Puntos, RUTA, SiFalla, SiNecesitasParar, useAccion } from "./piezas";

const mesDeHoy = () => diaSinAno(new Date()).split(" de ")[1] ?? "";

function Contenido({ control }: { control: TuControl }) {
  const [duro, setDuro] = useState(() => (control.estado === "libre" ? pausaPorContar(new Date()) : null));
  if (control.estado === "autoexclusion") return <Excluida control={control} />;
  if (control.estado === "pausa") return <EnPausa control={control} />;
  if (duro !== null)
    return (
      <PausaTerminada
        dias={duro}
        alSeguir={() => {
          olvidarPausa();
          setDuro(null);
        }}
      />
    );
  return control.limites.length > 0 ? <ConLimites control={control} /> : <SinLimites control={control} />;
}
export default conControl(Contenido, "Tu control");

/* ---------- La pausa terminó ---------- */

function PausaTerminada({ dias, alSeguir }: { dias: number; alSeguir: () => void }) {
  const ir = (ruta: string) => () => {
    alSeguir();
    router.push(ruta);
  };
  const cerrar = () => {
    alSeguir();
    volverAtras("/descubrir");
  };
  return (
    <MarcoCuenta centrada iconoAtras="cerrar" onAtras={cerrar} testID="pausa-fin">
      <Centrado
        icono="check"
        titulo="Tu pausa terminó"
        texto={dias === 1 ? "Fue 1 día. ¿Quieres ponerte un límite antes de volver?" : `Fueron ${dias} días. ¿Quieres ponerte un límite antes de volver?`}
        acciones={[
          { texto: "Poner un límite", onPress: ir(`${RUTA}/limite`) },
          { texto: "Tomar otra pausa", onPress: ir(`${RUTA}/pausa`) },
          {
            texto: "Volver a Clover",
            variante: "texto",
            onPress: () => {
              alSeguir();
              router.navigate("/descubrir");
            },
          },
        ]}
      />
    </MarcoCuenta>
  );
}

/* ---------- Sin límites ---------- */

function SinLimites({ control }: { control: TuControl }) {
  const { recargar } = useControl();
  const [actualizando, setActualizando] = useState(false);
  const { boletos, rifas } = control.mes;
  return (
    <MarcoCuenta
      testID="control"
      refrescar={{
        actualizando,
        onRefresh: () => {
          setActualizando(true);
          void recargar().finally(() => setActualizando(false));
        },
      }}
    >
      <TituloGrande detalle="Pon un tope a lo que gastas en boletos. Clover no te deja pasarlo.">Tú decides hasta dónde</TituloGrande>
      {control.faltaEnEstaMoneda ? <NotaIcono icono="info" menta>{`Tu límite está en otra moneda. Para comprar, ponte uno en ${control.moneda}.`}</NotaIcono> : null}
      <Bloque tono="menta" style={{ gap: espacio[2] }}>
        <CifraMonumental etiqueta="Este mes llevas" valor={pegarPesos(pesos(control.gastado.mes, control.moneda))} />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] }}>
          <Texto nivel="pieFuerte" style={{ flex: 1 }}>
            {boletos > 0 ? `${cantidad(boletos, "boleto")} en ${cantidad(rifas, "rifa")}` : "Todavía no has comprado"}
          </Texto>
          <Pressable onPress={() => router.push(`${RUTA}/actividad`)} accessibilityRole="link" hitSlop={14}>
            <Texto nivel="pieFuerte" style={{ textDecorationLine: "underline" }}>
              Ver detalle
            </Texto>
          </Pressable>
        </View>
      </Bloque>
      <Boton bloque onPress={() => router.push(`${RUTA}/limite`)}>
        Poner un límite
      </Boton>
      <SiNecesitasParar control={control} pausas={rangoPausas(control.opciones)} />
    </MarcoCuenta>
  );
}

/* ---------- Con límites ---------- */

function ConLimites({ control }: { control: TuControl }) {
  const { error, leidoEn, recargar } = useControl();
  const [que, setQue] = useState(false);
  const [cancelando, setCancelando] = useState<LimiteGasto | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const falta = PERIODOS.find((p) => !control.limites.some((l) => l.periodo === p));
  const pedir = () => {
    setPidiendo(true);
    void recargar().finally(() => setPidiendo(false));
  };
  const linea = lineaDeAyuda(control.lineaAyuda);
  return (
    <MarcoCuenta
      titulo="Tu control"
      testID="control"
      acciones={<BotonIcono variante="relleno" icono="info" etiqueta="Qué cuenta en el límite" onPress={() => setQue(true)} />}
      refrescar={{ actualizando: pidiendo, onRefresh: pedir }}
      capas={
        <>
          <HojaQueCuenta visible={que} onCerrar={() => setQue(false)} />
          <CancelarCambio limite={cancelando} espera={control.opciones.esperaSubirDias} onCerrar={() => setCancelando(null)} />
        </>
      }
    >
      {error ? <NotaIcono icono="sin-red">{leidoEn ? `Sin conexión. Tus límites siguen rigiendo; lo que ves es de las ${hora(leidoEn)}.` : "Sin conexión. Tus límites siguen rigiendo."}</NotaIcono> : null}
      {control.limites.map((l) => (
        <TarjetaLimite key={l.periodo} l={l} onCancelar={() => setCancelando(l)} />
      ))}
      {error ? (
        <>
          <Boton bloque variante="secundario" cargando={pidiendo} onPress={pedir}>
            Reintentar
          </Boton>
          <Grupo>
            <Fila icono="mensajes" titulo="Hablar con alguien" detalle={`${linea.nombre}, ${linea.corto.toLowerCase()}`} onPress={() => router.push(`${RUTA}/ayuda`)} linea={false} />
          </Grupo>
        </>
      ) : (
        <>
          {falta ? (
            <Boton bloque variante="secundario" icono="mas" onPress={() => router.push(`${RUTA}/limite?periodo=${falta}`)}>
              {`Agregar límite por ${PERIODO[falta].nombre}`}
            </Boton>
          ) : null}
          <Grupo>
            <Fila icono="documento" titulo="En qué has gastado" detalle={`${cantidad(control.mes.boletos, "boleto")} en ${mesDeHoy()}`} onPress={() => router.push(`${RUTA}/actividad`)} linea={false} />
          </Grupo>
          <SiNecesitasParar control={control} pausas={rangoPausas(control.opciones)} />
        </>
      )}
    </MarcoCuenta>
  );
}

function TarjetaLimite({ l, onCancelar }: { l: LimiteGasto; onCancelar: () => void }) {
  const tema = useTema();
  const { t } = useIdioma();
  const cambio = textoCambio(l);
  const { Este } = PERIODO[l.periodo];
  const ruta = `${RUTA}/limite/${l.periodo}`;
  return (
    <Tarjeta>
      <Pressable
        onPress={() => router.push(ruta)}
        accessibilityRole="button"
        accessibilityLabel={[Este, `${pesos(l.queda, l.moneda)} te quedan`, llevas(l), seRenueva(l)].map(t).join(". ")}
        style={({ pressed }) => ({ gap: espacio[2], opacity: pressed ? 0.6 : 1 })}
      >
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Texto nivel="pieFuerte">{Este}</Texto>
          <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: espacio[2] }}>
          <Texto nivel="h1" accessibilityRole="text">
            {pegarPesos(pesos(l.queda, l.moneda))}
          </Texto>
          <Texto nivel="pieFuerte" tono="2">
            te quedan
          </Texto>
        </View>
        <BarraGasto porcentaje={l.porcentaje} etiqueta={llevas(l)} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: espacio[3] }}>
          <Texto nivel="pie" tono="2">
            {pegarPesos(llevas(l))}
          </Texto>
          <Texto nivel="pie" tono="2">
            {seRenueva(l)}
          </Texto>
        </View>
      </Pressable>
      {cambio ? (
        <Pressable
          onPress={() => (l.cambio?.sePuedeConfirmar ? router.push(`${ruta}/confirmar`) : onCancelar())}
          accessibilityRole="button"
          accessibilityLabel={t(cambio)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: espacio[3], marginTop: espacio[3], paddingTop: espacio[3], borderTopWidth: 1, borderTopColor: tema.borde, opacity: pressed ? 0.6 : 1 })}
        >
          <Icono nombre="reloj" tamano={20} />
          <Texto nivel="pie" style={{ flex: 1 }}>
            {pegarPesos(cambio)}
          </Texto>
          <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} />
        </Pressable>
      ) : null}
    </Tarjeta>
  );
}

function CancelarCambio({ limite, espera, onCerrar }: { limite: LimiteGasto | null; espera: number; onCerrar: () => void }) {
  const repo = useRepositorio();
  const { ocupado, fallo, hacer } = useAccion();
  /* Al cerrar, el diálogo sale con lo último que decía. */
  const [visto, setVisto] = useState(limite);
  if (limite && limite !== visto) setVisto(limite);
  const l = limite ?? visto;
  if (!l) return null;
  const valor = pesos(l.valor, l.moneda);
  return (
    <Dialogo
      visible={limite !== null}
      titulo="¿Dejar el límite como está?"
      texto={pegarPesos(`Tu límite sigue en ${valor} por ${PERIODO[l.periodo].nombre}. Si después quieres ${l.cambio?.quitar ? "quitarlo" : "subirlo"}, vuelven a contar los ${espera} días.`)}
      confirmar={{ texto: pegarPesos(`Dejarlo en ${valor}`), onPress: () => void (ocupado ? null : hacer(() => repo.cancelarCambioLimite(l.periodo)).then((r) => r && onCerrar())) }}
      cancelar={{ texto: "Seguir esperando", onPress: onCerrar }}
    >
      <SiFalla>{fallo}</SiFalla>
    </Dialogo>
  );
}

export function HojaQueCuenta({ visible, onCerrar }: { visible: boolean; onCerrar: () => void }) {
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      titulo="Qué cuenta"
      acciones={
        <Boton bloque onPress={onCerrar}>
          Entendido
        </Boton>
      }
    >
      <Puntos
        puntos={[
          { icono: "boleto", titulo: "Todos los boletos que pagas", detalle: "En cualquier rifa y con cualquier medio" },
          { icono: "reloj", titulo: "Lo que tienes en reserva", detalle: "Hasta que pagues o se venza" },
          { icono: "historial", titulo: "Las devoluciones se restan", detalle: "En el periodo en que compraste" },
          { icono: "regalo", titulo: "Los regalos no cuentan", detalle: "Ni los premios que ganes" },
        ]}
      />
      <Texto nivel="pie" tono="2">
        Solo tú ves tus límites. Los rifadores no se enteran.
      </Texto>
    </Hoja>
  );
}
