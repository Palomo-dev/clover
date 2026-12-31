/** «En vivo ahora» y «Próximos» en Rifas, y la entrada en la ficha. Acompañan: si no hay nada o no cargan, no se ven. */
import { diaConSemana, hora12, miles, tituloEspera, type ListaVivos, type VivoAhora, type VivoProximo } from "@clover/datos-compradores";
import { Pressable } from "@clover/ui-movil";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { SinTraducir, useIdioma } from "@/idiomas";
import { Boton, Icono, Texto } from "@/locales";
import { useCadaTanto } from "@/navegacion/aLaVista";
import { claro, color, espacio, estiloFamilia, margen, sombra } from "@/tema";
import { useAhora } from "../f2/comun/estado";
import { HojaEntrar } from "./hojas";
import { AvatarRifador, ChipVivo, FotoVivo, ganadora, rutaVivo } from "./piezas";
import { useRecordarVivo } from "./usar-en-vivo";

const REFRESCO_MS = 30_000;
const APOYO = [estiloFamilia(500), { fontSize: 13, lineHeight: 17, color: color.lienzo }];

/** La lista no trae la categoría: solo si no hay foto se pide la ficha, para poner su dibujo. */
function Foto({ rifa }: { rifa: { id: string; foto?: string } }) {
  const ficha = useCarga(async (r) => (rifa.foto ? null : (await r.rifa(rifa.id)).rifa), [rifa.id, rifa.foto]);
  return <FotoVivo rifa={rifa} ficha={ficha.datos ?? null} />;
}

function Ahora({ vivo }: { vivo: VivoAhora }) {
  const viendo = `${miles(vivo.conectados)} viendo`;
  return (
    <Pressable
      onPress={() => router.push(rutaVivo(vivo.rifa.id))}
      accessibilityRole="button"
      accessibilityLabel={`En vivo: ${vivo.rifador.nombre}, ${vivo.rifa.nombre}, ${viendo}`}
      style={({ pressed }) => [{ width: 158, height: 226, justifyContent: "space-between", overflow: "hidden", backgroundColor: color.energia, opacity: pressed ? 0.85 : 1 }, ganadora(20)]}
    >
      <Foto rifa={vivo.rifa} />
      <View style={{ alignSelf: "flex-start", margin: 10 }}>
        <ChipVivo />
      </View>
      <View style={{ paddingTop: 48, paddingHorizontal: 12, paddingBottom: 12, backgroundImage: "linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0.8) 55%)" }}>
        <SinTraducir>
          <Texto numberOfLines={1} style={[estiloFamilia(700), { fontSize: 15, lineHeight: 19, color: color.lienzo }]}>
            {vivo.rifador.nombre}
          </Texto>
          <Texto numberOfLines={1} style={APOYO}>
            {vivo.rifa.nombre}
          </Texto>
        </SinTraducir>
        <Texto numberOfLines={1} style={APOYO}>
          {viendo}
        </Texto>
      </View>
    </Pressable>
  );
}

