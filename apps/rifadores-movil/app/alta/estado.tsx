/**
 * R4 · Estado de la verificación: Aprobada · En revisión manual (+ hoja de permiso de
 * notificaciones; sub-variante videollamada) · Rechazada (con el catálogo de motivos).
 * `?variante=` aprobada · revision · notificaciones · videollamada · rechazada · cargando · error
 * (por defecto, el estado que devuelve `repo.obtenerVerificacion()`).
 * `?motivo=` reverso (por defecto) · frente · selfie · camara · vencida
 */
import { formatearFecha, formatearHora } from "@clover/datos-rifadores";
import { router, useLocalSearchParams } from "expo-router";
import { cloneElement, isValidElement, useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Cifra, Etiqueta, Hoja, Icono, Pantalla, Texto, type NombreIcono } from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, color, esquina, espacio } from "@/tema";
import { Avance, CajaIcono, Enlace, Esqueleto, IlustracionCedula, LineaTiempo, ListaIconos, PieConEnlace } from "@/flujos/f4/componentes";
import { cambiarAlta, useAlta, type IdPaso } from "@/flujos/f4/estado";
import { LINEA_VERIFICACION as L, MOTIVOS, type IdMotivo } from "@/flujos/f4/historia";
import { reiniciarPila } from "@/flujos/f4/navegar";
import { conPunto, usePerfilAlta } from "@/flujos/f4/perfil";
import { InsigniaVerificado } from "@clover/ui-movil";

type Variante = "aprobada" | "revision" | "videollamada" | "rechazada";

const DIALOGO_NOTIFICACIONES = {
  titulo: "“Clover” quiere enviarte notificaciones",
  texto: "Las notificaciones pueden incluir alertas, sonidos e indicadores en el ícono.",
};

