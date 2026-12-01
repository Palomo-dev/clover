/** C21 · Mi perfil. Lo que los demás ven de Laura: alias, foto, intereses, a quién sigue y sus premios. */
import { fecha, nombreLoteria, type BoletoConRifa, type Comprador, type PerfilComprador, type Privacidad } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Cabecera, Esqueleto, Estado, Etiqueta, Fila, Hoja, Pantalla, Texto, useTema } from "@/locales";
import { color, espacio, margen } from "@/tema";
import { RIFADORES_POR_NOMBRE, SEGUIDORES_LAURA, enlacePerfil, idDeAlias, iniciales } from "./comun/datos";
import { useEstadoF3 } from "./comun/estadoLocal";
import { CabeceraPerfil, ContenidoPublico, FilaChipsLectura } from "./comun/perfil";
import { AvatarF3, CajaGris, Cifra, Insignia, Nota } from "./comun/piezas";
import { TarjetaCompacta } from "./comun/tarjetas";

interface DatosC21 {
  comprador: Comprador;
  perfil: PerfilComprador;
  privacidad: Privacidad;
  premios: BoletoConRifa[];
}

export default function C21MiPerfil() {
  const app = useApp();
  const { fotoPerfil } = useEstadoF3();
  const tema = useTema();
  const carga = useCarga<DatosC21>(async (r) => {
    const comprador = await r.sesion();
    if (!comprador) throw new Error("sin_sesion");
    const [perfil, privacidad, boletos] = await Promise.all([r.perfilComprador(comprador.id), r.privacidad(), r.boletos()]);
    return { comprador, perfil, privacidad, premios: boletos.filter((b) => b.boleto.estado === "ganador") };
  }, []);
  const [comoTeVen, setComoTeVen] = useState(false);
  const [listaSiguiendo, setListaSiguiendo] = useState(false);

  if (carga.estado === "cargando") {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera titulo="Perfil" />
        <View style={{ paddingHorizontal: margen, gap: espacio[4] }} accessibilityRole="progressbar" accessibilityLabel="Cargando tu perfil">
          <Esqueleto alto={88} ancho={88} style={{ borderRadius: 44 }} />
          <Esqueleto alto={24} ancho="40%" />
          <Esqueleto alto={48} />
          <Esqueleto alto={120} />
          <Esqueleto alto={120} />
        </View>
      </Pantalla>
    );
  }
  if (carga.estado === "error") {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera titulo="Perfil" />
        <Estado icono="error-circulo" titulo="No pudimos cargar tu perfil." accion={{ texto: "Reintentar", onPress: carga.reintentar }} />
      </Pantalla>
    );
  }

  const { perfil, privacidad, premios } = carga.datos;
  const comprador = app.sesion ?? carga.datos.comprador;
  const alias = comprador.alias;
  const intereses = comprador.intereses;
  const siguiendo = perfil.siguiendo ?? [];
  const compartir = () => void Share.share({ message: `Mi perfil en Clover: ${enlacePerfil(alias)}` }).catch(() => undefined);
  const abrirSeguido = (nombre: string) => {
    const idRifador = RIFADORES_POR_NOMBRE[nombre];
    router.push(idRifador ? `/rifador/${idRifador}` : `/comprador/${idDeAlias(nombre)}`);
  };

  if (comoTeVen) {
    const publico: PerfilComprador = {
      ...perfil,
      alias,
      intereses: privacidad.mostrarIntereses ? intereses : undefined,
      siguiendo: privacidad.mostrarSiguiendo ? siguiendo : undefined,
      premios: privacidad.mostrarPremios ? perfil.premios : undefined,
    };
    return (
      <Pantalla sinZonaInferior>
        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: color.neutro[100], paddingLeft: margen, paddingRight: espacio[1], minHeight: 56 }} accessibilityLiveRegion="polite">
          <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
            Así te ven otros compradores
          </Texto>
          <Boton variante="texto" onPress={() => setComoTeVen(false)}>
            Salir
          </Boton>
        </View>
        <ScrollView contentContainerStyle={{ padding: margen, gap: espacio[5] }}>
          <CabeceraPerfil perfil={publico} foto={privacidad.mostrarFoto ? fotoPerfil : null} />
          <ContenidoPublico perfil={publico} conFoto={privacidad.mostrarFoto} />
          <View style={{ gap: espacio[2] }}>
            <Boton bloque deshabilitado>
              Escribirle
            </Boton>
            <Boton bloque variante="secundario" deshabilitado>
              Seguir
            </Boton>
          </View>
        </ScrollView>
      </Pantalla>
    );
  }

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Perfil" acciones={<BotonIcono icono="compartir" etiqueta="Compartir mi perfil" onPress={compartir} />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: espacio[6], gap: espacio[5] }}>
        <View style={{ gap: espacio[2] }}>
          <AvatarF3 iniciales={perfil.iniciales} tamano={88} foto={fotoPerfil} />
          <Texto nivel="h3" accessibilityRole="header">
            {alias}
          </Texto>
          <Texto nivel="pie" tono="2">
            {comprador.ciudad}
          </Texto>
          <Nota>Tu nombre y tus datos de contacto no se muestran en tu perfil.</Nota>
        </View>

        <View style={{ flexDirection: "row", borderTopWidth: 1, borderBottomWidth: 1, borderColor: tema.linea, paddingVertical: espacio[3], marginHorizontal: -espacio[3] }}>
          <Cifra valor={String(siguiendo.length)} texto="Siguiendo" onPress={() => setListaSiguiendo(true)} />
          <Cifra valor={String(SEGUIDORES_LAURA)} texto="Seguidores" borde />
        </View>

        <View style={{ gap: espacio[2] }}>
          <Boton bloque icono="editar" onPress={() => router.push("/perfil/editar")}>
            Editar
          </Boton>
          <Boton bloque variante="texto" onPress={() => setComoTeVen(true)}>
            Ver cómo te ven
          </Boton>
        </View>

        <Seccion titulo="Intereses" accion={intereses.length > 0 ? { texto: "Editar", onPress: () => router.push("/perfil/intereses") } : undefined}>
          {intereses.length > 0 ? (
            <FilaChipsLectura textos={intereses} />
          ) : (
            <View style={{ alignItems: "flex-start" }}>
              <Texto tono="2">Todavía no elegiste intereses.</Texto>
              <Boton variante="texto" style={{ marginLeft: -espacio[3] }} onPress={() => router.push("/perfil/intereses")}>
                Elegir intereses
              </Boton>
            </View>
          )}
        </Seccion>

        <Seccion titulo="Siguiendo" accion={siguiendo.length > 0 ? { texto: "Ver todos", onPress: () => setListaSiguiendo(true) } : undefined}>
          {siguiendo.length > 0 ? (
            <View style={{ flexDirection: "row", gap: espacio[2] }}>
              {siguiendo.slice(0, 4).map((n) => {
                const empresa = RIFADORES_POR_NOMBRE[n] !== undefined;
                return (
                  <Pressable key={n} onPress={() => abrirSeguido(n)} accessibilityRole="button" accessibilityLabel={empresa ? `${n}, rifador verificado` : n} style={{ flex: 1, alignItems: "center", gap: espacio[1] }}>
                    <View>
                      <AvatarF3 iniciales={iniciales(n)} tamano={40} empresa={empresa} />
                      {empresa ? (
                        <View style={{ position: "absolute", right: -6, bottom: -4, backgroundColor: tema.fondo, borderRadius: 10 }}>
                          <Insignia tamano={16} etiqueta="" />
                        </View>
                      ) : null}
                    </View>
                    <Texto nivel="pie" alineacion="center" numberOfLines={2}>
                      {n}
                    </Texto>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={{ alignItems: "flex-start" }}>
              <Texto tono="2">Sigue a rifadores para ver sus rifas primero.</Texto>
              <Boton variante="texto" style={{ marginLeft: -espacio[3] }} onPress={() => router.push("/rifas")}>
                Ver rifas
              </Boton>
            </View>
          )}
        </Seccion>

        {premios.length > 0 ? (
          privacidad.mostrarPremios ? (
            <Seccion titulo="Premios ganados" subtitulo="Visible en tu perfil" accion={{ texto: "Cambiar", onPress: () => router.push("/perfil/privacidad") }}>
              {premios.map((p) => (
                <TarjetaPremio key={p.boleto.id} p={p} />
              ))}
            </Seccion>
          ) : (
            <Seccion titulo="Premios ganados">
              <CajaGris>
                <Texto>Solo tú lo ves. Puedes mostrarlo en tu perfil desde Privacidad.</Texto>
                <Boton variante="texto" style={{ alignSelf: "flex-start", marginLeft: -espacio[3] }} onPress={() => router.push("/perfil/privacidad")}>
                  Ir a Privacidad
                </Boton>
              </CajaGris>
              {premios.map((p) => (
                <TarjetaPremio key={p.boleto.id} p={p} />
              ))}
            </Seccion>
          )
        ) : null}

        <View style={{ borderTopWidth: 1, borderTopColor: tema.linea }}>
          <Fila icono="ojo" titulo="Privacidad" detalle="Qué se ve de ti y quién te escribe" onPress={() => router.push("/perfil/privacidad")} />
          <Fila icono="ajustes" titulo="Cuenta y soporte" detalle="Datos, notificaciones y reclamos" onPress={() => router.push("/perfil/cuenta")} />
        </View>
      </ScrollView>

      <Hoja visible={listaSiguiendo} onCerrar={() => setListaSiguiendo(false)} titulo="Siguiendo">
        <View>
          {siguiendo.map((n) => (
            <Fila
              key={n}
              titulo={n}
              izquierda={<AvatarF3 iniciales={iniciales(n)} tamano={40} empresa={RIFADORES_POR_NOMBRE[n] !== undefined} />}
              onPress={() => {
                setListaSiguiendo(false);
                abrirSeguido(n);
              }}
            />
          ))}
        </View>
      </Hoja>
    </Pantalla>
  );
}

function Seccion({ titulo, subtitulo, accion, children }: { titulo: string; subtitulo?: string; accion?: { texto: string; onPress: () => void }; children: ReactNode }) {
  return (
    <View style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 48 }}>
        <View style={{ flex: 1 }}>
          <Texto nivel="cuerpoFuerte" accessibilityRole="header">
            {titulo}
          </Texto>
          {subtitulo ? (
            <Texto nivel="pie" tono="2">
              {subtitulo}
            </Texto>
          ) : null}
        </View>
        {accion ? (
          <Boton variante="texto" onPress={accion.onPress} etiqueta={`${accion.texto} ${titulo.toLowerCase()}`} style={{ marginRight: -espacio[3] }}>
            {accion.texto}
          </Boton>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function TarjetaPremio({ p }: { p: BoletoConRifa }) {
  return (
    <TarjetaCompacta
      titulo={p.rifa.nombre}
      lineas={[`Boleto ${p.boleto.numero} · Sorteo ${fecha(p.rifa.fechaSorteo)} · ${nombreLoteria(p.rifa.loteria)}`]}
      abajo={
        <Etiqueta tono="ganador" icono="ganador">
          Ganador
        </Etiqueta>
      }
      onPress={() => router.push(`/boleto/${p.boleto.id}`)}
    />
  );
}