function Proximo({ vivo, onPedirCuenta }: { vivo: VivoProximo; onPedirCuenta: () => void }) {
  const { t } = useIdioma();
  const { sesion, avisar } = useApp();
  const recordar = useRecordarVivo(vivo.rifa.id, vivo.recordar ?? false);
  const dia = t(diaConSemana(vivo.programadoPara));
  const cuando = `${dia.charAt(0).toUpperCase()}${dia.slice(1)}, ${t(hora12(vivo.programadoPara))}`;
  const alRecordar = async () => {
    if (!sesion) return onPedirCuenta();
    const fallo = await recordar.alternar();
    if (fallo) avisar(t(fallo), "falla");
  };
  const texto = recordar.activo ? "Te lo recordamos" : "Recordarme";
  return (
    <View style={[{ gap: espacio[3], padding: 16, backgroundColor: claro.superficieElevada }, ganadora(20), sombra.tarjeta]}>
      <Pressable onPress={() => router.push(rutaVivo(vivo.rifa.id))} accessibilityRole="button" accessibilityLabel={`${vivo.rifa.nombre}, ${cuando}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
        <AvatarRifador rifador={vivo.rifador} />
        <View style={{ flex: 1 }}>
          <SinTraducir>
            <Texto nivel="cuerpoFuerte" numberOfLines={2}>
              {vivo.rifa.nombre}
            </Texto>
            <Texto nivel="pie" tono="2">
              {cuando}
            </Texto>
          </SinTraducir>
        </View>
        <Icono nombre="adelante" tamano={20} />
      </Pressable>
      <Boton compacto variante={recordar.activo ? "suave" : "secundario"} icono={recordar.activo ? "check" : "notificaciones"} deshabilitado={recordar.ocupado} etiqueta={`${t(texto)}: ${vivo.rifa.nombre}`} onPress={() => void alRecordar()}>
        {texto}
      </Boton>
    </View>
  );
}

/** `vuelta` cambia al arrastrar para actualizar. */
export function EnVivoEnRifas({ vuelta }: { vuelta: number }) {
  const { sesion, cargandoSesion } = useApp();
  if (cargandoSesion) return null;
  return <Lista key={sesion?.id ?? "sin-cuenta"} vuelta={vuelta} />;
}

function Lista({ vuelta }: { vuelta: number }) {
  const repo = useRepositorio();
  const [entrar, setEntrar] = useState(false);
  const carga = useCarga((r) => r.enVivos(), [vuelta]);
  /* Lo último que se supo, venga de donde venga. */
  const [lista, setLista] = useState<ListaVivos | null>(null);
  const [leida, setLeida] = useState<ListaVivos | null>(null);
  if (carga.datos && carga.datos !== leida) {
    setLeida(carga.datos);
    setLista(carga.datos);
  }
  useCadaTanto(async () => {
    try {
      setLista(await repo.enVivos());
    } catch {
      /* se queda lo último que se supo */
    }
  }, REFRESCO_MS);
  if (!lista) return null;
  return (
    <>
      {lista.ahora.length > 0 ? (
        <View style={{ gap: espacio[3] }}>
          <Texto nivel="h2">En vivo ahora</Texto>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -margen, flexGrow: 0 }} contentContainerStyle={{ gap: 12, paddingHorizontal: margen }}>
            {lista.ahora.map((v) => (
              <Ahora key={v.rifa.id} vivo={v} />
            ))}
          </ScrollView>
        </View>
      ) : null}
      {lista.proximos.length > 0 ? (
        <View style={{ gap: espacio[3] }}>
          <Texto nivel="h2">Próximos</Texto>
          {lista.proximos.map((v) => (
            <Proximo key={v.rifa.id} vivo={v} onPedirCuenta={() => setEntrar(true)} />
          ))}
        </View>
      ) : null}
      <HojaEntrar para={entrar ? "recordar" : null} onCerrar={() => setEntrar(false)} />
    </>
  );
}

/** En la ficha: «En vivo ahora» o «Sale en vivo el sábado a las 7:00 p. m.». */
export function EntradaEnVivo({ rifaId }: { rifaId: string }) {
  const ahora = useAhora(30_000);
  const { datos } = useCarga((r) => r.enVivo(rifaId), [rifaId]);
  if (!datos || (!datos.ahora.enVivo && !datos.programadoPara)) return null;
  const alAire = datos.ahora.enVivo;
  const texto = alAire ? "En vivo ahora" : tituloEspera(datos.programadoPara ?? "", ahora);
  return (
    <Pressable
      onPress={() => router.push(rutaVivo(rifaId))}
      accessibilityRole="button"
      accessibilityLabel={texto}
      testID="entrada-en-vivo"
      style={({ pressed }) => [{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: claro.superficieElevada, opacity: pressed ? 0.8 : 1 }, ganadora(16), sombra.tarjeta]}
    >
      {alAire ? <View style={{ width: 10, height: 10, marginHorizontal: 5, borderRadius: 5, backgroundColor: color.protagonista }} /> : <Icono nombre="reloj" tamano={20} />}
      <Texto style={[estiloFamilia(600), { flex: 1, fontSize: 15, lineHeight: 20 }]}>{texto}</Texto>
      <Icono nombre="adelante" tamano={20} />
    </Pressable>
  );
}
