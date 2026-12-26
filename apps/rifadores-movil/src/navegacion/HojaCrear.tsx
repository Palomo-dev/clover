/**
 * Hoja «¿Qué quieres crear?» de la pestaña Crear.
 * Una rifa → R7 (o «Tienes una rifa a medias» si hay borrador; aviso de cupo si no queda). Un video → R20.
 * Un regalo → la rifa en venta de la que sale (tablero RegaloRifa).
 */
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { formatearCantidad, formatearFecha, type BorradorRifa, type RegalosDeRifa, type ResumenInicio, type Rifa } from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { avanceDeBorrador } from "@/flujos/f5/pasos";
import { Traducida, useTraducirEtiqueta } from "@/idiomas";
import { Boton, CajaIcono, Dialogo, Esqueleto, Fila, FotoPremio, Hoja, Icono, Lista, MiniaturaPremio, Texto, type NombreIcono } from "@/locales";
import { claro, espacio, esquina } from "@/tema";

type Vista = "elegir" | "borrador" | "sinCupo" | "regalo";

/** Las rifas en venta que ya tienen compradores: solo ahí se puede regalar. */
type RifaConRegalos = { rifa: Rifa; de: RegalosDeRifa };

export function HojaCrear() {
  return (
    <Traducida>
      <Contenido />
    </Traducida>
  );
}

function Contenido() {
  const { hojaCrearAbierta, cerrarHojaCrear } = useApp();
  const repo = useRepositorio();
  const [borrador, setBorrador] = useState<BorradorRifa | null>(null);
  const [cupo, setCupo] = useState<ResumenInicio["cupo"] | null>(null);
  const [error, setError] = useState(false);
  const [vista, setVista] = useState<Vista>("elegir");
  const [borrar, setBorrar] = useState(false);
  const [paraRegalo, setParaRegalo] = useState<RifaConRegalos[] | "cargando" | "error">("cargando");

  const cargar = useCallback(() => {
    let vivo = true;
    void Promise.all([repo.obtenerBorrador(), repo.obtenerInicio()])
      .then(([b, inicio]) => {
        if (!vivo) return;
        setBorrador(b);
        setCupo(inicio.cupo);
        setError(false);
      })
      .catch(() => {
        if (vivo) setError(true);
      });
    return () => {
      vivo = false;
    };
  }, [repo]);

  useEffect(() => (hojaCrearAbierta ? cargar() : undefined), [hojaCrearAbierta, cargar]);

  const cerrar = () => {
    cerrarHojaCrear();
    setBorrar(false);
    setVista("elegir");
  };

  const ir = (ruta: Parameters<typeof router.push>[0]) => {
    cerrar();
    router.push(ruta);
  };

  const elegirRifa = () => {
    if (cupo && cupo.usadas >= cupo.maximo) return setVista("sinCupo");
    if (borrador) return setVista("borrador");
    ir("/crear-rifa/premio");
  };

  const elegirRegalo = async () => {
    setParaRegalo("cargando");
    setVista("regalo");
    try {
      const enVenta = (await repo.listarRifas()).filter((r) => r.estado === "En venta");
      const con = await Promise.all(enVenta.map(async (rifa) => ({ rifa, de: await repo.obtenerRegalos(rifa.id) })));
      setParaRegalo(con.filter((x) => x.de.participan > 0));
    } catch {
      setParaRegalo("error");
    }
  };

  const regalo = <Opcion icono="regalo" titulo="Un regalo" detalle="Para quienes ya compraron en una de tus rifas." onPress={() => void elegirRegalo()} />;
  const video = <Opcion icono="video" titulo="Un video" detalle="Muestra tu premio en Descubrir." onPress={() => ir("/videos/subir")} />;

  return (
    <>
      <Hoja
        visible={hojaCrearAbierta && !borrar}
        onCerrar={cerrar}
        titulo={vista === "borrador" ? "Tienes una rifa a medias" : vista === "regalo" ? "¿En cuál rifa?" : vista === "sinCupo" && cupo ? `Ya creaste ${cupo.maximo} rifas en ${cupo.mes}` : "¿Qué quieres crear?"}
      >
        {vista === "elegir" ? (
          <View style={{ gap: 10 }}>
            {error ? (
              <View style={[{ flexDirection: "row", alignItems: "center", gap: 14, padding: espacio[4], backgroundColor: claro.pagina }, esquina.tarjeta]}>
                <Icono nombre="alerta" tamano={24} />
                <View style={{ flex: 1 }}>
                  <Texto nivel="h3">No pudimos revisar tu cupo</Texto>
                  <Texto nivel="pie" tono="secundario">
                    Intenta de nuevo para crear una rifa.
                  </Texto>
                </View>
                <Boton texto="Reintentar" compacto onPress={cargar} />
              </View>
            ) : (
              <Opcion icono="premio" titulo="Una rifa" detalle="Clover revisa el premio y la aprueba antes de publicarla." onPress={elegirRifa} />
            )}
            {regalo}
            {video}
          </View>
        ) : vista === "regalo" ? (
          <ElegirRifa de={paraRegalo} onReintentar={() => void elegirRegalo()} onElegir={(id) => ir(`/rifa/${id}/regalos`)} />
        ) : vista === "borrador" && borrador ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], paddingBottom: espacio[2] }}>
              <FotoPremio proporcion="1:1" style={{ width: 48, height: 48 }} />
              <View style={{ flex: 1 }}>
                <Texto nivel="h3">{borrador.premio.nombre || "Tu rifa"}</Texto>
                <Texto nivel="pie" tono="secundario">
                  Quedó en el paso {avanceDeBorrador(borrador).numero} de {avanceDeBorrador(borrador).total} · {formatearFecha(borrador.actualizado)}
                </Texto>
              </View>
            </View>
            <Boton texto="Seguir con el borrador" variante="compra" bloque onPress={() => ir(avanceDeBorrador(borrador).ruta)} />
            <Boton texto="Empezar otra rifa" variante="secundario" bloque onPress={() => setBorrar(true)} />
            {video}
          </View>
        ) : vista === "sinCupo" && cupo ? (
          <View style={{ gap: 10 }}>
            <Texto style={{ paddingBottom: 10 }}>
              {cupo.proximaFecha ? `Podrás enviar otra desde el ${formatearFecha(cupo.proximaFecha)}. ` : ""}Mientras tanto, déjala lista como borrador.
            </Texto>
            <Boton texto="Preparar un borrador" variante="compra" bloque onPress={() => ir("/crear-rifa/premio")} />
            <Boton texto="Entendido" variante="secundario" bloque onPress={cerrar} />
          </View>
        ) : null}
      </Hoja>
      <Dialogo
        visible={hojaCrearAbierta && borrar}
        titulo="¿Empezar otra rifa?"
        texto={`Se borra el borrador de «${borrador?.premio.nombre || "tu rifa"}». No se puede recuperar.`}
        confirmar={{
          texto: "Borrar y empezar",
          peligro: true,
          onPress: () => void repo.descartarBorrador().then(() => ir("/crear-rifa/premio")),
        }}
        cancelar={{ texto: "Seguir con el borrador", onPress: () => ir(borrador ? avanceDeBorrador(borrador).ruta : "/crear-rifa/premio") }}
        onCerrar={() => setBorrar(false)}
      />
    </>
  );
}