export default function EstadoVerificacion() {
  const p = useLocalSearchParams<{ variante?: string; motivo?: string }>();
  const carga = useCarga((r) => r.obtenerVerificacion());
  const alta = useAlta();
  const { perfil } = usePerfilAlta();
  const { setAltaHecha } = useApp();
  const notificaciones = usePermiso("notificaciones");
  const [hoja, setHoja] = useState(p.variante === "notificaciones");

  const forzada: Variante | null =
    p.variante === "aprobada" || p.variante === "revision" || p.variante === "videollamada" || p.variante === "rechazada"
      ? p.variante
      : p.variante === "notificaciones"
        ? "revision"
        : null;
  const deDatos: Variante | null =
    carga.estado !== "listo"
      ? null
      : alta.videollamada
        ? "videollamada"
        : carga.datos?.estado === "En revisión manual"
          ? "revision"
          : carga.datos?.estado === "Rechazada"
            ? "rechazada"
            : "aprobada";
  const variante = forzada ?? deDatos;
  // Con datos reales (sin `?variante=`), las fechas salen de la verificación; si no, las del diseño.
  const real = !forzada && carga.estado === "listo" && carga.datos ? carga.datos : null;
  const cuando = (iso: string) => `${formatearFecha(iso)} · ${formatearHora(iso)}`;
  const fEnviada = real ? cuando(real.enviada) : L.enviada;
  const fResuelta = real?.resuelta ? cuando(real.resuelta) : null;
  const motivo: IdMotivo =
    p.motivo && p.motivo in MOTIVOS ? (p.motivo as IdMotivo) : carga.datos?.motivo?.includes("borrosa") && !forzada ? "frente" : "reverso";

  // La hoja de notificaciones se abre sola 600 ms después, solo si el sistema aún no preguntó.
  const esperando = variante === "revision" || variante === "videollamada";
  useEffect(() => {
    if (!esperando || p.variante === "notificaciones" || alta.notifOfrecidaEnEstado || notificaciones.estado !== "sin-pedir") return;
    const t = setTimeout(() => setHoja(true), 600);
    return () => clearTimeout(t);
  }, [esperando, p.variante, alta.notifOfrecidaEnEstado, notificaciones.estado]);

  const irAlInicio = () => {
    setAltaHecha(true);
    reiniciarPila("/inicio");
  };

  const activar = async () => {
    setHoja(false);
    cambiarAlta({ notifOfrecidaEnEstado: true, notifOfrecidaEnInicio: true });
    const e = await notificaciones.pedir();
    if (e === "negado") cambiarAlta({ notifNegadas: true });
  };

  const ahoraNo = () => {
    setHoja(false);
    cambiarAlta({ notifOfrecidaEnEstado: true });
  };

  const corregir = () => {
    if (motivo === "camara") return router.replace("/alta/registro");
    if (motivo === "vencida") return router.push("/cuenta/historial");
    const paso: IdPaso = motivo === "selfie" ? "selfie" : motivo;
    cambiarAlta({
      pasos: { frente: "lista", reverso: "lista", biometria: "lista", selfie: "lista", [paso]: "pendiente" },
    });
    reiniciarPila("/alta/verificacion");
    setTimeout(() => router.push(paso === "selfie" ? "/alta/verificacion/selfie" : `/alta/verificacion/cedula?cara=${paso}`), 50);
  };

  const cabecera = { cerrar: irAlInicio, titulo: "Verificación" };

  if (p.variante === "cargando" || (carga.estado === "cargando" && !forzada)) {
    return (
      <Pantalla cabecera={cabecera}>
        <Avance paso={2} />
        <View style={{ gap: espacio[4] }} accessibilityLabel="Cargando el estado de tu verificación" accessibilityLiveRegion="polite">
          <Esqueleto alto={72} ancho={72} />
          <Esqueleto alto={32} ancho="70%" />
          <Esqueleto alto={48} />
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ flexDirection: "row", gap: espacio[3] }}>
              <Esqueleto alto={24} ancho={24} style={{ borderRadius: 12 }} />
              <View style={{ flex: 1, gap: espacio[2] }}>
                <Esqueleto alto={16} ancho="40%" />
                <Esqueleto alto={14} ancho="55%" />
              </View>
            </View>
          ))}
        </View>
      </Pantalla>
    );
  }

  if (p.variante === "error" || (carga.estado === "error" && !forzada) || !variante) {
    return (
      <Pantalla cabecera={cabecera}>
        <View style={estilos.vacio} accessibilityRole="alert">
          <CajaIcono icono="alerta" tamano={64} tamanoIcono={32} />
          <Texto nivel="h3" centrado>
            No pudimos traer el estado de tu verificación.
          </Texto>
          <Boton texto="Reintentar" variante="secundario" onPress={carga.reintentar} />
        </View>
      </Pantalla>
    );
  }

  const correo = perfil.contacto;
  const dialogo = isValidElement(notificaciones.dialogo)
    ? cloneElement(notificaciones.dialogo, DIALOGO_NOTIFICACIONES as never)
    : notificaciones.dialogo;

  let contenido: ReactNode;
  let accion: ReactNode;

  if (variante === "aprobada") {
    contenido = (
      <>
        <Cabeza icono="verificado" insignia chip={<Etiqueta texto="Aprobada" tipo="exito" icono="check" />} />
        <Titulo
          titulo="Identidad verificada"
          cuerpo={
            perfil.tipo === "natural"
              ? "Ya eres un rifador verificado."
              : `${perfil.persona} quedó verificado como representante legal de ${conPunto(perfil.titular)}`
          }
        />
        <LineaTiempo
          hitos={[
            { titulo: "Enviada", fecha: fEnviada, estado: "hecho" },
            { titulo: "Revisada", fecha: fResuelta ?? L.aprobada.revisada, estado: "hecho" },
            { titulo: "Aprobada", fecha: fResuelta ?? L.aprobada.aprobada, estado: "hecho" },
          ]}
        />
        <View style={{ gap: espacio[3] }}>
          <Texto nivel="h3">Qué sigue</Texto>
          <ListaIconos
            items={[
              { icono: "banco", texto: "Registra la cuenta donde te enviamos el dinero." },
              { icono: "verificado", nodo: <InsigniaVerificado tamano={24} decorativo />, texto: "Tu perfil muestra la insignia de rifador verificado. La pone Clover; no se edita." },
            ]}
          />
        </View>
      </>
    );
    accion = <Boton texto="Continuar" bloque onPress={() => router.push("/cuenta/datos-bancarios?desde=alta")} />;
  } else if (variante === "revision" || variante === "videollamada") {
    const video = variante === "videollamada";
    contenido = (
      <>
        <Cabeza icono="reloj" chip={<Etiqueta texto="En revisión manual" tipo="pendiente" />} />
        <Titulo
          titulo="Estamos revisando tus datos"
          cuerpo={
            video ? (
              <>
                Elegiste verificarte por videollamada. Te escribimos a <Cifra>{correo}</Cifra> para agendarla.
              </>
            ) : (
              "Una persona de nuestro equipo está mirando tus fotos. Pasa cuando la revisión automática no alcanza a confirmar algo, no significa que haya un problema."
            )
          }
        />
        <View style={estilos.tiempo}>
          <Texto nivel="rotulo">RESPUESTA A MÁS TARDAR</Texto>
          <Texto nivel="h3" mono>
            {video ? L.videollamada.limite : L.revision.limite}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {video ? (
              <>
                Hasta <Cifra>3</Cifra> días hábiles.
              </>
            ) : (
              <>
                Normalmente es en menos de <Cifra>1</Cifra> día hábil. Te avisamos por correo y aquí.
              </>
            )}
          </Texto>
        </View>
        <LineaTiempo
          hitos={[
            { titulo: "Enviada", fecha: fEnviada, estado: "hecho" },
            { titulo: "En revisión manual", fecha: L.revision.desde, estado: "actual" },
            { titulo: "Respuesta", fecha: "Pendiente", estado: "pendiente" },
          ]}
        />
        <View style={{ gap: espacio[3] }}>
          <Texto nivel="h3">Mientras tanto</Texto>
          <ListaIconos
            items={[
              { icono: "banco", texto: "Puedes registrar tu cuenta bancaria y preparar tu primera rifa como borrador." },
              { icono: "info", texto: "Para enviar una rifa a revisión necesitas la verificación aprobada." },
              ...(alta.notifNegadas
                ? [
                    {
                      icono: "correo" as NombreIcono,
                      texto: (
                        <Texto>
                          Te avisaremos por correo a <Cifra>{correo}</Cifra>.
                        </Texto>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </View>
      </>
    );
    accion = (
      <>
        <Boton texto="Continuar" bloque onPress={() => router.push("/cuenta/datos-bancarios?desde=alta")} />
        <PieConEnlace enlace="Ir al inicio" onPress={irAlInicio} />
      </>
    );
  } else {
    const m = MOTIVOS[motivo];
    contenido = (
      <>
        <Cabeza icono="error-circulo" chip={<Etiqueta texto="Rechazada" tipo="alerta" />} />
        <Titulo titulo={m.titulo} cuerpo="Lo demás quedó bien. Solo tienes que repetir lo que te indicamos." />
        <View style={estilos.motivo}>
          <View style={{ flex: 1, gap: espacio[1] }}>
            <Texto nivel="rotulo">MOTIVO</Texto>
            <Texto nivel="cuerpoFuerte">{m.motivo}</Texto>
          </View>
          {motivo === "reverso" || motivo === "frente" ? (
            <View style={{ marginTop: 21 }} accessible accessibilityRole="image" accessibilityLabel="Miniatura de la foto rechazada">
              <IlustracionCedula ancho={80} corte={motivo === "reverso"} borrosa={motivo === "frente"} />
            </View>
          ) : null}
        </View>
        <View style={{ gap: espacio[3] }}>
          <Texto nivel="h3">Cómo corregirlo</Texto>
          {m.pasos.length > 1 ? (
            m.pasos.map((t, i) => (
              <View key={t} style={{ flexDirection: "row", gap: espacio[2] }}>
                <Texto mono>{`${i + 1}.`}</Texto>
                <Texto style={{ flex: 1 }}>{t}</Texto>
              </View>
            ))
          ) : (
            <Texto>{m.pasos[0]}</Texto>
          )}
        </View>
        <LineaTiempo
          hitos={[
            { titulo: "Enviada", fecha: fEnviada, estado: "hecho" },
            { titulo: "Revisada", fecha: fResuelta ?? L.rechazada.revisada, estado: "hecho" },
            { titulo: "Rechazada", fecha: fResuelta ?? L.rechazada.rechazada, estado: "observacion" },
          ]}
        />
        <View style={{ gap: espacio[1] }}>
          <Texto nivel="pie" tono="secundario">
            Puedes corregir y reenviar las veces que necesites.
          </Texto>
          <Enlace texto="¿Crees que es un error? Escríbenos" onPress={() => router.push("/cuenta/historial")} />
        </View>
      </>
    );
    accion = <Boton texto={m.boton} bloque onPress={corregir} />;
  }

  return (
    <Pantalla cabecera={cabecera} accion={accion} onActualizar={carga.recargar} actualizando={carga.actualizando}>
      <Avance paso={2} />
      {contenido}
      <Hoja visible={hoja} onCerrar={ahoraNo}>
        <View style={{ gap: espacio[4] }}>
          <CajaIcono icono="notificaciones" tamano={64} tamanoIcono={32} />
          <View style={{ gap: espacio[2] }}>
            <Texto nivel="h3">¿Te avisamos cuando tengamos respuesta?</Texto>
            <Texto>
              Activa las notificaciones y te contamos apenas revisemos tu identidad. Después te avisamos de ventas, preguntas y del
              sorteo de tus rifas.
            </Texto>
            <Texto nivel="pie" tono="secundario">
              Puedes cambiarlo cuando quieras en Perfil, Notificaciones.
            </Texto>
          </View>
          <View style={{ gap: espacio[2] }}>
            <Boton texto="Activar notificaciones" bloque onPress={() => void activar()} />
            <Boton texto="Ahora no" variante="secundario" bloque onPress={ahoraNo} />
          </View>
        </View>
      </Hoja>
      {dialogo}
    </Pantalla>
  );
}

function Cabeza({ icono, verde, insignia, chip }: { icono: NombreIcono; verde?: boolean; insignia?: boolean; chip: ReactNode }) {
  return (
    <View style={estilos.cabeza}>
      {insignia ? (
        // Rifador verificado: la insignia ya es verde con el chulo en tinta; va sin caja.
        <InsigniaVerificado tamano={40} decorativo />
      ) : (
        <View style={[estilos.icono, { backgroundColor: verde ? color.verdeTrebol : claro.superficie2 }]}>
          <Icono nombre={icono} tamano={32} color={color.tinta} />
        </View>
      )}
      <View>{chip}</View>
    </View>
  );
}

function Titulo({ titulo, cuerpo }: { titulo: string; cuerpo: ReactNode }) {
  return (
    <View style={{ gap: espacio[2], marginTop: -espacio[2] }}>
      <Texto nivel="h2">{titulo}</Texto>
      <Texto>{cuerpo}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  cabeza: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  icono: { ...esquina.m, width: 72, height: 72, alignItems: "center", justifyContent: "center" },
  tiempo: { ...esquina.m, backgroundColor: claro.superficie, padding: espacio[4], gap: espacio[1] },
  motivo: { ...esquina.m, flexDirection: "row", gap: espacio[3], padding: espacio[4], borderWidth: 1, borderColor: claro.error, backgroundColor: color.papel },
  vacio: { alignItems: "center", gap: espacio[3], paddingVertical: espacio[7] },
});
