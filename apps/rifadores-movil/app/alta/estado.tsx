/**
 * R4 · Estado de la verificación: Aprobada · En revisión manual (o videollamada por agendar) · Rechazada (con el
 * catálogo de motivos). Con la respuesta pendiente se ofrece una vez el permiso de notificaciones.
 * `?variante=` aprobada · revision · notificaciones · videollamada · rechazada · cargando · error
 * (por defecto, el estado que devuelve `repo.obtenerVerificacion()`).
 * `?motivo=` reverso · frente (por defecto con `?variante=rechazada`) · selfie · camara · vencida
 */
import { formatearFecha, formatearHora } from "@clover/datos-rifadores";
import { InsigniaVerificado } from "@clover/ui-movil";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Linking, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Bloque, Boton, CifraMonumental, Enlace, Esqueleto, Etiqueta, Fila, Grupo, Pantalla, Pasos, Seccion, Tarjeta, Texto, Vacio, type PasoVisual } from "@/locales";
import { usePermiso } from "@/permisos";
import { color, espacio, esquina } from "@/tema";
import { CedulaDibujada, Silueta } from "@/flujos/f4/componentes";
import { cambiarAlta, useAlta, type IdPaso } from "@/flujos/f4/estado";
import { LINEA_VERIFICACION as L, MOTIVOS, motivoDe, type IdMotivo } from "@/flujos/f4/historia";
import { plazoCorto } from "@/flujos/f4/inicio";
import { reiniciarPila } from "@/flujos/f4/navegar";
import { PedirNotificaciones } from "@/flujos/f4/notificaciones";
import { usePerfilAlta } from "@/flujos/f4/perfil";

type Variante = "aprobada" | "revision" | "videollamada" | "rechazada";
const VARIANTES: Variante[] = ["aprobada", "revision", "videollamada", "rechazada"];

