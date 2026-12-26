/** «Tu control» dentro del resto de la app: al elegir números, al pagar, en una ficha compartida y donde ya no se muestran rifas. */
import { diaConSemana, diaLargo, diaSinAno, fechaCorta, frenoDe, PERIODO, pesos, seRenueva, trasLaCompra, type FrenoDeCompra, type Rifa } from "@clover/datos-compradores";
import { Redirect, router } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useControl } from "@/estado/control";
import { Traducida } from "@/idiomas";
import { Boton, CajaIcono, Fila, Grupo, Hoja, Pantalla, Desplazable, PieFijo, Texto } from "@/locales";
import { espacio } from "@/tema";
import { Centrado, MarcoCuenta } from "../cuenta/piezas";
import { mensajeError, pegarPesos } from "../cuenta/textos";
import { BarraGasto, Frase, llevas, RUTA } from "./piezas";

const verControl = () => router.push(RUTA);
const verPausa = () => router.navigate(RUTA);

/* ---------- Al elegir números ---------- */

/** Aparece cuando la compra lo deja cerca del tope, antes de reservar. */
export function CompraCerca({ total, moneda = "COP" }: { total: number; moneda?: string }) {
  const { control } = useControl();
  const r = total > 0 ? trasLaCompra(control, total, moneda) : null;
  if (!r) return null;
  const parte = Math.min(100, Math.round(((r.limite.lleva + total) * 100) / r.limite.valor));
  if (parte < 80) return null;
  const pasa = r.queda < 0;
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: espacio[2] }}>
      <View style={{ gap: 1 }}>
        <Texto nivel="cuerpoFuerte">{pegarPesos(pasa ? "Esta compra pasa tu límite" : `Con esta compra te quedan ${pesos(r.queda, moneda)}`)}</Texto>
        <Texto nivel="pie" tono="2">
          {pegarPesos(pasa ? `Te quedan ${pesos(r.limite.queda, moneda)} de ${pesos(r.limite.valor, moneda)} por ${PERIODO[r.limite.periodo].nombre}` : `De tu límite de ${pesos(r.limite.valor, moneda)} por ${PERIODO[r.limite.periodo].nombre}`)}
        </Texto>
      </View>
      <BarraGasto porcentaje={parte} etiqueta={`Con esta compra vas en el ${parte} % de tu límite`} />
    </View>
  );
}

/** Por qué no se pudo comprar y qué sí se puede. */
export function HojaFreno({ freno, rifa, onLlevar, onCerrar, llevando }: { freno: FrenoDeCompra | null; rifa: Rifa; /** Reserva solo esos. */ onLlevar?: (cuantos: number) => void; onCerrar: () => void; llevando?: boolean }) {
  const [visto, setVisto] = useState(freno);
  if (freno && freno !== visto) setVisto(freno);
  const f = freno ?? visto;
  if (!f) return null;
  const ir = (ruta: string) => () => {
    onCerrar();
    router.push(ruta);
  };
  const ver = (
    <Boton bloque variante="secundario" onPress={ir(RUTA)}>
      {f.tipo === "limite" ? "Ver tu límite" : "Ver tu control"}
    </Boton>
  );
  const entendido = (
    <Boton bloque onPress={onCerrar}>
      Entendido
    </Boton>
  );
  const acciones = (primera: ReactNode, segunda?: ReactNode) => (
    <View style={{ gap: 10 }}>
      {primera}
      {segunda}
    </View>
  );
  if (f.tipo === "limite") {
    const { Este } = PERIODO[f.periodo];
    const limite = { lleva: f.lleva, valor: f.limite, moneda: f.moneda };
    if (f.alcanzan > 0 && onLlevar)
      return (
        <Hoja
          visible={freno !== null}
          onCerrar={onCerrar}
          titulo={f.titulo}
          testID="compra-pasa"
          acciones={acciones(
            <Boton bloque variante="compra" cargando={llevando} onPress={() => onLlevar(f.alcanzan)}>
              {pegarPesos(`Llevar ${f.alcanzan} · ${pesos(f.alcanzan * f.precio, f.moneda)}`)}
            </Boton>,
            ver,
          )}
        >
          <Frase fuerte={pesos(f.queda, f.moneda)}>{f.mensaje}</Frase>
          <BarraGasto porcentaje={f.limite > 0 ? (f.lleva * 100) / f.limite : 100} etiqueta={llevas(limite)} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: espacio[3] }}>
            <Texto nivel="pie" tono="2">
              {pegarPesos(llevas(limite))}
            </Texto>
            {f.renuevaEn ? (
              <Texto nivel="pie" tono="2">
                {seRenueva({ periodo: f.periodo, renuevaEn: f.renuevaEn })}
              </Texto>
            ) : null}
          </View>
        </Hoja>
      );
    const cuando = f.renuevaEn ? diaConSemana(f.renuevaEn) : "";
    return (
      <Hoja visible={freno !== null} onCerrar={onCerrar} titulo={f.titulo} testID="compra-tope" acciones={acciones(entendido, ver)}>
        {f.queda === 0 && cuando ? (
          <Frase fuerte={cuando}>{`${Este} ya gastaste los ${pesos(f.limite, f.moneda)} que decidiste. Puedes volver a comprar el ${cuando}.`}</Frase>
        ) : (
          <Frase fuerte={pesos(f.queda, f.moneda)}>{f.mensaje}</Frase>
        )}
        <View>
          <Fila icono="boleto" titulo="Tus boletos siguen en juego" detalle="Y si ganas, el premio es tuyo" />
          <GuardarRifa rifa={rifa} />
        </View>
      </Hoja>
    );
  }
  if (f.tipo === "falta_limite")
    return (
      <Hoja
        visible={freno !== null}
        onCerrar={onCerrar}
        titulo="Primero ponte un límite"
        acciones={acciones(
          <Boton bloque onPress={ir(`${RUTA}/limite`)}>
            Poner un límite
          </Boton>,
          <Boton bloque variante="secundario" onPress={onCerrar}>
            Ahora no
          </Boton>,
        )}
      >
        <Texto>{f.mensaje}</Texto>
      </Hoja>
    );
  if (f.tipo === "verificacion")
    return (
      <Hoja
        visible={freno !== null}
        onCerrar={onCerrar}
        titulo="Falta confirmar tu identidad"
        acciones={acciones(
          <Boton bloque onPress={ir("/reclamo/nuevo?tipo=cuenta")}>
            Escribir a soporte
          </Boton>,
          <Boton bloque variante="secundario" onPress={onCerrar}>
            Ahora no
          </Boton>,
        )}
      >
        <Texto>{f.mensaje}</Texto>
      </Hoja>
    );
  return (
    <Hoja visible={freno !== null} onCerrar={onCerrar} titulo={f.tipo === "pausa" ? "Estás en pausa" : "Autoexclusión activa"} acciones={acciones(entendido, ver)}>
      <Texto>{f.mensaje}</Texto>
    </Hoja>
  );
}

