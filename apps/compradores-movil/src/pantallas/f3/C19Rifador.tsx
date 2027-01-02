/** C19 · Perfil del rifador. Quién es, qué ha rifado y qué ha entregado. */
import { fecha, miles, type EntregaRifador, type Rifa, type RifaPasada, type Rifador, type Video } from "@clover/datos-compradores";
import { router, useCanGoBack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, Share, View } from "react-native";
import { codigoError, useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, BotonIcono, Cabecera, CajaIcono, Datos, Desplazable, Dialogo, ErrorCarga, Esqueleto, Estado, Fila, Grupo, Hoja, Icono, LineaResponsable, Pantalla, Seccion, Tarjeta, Texto } from "@/locales";
import { FotoRifa, TarjetaDeRifa } from "@/pantallas/comun/rifa";
import { useAlVolver } from "@/pantallas/cuenta/gustos-comun";
import { color, espacio, margen } from "@/tema";
import { frase } from "./comun/datos";
import { CabeceraPerfil } from "./comun/perfil";
import { Cifras, MenuHoja, Nota, PestanasSeccion } from "./comun/piezas";

type Pestana = "rifas" | "videos" | "entregas";

interface DatosC19 {
  rifador: Rifador;
  activas: Rifa[];
  pasadas: RifaPasada[];
  /** `null` si no cargaron: no es lo mismo que no tener. */
  entregas: EntregaRifador[] | null;
  videos: Video[];
  siguiendo: boolean;
  bloqueado: boolean;
}

