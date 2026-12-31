/** C21 · Mi perfil. Lo que los demás ven de ti: alias, foto, intereses, a quién sigues y tus premios. */
import { agruparRegalos, cantidad, type BoletoConRifa, type Comprador, type Conversacion, type PerfilComprador, type Persona, type Privacidad } from "@clover/datos-compradores";
import { Bloque } from "@clover/ui-movil";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, Share, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Desplazable, Enlace, ErrorCarga, Esqueleto, Fila, Grupo, Icono, Pantalla, Seccion, Texto } from "@/locales";
import { FotoRifa } from "@/pantallas/comun/rifa";
import { useSinLeer } from "@/pantallas/cuenta/avisos-comun";
import { AvatarGrupo } from "@/pantallas/cuenta/gente-comun";
import { useAlVolver } from "@/pantallas/cuenta/gustos-comun";
import { CajaRegalo } from "@/pantallas/cuenta/piezas";
import { useTextoRegion } from "@/idiomas";
import { color, espacio, esquina, margen } from "@/tema";
import { enlacePerfil, iniciales } from "./comun/datos";
import { useEstadoF3 } from "./comun/estadoLocal";
import { CabeceraPerfil, cifrasDePerfil, ChipsLectura, ContenidoPublico } from "./comun/perfil";
import { AvatarF3, Cifras, Nota } from "./comun/piezas";

interface DatosC21 {
  comprador: Comprador;
  perfil: PerfilComprador;
  privacidad: Privacidad;
  premios: BoletoConRifa[];
  siguiendo: Persona[];
  boletos: BoletoConRifa[];
  amigos: number;
  grupos: Conversacion[];
  /** Regalos que esperan algo de la persona. */
  porResponder: number;
}

/** Hasta cuántas rifas y grupos se ven aquí. */
const MAXIMO = 3;

/** Una fila por rifa en la que va, con cuántos boletos tiene. */
export function rifasEnLasQueVoy(boletos: BoletoConRifa[]): { rifa: BoletoConRifa["rifa"]; cuantos: number }[] {
  const porRifa = new Map<string, { rifa: BoletoConRifa["rifa"]; cuantos: number }>();
  for (const { rifa } of boletos) {
    if (rifa.estado !== "en_venta" && rifa.estado !== "sorteo_pendiente") continue;
    const x = porRifa.get(rifa.id) ?? { rifa, cuantos: 0 };
    x.cuantos += 1;
    porRifa.set(rifa.id, x);
  }
  return [...porRifa.values()].sort((a, b) => Date.parse(a.rifa.fechaSorteo) - Date.parse(b.rifa.fechaSorteo));
}

/** «Motos del Valle S.A.S.» → «Motos del Valle». */
const sinTipo = (nombre: string) => nombre.replace(/ S\.A\.S\.?$/, "");