function GuardarRifa({ rifa }: { rifa: Rifa }) {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const suyas = useCarga((r) => r.rifasGuardadas().catch((): string[] => []), []);
  const [elegida, setGuardada] = useState<boolean | null>(null);
  const guardada = elegida ?? suyas.datos?.includes(rifa.id) ?? false;
  const alternar = () =>
    repo
      .guardarRifa(rifa.id, !guardada)
      .then(() => setGuardada(!guardada))
      .catch((e: unknown) => avisar(mensajeError(e, "No pudimos guardarla. Intenta de nuevo."), "falla"));
  return (
    <Fila
      icono="guardar"
      titulo={guardada ? "Rifa guardada" : "Guarda esta rifa"}
      detalle={`Sortea el ${diaSinAno(rifa.fechaSorteo)}`}
      linea={false}
      derecha={
        <Boton compacto variante="secundario" onPress={() => void alternar()}>
          {guardada ? "Quitar" : "Guardar"}
        </Boton>
      }
    />
  );
}

/* ---------- Al pagar ---------- */

/** El límite se llenó mientras pagaba (en otro celular, por ejemplo). Nada se cobró. */
export function PagoTope({ freno, total, rifaId }: { freno: FrenoDeCompra; total: number; rifaId: string }) {
  const volver = () => router.navigate(`/rifa/${rifaId}`);
  const limite = freno.tipo === "limite";
  const titulo = limite ? "Esta compra pasa tu límite" : freno.tipo === "pausa" ? "Estás en pausa" : freno.tipo === "autoexclusion" ? "Autoexclusión activa" : freno.tipo === "falta_limite" ? "Primero ponte un límite" : "Falta confirmar tu identidad";
  const texto = limite ? `Te quedan ${pesos(freno.queda, freno.moneda)} ${PERIODO[freno.periodo].este} y esta compra es de ${pesos(total, freno.moneda)}. No se cobró nada.` : `${freno.mensaje} No se cobró nada.`;
  return (
    <MarcoCuenta titulo="Pagar" centrada onAtras={volver} testID="pago-tope">
      <Centrado
        icono="reloj"
        titulo={titulo}
        texto={pegarPesos(texto)}
        acciones={[
          { texto: freno.tipo === "autoexclusion" ? "Ir a mis boletos" : "Volver a la rifa", onPress: freno.tipo === "autoexclusion" ? () => router.navigate("/boletos") : volver },
          { texto: limite ? "Ver tu límite" : "Ver tu control", onPress: verControl },
        ]}
      />
    </MarcoCuenta>
  );
}

/* ---------- Donde ya no hay rifas ---------- */