export default function EstadoVerificacion() {
  const p = useLocalSearchParams<{ variante?: string; motivo?: string }>();
  const carga = useCarga((r) => r.obtenerVerificacion());
  const alta = useAlta();
  const { perfil } = usePerfilAlta();
  const { setAltaHecha } = useApp();
  const notificaciones = usePermiso("notificaciones");
  const enEjemplo = useRepositorio().origen === "ejemplo";
  const reglas = useCarga((r) => r.obtenerReglas()).datos;
  const rifador = useCarga((r) => r.obtenerRifador()).datos;
  /** Con la cuenta ya registrada no se vuelve a pedir. */
  const conCuenta = !enEjemplo && Boolean(rifador?.cuentaBancaria);
  const [ofrecer, setOfrecer] = useState(p.variante === "notificaciones");

  const forzada: Variante | null = VARIANTES.includes(p.variante as Variante) ? (p.variante as Variante) : p.variante === "notificaciones" ? "revision" : null;
  const llamada = carga.estado === "listo" ? carga.datos?.videollamada : undefined;
  const deDatos: Variante | null =
    carga.estado !== "listo"
      ? null
      : (llamada ? llamada.estado !== "resuelta" && carga.datos?.estado === "En revisión manual" : enEjemplo && alta.videollamada)
        ? "videollamada"
        : carga.datos?.estado === "En revisión manual"
          ? "revision"
          : carga.datos?.estado === "Rechazada"
            ? "rechazada"
            : "aprobada";
  const variante = forzada ?? deDatos;
  // Con datos reales (sin `?variante=`), las fechas salen de la verificación; si no, las del ejemplo.
  const real = !forzada && carga.estado === "listo" && carga.datos ? carga.datos : null;
  const cuando = (iso: string) => `${formatearFecha(iso)} · ${formatearHora(iso)}`;
  const fEnviada = real ? cuando(real.enviada) : L.enviada;
  const fResuelta = real?.resuelta ? cuando(real.resuelta) : null;
  const deServidor = real ? motivoDe(real.motivo) : null;
  const motivo: IdMotivo = p.motivo && p.motivo in MOTIVOS ? (p.motivo as IdMotivo) : (deServidor ?? "frente");
  /** El servidor rechazó por algo que no está en la lista: se dice con sus palabras. */
  const motivoSuelto = real?.motivo && !deServidor ? real.motivo : null;
  const sinReintento = real?.puedeReintentar === false;
  // De la videollamada ya agendada: la hora y, mientras dure, el enlace para entrar.
  const agendada = llamada?.estado === "agendada" ? llamada.agendadaPara : undefined;
  const enlace = agendada && llamada?.enlace && /^https:\/\//i.test(llamada.enlace) ? llamada.enlace : undefined;
  const diasLlamada = reglas?.verificacionVideollamadaDiasHabiles ?? 3;
  /** Minutos entre el envío y la aprobación, cuando la aprobó la revisión automática. */
  const minutos = real?.resuelta ? Math.round((Date.parse(real.resuelta) - Date.parse(real.enviada)) / 60000) : null;
  const sola = variante === "aprobada" && minutos !== null && minutos >= 0 && minutos <= 60;

  // Mientras espera, se ofrece una sola vez, y solo si el sistema aún no preguntó.
  const esperando = variante === "revision" || variante === "videollamada";
  useEffect(() => {
    // «Pedir la videollamada» llega con `?variante=videollamada`; las demás variantes son para revisar la pantalla.
    if (!esperando || (forzada && !alta.videollamada) || alta.notifOfrecidaEnEstado || notificaciones.estado !== "sin-pedir") return;
    const t = setTimeout(() => setOfrecer(true), 600);
    return () => clearTimeout(t);
  }, [esperando, forzada, alta.videollamada, alta.notifOfrecidaEnEstado, notificaciones.estado]);

  const irAlInicio = () => {
    setAltaHecha(true);
    reiniciarPila("/inicio");
  };

  const prepararRifa = () => {
    irAlInicio();
    setTimeout(() => router.push("/crear-rifa/premio"), 50);
  };

  const registrarCuenta = () => router.push("/cuenta/datos-bancarios?desde=alta");

  const activar = async () => {
    const e = await notificaciones.pedir();
    setOfrecer(false);
    cambiarAlta({ notifOfrecidaEnEstado: true, notifOfrecidaEnInicio: true, ...(e === "negado" ? { notifNegadas: true } : {}) });
  };

  const ahoraNo = () => {
    setOfrecer(false);
    cambiarAlta({ notifOfrecidaEnEstado: true });
  };

  const corregir = () => {
    if (motivo === "camara") return router.replace("/alta/registro");
    if (motivo === "vencida" || sinReintento) return router.push("/cuenta/historial?segmento=soporte");
    const paso: IdPaso = motivo;
    // El servidor recibe las tres fotos juntas: si ya no están en el celular, se toman todas de nuevo.
    const quedan = alta.fotos;
    cambiarAlta({
      pasos: enEjemplo
        ? { frente: "lista", reverso: "lista", biometria: "lista", selfie: "lista", [paso]: "pendiente" }
        : { biometria: "pendiente", frente: quedan.frente && paso !== "frente" ? "lista" : "pendiente", reverso: quedan.reverso && paso !== "reverso" ? "lista" : "pendiente", selfie: "pendiente" },
    });
    reiniciarPila("/alta/verificacion");
    if (!enEjemplo) return;
    setTimeout(() => router.push(paso === "selfie" ? "/alta/verificacion/selfie" : `/alta/verificacion/cedula?cara=${paso as "frente" | "reverso"}`), 50);
  };

  // Sin nada enviado no hay estado que mostrar.
  if (!enEjemplo && !forzada && carga.estado === "listo" && !carga.datos) return <Redirect href="/alta/verificacion" />;

  const cabecera = { atras: irAlInicio };

  if (p.variante === "cargando" || (carga.estado === "cargando" && !forzada)) {
    return (
      <Pantalla cabecera={cabecera}>
        <View accessible accessibilityLabel="Cargando el estado de tu verificación" accessibilityLiveRegion="polite" style={{ gap: 18 }}>
          <Esqueleto alto={190} style={esquina.bloque} />
          <Esqueleto alto={24} ancho="45%" style={{ marginTop: 10 }} />
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <Esqueleto alto={52} ancho={52} />
              <View style={{ flex: 1, gap: 10 }}>
                <Esqueleto ancho="80%" />
                <Esqueleto ancho="50%" alto={12} />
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
        <Vacio
          icono="alerta"
          titulo={"No pudimos\ncargar tu estado"}
          texto="Tu verificación sigue su curso. Intenta de nuevo en un momento."
          accion={
            <>
              <Boton texto="Reintentar" bloque onPress={carga.reintentar} />
              <Boton texto="Ir al inicio" variante="secundario" bloque onPress={irAlInicio} />
            </>
          }
        />
      </Pantalla>
    );
  }

  // Con el servidor puede que todavía no haya enviado nada.
  if (!forzada && !carga.datos) {
    return (
      <Pantalla cabecera={cabecera}>
        <Vacio
          icono="perfil"
          titulo={"Aún no verificas\ntu identidad"}
          texto="Son cuatro pasos y tarda unos 3 minutos. Ten a mano tu cédula original."
          accion={<Boton texto="Verificar mi identidad" variante="compra" bloque onPress={() => router.replace("/alta/verificacion")} />}
        />
      </Pantalla>
    );
  }

  let contenido: ReactNode;
  let accion: ReactNode;
  let pasos: PasoVisual[];

  if (variante === "aprobada") {
    pasos = [
      { titulo: "Datos enviados", fecha: fEnviada, estado: "hecho" },
      ...(sola ? [{ titulo: "Comparamos tu cara con la cédula", estado: "hecho" as const }] : [{ titulo: "Revisados por Clover", fecha: fResuelta ?? L.aprobada.revisada, estado: "hecho" as const }]),
      { titulo: sola ? "Identidad verificada" : "Aprobada", fecha: fResuelta ?? L.aprobada.aprobada, estado: "hecho" },
    ];
    contenido = (
      <>
        <Bloque tono="trebol" style={{ padding: espacio[5], gap: 0 }}>
          <View style={{ width: 64, height: 64, alignItems: "center", justifyContent: "center", transform: [{ scale: 1.6 }, { rotate: "12deg" }] }}>
            <InsigniaVerificado tamano={40} tono="pino" decorativo />
          </View>
          <Texto nivel="h1" style={{ fontSize: 40, lineHeight: 42, marginTop: espacio[4] }}>
            {sola ? (minutos === 0 ? "Listo en\nun momento" : `Listo en ${minutos}\n${minutos === 1 ? "minuto" : "minutos"}`) : "Identidad\nverificada"}
          </Texto>
          <Texto nivel="cuerpoFuerte" style={{ marginTop: espacio[2] }}>
            {sola
              ? perfil.tipo === "natural"
                ? "Tu cédula y tu selfie coinciden."
                : "Tu cédula, tu selfie y el certificado coinciden."
              : perfil.tipo === "natural" ? "Tu cuenta de rifador ya está verificada. Tu perfil muestra la insignia." : `${perfil.persona}, por ${perfil.titular} Tu perfil ya muestra la insignia.`}
          </Texto>
        </Bloque>
        <Seccion titulo="Qué sigue">
          <Grupo>
            {conCuenta ? null : <Fila icono="banco" titulo="Registra tu cuenta bancaria" detalle="Ahí te desembolsamos" onPress={registrarCuenta} />}
            <Fila icono="regalo" titulo="Crea tu primera rifa" detalle="El premio lo verificamos en cada rifa" onPress={prepararRifa} />
          </Grupo>
        </Seccion>
      </>
    );
    accion = conCuenta ? <Boton texto="Crear mi rifa" iconoFinal="adelante" bloque onPress={prepararRifa} /> : <Boton texto="Registrar mi cuenta" iconoFinal="adelante" bloque onPress={registrarCuenta} />;
  } else if (variante === "revision" || variante === "videollamada") {
    const video = variante === "videollamada";
    const correo = perfil.medio === "correo";
    pasos = video
      ? [
          { titulo: "Videollamada pedida", fecha: fEnviada, estado: "hecho" },
          agendada
            ? { titulo: "Videollamada agendada", fecha: cuando(agendada), estado: "actual" }
            : { titulo: "Por agendar", texto: correo ? "Revisa tu correo" : "Revisa tus mensajes", estado: "actual" },
          { titulo: "Respuesta", estado: "pendiente" },
        ]
      : [
          { titulo: "Datos enviados", fecha: fEnviada, estado: "hecho" },
          { titulo: "En revisión", texto: "Una persona de Clover los mira", estado: "actual" },
          { titulo: "Respuesta", estado: "pendiente" },
        ];
    contenido = (
      <>
        <View style={{ gap: 18 }}>
          <Bloque tono="menta" style={{ padding: espacio[5] }}>
            {agendada ? (
              <CifraMonumental tono="verde" etiqueta="Tu videollamada es el" valor={plazoCorto(agendada)} detalle="Dura unos 10 minutos" />
            ) : video ? (
              <CifraMonumental tono="verde" etiqueta="Videollamada por agendar" valor={`${diasLlamada} días hábiles`} detalle={llamada ? `Como máximo, hasta el ${cuando(llamada.agendarAntesDe)}` : "Como máximo"} />
            ) : (
              <CifraMonumental tono="verde" etiqueta="Estamos revisando tus datos" valor={plazoCorto(real?.respuestaEstimada?.en ?? L.revision.limite)} detalle="Respuesta a más tardar" />
            )}
          </Bloque>
          <Texto>
            {agendada
              ? `Ten a mano tu cédula original y busca un lugar con luz. ${enlace ? "Entra a la hora acordada con el botón de abajo." : `El enlace te llega a ${perfil.contacto}.`}`
              : video
              ? `Te escribimos a ${perfil.contacto} para acordar la hora.`
              : `${real?.respuestaEstimada?.pie || `Normalmente es en menos de 1 día hábil. Te avisamos aquí y por ${correo ? "correo" : "SMS"}.`} Para enviar una rifa a revisión necesitas esta respuesta.`}
          </Texto>
        </View>
        <Seccion titulo="Mientras tanto">
          <Grupo>
            {conCuenta ? null : <Fila icono="banco" titulo="Registra tu cuenta bancaria" onPress={registrarCuenta} />}
            <Fila icono="regalo" titulo="Prepara el borrador de tu rifa" onPress={prepararRifa} />
            {notificaciones.estado === "concedido" ? (
              <Fila icono="notificaciones" titulo="Te avisamos la respuesta" detalle="Con una notificación" />
            ) : alta.notifNegadas ? (
              <Fila icono="correo" titulo="Te avisamos la respuesta" detalle={`A ${perfil.contacto}`} />
            ) : (
              <Fila
                icono="notificaciones"
                titulo="Te avisamos la respuesta"
                detalle="Activa las notificaciones"
                derecha={
                  <Enlace enFila etiqueta="Activar las notificaciones" onPress={() => setOfrecer(true)}>
                    Activar
                  </Enlace>
                }
              />
            )}
          </Grupo>
        </Seccion>
      </>
    );
    accion = (
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Boton texto="Ir al inicio" variante="secundario" onPress={irAlInicio} style={{ flex: 1 }} />
        {enlace ? (
          <Boton texto="Entrar" etiqueta="Entrar a la videollamada" icono="video" variante="compra" onPress={() => void Linking.openURL(enlace).catch(() => undefined)} style={{ flex: 1 }} />
        ) : (
          <Boton texto="Continuar" variante="compra" onPress={conCuenta ? prepararRifa : registrarCuenta} style={{ flex: 1 }} />
        )}
      </View>
    );
  } else {
    const m = motivoSuelto ? { ...MOTIVOS.frente, titulo: "Hay que corregir\nalgo", motivo: motivoSuelto, pasos: ["Toma de nuevo las fotos con buena luz", "Revisa que se lean todos los datos"], boton: "Verificar de nuevo" } : MOTIVOS[motivo];
    pasos = [
      { titulo: "Datos enviados", fecha: fEnviada, estado: "hecho" },
      { titulo: "Revisados por Clover", fecha: fResuelta ?? L.rechazada.revisada, estado: "hecho" },
      { titulo: "Hay que corregir algo", fecha: fResuelta ?? L.rechazada.rechazada, estado: "observacion" },
    ];
    contenido = (
      <>
        <View style={{ gap: 18 }}>
          <View>
            <Etiqueta tipo="alerta" icono="alerta" texto="Hay que corregir algo" />
            <Texto nivel="h1" style={{ marginTop: espacio[3] }}>
              {m.titulo.replace("\n", " ")}
            </Texto>
            <Texto style={{ marginTop: 6 }}>{m.motivo}</Texto>
          </View>
          {motivo === "camara" || motivo === "vencida" || motivoSuelto ? null : (
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={motivo === "selfie" ? "Tu selfie" : "La foto de tu cédula que hay que repetir"}
              style={[{ height: 170, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: color.neutro[200] }, esquina.tarjeta]}
            >
              {motivo === "selfie" ? (
                <Silueta apagada />
              ) : (
                // Cortado: a la foto le falta la parte de abajo.
                <View style={motivo === "reverso" ? { transform: [{ translateY: 46 }] } : null}>
                  <CedulaDibujada cara={motivo} borrosa={motivo === "frente"} />
                </View>
              )}
            </View>
          )}
        </View>
        <Seccion titulo="Cómo corregirlo">
          {m.pasos.map((t, i) => (
            <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 30 }}>
              <Texto nivel="h2" accessibilityRole="text" tono="verde" style={{ width: 28 }}>
                {i + 1}
              </Texto>
              <Texto style={{ flex: 1 }}>{t}</Texto>
            </View>
          ))}
          <Texto nivel="pie" tono="secundario">
            {sinReintento
              ? "Para seguir, habla con una persona de Clover."
              : enEjemplo
                ? "Lo demás quedó bien. Puedes corregir y reenviar las veces que necesites."
                : "Puedes corregir y reenviar las veces que necesites."}
          </Texto>
          <Enlace onPress={() => router.push("/cuenta/historial?segmento=soporte")}>¿Crees que es un error? Escríbenos</Enlace>
        </Seccion>
      </>
    );
    accion = <Boton texto={sinReintento ? "Hablar con soporte" : m.boton} variante="compra" bloque onPress={corregir} />;
  }

  return (
    <Pantalla cabecera={cabecera} accion={accion} onActualizar={carga.recargar} actualizando={carga.actualizando} contenidoStyle={{ gap: 28 }}>
      {contenido}
      <Seccion titulo="Tu verificación">
        <Tarjeta>
          <Pasos pasos={pasos} />
        </Tarjeta>
      </Seccion>
      <PedirNotificaciones visible={ofrecer} onContinuar={() => void activar()} onAhoraNo={ahoraNo} dialogo={notificaciones.dialogo} />
    </Pantalla>
  );
}
