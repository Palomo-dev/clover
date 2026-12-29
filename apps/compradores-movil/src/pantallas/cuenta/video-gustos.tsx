/** «Por qué te sale este video» y «¿Qué no te gustó?» (tableros PorQueVeo, PorQueCombo, NoMeInteresa y NoMeInteresaCombo). */
import type { ElementoDescubrir, RespuestaNoInteresa } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, Casilla, ErrorCarga, Etiqueta, Hoja, type TonoEtiqueta } from "@/locales";
import { espacio } from "@/tema";
import { DosBotones, FilaRazon } from "./gustos-comun";
import { Aparte, Esperando, Fallo, FilaRadio } from "./piezas";
import { ICONO_RAZON, conArticulo, juntarPedidos, mensajeError, opcionesNoInteresa, type MarcaNoInteresa } from "./textos";

const TONO: Record<string, TonoEtiqueta> = { Mucho: "activa", Bastante: "exito" };
const puesto = (nivel?: string): number => (nivel === "Mucho" ? 0 : nivel === "Bastante" ? 1 : 2);

export function HojaPorQue({ elemento, onCerrar, onVerMenos }: { elemento: ElementoDescubrir; onCerrar: () => void; onVerMenos: () => void }) {
  const c = useCarga((r) => r.porQueVideo(elemento.video.id), [elemento.video.id]);
  const p = c.estado === "listo" ? c.datos : null;
  /* Primero lo que más le gusta. */
  const premios = [...(p?.premios ?? [])].sort((a, b) => puesto(a.nivel) - puesto(b.nivel));
  const cuantas = premios.length + (p?.razones.length ?? 0);
  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo={elemento.rifa.esCombo ? "Por qué te sale este combo" : "Por qué te sale este video"}
      acciones={
        p?.puedeAjustar ? (
          <DosBotones>
            <Boton variante="secundario" style={{ flex: 1 }} onPress={onVerMenos}>
              Ver menos así
            </Boton>
            <Boton
              style={{ flex: 1 }}
              onPress={() => {
                onCerrar();
                router.push("/gustos");
              }}
            >
              Mis gustos
            </Boton>
          </DosBotones>
        ) : (
          <Boton bloque onPress={onCerrar}>
            Entendido
          </Boton>
        )
      }
    >
      {c.estado === "error" ? (
        <ErrorCarga texto="No pudimos cargar esto. Revisa tu conexión." onReintentar={c.reintentar} />
      ) : !p ? (
        <Esperando etiqueta="Cargando por qué te sale" altos={[60, 60, 60]} />
      ) : (
        <View style={{ gap: espacio[3] }}>
          <View>
            {premios.map((x, i) => (
              <FilaRazon key={x.id} icono="premio" dibujo={x.categoria} titulo={/^trae /i.test(x.titulo) ? x.titulo : `Trae ${x.titulo}`} detalle={x.detalle} derecha={x.nivel ? <Etiqueta tono={TONO[x.nivel] ?? "neutra"} style={{ alignSelf: "center" }}>{x.nivel}</Etiqueta> : undefined} linea={i < cuantas - 1} />
            ))}
            {p.razones.map((x, i) => (
              <FilaRazon key={x.titulo} icono={ICONO_RAZON[x.icono]} dibujo={x.icono === "gusto" ? elemento.rifa.categoria : undefined} titulo={x.titulo} detalle={x.detalle} linea={premios.length + i < cuantas - 1} />
            ))}
          </View>
          <Aparte>{p.regla}</Aparte>
        </View>
      )}
    </Hoja>
  );
}

export function HojaNoInteresa({ elemento, onCerrar, onListo }: { elemento: ElementoDescubrir; onCerrar: () => void; onListo: (r: RespuestaNoInteresa) => void }) {
  const repo = useRepositorio();
  const c = useCarga((r) => r.porQueVideo(elemento.video.id), [elemento.video.id]);
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const p = c.estado === "listo" ? c.datos : null;
  const opciones = p ? opcionesNoInteresa(p) : [];
  const varias = Boolean(p?.premios?.length);
  const quedan = p?.premios?.find((x) => x.nivel === "Mucho" && !elegidas.includes(`categoria:${x.categoria}`));
  const sigue = quedan ? conArticulo(quedan.categoria) : "";

  /** De cada video se guarda una sola razón: el precio o «varios premios» van solos; las categorías sí se juntan. */
  const marcar = (e: string[], o: MarcaNoInteresa, si: boolean): string[] => {
    if (!si) return e.filter((x) => x !== o.clave);
    if (!p?.unaSolaRazon) return [...e, o.clave];
    return o.pedido.premios ? [...e.filter((x) => x.startsWith("categoria:")), o.clave] : [o.clave];
  };

  const listo = async () => {
    setOcupado(true);
    setFallo(null);
    try {
      onListo(await repo.noMeInteresa(elemento.video.id, juntarPedidos(opciones.filter((o) => elegidas.includes(o.clave)))));
    } catch (e) {
      setFallo(mensajeError(e, "No pudimos guardarlo. Intenta otra vez."));
      setOcupado(false);
    }
  };

  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo="¿Qué no te gustó?"
      acciones={
        <Boton bloque cargando={ocupado} deshabilitado={elegidas.length === 0} onPress={() => void listo()}>
          Listo
        </Boton>
      }
    >
      {c.estado === "error" ? (
        <ErrorCarga texto="No pudimos cargar las opciones. Revisa tu conexión." onReintentar={c.reintentar} />
      ) : !p ? (
        <Esperando etiqueta="Cargando las opciones" altos={[52, 52, 52, 52]} />
      ) : (
        <View style={{ gap: espacio[3] }}>
          <View accessibilityRole={varias ? undefined : "radiogroup"} accessibilityLabel="¿Qué no te gustó?">
            {opciones.map((o, i) =>
              varias ? (
                <Casilla key={o.clave} marcada={elegidas.includes(o.clave)} onCambio={(si) => setElegidas((e) => marcar(e, o, si))}>
                  {o.texto}
                </Casilla>
              ) : (
                <FilaRadio key={o.clave} texto={o.texto} elegida={elegidas.includes(o.clave)} onPress={() => setElegidas([o.clave])} linea={i < opciones.length - 1} />
              ),
            )}
          </View>
          {varias ? <Aparte>{`Solo cambia lo que marques.${sigue ? ` ${sigue} te ${/^(Las|Los) /.test(sigue) ? "siguen" : "sigue"} saliendo.` : ""}`}</Aparte> : null}
          {fallo ? <Fallo>{fallo}</Fallo> : null}
        </View>
      )}
    </Hoja>
  );
}
