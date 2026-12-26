/**
 * R22 · Mensajes. Buscador, filtros, preguntas sin responder, el asistente y las conversaciones en una tarjeta con filas
 * que se deslizan (silenciar, archivar, marcar leída); archivados y bloqueados tienen su propia vista. `?variante=`
 * cargando · vacio · deslizada · permiso · negado · sin-preguntas · error · sin-conexion · busqueda · nada · menu · fila ·
 * canales · grupos · archivados · bloqueados.
 */
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState } from "react";
import { Linking, Platform, View } from "react-native";
import { formatearFecha, formatearHora, type Conversacion } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  AvisoSinRed,
  Boton,
  BotonIcono,
  Buscador,
  Chip,
  Enlace,
  ErrorCarga,
  Esqueleto,
  Fila,
  FilaChips,
  Hoja,
  Icono,
  Lista,
  Pantalla,
  Tarjeta,
  Texto,
  TituloGrande,
  Vacio,
} from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, espacio } from "@/tema";
import { AvatarConversacion, BandaPreguntas, FilaAsistente, FilaConversacion, FilaDeslizable, TarjetaFilas, VistaPrevia, type AccionDeslizar, type DatosFila } from "@/flujos/f7/bandeja";
import { AvisoAbajo, useAviso } from "@/flujos/f7/chat";
import { bandeja, useBandeja } from "@/flujos/f7/estado-bandeja";
import { HOY_F7 } from "@/flujos/f7/guion";

type Filtro = "todos" | "comprador" | "canal" | "grupo";
type Vista = "bandeja" | "archivados" | "bloqueados";
const FILTROS: { id: Filtro; texto: string }[] = [
  { id: "todos", texto: "Todos" },
  { id: "comprador", texto: "Compradores" },
  { id: "canal", texto: "Canales" },
  { id: "grupo", texto: "Grupos" },
];

/** Si ya se cerró cada aviso: no vuelve mientras la app esté abierta. */
let lineaNegadaCerrada = false;
let tarjetaPermisoCerrada = false;