/** RegaloRifa: de cuál rifa sale el regalo. */
function ElegirRifa({ de, onReintentar, onElegir }: { de: RifaConRegalos[] | "cargando" | "error"; onReintentar: () => void; onElegir: (id: string) => void }) {
  if (de === "cargando")
    return (
      <View accessibilityLabel="Buscando tus rifas" accessibilityRole="progressbar" style={{ gap: espacio[3] }}>
        <Esqueleto alto={52} />
        <Esqueleto alto={52} />
      </View>
    );
  if (de === "error")
    return (
      <View style={{ gap: espacio[4] }}>
        <Texto tono="secundario">No pudimos cargar tus rifas. Revisa tu conexión.</Texto>
        <Boton bloque texto="Reintentar" onPress={onReintentar} />
      </View>
    );
  if (!de.length) return <Texto tono="secundario">Primero necesitas una rifa en venta con compradores. Cuando alguien compre, podrás hacerle un regalo.</Texto>;
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="pie" tono="secundario">
        Solo salen las que están en venta y ya tienen compradores.
      </Texto>
      <Lista suelta>
        {de.map(({ rifa, de: d }) => (
          <Fila
            key={rifa.id}
            izquierda={<MiniaturaPremio categoria={rifa.premio.categoria} lado={52} />}
            titulo={rifa.titulo}
            detalle={`${formatearCantidad(d.participan)} ${d.participan === 1 ? "comprador" : "compradores"} · ${d.usadas} de ${d.maximo} rondas`}
            onPress={() => onElegir(rifa.id)}
          />
        ))}
      </Lista>
    </View>
  );
}

function Opcion({ icono, titulo, detalle, onPress }: { icono: NombreIcono; titulo: string; detalle: string; onPress: () => void }) {
  const t = useTraducirEtiqueta();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t(titulo)}, ${t(detalle)}`}
      style={({ pressed }) => [
        { flexDirection: "row", alignItems: "center", gap: espacio[4], padding: espacio[4], backgroundColor: pressed ? claro.superficieHundida : claro.pagina },
        esquina.tarjeta,
      ]}
    >
      <CajaIcono icono={icono} style={{ width: 56, height: 56 }} />
      <View style={{ flex: 1 }}>
        <Texto nivel="h3">{titulo}</Texto>
        <Texto nivel="pie" tono="secundario">
          {detalle}
        </Texto>
      </View>
      <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} />
    </Pressable>
  );
}