export default function C21MiPerfil() {
  const app = useApp();
  const carga = useCarga<DatosC21>(async (r) => {
    const comprador = await r.sesion();
    if (!comprador) throw new Error("sin_sesion");
    const [perfil, privacidad, boletos, siguiendo, amigos, grupos, porResponder] = await Promise.all([
      r.perfilComprador(comprador.id),
      r.privacidad(),
      r.boletos(),
      r.seguidos(),
      r.amigos().then((l) => l.length, () => 0),
      r.conversaciones().then((l) => l.filter((c) => c.tipo === "grupo"), () => []),
      r.regalos().then((l) => agruparRegalos(l, new Date()).pendientes.length, () => 0),
    ]);
    return { comprador, perfil, privacidad, boletos, premios: boletos.filter((b) => b.boleto.estado === "ganador"), siguiendo, amigos, grupos, porResponder };
  }, []);
  useAlVolver(() => void carga.refrescar());
  const { fotoPerfil: fotosLocales } = useEstadoF3();
  const [comoTeVen, setComoTeVen] = useState(false);
  const region = useTextoRegion();
  const sinLeer = useSinLeer();

  if (carga.estado !== "listo") {
    return (
      <Pantalla sinZonaInferior>
        <Desplazable contentContainerStyle={{ paddingTop: espacio[3] }}>
          {carga.estado === "error" ? (
            <ErrorCarga onReintentar={carga.reintentar} />
          ) : (
            <View style={{ gap: espacio[5] }} accessibilityRole="progressbar" accessibilityLabel="Cargando tu perfil">
              <Esqueleto alto={72} ancho={72} style={{ borderRadius: 36 }} />
              <Esqueleto alto={48} />
              <Esqueleto alto={48} />
              <Esqueleto alto={120} />
              <Esqueleto alto={120} />
            </View>
          )}
        </Desplazable>
      </Pantalla>
    );
  }

  const { perfil, privacidad, premios, siguiendo, boletos, amigos, grupos, porResponder } = carga.datos;
  const enJuego = rifasEnLasQueVoy(boletos);
  const comprador = app.sesion ?? carga.datos.comprador;
  const fotoPerfil = comprador.id in fotosLocales ? (fotosLocales[comprador.id] ?? null) : (perfil.foto ?? null);
  const alias = comprador.alias;
  const intereses = comprador.intereses;
  const compartir = () => void Share.share({ message: `Mi perfil en Clover: ${enlacePerfil(alias)}` }).catch(() => undefined);
  const abrirSeguido = (p: Persona) => router.push(p.tipo === "rifador" ? `/rifador/${p.id}` : `/comprador/${p.id}`);

  if (comoTeVen) {
    const publico: PerfilComprador = {
      ...perfil,
      alias,
      intereses: privacidad.mostrarIntereses ? intereses : undefined,
      rifas: privacidad.mostrarRifas ? enJuego.map(({ rifa }) => ({ id: rifa.id, nombre: rifa.nombre, fechaSorteo: rifa.fechaSorteo })) : undefined,
      grupos: privacidad.mostrarGrupos ? perfil.grupos : undefined,
      siguiendo: privacidad.mostrarSiguiendo ? siguiendo.map((p) => p.alias ?? p.nombre) : undefined,
      premios: privacidad.mostrarPremios ? perfil.premios : undefined,
    };
    return (
      <Pantalla sinZonaInferior>
        <View style={{ paddingHorizontal: margen, paddingVertical: espacio[2] }} accessibilityLiveRegion="polite">
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 60, borderRadius: 30, paddingLeft: espacio[4], paddingRight: espacio[2], backgroundColor: color.estructura }}>
            <View style={{ flex: 1 }}>
              <Texto nivel="pieFuerte" style={{ color: color.lienzo }}>
                Así te ven otros compradores
              </Texto>
            </View>
            <View>
              <Boton compacto variante="secundario" onPress={() => setComoTeVen(false)}>
                Salir
              </Boton>
            </View>
          </View>
        </View>
        <Desplazable contentContainerStyle={{ paddingTop: espacio[3] }}>
          <CabeceraPerfil iniciales={perfil.iniciales} nombre={alias} detalle={privacidad.mostrarCiudad ? comprador.ciudad : undefined} foto={privacidad.mostrarFoto ? fotoPerfil : null} />
          <Cifras cifras={cifrasDePerfil(publico)} />
          <ContenidoPublico perfil={publico} conFoto={privacidad.mostrarFoto} />
          <View style={{ alignItems: "flex-start" }}>
            <Enlace onPress={() => router.push("/perfil/privacidad")}>Cambiar lo que se ve</Enlace>
          </View>
        </Desplazable>
      </Pantalla>
    );
  }

  return (
    <Pantalla sinZonaInferior>
      <Desplazable refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />} contentContainerStyle={{ paddingTop: espacio[1] }}>
        <View style={{ gap: espacio[4] }}>
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: espacio[2] }}>
            <BotonIcono variante="relleno" icono="compartir" etiqueta="Compartir mi perfil" onPress={compartir} />
            <BotonIcono variante="relleno" icono="ajustes" etiqueta="Cuenta y soporte" onPress={() => router.push("/perfil/cuenta")} />
          </View>
          <CabeceraPerfil iniciales={perfil.iniciales} nombre={alias} detalle={comprador.ciudad} foto={fotoPerfil} />
          <Cifras
            cifras={[
              { valor: String(amigos), texto: amigos === 1 ? "Amigo" : "Amigos", onPress: () => router.push("/tu-gente?ver=amigos") },
              { valor: String(siguiendo.length), texto: "Siguiendo", onPress: () => router.push("/tu-gente?ver=rifadores") },
              { valor: String(perfil.seguidores ?? 0), texto: perfil.seguidores === 1 ? "Seguidor" : "Seguidores", onPress: () => router.push("/tu-gente?ver=seguidores") },
            ]}
          />
          <View style={{ flexDirection: "row", gap: espacio[2] }}>
            <Boton style={{ flexGrow: 1 }} onPress={() => router.push("/perfil/editar")}>
              Editar
            </Boton>
            <Boton style={{ flexGrow: 1 }} variante="secundario" onPress={() => setComoTeVen(true)}>
              Ver cómo te ven
            </Boton>
          </View>
          <Nota>Tu nombre y tus datos de contacto no se muestran en tu perfil.</Nota>
          <Pressable onPress={() => router.push("/comunidad")} accessibilityRole="button" accessibilityLabel="Encuentra a tu gente. Personas y grupos como tú">
            <Bloque tono="pino" style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: espacio[4] }}>
              <CajaRegalo oscuro tamano={44} icono="usuarios" />
              <View style={{ flex: 1 }}>
                <Texto nivel="h3">Encuentra a tu gente</Texto>
                <Texto nivel="pie" tono="verde">
                  Personas y grupos como tú
                </Texto>
              </View>
              <Icono nombre="adelante" tamano={20} />
            </Bloque>
          </Pressable>
        </View>

        <Seccion titulo="Tus grupos" accion={{ texto: "Crear", onPress: () => router.push("/grupo/nuevo") }}>
          {grupos.length > 0 ? (
            <Grupo>
              {grupos.slice(0, MAXIMO).map((g, i, l) => (
                <Fila key={g.id} izquierda={<AvatarGrupo foto={g.foto} tamano={44} />} titulo={g.nombre} detalle={g.miembros ? cantidad(g.miembros, "miembro") : undefined} linea={i < l.length - 1} onPress={() => router.push(`/grupo/${g.id}`)} />
              ))}
            </Grupo>
          ) : (
            <Texto tono="2">Crea uno con quienes sigues o busca uno de lo que te gusta.</Texto>
          )}
        </Seccion>

        {enJuego.length > 0 ? (
          <Seccion titulo="Tus rifas" accion={{ texto: "Ver boletos", onPress: () => router.navigate("/boletos") }}>
            <Grupo>
              {enJuego.slice(0, MAXIMO).map(({ rifa, cuantos }, i, l) => (
                <Fila
                  key={rifa.id}
                  izquierda={<FotoRifa rifa={rifa} proporcion="1:1" style={[{ width: 56 }, esquina.chica]} />}
                  titulo={rifa.nombre}
                  detalle={`${cantidad(cuantos, "boleto")} · ${privacidad.mostrarRifas ? "Se ve la rifa, no tus números" : "Solo tú lo ves"}`}
                  linea={i < l.length - 1}
                  onPress={() => router.push(`/rifa/${rifa.id}`)}
                />
              ))}
            </Grupo>
          </Seccion>
        ) : null}

        {premios.length > 0 ? (
          <Seccion titulo="Premios ganados" accion={{ texto: privacidad.mostrarPremios ? "Cambiar" : "Mostrar", onPress: () => router.push("/perfil/privacidad") }}>
            <Grupo>
              {premios.map((p, i, l) => (
                <Fila
                  key={p.boleto.id}
                  izquierda={<FotoRifa rifa={p.rifa} proporcion="1:1" style={[{ width: 56 }, esquina.chica]} />}
                  titulo={p.rifa.nombre}
                  detalle={`Boleto ${p.boleto.numero} · ${privacidad.mostrarPremios ? "Visible en tu perfil" : "Solo tú lo ves"}`}
                  linea={i < l.length - 1}
                  onPress={() => router.push(`/boleto/${p.boleto.id}`)}
                />
              ))}
            </Grupo>
          </Seccion>
        ) : null}

        <Seccion titulo="Te interesan" accion={{ texto: intereses.length > 0 ? "Editar" : "Elegir", onPress: () => router.push("/perfil/intereses") }}>
          {intereses.length > 0 ? <ChipsLectura textos={intereses} /> : <Texto tono="2">Elige qué te gusta y te mostramos esas rifas primero.</Texto>}
        </Seccion>

        <Seccion titulo="Sigues a" accion={siguiendo.length > 0 ? { texto: "Ver todos", onPress: () => router.push("/tu-gente?ver=rifadores") } : { texto: "Ver rifas", onPress: () => router.push("/rifas") }}>
          {siguiendo.length > 0 ? (
            <View style={{ flexDirection: "row", gap: espacio[2] }}>
              {siguiendo.slice(0, 4).map((p) => {
                const n = p.alias ?? p.nombre;
                const empresa = p.tipo === "rifador";
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => abrirSeguido(p)}
                    accessibilityRole="button"
                    accessibilityLabel={empresa ? `${n}, rifador verificado` : n}
                    style={{ width: "23%", alignItems: "center", gap: espacio[2] }}
                  >
                    <AvatarF3 iniciales={iniciales(n)} foto={p.foto} tamano={48} empresa={empresa} sello={empresa} />
                    <Texto nivel="pieFuerte" alineacion="center" numberOfLines={2}>
                      {sinTipo(n)}
                    </Texto>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Texto tono="2">Sigue a rifadores para ver sus rifas y sus videos primero.</Texto>
          )}
        </Seccion>

        <Grupo>
          <Fila icono="regalo" titulo="Tus regalos" detalle={porResponder > 0 ? cantidad(porResponder, "pendiente") : undefined} onPress={() => router.push("/regalos")} />
          <Fila icono="guardar" titulo="Lo que te gusta" onPress={() => router.push("/gustos")} />
          <Fila icono="notificaciones" titulo="Avisos" detalle={sinLeer > 0 ? `${sinLeer} sin leer` : undefined} onPress={() => router.push("/avisos")} />
          <Fila icono="ubicacion" titulo="Idioma y país" detalle={region} onPress={() => router.push("/idioma-pais")} linea={false} />
        </Grupo>

        <Grupo>
          <Fila icono="ojo" titulo="Privacidad" detalle="Tú eliges qué se ve y quién te escribe" onPress={() => router.push("/perfil/privacidad")} />
          <Fila icono="autorizacion" titulo="Verificar un boleto" onPress={() => router.push("/verificar")} />
          <Fila icono="ajustes" titulo="Cuenta y soporte" onPress={() => router.push("/perfil/cuenta")} linea={false} />
        </Grupo>
      </Desplazable>
    </Pantalla>
  );
}