const AYER_F7 = "2026-11-29";
const diaEnBogota = (haceDias: number) => new Date(Date.now() - (5 + 24 * haceDias) * 3600_000).toISOString().slice(0, 10);
const cuando = (instante: string, api: boolean) => (api ? (instante.startsWith(diaEnBogota(0)) ? formatearHora(instante) : instante.startsWith(diaEnBogota(1)) ? "Ayer" : formatearFecha(instante)) : instante.startsWith(HOY_F7) ? formatearHora(instante) : instante.startsWith(AYER_F7) ? "Ayer" : formatearFecha(instante));
const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export default function Mensajes() {
  const repo = useRepositorio();
  const api = repo.origen === "api";
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const carga = useCarga(async (r) => {
    const rifas = await r.listarRifas();
    const enVenta = rifas.find((x) => x.estado === "En venta");
    return {
      conversaciones: await r.listarConversaciones(),
      preguntas: await r.listarPreguntas(),
      rifas,
      automaticas: enVenta ? await r.obtenerAutomaticas(enVenta.id).catch(() => null) : null,
    };
  });
  const notificaciones = usePermiso("notificaciones");
  const estado = useBandeja();
  const [filtro, setFiltro] = useState<Filtro>(variante === "canales" ? "canal" : variante === "grupos" ? "grupo" : "todos");
  const [vista, setVista] = useState<Vista>(variante === "archivados" ? "archivados" : variante === "bloqueados" ? "bloqueados" : "bandeja");
  const [termino, setTermino] = useState(variante === "busqueda" ? "matrícula" : variante === "nada" ? "ricardo" : "");
  const [menu, setMenu] = useState(variante === "menu");
  const [largo, setLargo] = useState<Conversacion | null>(null);
  const [, refrescar] = useState(0);
  const { aviso, mostrar, cerrar } = useAviso();

  const todas = carga.estado === "listo" && variante !== "vacio" ? carga.datos.conversaciones.map((c) => ({ ...c, sinLeer: estado.sinLeer[c.id] ?? c.sinLeer })) : [];
  const bloqueadas = todas.filter((c) => (c.bloqueada || (variante === "bloqueados" && c.id === "CV-juanca")) && !estado.desbloqueadas.includes(c.id));
  const guardadas = variante === "archivados" && estado.archivadas.length === 0 ? todas.filter((c) => c.id === "CV-juanca") : todas.filter((c) => estado.archivadas.includes(c.id));
  const activas = todas.filter((c) => !estado.archivadas.includes(c.id));
  const enHoja = largo ?? (variante === "fila" ? (activas.find((c) => c.tipo === "comprador") ?? null) : null);
  const [filaCerrada, setFilaCerrada] = useState(false);
  const cerrarFila = () => {
    setLargo(null);
    setFilaCerrada(true);
  };

  const abrir = (c: Conversacion) => {
    bandeja.marcar(c.id, 0);
    if (c.tipo === "canal") router.push({ pathname: "/mensajes/canal/[rifaId]", params: { rifaId: c.rifaId ?? "RF-00142" } });
    else router.push({ pathname: "/mensajes/[conversacion]", params: { conversacion: c.id } });
  };
  const abrirCon = (c: Conversacion, que: "reportar" | "bloquear") => router.push({ pathname: "/mensajes/[conversacion]", params: { conversacion: c.id, variante: que } });
  const archivar = (c: Conversacion) => {
    bandeja.archivar(c.id);
    mostrar("Archivaste la conversación.", { deshacer: () => bandeja.archivar(c.id, false) });
  };
  const silenciar = (c: Conversacion) => {
    const antes = estado.silenciadas.includes(c.id);
    bandeja.silenciar(c.id, !antes);
    mostrar(antes ? `Ya te avisamos de ${c.titulo}.` : `Silenciaste a ${c.titulo}.`, { deshacer: () => bandeja.silenciar(c.id, antes) });
  };
  const alternarLeido = (c: Conversacion) => bandeja.marcar(c.id, c.sinLeer ? 0 : 1);

  const datosFila = (c: Conversacion): DatosFila => {
    const titulo = c.tipo === "canal" ? `Canal · ${c.titulo.replace(/ · Canal$/, "")}` : c.titulo;
    const quien = c.tipo === "canal" ? `${c.miembros ?? 0} compradores` : c.tipo === "grupo" ? `Grupo, ${c.miembros ?? 0} miembros` : "";
    const silenciada = estado.silenciadas.includes(c.id);
    return {
      titulo,
      vista: <VistaPrevia texto={c.ultimo} sinLeer={Boolean(c.sinLeer)} termino={termino} />,
      cuando: cuando(c.instante, api),
      sinLeer: c.sinLeer,
      silenciada,
      termino,
      avatar: c.tipo === "comprador" ? { tipo: "persona", nombre: c.titulo } : { tipo: "icono", icono: c.tipo === "canal" ? "canal" : "usuarios" },
      etiqueta: [titulo, quien, c.ultimo, cuando(c.instante, api), c.sinLeer ? `${c.sinLeer} sin leer` : "", silenciada ? "silenciada" : ""].filter(Boolean).join(", "),
    };
  };
  const filaDe = (c: Conversacion, abierta = false) => {
    const derecha: AccionDeslizar[] = [{ texto: estado.silenciadas.includes(c.id) ? "Con aviso" : "Silenciar", icono: "silencio", onPress: () => silenciar(c) }];
    if (c.tipo !== "canal") derecha.push({ texto: "Archivar", icono: "archivar", oscura: true, onPress: () => archivar(c) });
    return (
      <FilaDeslizable key={c.id} abierta={abierta} izquierda={{ texto: c.sinLeer ? "Leída" : "No leída", icono: "check", onPress: () => alternarLeido(c) }} derecha={derecha}>
        <FilaConversacion datos={datosFila(c)} onPress={() => abrir(c)} onLargo={() => setLargo(c)} />
      </FilaDeslizable>
    );
  };

  const avisoNegro = <AvisoAbajo aviso={aviso} onCerrar={cerrar} />;

  if (vista !== "bandeja" && carga.estado === "listo") {
    const deBloqueados = vista === "bloqueados";
    const filas = deBloqueados ? bloqueadas : guardadas;
    return (
      <Pantalla cabecera={{ atras: () => setVista("bandeja") }} encima={avisoNegro}>
        <TituloGrande>{deBloqueados ? "Bloqueados" : "Archivados"}</TituloGrande>
        {filas.length === 0 ? (
          <Vacio
            icono={deBloqueados ? "bloquear" : "archivar"}
            titulo={deBloqueados ? "No has bloqueado a nadie" : "No tienes conversaciones archivadas"}
            texto={deBloqueados ? "A quien bloquees lo puedes desbloquear desde aquí." : "Desliza una conversación en Mensajes para guardarla aquí."}
          />
        ) : (
          <View style={{ gap: espacio[3] }}>
            {deBloqueados ? (
              <Lista>
                {filas.map((c) => (
                  <Fila
                    key={c.id}
                    izquierda={<AvatarConversacion lado={44} avatar={{ tipo: "persona", nombre: c.titulo }} />}
                    titulo={c.titulo}
                    detalle={`Última vez: ${cuando(c.instante, api)}`}
                    derecha={
                      <Boton
                        compacto
                        variante="secundario"
                        texto="Desbloquear"
                        etiqueta={`Desbloquear a ${c.titulo}`}
                        onPress={() =>
                          void repo.desbloquearConversacion(c.id).then(
                            () => {
                              bandeja.desbloquear(c.id);
                              mostrar(`Desbloqueaste a ${c.titulo}.`, { deshacer: () => void repo.bloquearConversacion(c.id).then(() => bandeja.desbloquear(c.id, false)) });
                            },
                            () => mostrar(`No pudimos desbloquear a ${c.titulo}. Inténtalo de nuevo.`, { icono: "alerta" }),
                          )
                        }
                      />
                    }
                  />
                ))}
              </Lista>
            ) : (
              <TarjetaFilas>
                {filas.map((c) => (
                  <FilaDeslizable
                    key={c.id}
                    derecha={[
                      {
                        texto: "Volver a Mensajes",
                        icono: "mensajes",
                        onPress: () => {
                          bandeja.archivar(c.id, false);
                          mostrar("La conversación volvió a Mensajes.", { deshacer: () => bandeja.archivar(c.id) });
                        },
                      },
                    ]}
                  >
                    <FilaConversacion datos={datosFila(c)} onPress={() => abrir(c)} onLargo={() => setLargo(c)} />
                  </FilaDeslizable>
                ))}
              </TarjetaFilas>
            )}
            <Texto nivel="pie" tono="secundario">
              {deBloqueados ? "No te pueden escribir. Sus boletos siguen vigentes." : "Si te escriben, vuelven a Mensajes."}
            </Texto>
          </View>
        )}
        {hojaFila()}
      </Pantalla>
    );
  }

  const cabecera = { titulo: "Mensajes", atras: false, grande: true, acciones: <BotonIcono relleno icono="mas-opciones" etiqueta="Más opciones de Mensajes" onPress={() => setMenu(true)} /> };

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga titulo="No pudimos cargar tus mensajes" mensaje="Siguen guardados. Vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }

  const cargando = variante === "cargando" || carga.estado === "cargando";
  const sinRed = variante === "sin-conexion";
  const buscado = termino.trim();
  const pendientes = variante === "sin-preguntas" || carga.estado !== "listo" ? 0 : carga.datos.preguntas.filter((p) => !p.respuesta).length;
  const rifaVenta = carga.estado === "listo" ? carga.datos.rifas.find((r) => r.estado === "En venta") : undefined;
  const visibles = activas.filter((c) => (buscado ? `${c.titulo} ${c.ultimo}`.toLowerCase().includes(buscado.toLowerCase()) : filtro === "todos" || c.tipo === filtro));
  const vacia = !cargando && activas.length === 0;

  const verPermiso = !tarjetaPermisoCerrada && notificaciones.estado === "sin-pedir" && (Platform.OS !== "web" || variante === "permiso");
  const verNegada = !lineaNegadaCerrada && (variante === "negado" || (notificaciones.estado === "negado" && variante !== "permiso"));

  // El filtro puesto pasa de primero, para que siempre se vea.
  const filtros = [...FILTROS].sort((a, b) => Number(b.id === filtro) - Number(a.id === filtro));

  const lista = () => {
    if (cargando) return <BandejaEsqueleto />;
    if (vacia)
      return (
        <>
          <TarjetaFilas>
            <FilaAsistente onPress={() => router.push("/mensajes/asistente")} />
          </TarjetaFilas>
          <Vacio
            icono="mensajes"
            titulo="Aquí te escriben tus compradores"
            texto="Cuando tu rifa esté en venta, sus preguntas llegan a esta bandeja."
            accion={
              rifaVenta ? (
                <Boton bloque texto="Compartir mi rifa" onPress={() => router.push({ pathname: "/rifa/[id]/panel", params: { id: rifaVenta.id, seccion: "compartir" } })} />
              ) : (
                <Boton bloque texto="Ver mis rifas" onPress={() => router.push("/mis-rifas")} />
              )
            }
          />
        </>
      );
    if (buscado)
      return visibles.length ? (
        <View style={{ gap: espacio[3] }}>
          <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
            {cuenta(visibles.length, "resultado", "resultados")}
          </Texto>
          <TarjetaFilas>{visibles.map((c) => filaDe(c))}</TarjetaFilas>
        </View>
      ) : (
        <Vacio
          icono="buscar"
          titulo={`No encontramos a «${buscado}»`}
          texto="Busca por alias o por una palabra del mensaje."
          accion={<Boton bloque variante="secundario" texto="Borrar la búsqueda" onPress={() => setTermino("")} />}
        />
      );
    return (
      <>
        {visibles.length || filtro === "todos" ? (
          <TarjetaFilas>
            {filtro === "todos" ? <FilaAsistente onPress={() => router.push("/mensajes/asistente")} /> : null}
            {visibles.map((c, i) => filaDe(c, variante === "deslizada" && i === 0))}
          </TarjetaFilas>
        ) : filtro === "canal" ? (
          <Vacio icono="canal" titulo="Aún no tienes canales" texto="Cada rifa en venta tiene su canal. Se crea solo cuando empiezan las ventas." />
        ) : filtro === "grupo" ? (
          <Vacio
            icono="usuarios"
            titulo="Aún no tienes grupos"
            texto="Sirven para conversar con quienes te siguen."
            accion={<Boton bloque texto="Crear un grupo" onPress={() => router.push({ pathname: "/cuenta/grupos", params: { variante: "crear" } })} />}
          />
        ) : (
          <Vacio icono="mensajes" titulo="Ningún comprador te ha escrito" texto="Cuando alguien te escriba, lo ves aquí." />
        )}
        {filtro === "grupo" && visibles.length ? <Boton bloque variante="secundario" texto="Ver todos los grupos" onPress={() => router.push("/cuenta/grupos")} /> : null}
      </>
    );
  };

  function hojaFila() {
    const c = filaCerrada && !largo ? null : enHoja;
    const hacer = (accion: () => void) => () => {
      cerrarFila();
      accion();
    };
    return (
      <Hoja visible={Boolean(c)} onCerrar={cerrarFila} titulo={c ? datosFila(c).titulo : ""}>
        {c ? (
          <Lista suelta>
            <Fila icono="check" titulo={c.sinLeer ? "Marcar como leída" : "Marcar como no leída"} onPress={hacer(() => alternarLeido(c))} />
            <Fila icono="silencio" titulo={estado.silenciadas.includes(c.id) ? "Volver a avisarme" : "Silenciar"} onPress={hacer(() => silenciar(c))} />
            {c.tipo === "canal" ? null : estado.archivadas.includes(c.id) ? (
              <Fila icono="mensajes" titulo="Volver a Mensajes" onPress={hacer(() => bandeja.archivar(c.id, false))} />
            ) : (
              <Fila icono="archivar" titulo="Archivar" onPress={hacer(() => archivar(c))} />
            )}
            {c.tipo === "comprador" ? <Fila icono="reportar" titulo="Reportar" onPress={hacer(() => abrirCon(c, "reportar"))} /> : null}
            {c.tipo === "comprador" ? <Fila icono="bloquear" titulo="Bloquear" onPress={hacer(() => abrirCon(c, "bloquear"))} /> : null}
          </Lista>
        ) : null}
      </Hoja>
    );
  }

  const deMenu = (accion: () => void) => () => {
    setMenu(false);
    accion();
  };
  const automaticas = carga.estado === "listo" ? carga.datos.automaticas : null;

  return (
    <Pantalla cabecera={cabecera} onActualizar={carga.recargar} actualizando={carga.actualizando} contenidoStyle={{ gap: espacio[4] }} encima={avisoNegro}>
      {vacia ? null : <Buscador valor={termino} alCambiar={setTermino} etiqueta="Buscar por nombre o mensaje" />}
      {sinRed ? (
        <AvisoSinRed texto="Sin conexión. Esto es de las 09:12." onReintentar={carga.recargar} />
      ) : null}
      {!buscado && !cargando && !vacia && !sinRed ? (
        <FilaChips corrida>
          {filtros.map((f) => (
            <Chip key={f.id} texto={f.texto} activo={filtro === f.id} onPress={() => setFiltro(f.id)} />
          ))}
        </FilaChips>
      ) : null}

      {!buscado && verPermiso ? (
        <Tarjeta style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingRight: 8, gap: 10 }}>
          <Icono nombre="notificaciones" tamano={24} color={claro.textoSecundario} />
          <Texto nivel="cuerpoFuerte" style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>
            Entérate cuando te escriban
          </Texto>
          <Boton
            compacto
            texto="Activar"
            etiqueta="Activar los avisos"
            onPress={async () => {
              await notificaciones.pedir();
              tarjetaPermisoCerrada = true;
              refrescar((n) => n + 1);
            }}
          />
          <BotonIcono
            icono="cerrar"
            tamanoIcono={20}
            etiqueta="Ahora no"
            onPress={() => {
              tarjetaPermisoCerrada = true;
              refrescar((n) => n + 1);
            }}
          />
        </Tarjeta>
      ) : null}
      {!buscado && verNegada ? (
        <Tarjeta style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10, paddingRight: 8, gap: 10 }}>
          <Icono nombre="sin-notificaciones" tamano={24} color={claro.textoSecundario} />
          <Texto nivel="pieFuerte" style={{ flex: 1 }}>
            Tienes los avisos apagados en el celular.
          </Texto>
          <Enlace enFila etiqueta="Encender los avisos en los ajustes del celular" onPress={() => void Linking.openSettings()}>
            Encender
          </Enlace>
          <BotonIcono
            icono="cerrar"
            tamanoIcono={20}
            etiqueta="Cerrar el aviso"
            onPress={() => {
              lineaNegadaCerrada = true;
              refrescar((n) => n + 1);
            }}
          />
        </Tarjeta>
      ) : null}
      {!buscado && !verPermiso && !verNegada && !cargando && !vacia && filtro === "todos" && pendientes > 0 ? <BandaPreguntas cuenta={pendientes} onPress={() => router.push("/mensajes/preguntas")} /> : null}
      {notificaciones.dialogo}

      {lista()}

      {hojaFila()}
      <Hoja visible={menu} onCerrar={() => setMenu(false)} titulo="Mensajes">
        <Lista suelta>
          <Fila icono="historial" titulo="Actualizar" onPress={deMenu(carga.recargar)} />
          <Fila
            icono="automatica"
            titulo="Respuestas automáticas"
            detalle={automaticas ? (automaticas.activa ? "Encendidas para 1 rifa" : "Apagadas") : undefined}
            onPress={deMenu(() => router.push("/cuenta/respuestas-automaticas" as Href))}
          />
          <Fila icono="archivar" titulo="Archivados" detalle={cuenta(guardadas.length, "conversación", "conversaciones")} onPress={deMenu(() => setVista("archivados"))} />
          <Fila icono="bloquear" titulo="Bloqueados" detalle={cuenta(bloqueadas.length, "persona", "personas")} onPress={deMenu(() => setVista("bloqueados"))} />
        </Lista>
      </Hoja>
    </Pantalla>
  );
}

function BandejaEsqueleto() {
  return (
    <View accessibilityLabel="Cargando tus mensajes" accessibilityRole="progressbar" style={{ gap: 18, paddingTop: espacio[2] }}>
      <Esqueleto ancho="45%" alto={24} />
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Esqueleto ancho={52} alto={52} />
          <View style={{ flex: 1, gap: 10 }}>
            <Esqueleto ancho="80%" alto={16} />
            <Esqueleto ancho="50%" alto={12} />
          </View>
        </View>
      ))}
    </View>
  );
}
