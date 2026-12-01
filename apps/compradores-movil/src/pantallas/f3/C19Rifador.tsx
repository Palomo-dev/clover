/** C19 · Perfil del rifador. Quién es, qué ha rifado y qué ha entregado, con evidencia. */
import { fecha, miles, nombreLoteria, type Rifa, type RifaPasada, type Rifador, type Video } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, View } from "react-native";
import { codigoError, useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Cabecera, Dialogo, Esqueleto, Estado, FotoMarcador, Hoja, Icono, LineaResponsable, Pantalla, Texto, useTema } from "@/locales";
import { color, esquina, espacio, margen } from "@/tema";
import { frase, ENTREGAS, enlacePerfil } from "./comun/datos";
import { AvatarF3, Cifra, Insignia, MenuHoja, PestanasSeccion } from "./comun/piezas";
import { TarjetaCompacta, TarjetaRifa } from "./comun/tarjetas";

type Seccion = "rifas" | "videos" | "entregas";

interface DatosC19 {
  rifador: Rifador;
  activas: Rifa[];
  pasadas: RifaPasada[];
  videos: Video[];
  siguiendo: boolean;
  bloqueado: boolean;
}

export default function C19Rifador() {
  const { id = "motos-del-valle" } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const { avisar } = useApp();
  const carga = useCarga<DatosC19>(async (r) => {
    const [rifador, rifas, videos, sesion, privacidad] = await Promise.all([
      r.rifador(id),
      r.rifasDeRifador(id),
      r.videosDeRifador(id),
      r.sesion(),
      r.privacidad().catch(() => null),
    ]);
    return {
      rifador,
      activas: rifas.activas,
      pasadas: rifas.pasadas,
      videos,
      siguiendo: sesion?.siguiendo.includes(id) ?? false,
      bloqueado: privacidad?.bloqueados.some((b) => b.id === id) ?? false,
    };
  }, [id]);
  const [seccion, setSeccion] = useState<Seccion>("rifas");
  const [conTitulo, setConTitulo] = useState(false);
  const [menu, setMenu] = useState(false);
  const [hojaVerificado, setHojaVerificado] = useState(false);
  const [dejarDeSeguir, setDejarDeSeguir] = useState(false);
  const [bloquear, setBloquear] = useState(false);
  const [desbloquear, setDesbloquear] = useState(false);
  const [acta, setActa] = useState<RifaPasada | null>(null);
  const [verMas, setVerMas] = useState(false);

  const volver = router.canGoBack() ? () => router.back() : undefined;
  const d = carga.datos;
  const nombre = d?.rifador.nombre ?? "";

  const compartir = () => void Share.share({ message: `${nombre} en Clover: ${enlacePerfil(d?.rifador.alias ?? id)}` }).catch(() => undefined);

  const seguir = async (valor: boolean) => {
    if (!d) return;
    const cambio = (x: DatosC19, v: boolean): DatosC19 => ({ ...x, siguiendo: v, rifador: { ...x.rifador, seguidores: x.rifador.seguidores + (v ? 1 : -1) } });
    carga.actualizar((x) => cambio(x, valor));
    try {
      await repo.seguir(id, valor);
      if (valor) avisar(`Ahora sigues a ${nombre}`);
    } catch {
      carga.actualizar((x) => cambio(x, !valor));
      avisar("No pudimos hacerlo. Intenta de nuevo.");
    }
  };

  const cambiarBloqueo = async (valor: boolean) => {
    try {
      if (valor) await repo.bloquear(id);
      else await repo.desbloquear(id);
      carga.actualizar((x) => ({ ...x, bloqueado: valor }));
      avisar(valor ? frase(`Bloqueaste a ${nombre}`) : frase(`Desbloqueaste a ${nombre}`));
    } catch {
      avisar("No pudimos hacerlo. Intenta de nuevo.");
    }
  };

  const escribirle = async () => {
    try {
      const conv = (await repo.conversaciones()).find((c) => c.contraparteId === id && c.tipo === "rifador");
      if (conv) router.push(`/chat/${conv.id}`);
      else router.push({ pathname: "/chat/[id]", params: { id: "nuevo", con: id } });
    } catch {
      avisar("No pudimos abrir la conversación. Intenta de nuevo.");
    }
  };

  const acciones = (
    <>
      <BotonIcono icono="compartir" etiqueta="Compartir perfil" onPress={compartir} />
      <BotonIcono icono="mas-opciones" etiqueta="Más opciones" onPress={() => setMenu(true)} />
    </>
  );

  if (carga.estado === "cargando") {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera onAtras={volver} />
        <EsqueletoC19 />
      </Pantalla>
    );
  }
  if (carga.estado === "error" || !d) {
    const noExiste = codigoError(carga.error) === "no_encontrado";
    return (
      <Pantalla sinZonaInferior>
        <Cabecera onAtras={volver} />
        <Estado
          icono={noExiste ? "perfil" : "error-circulo"}
          titulo={noExiste ? "Este perfil ya no está disponible." : "No pudimos cargar este perfil."}
          accion={noExiste ? undefined : { texto: "Reintentar", onPress: carga.reintentar }}
        />
      </Pantalla>
    );
  }

  const { rifador } = d;
  const entregas = d.pasadas.filter((p) => p.premioEntregado);
  const sinEntregas = rifador.premiosEntregados === 0 || entregas.length === 0;

  return (
    <Pantalla sinZonaInferior>
      <Cabecera onAtras={volver} titulo={conTitulo ? rifador.nombre : undefined} acciones={acciones} />
      <ScrollView
        stickyHeaderIndices={d.bloqueado ? undefined : [1]}
        onScroll={(e) => setConTitulo(e.nativeEvent.contentOffset.y > 120)}
        scrollEventThrottle={32}
        refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}
        contentContainerStyle={{ paddingBottom: espacio[6] }}
      >
        <View style={{ paddingHorizontal: margen, gap: espacio[4], paddingBottom: espacio[4] }}>
          <View style={{ gap: espacio[2] }}>
            <AvatarF3 iniciales={rifador.iniciales} tamano={72} empresa gris={d.bloqueado} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[1] }}>
              <Texto nivel="h3" accessibilityRole="header">
                {rifador.nombre}
              </Texto>
              {rifador.verificado ? <Insignia /> : null}
            </View>
            <Texto nivel="pie" tono="2">
              {`${rifador.ciudad} · En Clover desde `}
              <Texto nivel="datoPie" tono="2">
                {rifador.enCloverDesde}
              </Texto>
            </Texto>
          </View>

          {d.bloqueado ? (
            <View style={{ gap: espacio[3] }} accessibilityLiveRegion="polite">
              <Texto>{`Bloqueaste a ${rifador.nombre}. No puede escribirte.`}</Texto>
              <Boton variante="secundario" bloque onPress={() => setDesbloquear(true)}>
                Desbloquear
              </Boton>
            </View>
          ) : (
            <>
              <Pressable onPress={() => setVerMas((v) => !v)} accessibilityRole="button" accessibilityLabel={rifador.descripcion} accessibilityHint={verMas ? "Ver menos" : "Ver más"}>
                <Texto numberOfLines={verMas ? undefined : 3}>{rifador.descripcion}</Texto>
              </Pressable>
              <View style={{ flexDirection: "row", borderTopWidth: 1, borderBottomWidth: 1, borderColor: color.neutro[200], paddingVertical: espacio[3], marginHorizontal: -espacio[3] }}>
                <Cifra valor={miles(rifador.rifasRealizadas)} texto="Rifas realizadas" />
                <Cifra valor={miles(rifador.premiosEntregados)} texto="Premios entregados" borde />
                <Cifra valor={miles(rifador.seguidores)} texto="Seguidores" borde />
              </View>
              <View style={{ flexDirection: "row", gap: espacio[2] }}>
                {d.siguiendo ? (
                  <>
                    <Boton variante="secundario" icono="siguiendo" style={{ flex: 1 }} onPress={() => setDejarDeSeguir(true)}>
                      Siguiendo
                    </Boton>
                    <Boton style={{ flex: 1 }} onPress={() => void escribirle()}>
                      Escribirle
                    </Boton>
                  </>
                ) : (
                  <>
                    <Boton style={{ flex: 1 }} icono="seguir" onPress={() => void seguir(true)}>
                      Seguir
                    </Boton>
                    <Boton variante="secundario" style={{ flex: 1 }} onPress={() => void escribirle()}>
                      Escribirle
                    </Boton>
                  </>
                )}
              </View>
              {rifador.verificado ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], backgroundColor: color.neutro[50], paddingVertical: espacio[2], paddingLeft: espacio[4], paddingRight: espacio[1], ...esquina.m }}>
                  <Insignia />
                  <Texto style={{ flex: 1 }}>Rifador verificado por Clover</Texto>
                  <Boton variante="texto" onPress={() => setHojaVerificado(true)}>
                    Qué revisamos
                  </Boton>
                </View>
              ) : null}
            </>
          )}
        </View>

        {d.bloqueado ? null : (
          <PestanasSeccion
            etiqueta="Secciones del perfil"
            valor={seccion}
            onCambio={setSeccion}
            opciones={[
              { valor: "rifas", texto: "Rifas" },
              { valor: "videos", texto: "Videos" },
              { valor: "entregas", texto: "Entregas" },
            ]}
          />
        )}

        {d.bloqueado ? null : (
          <View style={{ paddingHorizontal: margen, paddingTop: espacio[4], gap: espacio[4] }}>
            {seccion === "rifas" ? (
              <>
                <Texto nivel="cuerpoFuerte" accessibilityRole="header">{`Activas · ${d.activas.length}`}</Texto>
                {d.activas.length === 0 ? (
                  <Estado icono="rifas" titulo="No tiene rifas en venta ahora. Síguelo para enterarte cuando publique la próxima." />
                ) : (
                  <>
                    {d.activas.map((r) => (
                      <TarjetaRifa key={r.id} rifa={r} datosEnLineas onPress={() => router.push(`/rifa/${r.id}`)} />
                    ))}
                    <LineaResponsable />
                  </>
                )}
                {d.pasadas.length > 0 ? (
                  <>
                    <Texto nivel="cuerpoFuerte" accessibilityRole="header">{`Pasadas · ${miles(rifador.rifasRealizadas)}`}</Texto>
                    {d.pasadas.map((p) => (
                      <TarjetaCompacta
                        key={p.id}
                        titulo={p.nombre}
                        lineas={[`Sorteo ${fecha(p.fechaSorteo)} · ${nombreLoteria(p.loteria)}`]}
                        abajo={
                          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[2] }}>
                            <Texto nivel="datoPie">{`Ganó el ${p.numeroGanador}`}</Texto>
                            {p.premioEntregado ? <EtiquetaEntregado /> : null}
                          </View>
                        }
                      />
                    ))}
                    <Boton variante="texto" style={{ alignSelf: "flex-start" }} onPress={() => router.push({ pathname: "/rifas", params: { rifador: id } })}>
                      {`Ver las ${miles(rifador.rifasRealizadas)} rifas`}
                    </Boton>
                  </>
                ) : null}
              </>
            ) : seccion === "videos" ? (
              <>
                <Texto nivel="cuerpoFuerte">Videos de la rifa en venta</Texto>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
                  {d.videos.map((v) => (
                    <Pressable
                      key={v.id}
                      onPress={() => router.push({ pathname: "/descubrir", params: { video: v.id } })}
                      accessibilityRole="button"
                      accessibilityLabel={`${v.titulo}, ${miles(v.vistas)} vistas`}
                      style={{ width: "31.5%" }}
                    >
                      <View>
                        <FotoMarcador proporcion={9 / 16} />
                        <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}>
                          <Icono nombre="reproducir" tamano={32} color={color.tinta} />
                        </View>
                        <Texto nivel="datoPie" style={{ position: "absolute", left: 6, bottom: 4, color: color.tinta }}>
                          {`${miles(v.vistas)} vistas`}
                        </Texto>
                      </View>
                      <Texto nivel="pie" numberOfLines={2} style={{ marginTop: 4 }}>
                        {v.titulo}
                      </Texto>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : sinEntregas ? (
              <Estado icono="entregas" titulo="Todavía no ha entregado premios en Clover. Aquí verás cada entrega con su acta." />
            ) : (
              <>
                {entregas.map((p) => (
                  <TarjetaEntrega key={p.id} pasada={p} onActa={() => setActa(p)} onResultado={() => router.push(`/rifa/${p.id}/resultado`)} />
                ))}
                <Texto nivel="pie" tono="2">
                  Mostramos el número ganador, no el nombre de quien ganó.
                </Texto>
                <Boton variante="texto" style={{ alignSelf: "flex-start" }} onPress={() => router.push({ pathname: "/rifas", params: { rifador: id } })}>
                  {`Ver las ${miles(rifador.premiosEntregados)} entregas`}
                </Boton>
              </>
            )}
          </View>
        )}
      </ScrollView>

      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        opciones={[
          { texto: "Compartir perfil", icono: "compartir", onPress: compartir },
          { texto: "Reportar perfil", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "perfil", id } }) },
          d.bloqueado
            ? { texto: "Desbloquear", icono: "bloquear", onPress: () => setDesbloquear(true) }
            : { texto: "Bloquear", icono: "bloquear", onPress: () => setBloquear(true) },
        ]}
      />
      <Hoja visible={hojaVerificado} onCerrar={() => setHojaVerificado(false)} titulo="Rifador verificado">
        <Texto>{`Clover revisó la identidad del representante legal, el registro mercantil y la cuenta bancaria de ${rifador.nombre}. La insignia la pone Clover; el rifador no puede agregarla ni quitarla.`}</Texto>
        <Boton bloque onPress={() => setHojaVerificado(false)}>
          Entendido
        </Boton>
      </Hoja>
      <Hoja visible={acta !== null} onCerrar={() => setActa(null)} titulo="Acta de entrega">
        <FotoMarcador proporcion={3 / 4} nota={acta ? `ACTA · ${acta.nombre}` : undefined} etiqueta="Acta de entrega en PDF" />
      </Hoja>
      <Dialogo
        visible={dejarDeSeguir}
        titulo={`¿Dejar de seguir a ${rifador.nombre}?`}
        texto="Sus videos nuevos dejarán de aparecer primero en Descubrir."
        confirmar={{
          texto: "Dejar de seguir",
          onPress: () => {
            setDejarDeSeguir(false);
            void seguir(false);
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setDejarDeSeguir(false) }}
      />
      <Dialogo
        visible={bloquear}
        titulo={`¿Bloquear a ${rifador.nombre}?`}
        texto="No podrá escribirte. Sus rifas siguen visibles en el catálogo."
        confirmar={{
          texto: "Bloquear",
          onPress: () => {
            setBloquear(false);
            void cambiarBloqueo(true);
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setBloquear(false) }}
      />
      <Dialogo
        visible={desbloquear}
        titulo={`¿Desbloquear a ${rifador.nombre}?`}
        texto="Podrá volver a escribirte según tu privacidad."
        confirmar={{
          texto: "Desbloquear",
          onPress: () => {
            setDesbloquear(false);
            void cambiarBloqueo(false);
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setDesbloquear(false) }}
      />
    </Pantalla>
  );
}

function EtiquetaEntregado() {
  return (
    <View style={{ borderWidth: 1, borderColor: color.tinta, height: 24, paddingHorizontal: 8, justifyContent: "center", ...esquina.s }}>
      <Texto nivel="pieFuerte">Premio entregado</Texto>
    </View>
  );
}

function TarjetaEntrega({ pasada, onActa, onResultado }: { pasada: RifaPasada; onActa: () => void; onResultado: () => void }) {
  const tema = useTema();
  const entrega = ENTREGAS[pasada.id];
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, overflow: "hidden", ...esquina.m }}>
      <View style={{ aspectRatio: 16 / 9, backgroundColor: tema.superficie2, alignItems: "center", justifyContent: "center" }} accessible accessibilityRole="image" accessibilityLabel="Foto de la entrega">
        <Icono nombre="premio" tamano={32} color={tema.texto2} />
        <Texto nivel="datoPie" tono="2" style={{ position: "absolute", left: 8, bottom: 6 }}>
          FOTO DE LA ENTREGA
        </Texto>
      </View>
      <View style={{ padding: espacio[4], gap: espacio[1] }}>
        <Texto nivel="cuerpoFuerte">{pasada.nombre}</Texto>
        <Texto nivel="datoPie">{`Boleto ganador ${pasada.numeroGanador}`}</Texto>
        <Texto nivel="datoPie" tono="2">{`Sorteo ${fecha(pasada.fechaSorteo)} · ${nombreLoteria(pasada.loteria)}`}</Texto>
        {entrega ? <Texto nivel="datoPie" tono="2">{`Entregada el ${fecha(entrega.fecha)} · ${entrega.lugar}`}</Texto> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginLeft: -espacio[3] }}>
          <Boton variante="texto" onPress={onActa}>
            Ver el acta de entrega
          </Boton>
          <Boton variante="texto" onPress={onResultado}>
            Ver el resultado oficial
          </Boton>
        </View>
      </View>
    </View>
  );
}

function EsqueletoC19() {
  return (
    <View style={{ paddingHorizontal: margen, gap: espacio[4] }} accessibilityLabel="Cargando perfil" accessibilityRole="progressbar">
      <Esqueleto alto={72} ancho={72} style={{ borderRadius: 36 }} />
      <Esqueleto alto={24} ancho="70%" />
      <Esqueleto alto={16} ancho="50%" />
      <View style={{ flexDirection: "row", gap: espacio[3] }}>
        <Esqueleto alto={48} ancho="31%" />
        <Esqueleto alto={48} ancho="31%" />
        <Esqueleto alto={48} ancho="31%" />
      </View>
      <View style={{ flexDirection: "row", gap: espacio[2] }}>
        <Esqueleto alto={48} ancho="48%" style={{ borderRadius: 24 }} />
        <Esqueleto alto={48} ancho="48%" style={{ borderRadius: 24 }} />
      </View>
      <Esqueleto alto={260} />
    </View>
  );
}
