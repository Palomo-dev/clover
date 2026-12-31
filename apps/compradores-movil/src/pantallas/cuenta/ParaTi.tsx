/** «Para ti» (tablero ParaTi): una rifa grande, las que cierran pronto de lo que le gusta y lo nuevo con algo distinto. */
import { armarParaTi, fecha, pesos, type Rifa } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useLugar } from "@/estado/ciudad";
import { Boton, BotonIcono, Enlace, Etiqueta, Grupo, Hoja, Icono, LineaResponsable, Seccion, Texto, TituloGrande, useTema } from "@/locales";
import { FotoRifa, TarjetaDeRifa } from "@/pantallas/comun/rifa";
import { espacio, esquina } from "@/tema";
import { DosBotones, useAlVolver } from "./gustos-comun";
import { Centrado, ConSesion, Esperando, MarcoCuenta, NoCargo, useAvisoPropio } from "./piezas";
import { pegarPesos } from "./textos";

const misGustos = () => router.push("/gustos");

function FilaRifa({ rifa, etiqueta, linea }: { rifa: Rifa; etiqueta?: string; linea: boolean }) {
  const tema = useTema();
  const detalle = pegarPesos(`${pesos(rifa.precioBoleto, rifa.moneda)} · Sortea el ${fecha(rifa.fechaSorteo)}`);
  return (
    <Pressable
      onPress={() => router.push(`/rifa/${rifa.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${rifa.nombre}. ${detalle}${etiqueta ? `. ${etiqueta}` : ""}`}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 80, paddingVertical: espacio[3], borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde, opacity: pressed ? 0.6 : 1 })}
    >
      <FotoRifa rifa={rifa} proporcion="1:1" style={[{ width: 64 }, esquina.chica]} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="h3">{rifa.nombre}</Texto>
        <Texto nivel="pie" tono="2">
          {detalle}
        </Texto>
      </View>
      {etiqueta ? <Etiqueta tono="exito" style={{ alignSelf: "center" }}>{etiqueta}</Etiqueta> : <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} />}
    </Pressable>
  );
}

function Rifas({ titulo, rifas }: { titulo: string; rifas: { rifa: Rifa; etiqueta?: string }[] }) {
  if (rifas.length === 0) return null;
  return (
    <Seccion titulo={titulo}>
      <Grupo>
        {rifas.map((x, i) => (
          <FilaRifa key={x.rifa.id} {...x} linea={i < rifas.length - 1} />
        ))}
      </Grupo>
    </Seccion>
  );
}

