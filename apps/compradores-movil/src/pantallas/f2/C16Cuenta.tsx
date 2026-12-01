/**
 * C16 · Cuenta y soporte (dentro de Perfil). Datos de la cuenta, notificaciones (el permiso del
 * sistema manda sobre los interruptores), reclamos, documentos legales, cerrar sesión y eliminar
 * la cuenta (bloqueado con boletos activos; con confirmación escrita cuando sí se puede).
 */
import { type PreferenciasNotificacion, type ReclamoCuenta, cantidad, fecha } from "@clover/datos-compradores";
import Constants from "expo-constants";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Cabecera, Campo, Desplazable, Dialogo, Esqueleto, Estado, Etiqueta, Fila, Icono, Interruptor, Pantalla, Seccion, Texto, useTema } from "@/locales";
import { abrirAjustesTelefono, usePermiso } from "@/permisos/permisos";
import { espacio, margen } from "@/tema";
import { ListaDatos } from "./comun/componentes";

const INTERRUPTORES: { clave: keyof PreferenciasNotificacion; texto: string; fijo?: string }[] = [
  { clave: "resultados", texto: "Resultados de mis sorteos", fijo: "Siempre te avisamos si ganas o no." },
  { clave: "recordatorios", texto: "Recordatorio el día del sorteo" },
  { clave: "pasosPremio", texto: "Pasos para reclamar un premio", fijo: "Necesarios para que no pierdas tu premio." },
  { clave: "mensajes", texto: "Mensajes nuevos" },
  { clave: "canales", texto: "Novedades de rifadores que sigues" },
  { clave: "novedades", texto: "Rifas nuevas según tus intereses" },
  { clave: "correo", texto: "Recibirlas también por correo" },
];

export const estadoReclamo = (r: ReclamoCuenta) => (r.estado === "cerrado" ? "Resuelto" : "En trámite");
export const fechaReclamo = (r: ReclamoCuenta) =>
  r.estado === "cerrado" ? (r.cerradoEn ? fecha(r.cerradoEn) : "") : r.respuestaAntesDe ? `Respuesta antes del ${fecha(r.respuestaAntesDe)}` : "";

type DialogoCuenta = "nada" | "sesion" | "bloqueada" | "eliminar";

