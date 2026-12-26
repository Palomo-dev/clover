/** Poner un límite, bajarlo o pedir subirlo: se escribe la cifra y se ve de una vez qué pasa con ella. */
import {
  bajanConEl,
  choqueDe,
  cuandoSeRenueva,
  diaSinAno,
  diaYNumero,
  enDias,
  gastadoYReservado,
  limiteDe,
  PERIODO,
  PERIODOS,
  pesos,
  proximaRenovacion,
  type LimitePuesto,
  type PeriodoLimite,
  type TuControl,
} from "@clover/datos-compradores";
import { Bloque } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Hoja, Segmentado, Texto } from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { espacio } from "@/tema";
import { Centrado, MarcoCuenta, NotaIcono } from "../cuenta/piezas";
import { pegarPesos } from "../cuenta/textos";
import { CampoMonto, conControl, Frase, NotaFuerte, Puntos, Rapidos, RUTA, useAccion } from "./piezas";

const esPeriodo = (x: string | undefined): PeriodoLimite | undefined => PERIODOS.find((p) => p === x);

function Contenido({ control }: { control: TuControl }) {
  const { periodo: pedido, modo } = useLocalSearchParams<{ periodo?: string; modo?: string }>();
  const { avisar } = useApp();
  const repo = useRepositorio();
  const [periodo, setPeriodo] = useState<PeriodoLimite>(() => esPeriodo(pedido) ?? PERIODOS.find((p) => p !== "dia" && !limiteDe(control, p)) ?? "mes");
  const [valor, setValor] = useState(0);
  const [confirmando, setConfirmando] = useState(false);
  const { ocupado, fallo, rechazo, hacer, olvidarFallo } = useAccion();
  const ahora = new Date();
  const { nombre, este, Este, corre, entre } = PERIODO[periodo];
  const actual = limiteDe(control, periodo);
  const { esperaSubirDias: espera } = control.opciones;
  const plata = (v: number) => pesos(v, control.moneda);

  const guardar = async (v: number) => {
    const r = await hacer<LimitePuesto>(() => repo.ponerLimite(periodo, v));
    if (!r) return;
    setConfirmando(false);
    const tambien = r.tambienBajaron.length ? ` Bajó también el ${r.tambienBajaron.map((p) => (p === "semana" ? "de la semana" : "del día")).join(" y el ")}.` : "";
    avisar(r.resultado === "en_espera" ? `Listo. El ${diaSinAno(enDias(new Date(), espera))} te preguntamos si aún lo quieres` : `Tu límite por ${nombre} ya rige.${tambien}`);
    if (router.canGoBack() && !pedido) volverAtras(RUTA);
    else router.navigate(RUTA);
  };

  /* No quedó guardado y no fue por el valor: lo escrito sigue ahí. */
  if (fallo && !rechazo)
    return (
      <MarcoCuenta titulo="Poner un límite" centrada respaldo={RUTA} testID="limite-fallo">
        <Centrado
          icono="alerta"
          tono="ambar"
          titulo="No quedó guardado"
          texto={actual ? "Tu límite sigue como estaba. Intenta de nuevo: no perdiste lo que escribiste." : "Tu límite todavía no rige. Intenta de nuevo: no perdiste lo que escribiste."}
          acciones={[
            { texto: "Intentar de nuevo", cargando: ocupado, onPress: () => void guardar(valor) },
            { texto: "Volver", onPress: olvidarFallo },
          ]}
        />
      </MarcoCuenta>
    );

  /* ---------- Subir ---------- */
  if (modo === "subir" && actual) {
    const cambia = valor > actual.valor;
    const choque = cambia ? choqueDe(control, periodo, valor) : null;
    const error = valor > 0 && !cambia ? `Escribe más de ${plata(actual.valor)}. Para bajarlo no hay que esperar.` : (choque?.error ?? (rechazo ? fallo : null));
    const dia = diaSinAno(enDias(ahora, espera));
    return (
      <MarcoCuenta
        titulo="Subir el límite"
        respaldo={`${RUTA}/limite/${periodo}`}
        testID="limite-subir"
        pie={
          <Boton bloque cargando={ocupado} deshabilitado={!cambia || choque !== null} onPress={() => void guardar(valor)}>
            Pedir el cambio
          </Boton>
        }
      >
        <Texto tono="2">{pegarPesos(`Hoy es de ${plata(actual.valor)} por ${nombre}`)}</Texto>
        <CampoMonto valor={valor} moneda={control.moneda} onCambio={(v) => (olvidarFallo(), setValor(v))} error={error} etiqueta={`Tu límite nuevo por ${nombre}`} />
        <Rapidos valores={control.opciones.botones[periodo].filter((v) => v > actual.valor)} valor={valor} moneda={control.moneda} onElegir={setValor} />
        {choque ? <NotaIcono icono="info">{choque.nota}</NotaIcono> : null}
        <Bloque tono="menta" style={{ gap: espacio[2] }}>
          <Texto nivel="h2">{`Primero, ${espera} días`}</Texto>
          <Frase fuerte={dia}>{`Así no decides en caliente. El ${dia} te preguntamos si aún lo quieres. Si no respondes, queda como está.`}</Frase>
        </Bloque>
      </MarcoCuenta>
    );
  }

  /* ---------- Poner o bajar ---------- */
  const bajando = modo === "bajar" && actual !== undefined;
  const choque = valor > 0 ? choqueDe(control, periodo, valor) : null;
  const lleva = gastadoYReservado(control, periodo);
  const queda = valor - lleva;
  const yaPasado = valor > 0 && !choque && queda <= 0 && lleva > 0;
  const renueva = actual?.renuevaEn ?? proximaRenovacion(periodo, ahora);
  const subiria = actual !== undefined && valor > actual.valor;
  const igual = actual !== undefined && valor === actual.valor;
  const error = choque?.error ?? (bajando && valor >= (actual?.valor ?? 0) && valor > 0 ? `Escribe menos de ${plata(actual?.valor ?? 0)}.` : igual ? "Ese ya es tu límite." : rechazo ? fallo : null);
  const tambien = valor > 0 ? bajanConEl(control, periodo, valor) : [];
  return (
    <MarcoCuenta
      titulo={bajando ? "Bajar el límite" : "Poner un límite"}
      respaldo={RUTA}
      testID="limite-poner"
      pie={
        choque ? (
          <Boton bloque onPress={() => setValor(choque.tope)}>
            {pegarPesos(`Dejarlo en ${plata(choque.tope)}`)}
          </Boton>
        ) : (
          <Boton bloque deshabilitado={valor === 0 || Boolean(error && !fallo)} onPress={() => (subiria ? router.push(`${RUTA}/limite?periodo=${periodo}&modo=subir`) : setConfirmando(true))}>
            {subiria ? "Pedir que suba" : "Continuar"}
          </Boton>
        )
      }
      capas={
        <Hoja
          visible={confirmando}
          onCerrar={() => setConfirmando(false)}
          titulo={pegarPesos(`${plata(valor)} por ${nombre}`)}
          acciones={
            <View style={{ gap: 10 }}>
              <Boton bloque variante="compra" cargando={ocupado} onPress={() => void guardar(valor)}>
                Poner este límite
              </Boton>
              <Boton bloque variante="secundario" deshabilitado={ocupado} onPress={() => setConfirmando(false)}>
                Cambiar el valor
              </Boton>
            </View>
          }
        >
          <Texto>{`Desde ya no puedes gastar más de eso ${entre}, en ninguna rifa de Clover.`}</Texto>
          {tambien.length > 0 ? <Texto tono="2">{`También baja a ese valor tu límite ${tambien.map((l) => (l.periodo === "semana" ? "de la semana" : "del día")).join(" y el ")}.`}</Texto> : null}
          <NotaFuerte fuerte={`${espera} días`}>{`Bajarlo es inmediato. Para subirlo o quitarlo esperas ${espera} días y lo confirmas otra vez.`}</NotaFuerte>
        </Hoja>
      }
    >
      {bajando ? (
        <Texto tono="2">{pegarPesos(`Hoy es de ${plata(actual?.valor ?? 0)} por ${nombre}`)}</Texto>
      ) : (
        <Segmentado
          etiqueta="Cada cuánto"
          opciones={PERIODOS.map((p) => ({ valor: p, texto: PERIODO[p].chip }))}
          valor={periodo}
          onCambio={(p) => {
            olvidarFallo();
            setPeriodo(p);
            setValor(0);
          }}
        />
      )}
      <CampoMonto valor={valor} moneda={control.moneda} onCambio={(v) => (olvidarFallo(), setValor(v))} error={error} etiqueta={`Tu límite por ${nombre}`} />
      <Rapidos valores={bajando ? control.opciones.botones[periodo].filter((v) => v < (actual?.valor ?? 0)) : control.opciones.botones[periodo]} valor={valor} moneda={control.moneda} onElegir={(v) => (olvidarFallo(), setValor(v))} />
      {choque ? (
        <NotaIcono icono="info">{choque.nota}</NotaIcono>
      ) : yaPasado ? (
        <NotaFuerte icono="info" fuerte={plata(lleva)}>{`${Este} ya llevas ${plata(lleva)}. Si lo pones, no puedes comprar hasta ${periodo === "dia" ? "mañana" : `el ${diaYNumero(renueva)}`}.`}</NotaFuerte>
      ) : (
        <Puntos
          puntos={[
            valor > 0
              ? { icono: "boleto", titulo: `${Este} llevas ${plata(lleva)}`, detalle: `Te quedarían ${plata(Math.max(0, queda))}` }
              : { icono: "boleto", titulo: `El último mes gastaste ${plata(control.ultimoMes)}`, detalle: "Tú decides cuánto está bien para ti" },
            { icono: "fecha", titulo: corre, detalle: cuandoSeRenueva(periodo) },
            subiria ? { icono: "reloj", titulo: `Sube en ${espera} días, si lo confirmas`, detalle: `Mientras tanto ${este} sigue en ${plata(actual?.valor ?? 0)}` } : { icono: "check", titulo: "Rige de una vez", detalle: `Para subirlo después esperas ${espera} días` },
          ]}
        />
      )}
    </MarcoCuenta>
  );
}
export default conControl(Contenido, "Poner un límite");