export default function C19Rifador() {
  const { id = "motos-del-valle" } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const { avisar, conCuenta } = useApp();
  const hayAtras = useCanGoBack();
  const carga = useCarga<DatosC19>(async (r) => {
    const [rifador, rifas, videos, privacidad, entregas] = await Promise.all([
      r.rifador(id),
      r.rifasDeRifador(id),
      r.videosDeRifador(id),
      r.privacidad().catch(() => null),
      r.entregasDeRifador(id).catch(() => null),
    ]);
    return {
      rifador,
      activas: rifas.activas,
      pasadas: rifas.pasadas,
      entregas,
      videos,
      siguiendo: rifador.loSigo ?? false,
      bloqueado: privacidad?.bloqueados.some((b) => b.id === id) ?? false,
    };
  }, [id]);
  useAlVolver(() => void carga.refrescar());
  const [seccion, setSeccion] = useState<Pestana>("rifas");
  const [menu, setMenu] = useState(false);
  const [hojaVerificado, setHojaVerificado] = useState(false);
  const [dejarDeSeguir, setDejarDeSeguir] = useState(false);
  const [bloquear, setBloquear] = useState(false);
  const [desbloquear, setDesbloquear] = useState(false);
  const [acta, setActa] = useState<EntregaRifador | null>(null);

  const volver = hayAtras ? () => router.back() : undefined;
  const d = carga.datos;
  const nombre = d?.rifador.nombre ?? "";

  const compartir = () => void Share.share({ message: `${nombre} en Clover: https://goclover.app/rifadores/${encodeURIComponent(id)}` }).catch(() => undefined);

  const seguir = async (valor: boolean) => {
    if (!d) return;
    const cambio = (x: DatosC19, v: boolean): DatosC19 => ({ ...x, siguiendo: v, rifador: { ...x.rifador, seguidores: x.rifador.seguidores + (v ? 1 : -1) } });
    carga.actualizar((x) => cambio(x, valor));
    try {
      await repo.seguir(id, valor);
      if (valor) avisar(`Ahora sigues a ${nombre}`);
    } catch {
      carga.actualizar((x) => cambio(x, !valor));
      avisar("No pudimos hacerlo. Intenta de nuevo.", "falla");
    }
  };

  const cambiarBloqueo = async (valor: boolean) => {
    try {
      if (valor) await repo.bloquear(id);
      else await repo.desbloquear(id);
      carga.actualizar((x) => ({ ...x, bloqueado: valor }));
      avisar(valor ? frase(`Bloqueaste a ${nombre}`) : frase(`Desbloqueaste a ${nombre}`));
    } catch {
      avisar("No pudimos hacerlo. Intenta de nuevo.", "falla");
    }
  };

  const escribirle = async () => {
    try {
      const conv = (await repo.conversaciones()).find((c) => c.contraparteId === id && c.tipo === "rifador");
      if (conv) router.push(`/chat/${conv.id}`);
      else router.push({ pathname: "/chat/[id]", params: { id: "nuevo", con: id } });
    } catch {
      avisar("No pudimos abrir la conversación. Intenta de nuevo.", "falla");
    }
  };

  const acciones = (
    <>
      <BotonIcono variante="relleno" icono="compartir" etiqueta="Compartir perfil" onPress={compartir} />
      <BotonIcono variante="relleno" icono="mas-opciones" etiqueta="Más opciones" onPress={() => setMenu(true)} />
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
        {noExiste ? <Estado icono="perfil" titulo="Este perfil ya no está" texto="El rifador cerró su cuenta en Clover." /> : <ErrorCarga onReintentar={carga.reintentar} />}
      </Pantalla>
    );
  }

  const { rifador } = d;
  const { entregas } = d;
  const sinEntregas = entregas !== null && entregas.length === 0;

  const verPasadas = () => router.push({ pathname: "/rifas", params: { rifador: id } });
  const deLaRifa = (rifaId: string) => d.activas.find((r) => r.id === rifaId);

  return (
    <Pantalla sinZonaInferior>
      <Cabecera onAtras={volver} acciones={acciones} />
      <Desplazable refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}>
        <View style={{ gap: espacio[5] }}>
          <CabeceraPerfil iniciales={rifador.iniciales} foto={rifador.foto} nombre={rifador.nombre} detalle={rifador.ciudad} empresa sello={rifador.verificado} gris={d.bloqueado} />
          {d.bloqueado ? (
            <View style={{ gap: espacio[4] }} accessibilityLiveRegion="polite">
              <Aviso icono="bloquear">{`${frase(`Bloqueaste a ${rifador.nombre}`)} No puede escribirte.`}</Aviso>
              <Boton variante="secundario" bloque onPress={() => setDesbloquear(true)}>
                Desbloquear
              </Boton>
            </View>
          ) : (
            <>
              <Cifras
                columnas={2}
                cifras={[
                  { valor: miles(rifador.rifasRealizadas), texto: "Rifas realizadas" },
                  { valor: miles(rifador.premiosEntregados), texto: "Premios entregados" },
                  ...(rifador.entregasATiempo ? [{ valor: `${miles(rifador.entregasATiempo.cuantos)} de ${miles(rifador.entregasATiempo.total)}`, texto: "Entregas a tiempo" }] : []),
                  ...(rifador.reclamosResueltos ? [{ valor: `${miles(rifador.reclamosResueltos.cuantos)} de ${miles(rifador.reclamosResueltos.total)}`, texto: "Reclamos resueltos" }] : []),
                  { valor: miles(rifador.seguidores), texto: "Seguidores" },
                  { valor: rifador.enCloverDesde.slice(-4), texto: "En Clover desde" },
                ]}
              />
              {rifador.descripcion ? <Texto>{rifador.descripcion}</Texto> : null}
              <View style={{ flexDirection: "row", gap: espacio[2] }}>
                {d.siguiendo ? (
                  <Boton variante="secundario" icono="siguiendo" style={{ flex: 1 }} onPress={() => setDejarDeSeguir(true)}>
                    Siguiendo
                  </Boton>
                ) : (
                  <Boton style={{ flex: 1 }} icono="seguir" onPress={() => void seguir(true)}>
                    Seguir
                  </Boton>
                )}
                <Boton variante={d.siguiendo ? "principal" : "secundario"} icono="mensajes" style={{ flex: 1 }} onPress={() => conCuenta(`Es para escribirle a ${nombre} y ver su respuesta.`, () => void escribirle())}>
                  Escribirle
                </Boton>
              </View>
              {rifador.verificado ? (
                <Tarjeta onPress={() => setHojaVerificado(true)} etiqueta="Rifador verificado por Clover. Mira qué revisamos">
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                    <CajaIcono icono="verificado" tono="verde" />
                    <View style={{ flex: 1, gap: 1 }}>
                      <Texto nivel="cuerpoFuerte">Rifador verificado por Clover</Texto>
                      <Texto nivel="pie" tono="2">
                        Mira qué revisamos
                      </Texto>
                    </View>
                    <Icono nombre="adelante" tamano={20} />
                  </View>
                </Tarjeta>
              ) : null}
            </>
          )}
        </View>

        {d.bloqueado ? null : (
          <View style={{ gap: espacio[4] }}>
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
            {seccion === "rifas" ? (
              <View style={{ gap: espacio[6] }}>
                {d.activas.length === 0 ? (
                  <Estado icono="rifas" titulo="Sin rifas en venta" texto="Síguelo y te avisamos cuando publique la próxima." />
                ) : (
                  <View style={{ gap: espacio[4] }}>
                    {d.activas.map((r, i) => (
                      <TarjetaDeRifa key={r.id} rifa={r} rifador={rifador} destacada={i === 0} onPress={() => router.push(`/rifa/${r.id}`)} />
                    ))}
                  </View>
                )}
                {d.pasadas.length > 0 ? (
                  <Seccion titulo="Pasadas" accion={{ texto: `Ver las ${miles(rifador.rifasRealizadas)}`, onPress: verPasadas }}>
                    <Grupo>
                      {d.pasadas.map((p, i) => (
                        <Fila key={p.id} icono="premio" titulo={p.nombre} detalle={`Ganó el ${p.numeroGanador} · ${fecha(p.fechaSorteo)}`} linea={i < d.pasadas.length - 1} onPress={() => router.push(`/rifa/${p.id}/resultado`)} />
                      ))}
                    </Grupo>
                  </Seccion>
                ) : null}
              </View>
            ) : seccion === "videos" ? (
              d.videos.length === 0 ? (
                <Estado icono="video" titulo="Todavía no hay videos" texto="Aquí verás los videos de sus rifas en venta." />
              ) : (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
                  {d.videos.map((v) => {
                    const r = deLaRifa(v.rifaId);
                    return (
                      <Pressable
                        key={v.id}
                        onPress={() => router.push({ pathname: "/descubrir", params: { video: v.id } })}
                        accessibilityRole="button"
                        accessibilityLabel={`${v.titulo}, ${miles(v.vistas)} vistas`}
                        style={{ width: "48.5%", gap: 6 }}
                      >
                        <View>
                          {r ? <FotoRifa rifa={r} proporcion="1:1" /> : <View style={{ aspectRatio: 1, borderRadius: 16, backgroundColor: color.reserva }} />}
                          <View style={{ position: "absolute", left: 8, bottom: 8, flexDirection: "row", alignItems: "center", gap: 4, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: color.estructura }}>
                            <Icono nombre="reproducir" tamano={16} color={color.lienzo} />
                            <Texto nivel="datoPie" style={{ color: color.lienzo }}>
                              {miles(v.vistas)}
                            </Texto>
                          </View>
                        </View>
                        <Texto nivel="pieFuerte" numberOfLines={2}>
                          {v.titulo}
                        </Texto>
                      </Pressable>
                    );
                  })}
                </View>
              )
            ) : entregas === null ? (
              <ErrorCarga onReintentar={carga.reintentar} />
            ) : sinEntregas ? (
              <Estado icono="entregas" titulo="Todavía no hay entregas" texto="Aquí verás cada premio entregado, con su acta." />
            ) : (
              <>
                {entregas.map((p) => (
                  <TarjetaEntrega key={p.rifaId} entrega={p} onActa={() => setActa(p)} onResultado={() => router.push(`/rifa/${p.rifaId}/resultado`)} />
                ))}
                <Nota>Mostramos el número ganador, no el nombre de quien ganó.</Nota>
              </>
            )}
            <LineaResponsable />
          </View>
        )}
      </Desplazable>

      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        titulo={rifador.nombre}
        opciones={[
          { texto: "Compartir perfil", icono: "compartir", onPress: compartir },
          { texto: "Reportar perfil", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "perfil", id } }) },
          d.bloqueado
            ? { texto: "Desbloquear", icono: "bloquear", onPress: () => setDesbloquear(true) }
            : { texto: "Bloquear", detalle: "No podrá escribirte. Tus boletos siguen vigentes.", icono: "bloquear", onPress: () => conCuenta(`Es para bloquear a ${nombre}.`, () => setBloquear(true)) },
        ]}
      />
      <Hoja
        visible={hojaVerificado}
        onCerrar={() => setHojaVerificado(false)}
        titulo="Qué revisamos"
        acciones={
          <Boton bloque onPress={() => setHojaVerificado(false)}>
            Entendido
          </Boton>
        }
      >
        <Grupo>
          <Fila icono="cedula" titulo="Identidad del representante legal" detalle="Documento y rostro" />
          <Fila icono="documento" titulo="Registro mercantil" detalle="Empresa activa" />
          <Fila icono="banco" titulo="Cuenta bancaria" detalle="A nombre de la empresa" linea={false} />
        </Grupo>
        <Nota>La insignia la pone Clover; el rifador no puede agregarla ni quitarla.</Nota>
      </Hoja>
      <Hoja visible={acta !== null} onCerrar={() => setActa(null)} titulo="Acta de entrega">
        {acta ? (
          <Tarjeta style={{ gap: espacio[4] }}>
            <Texto nivel="h3">{acta.premio}</Texto>
            <DatosEntrega entrega={acta} />
          </Tarjeta>
        ) : null}
        <Nota>El acta la firman el rifador y quien ganó cuando el premio cambia de manos. No mostramos sus datos personales.</Nota>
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
        texto="No podrá escribirte. Tus boletos siguen vigentes y sus rifas se siguen viendo en el catálogo."
        confirmar={{
          texto: "Bloquear",
          peligro: true,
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

function DatosEntrega({ entrega }: { entrega: EntregaRifador }) {
  return (
    <Datos
      pares={[
        { rotulo: "Boleto ganador", valor: entrega.numeroGanador },
        { rotulo: "Sorteo", valor: fecha(entrega.fechaSorteo) },
        { rotulo: "Entregada", valor: fecha(entrega.entregadoEn) },
        ...(entrega.ciudad ? [{ rotulo: "Ciudad", valor: entrega.ciudad }] : []),
      ]}
    />
  );
}

function TarjetaEntrega({ entrega, onActa, onResultado }: { entrega: EntregaRifador; onActa: () => void; onResultado: () => void }) {
  return (
    <Tarjeta style={{ gap: espacio[4] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <CajaIcono icono="entregas" tono="verde" />
        <Texto nivel="h3" style={{ flex: 1 }}>
          {entrega.premio}
        </Texto>
      </View>
      <DatosEntrega entrega={entrega} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
        <Boton compacto variante="secundario" icono="documento" onPress={onActa}>
          Ver el acta
        </Boton>
        <Boton compacto variante="secundario" icono="sorteo" onPress={onResultado}>
          Ver el resultado oficial
        </Boton>
      </View>
    </Tarjeta>
  );
}

function EsqueletoC19() {
  return (
    <View style={{ paddingHorizontal: margen, paddingTop: espacio[2], gap: espacio[4] }} accessibilityLabel="Cargando perfil" accessibilityRole="progressbar">
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
        <Esqueleto alto={72} ancho={72} />
        <Esqueleto alto={56} ancho="60%" />
      </View>
      <Esqueleto alto={104} />
      <Esqueleto alto={48} />
      <Esqueleto alto={72} />
      <Esqueleto alto={320} />
    </View>
  );
}