export default function C16Cuenta() {
  const repo = useRepositorio();
  const { avisar, setSesion } = useApp();
  const carga = useCarga((r) => r.cuenta());
  const notif = usePermiso("notificaciones");
  const [prefs, setPrefs] = useState<PreferenciasNotificacion | null>(null);
  const [detalle, setDetalle] = useState<ReclamoCuenta | null>(null);
  const [dialogo, setDialogo] = useState<DialogoCuenta>("nada");
  const [motivoBloqueo, setMotivoBloqueo] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [errorConfirmacion, setErrorConfirmacion] = useState(false);

  const { refrescar } = notif;
  useFocusEffect(
    useCallback(() => {
      void refrescar();
    }, [refrescar]),
  );

  const volver = () => (router.canGoBack() ? router.back() : router.replace("/perfil"));
  const sinVisor = () => avisar("El visor de documentos todavía no está disponible.");

  if (carga.estado !== "listo") {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera titulo="Cuenta y soporte" onAtras={volver} />
        {carga.estado === "error" ? (
          <Estado icono="error-circulo" titulo="No pudimos cargar tu cuenta" texto="Intenta de nuevo en un momento." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
        ) : (
          <View style={{ padding: margen, gap: espacio[3] }} accessible accessibilityLabel="Cargando tu cuenta">
            {Array.from({ length: 8 }, (_, i) => (
              <Esqueleto key={i} alto={48} />
            ))}
          </View>
        )}
      </Pantalla>
    );
  }

  const { comprador, reclamos } = carga.datos;
  const valores = prefs ?? carga.datos.notificaciones;
  const negadas = notif.estado === "negado" || notif.estado === "bloqueado";
  const sinPedir = notif.estado === "sin_preguntar";

  if (detalle) {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera titulo={detalle.id} onAtras={() => setDetalle(null)} />
        <Desplazable contentContainerStyle={{ paddingTop: espacio[2] }}>
          <ListaDatos
            filas={[
              { rotulo: "Asunto", valor: detalle.tema },
              { rotulo: "Abierto el", valor: fecha(detalle.fecha), mono: true },
              { rotulo: "Estado", valor: estadoReclamo(detalle) },
              ...(detalle.respuestaAntesDe && detalle.estado !== "cerrado" ? [{ rotulo: "Respuesta antes del", valor: fecha(detalle.respuestaAntesDe), mono: true }] : []),
              ...(detalle.cerradoEn ? [{ rotulo: "Resuelto el", valor: fecha(detalle.cerradoEn), mono: true }] : []),
            ]}
          />
        </Desplazable>
      </Pantalla>
    );
  }

  async function cambiar(clave: keyof PreferenciasNotificacion, v: boolean) {
    const nuevas = { ...valores, [clave]: v };
    setPrefs(nuevas);
    try {
      await repo.guardarNotificaciones(nuevas);
      avisar("Guardamos el cambio.");
    } catch {
      setPrefs(valores);
    }
  }

  async function pedirEliminar() {
    try {
      const boletos = await repo.boletos();
      const activos = boletos.filter((b) => b.boleto.estado === "en_venta" || b.boleto.estado === "sorteo_pendiente").length;
      const ganadores = boletos.filter((b) => b.boleto.estado === "ganador");
      const reclamosPremio = await Promise.all(ganadores.map((b) => repo.reclamo(b.boleto.id).catch(() => null)));
      const porReclamar = reclamosPremio.filter((r) => r && !(r.entrega?.recibido ?? false)).length;
      if (activos === 0 && porReclamar === 0) {
        setConfirmacion("");
        setErrorConfirmacion(false);
        setDialogo("eliminar");
        return;
      }
      const partes = [
        activos > 0 ? `${cantidad(activos, "boleto")} con sorteo pendiente` : null,
        porReclamar > 0 ? (porReclamar === 1 ? "un premio por reclamar" : `${porReclamar} premios por reclamar`) : null,
      ].filter(Boolean);
      setMotivoBloqueo(`Tienes ${partes.join(" y ")}. Tus boletos están a tu nombre y necesitamos tu cuenta para avisarte y entregarte lo que ganes.`);
      setDialogo("bloqueada");
    } catch {
      avisar("No pudimos revisar tus boletos. Intenta de nuevo.");
    }
  }

  async function salir(eliminada: boolean) {
    setDialogo("nada");
    try {
      await repo.cerrarSesion();
    } finally {
      setSesion(null);
      if (eliminada) avisar("Tu cuenta fue eliminada.");
      router.replace("/ingreso");
    }
  }

  const version = Constants.expoConfig?.version ?? "1.0.0";

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Cuenta y soporte" onAtras={volver} />
      <Desplazable contentContainerStyle={{ paddingTop: espacio[2], gap: espacio[6] }}>
        <Seccion titulo="Tus datos">
          <View>
            {[
              { t: "Nombre", d: `${comprador.nombre} ${comprador.apellido}` },
              { t: "Alias", d: comprador.alias },
              { t: "Correo", d: comprador.correo },
              { t: "Celular", d: comprador.celular },
              { t: "Ciudad", d: comprador.ciudad },
            ].map((f) => (
              <Fila key={f.t} titulo={f.t} detalle={f.d} detalleMono={f.t === "Celular"} onPress={() => router.push("/perfil/editar")} />
            ))}
            <Fila titulo="Documento" detalle={`C.C. terminada en ${comprador.documentoTerminaEn}`} derecha={<Icono nombre="candado" tamano={20} />} linea={false} />
            <Texto nivel="pie" tono="2">
              Tu documento no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un reclamo.
            </Texto>
          </View>
        </Seccion>

        <Seccion titulo="Notificaciones">
          {negadas ? (
            <Aviso>
              <View style={{ gap: espacio[1] }}>
                <Texto>Las notificaciones están apagadas en este celular. Sin ellas no te podemos avisar si ganas.</Texto>
                <Boton variante="texto" onPress={abrirAjustesTelefono} style={{ alignSelf: "flex-start", paddingHorizontal: 0 }}>
                  Abrir ajustes del teléfono
                </Boton>
              </View>
            </Aviso>
          ) : (
            <Fila
              titulo="Notificaciones en este celular"
              derecha={
                sinPedir ? (
                  <Boton variante="texto" onPress={() => router.push("/notificaciones/permiso")}>
                    Activar
                  </Boton>
                ) : (
                  <Texto nivel="pie" tono="2">
                    {notif.estado === "concedido" ? "Activadas" : ""}
                  </Texto>
                )
              }
            />
          )}
          <View>
            {INTERRUPTORES.map((i) => (
              <Interruptor
                key={i.clave}
                etiqueta={i.texto}
                detalle={i.fijo}
                activo={i.fijo ? true : valores[i.clave]}
                deshabilitado={Boolean(i.fijo) || (negadas && i.clave !== "correo")}
                onCambio={(v) => void cambiar(i.clave, v)}
                testID={`interruptor-${i.clave}`}
              />
            ))}
          </View>
        </Seccion>

        <Seccion titulo="Soporte">
          <Boton bloque onPress={() => router.push("/reclamo/nuevo")}>
            Abrir un reclamo
          </Boton>
          <View style={{ gap: espacio[1] }}>
            <Texto nivel="cuerpoFuerte">Tus reclamos</Texto>
            {reclamos.length === 0 ? (
              <Texto tono="2">No tienes reclamos abiertos ni anteriores.</Texto>
            ) : (
              reclamos.map((r) => <FilaReclamo key={r.id} reclamo={r} onPress={() => setDetalle(r)} />)
            )}
          </View>
          <View>
            <Fila titulo="Preguntas frecuentes" onPress={sinVisor} />
            <Fila
              titulo="Preguntarle al Asistente de Clover"
              derecha={<Etiqueta>Inteligencia artificial</Etiqueta>}
              onPress={() => router.push("/asistente")}
              linea={false}
            />
          </View>
        </Seccion>

        <Seccion titulo="Legal y privacidad">
          <View>
            <Fila titulo="Términos y condiciones" onPress={sinVisor} />
            <Fila titulo="Política de tratamiento de datos" onPress={sinVisor} />
            <Fila titulo="Autorizaciones que diste" onPress={sinVisor} />
            <Fila titulo="Privacidad de tu perfil" onPress={() => router.push("/perfil/privacidad")} linea={false} />
          </View>
        </Seccion>

        <View style={{ alignItems: "flex-start", marginLeft: -espacio[3] }}>
          <Boton variante="texto" onPress={() => setDialogo("sesion")}>
            Cerrar sesión
          </Boton>
          <BotonGris onPress={() => void pedirEliminar()}>Eliminar mi cuenta</BotonGris>
        </View>

        <Texto nivel="datoPie" tono="2">{`Clover · versión ${version}`}</Texto>
      </Desplazable>

      <Dialogo
        visible={dialogo === "sesion"}
        titulo="¿Cerrar sesión?"
        texto="Tus boletos siguen a tu nombre. Para volver a verlos, ingresa con tu correo o celular."
        confirmar={{ texto: "Cerrar sesión", onPress: () => void salir(false) }}
        cancelar={{ texto: "Cancelar", onPress: () => setDialogo("nada") }}
      />
      <Dialogo
        visible={dialogo === "bloqueada"}
        titulo="Todavía no puedes eliminar tu cuenta"
        texto={motivoBloqueo}
        confirmar={{ texto: "Entendido", onPress: () => setDialogo("nada") }}
        cancelar={{
          texto: "Abrir un reclamo",
          onPress: () => {
            setDialogo("nada");
            router.push({ pathname: "/reclamo/nuevo", params: { tipo: "cuenta" } });
          },
        }}
      />
      <Dialogo
        visible={dialogo === "eliminar"}
        titulo="¿Eliminar tu cuenta?"
        texto="Borramos tu perfil, tus mensajes y tus preferencias. Guardamos las compras y los boletos el tiempo que exige la ley. No se puede deshacer."
        confirmar={{
          texto: "Eliminar mi cuenta",
          onPress: () => {
            if (confirmacion.trim() !== "ELIMINAR") return setErrorConfirmacion(true);
            void salir(true);
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setDialogo("nada") }}
      >
        <Campo
          etiqueta="Escribe ELIMINAR para confirmar"
          value={confirmacion}
          onChangeText={(t) => {
            setConfirmacion(t);
            setErrorConfirmacion(false);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          error={errorConfirmacion ? "Escribe ELIMINAR para confirmar." : null}
        />
      </Dialogo>
    </Pantalla>
  );
}

/** Fila de reclamo (nuevo): código en mono, asunto, estado y fecha. */
function FilaReclamo({ reclamo, onPress }: { reclamo: ReclamoCuenta; onPress: () => void }) {
  const tema = useTema();
  const estado = estadoReclamo(reclamo);
  const cuando = fechaReclamo(reclamo);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${reclamo.id}, ${reclamo.tema}, ${estado}${cuando ? `, ${cuando}` : ""}`}
      style={({ pressed }) => ({ paddingVertical: espacio[3], gap: 2, borderBottomWidth: 1, borderBottomColor: tema.linea, backgroundColor: pressed ? tema.superficie : "transparent" })}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: espacio[2] }}>
        <Texto nivel="dato">{reclamo.id}</Texto>
        <Texto nivel="pieFuerte" tono={reclamo.estado === "cerrado" ? "2" : "1"}>
          {estado}
        </Texto>
      </View>
      <Texto>{reclamo.tema}</Texto>
      {cuando ? (
        <Texto nivel="datoPie" tono="2">
          {cuando}
        </Texto>
      ) : null}
    </Pressable>
  );
}

/** «Eliminar mi cuenta»: botón de texto en gris 600 (no en rojo). */
function BotonGris({ children, onPress }: { children: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={children} style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: espacio[3] }}>
      <Texto nivel="cuerpoFuerte" tono="2" style={{ textDecorationLine: "underline" }}>
        {children}
      </Texto>
    </Pressable>
  );
}