function Contenido() {
  const repo = useRepositorio();
  const { sesion } = useApp();
  /* La del registro la sabe el servidor: solo se manda la que eligió para mirar. */
  const municipio = useLugar().elegida?.municipio;
  const aviso = useAvisoPropio();
  const [porque, setPorque] = useState(false);
  const c = useCarga(
    async (r) => {
      const lugar = municipio ? { municipio } : {};
      const [descubrir, cercanas, recientes, gustos] = await Promise.all([r.descubrir(lugar), r.rifas({ orden: "sorteo_cercano", ...lugar }), r.rifas({ orden: "recientes", ...lugar }), r.gustos().catch(() => null)]);
      // Un video puede ser de una rifa que no se vende donde está: aquí solo van las que sí.
      const seVenden = new Set(cercanas.map((x) => x.id));
      const armado = armarParaTi({ descubrir: descubrir.filter((x) => seVenden.has(x.rifa.id)), cercanas, recientes, gustos });
      return { ...armado, aprende: gustos?.aprender ?? true, guardadas: descubrir.filter((x) => x.guardada).map((x) => x.rifa.id) };
    },
    [sesion?.id, municipio],
  );
  useAlVolver(() => void c.refrescar());

  if (c.estado === "error")
    return (
      <MarcoCuenta centrada respaldo="/rifas">
        <NoCargo titulo="No pudimos cargar tus rifas" onReintentar={c.reintentar} />
      </MarcoCuenta>
    );
  const datos = c.estado === "listo" ? c.datos : null;
  if (datos && !datos.destacada && !datos.cierran.length && !datos.nuevas.length)
    return (
      <MarcoCuenta centrada respaldo="/rifas">
        <Centrado
          icono="rifas"
          titulo="Todavía no hay rifas para ti"
          texto="Elige lo que te gusta o mira todas las rifas que se venden donde estás."
          acciones={[
            { texto: "Ver rifas", onPress: () => router.navigate("/rifas") },
            { texto: "Mis gustos", onPress: misGustos },
          ]}
        />
      </MarcoCuenta>
    );

  const destacada = datos?.destacada;
  const guardada = Boolean(destacada && datos?.guardadas.includes(destacada.id));
  const guardar = async (id: string) => {
    const poner = (si: boolean) => c.actualizar((d) => ({ ...d, guardadas: si ? [...d.guardadas, id] : d.guardadas.filter((x) => x !== id) }));
    poner(!guardada);
    try {
      await repo.guardarRifa(id, !guardada);
    } catch {
      poner(guardada);
      aviso.mostrar("No pudimos guardarla. Intenta otra vez.", "falla");
    }
  };

  return (
    <MarcoCuenta
      respaldo="/rifas"
      acciones={<BotonIcono variante="relleno" icono="ajustes" etiqueta="Mis gustos" onPress={misGustos} />}
      refrescar={{ actualizando: c.actualizando, onRefresh: () => void c.recargar() }}
      testID="para-ti"
      capas={
        <>
          <Hoja
            visible={porque}
            onCerrar={() => setPorque(false)}
            titulo="Por qué veo esto"
            acciones={
              <DosBotones>
                <Boton variante="secundario" style={{ flex: 1 }} onPress={() => setPorque(false)}>
                  Entendido
                </Boton>
                <Boton
                  style={{ flex: 1 }}
                  onPress={() => {
                    setPorque(false);
                    misGustos();
                  }}
                >
                  Mis gustos
                </Boton>
              </DosBotones>
            }
          >
            <Texto tono="2">
              {`${datos && !datos.aprende ? "Salen por lo que elegiste, por tu ciudad y por fecha de sorteo." : "Miramos lo que ves, guardas y compartes, tu ciudad y la fecha del sorteo. También te mostramos rifas nuevas y 1 de cada 10 distinta."} Ningún rifador paga para salir aquí.`}
            </Texto>
          </Hoja>
          {aviso.nodo}
        </>
      }
    >
      <TituloGrande detalle={datos && !datos.aprende ? "Según lo que elegiste." : "Según lo que ves y guardas."}>Para ti</TituloGrande>
      {!datos ? (
        <Esperando etiqueta="Cargando tus rifas" altos={[376, 180, 100]} />
      ) : (
        <>
          {destacada ? <TarjetaDeRifa rifa={destacada} destacada guardada={guardada} onGuardar={() => void guardar(destacada.id)} /> : null}
          <Rifas titulo="Cierran pronto" rifas={datos.cierran.map((rifa) => ({ rifa }))} />
          <Rifas titulo="Recién publicadas" rifas={datos.nuevas.filter((n) => n.etiqueta === "Nueva")} />
          <Rifas titulo="Algo distinto" rifas={datos.nuevas.filter((n) => n.etiqueta !== "Nueva").map(({ rifa }) => ({ rifa }))} />
          <Enlace onPress={() => setPorque(true)}>Por qué veo esto</Enlace>
          <LineaResponsable />
        </>
      )}
    </MarcoCuenta>
  );
}

export default function PantallaParaTi() {
  return (
    <ConSesion ruta="/para-ti" texto="Para mostrarte rifas según lo que te gusta necesitas tu cuenta.">
      <Contenido />
    </ConSesion>
  );
}