/** Descubrir y Rifas mientras no puede comprar. `null`: puede verlas. */
export function useSinRifas(): ReactNode | null {
  const { control } = useControl();
  if (!control || control.estado === "libre") return null;
  if (control.estado === "autoexclusion") return <Redirect href="/boletos" />;
  return (
    <Traducida>
      <Pantalla sinZonaInferior testID="sin-rifas">
        <Desplazable contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
          <Centrado
            icono="pausa"
            titulo="Aquí no hay rifas por ahora"
            texto={`Estás en pausa hasta el ${diaSinAno(control.pausa?.hasta ?? new Date())}. Mientras tanto no te mostramos nada en venta.`}
            acciones={[
              { texto: "Ver mis boletos", onPress: () => router.navigate("/boletos") },
              { texto: "Ver mi pausa", onPress: verPausa },
            ]}
          />
        </Desplazable>
      </Pantalla>
    </Traducida>
  );
}

/** Una rifa que le compartieron, en pausa: la puede leer, no comprar. */
export function DockPausa({ hasta, excluida = false }: { hasta?: string; /** Tiene boletos de esta rifa: la puede ver, no comprar. */ excluida?: boolean }) {
  return (
    <PieFijo>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <CajaIcono icono={excluida ? "bloquear" : "pausa"} />
        <View style={{ flex: 1 }}>
          <Texto nivel="h3">{excluida ? "Autoexclusión activa" : "Estás en pausa"}</Texto>
          <Texto nivel="pie" tono="2">{excluida ? "Tus boletos siguen en juego" : `Puedes comprar desde el ${fechaCorta(hasta ?? "")}`}</Texto>
        </View>
        <Boton compacto variante="secundario" etiqueta={excluida ? "Ver tu control" : "Ver tu pausa"} onPress={verPausa}>
          Ver
        </Boton>
      </View>
    </PieFijo>
  );
}

/** Le compartieron una rifa y tiene la autoexclusión activa. */
export function RifaOculta({ error }: { error: unknown }) {
  const f = frenoDe(error);
  const hasta = f && "hasta" in f && f.hasta ? f.hasta : undefined;
  return (
    <MarcoCuenta centrada respaldo="/boletos" testID="rifa-oculta">
      <Centrado
        icono="bloquear"
        titulo="No puedes ver esta rifa"
        texto={hasta ? `Tienes la autoexclusión activa hasta el ${diaLargo(hasta)}. Tú lo decidiste y aquí la cumplimos.` : "Tienes la autoexclusión activa. Tú lo decidiste y aquí la cumplimos."}
        acciones={[
          { texto: "Ir a mis boletos", onPress: () => router.navigate("/boletos") },
          { texto: "Hablar con alguien", onPress: () => router.push(`${RUTA}/ayuda`) },
        ]}
      />
    </MarcoCuenta>
  );
}

/* ---------- En Boletos ---------- */

/** Pasó de cierta cifra y no tiene límite: se le pregunta una vez al mes, nunca bloquea. */
export function AvisoSinLimite() {
  const { control, recargar } = useControl();
  const repo = useRepositorio();
  const [cerrado, setCerrado] = useState(false);
  const pregunta = control?.estado === "libre" ? control.preguntarLimite : undefined;
  if (!control || !pregunta) return null;
  const cerrar = () => {
    setCerrado(true);
    void repo
      .preguntaLimiteVista()
      .then(recargar)
      .catch(() => undefined);
  };
  const gastado = pesos(pregunta.gastado, control.moneda);
  return (
    <Hoja
      visible={!cerrado}
      onCerrar={cerrar}
      titulo="¿Quieres ponerte un límite?"
      testID="aviso-sin-limite"
      acciones={
        <View style={{ gap: 10 }}>
          <Boton
            bloque
            onPress={() => {
              cerrar();
              router.push(`${RUTA}/limite`);
            }}
          >
            Poner un límite
          </Boton>
          <Boton bloque variante="secundario" onPress={cerrar}>
            Ahora no
          </Boton>
        </View>
      }
    >
      <Frase fuerte={gastado}>{`Este mes llevas ${gastado} en boletos.`}</Frase>
      <Texto nivel="pie" tono="2">
        Te lo preguntamos una sola vez al mes. Nadie más lo ve.
      </Texto>
    </Hoja>
  );
}

/** Encima de Boletos con la autoexclusión activa. */
export function BannerExcluido() {
  const { control } = useControl();
  const x = control?.autoexclusion;
  if (control?.estado !== "autoexclusion" || !x) return null;
  return (
    <Grupo>
      <Fila icono="bloquear" titulo="Autoexclusión activa" detalle={x.hasta && !x.cumplida ? `Hasta el ${diaLargo(x.hasta)}` : "Hasta que tú decidas"} onPress={verPausa} linea={false} />
    </Grupo>
  );
}
