/**
 * C16 · Cuenta y soporte (dentro de Perfil). Datos de la cuenta, notificaciones (el permiso del
 * sistema manda sobre los interruptores), reclamos, documentos legales, cerrar sesión y eliminar
 * la cuenta (bloqueado con boletos activos; con confirmación escrita cuando sí se puede).
 */
import { type EstadoRegistro, type PreferenciasNotificacion, cantidad, diaSinAno, fecha, nombreIdioma, nombrePais, PERIODO, pesos, premioRecibido, rangoPausas } from "@clover/datos-compradores";
import Constants from "expo-constants";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useDocumento } from "@/datos/documentos";
import { useIngresoCelular } from "@/datos/ingresoCelular";
import { codigoError, useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useLugar } from "@/estado/ciudad";
import { useControl } from "@/estado/control";
import { useIdiomaApp, usePaisApp } from "@/idiomas";
import { Aviso, Boton, Cabecera, Campo, Desplazable, Dialogo, Enlace, Esqueleto, Estado, Fila, Grupo, Interruptor, type NombreIcono, LineaResponsable, Pantalla, Seccion, Texto, useTema } from "@/locales";
import { abrirAjustesTelefono, usePermiso } from "@/permisos/permisos";
import { espacio, margen } from "@/tema";
import { HojaLugar } from "../compra2026/lugar";
import { useAlVolver } from "../cuenta/gustos-comun";
import { pegarPesos } from "../cuenta/textos";
import { type CualContacto, HojaContacto } from "./HojaContacto";

const INTERRUPTORES: { clave: keyof PreferenciasNotificacion; icono: NombreIcono; texto: string; fijo?: string }[] = [
  { clave: "resultados", icono: "ganador", texto: "Resultados de mis boletos", fijo: "Siempre activo" },
  { clave: "pasosPremio", icono: "premio", texto: "Premios y entregas", fijo: "Siempre activo" },
  { clave: "recordatorios", icono: "fecha", texto: "Recordatorio el día del sorteo" },
  { clave: "mensajes", icono: "mensajes", texto: "Mensajes" },
  { clave: "canales", icono: "notificaciones", texto: "Rifas nuevas de quienes sigo" },
  { clave: "novedades", icono: "guardar", texto: "Rifas nuevas según tus intereses" },
  { clave: "correo", icono: "correo", texto: "Recibirlas también por correo" },
];

const detalleRegistro = (r: EstadoRegistro | null) =>
  !r ? undefined : !r.completo ? "Complétalos antes de tu primera compra" : r.requiereConfirmacion ? "Confirma si siguen iguales" : r.confirmadoEn ? `Actualizados el ${fecha(r.confirmadoEn)}` : "Completos";

type DialogoCuenta = "nada" | "sesion" | "bloqueada" | "eliminar";

export default function C16Cuenta() {
  const tema = useTema();
  const repo = useRepositorio();
  const conCelular = useIngresoCelular();
  const { control } = useControl();
  const { avisar, setSesion } = useApp();
  const abrirDocumento = useDocumento();
  const carga = useCarga(async (r) => {
    const [cuenta, registro] = await Promise.all([r.cuenta(), r.estadoRegistro().catch(() => null)]);
    return { ...cuenta, registro };
  });
  const notif = usePermiso("notificaciones");
  const [prefs, setPrefs] = useState<PreferenciasNotificacion | null>(null);
  const [lugar, setLugar] = useState(false);
  const [contacto, setContacto] = useState<CualContacto | null>(null);
  const { ciudad } = useLugar();
  const idioma = useIdiomaApp();
  const pais = usePaisApp();
  const [dialogo, setDialogo] = useState<DialogoCuenta>("nada");
  const [motivoBloqueo, setMotivoBloqueo] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [errorConfirmacion, setErrorConfirmacion] = useState<string | null>(null);
  const [eliminando, setEliminando] = useState(false);

  useAlVolver(() => void carga.refrescar());
  const { refrescar } = notif;
  useFocusEffect(
    useCallback(() => {
      void refrescar();
    }, [refrescar]),
  );

  const volver = () => (router.canGoBack() ? router.back() : router.replace("/perfil"));

  if (carga.estado !== "listo") {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera titulo="Cuenta y soporte" onAtras={volver} />
        {carga.estado === "error" ? (
          <Estado error icono="alerta" titulo="No pudimos cargar tu cuenta" texto="Intenta de nuevo en un momento." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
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
      const porReclamar = reclamosPremio.filter((r) => r && !premioRecibido(r)).length;
      if (activos === 0 && porReclamar === 0) {
        setConfirmacion("");
        setErrorConfirmacion(null);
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
      avisar("No pudimos revisar tus boletos. Intenta de nuevo.", "falla");
    }
  }

  async function eliminar() {
    if (eliminando) return;
    setEliminando(true);
    try {
      await repo.eliminarCuenta();
    } catch (e) {
      const codigo = codigoError(e);
      if (codigo === "cuenta_con_boletos" || codigo === "cuenta_con_rifas") {
        setMotivoBloqueo(
          codigo === "cuenta_con_rifas"
            ? "No puedes eliminar tu cuenta mientras tengas rifas en curso."
            : "No puedes eliminar tu cuenta mientras tengas boletos por sortear, un premio por reclamar o una reserva activa.",
        );
        setDialogo("bloqueada");
      } else setErrorConfirmacion("No pudimos eliminar tu cuenta. Intenta de nuevo en un momento.");
      return;
    } finally {
      setEliminando(false);
    }
    await salir(true);
  }

  async function salir(eliminada: boolean) {
    setDialogo("nada");
    try {
      // Al eliminar la cuenta, el servidor ya cerró la sesión.
      if (!eliminada) await repo.cerrarSesion();
    } catch {
      /* Sin conexión también se sale: la llave guardada en el teléfono ya se borró. */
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
      <Desplazable contentContainerStyle={{ gap: espacio[6] }}>
        <Seccion titulo="Tus datos">
          <Grupo>
            <Fila icono="perfil" titulo={`${comprador.nombre} ${comprador.apellido}`} detalle={`C.C. terminada en ${comprador.documentoTerminaEn}`} />
            {conCelular ? <Fila icono="celular" titulo="Celular" detalle={comprador.celular || (comprador.celularPorConfirmar ? `${comprador.celularPorConfirmar} · Por confirmar` : "Sin agregar")} derecha={<Enlace etiqueta="Cambiar celular" onPress={() => setContacto("celular")}>{comprador.celular ? "Cambiar" : comprador.celularPorConfirmar ? "Confirmar" : "Agregar"}</Enlace>} /> : null}
            <Fila icono="correo" titulo="Correo" detalle={comprador.correo || "Sin agregar"} derecha={<Enlace etiqueta="Cambiar correo" onPress={() => setContacto("correo")}>{comprador.correo ? "Cambiar" : "Agregar"}</Enlace>} />
            <Fila icono="documento" titulo="Datos de registro" detalle={detalleRegistro(carga.datos.registro)} onPress={() => router.push("/registro")} linea={false} />
          </Grupo>
          <Texto nivel="pie" tono="2">
            Tu documento no se cambia porque tus boletos están a tu nombre. Si hay un error, abre un reclamo.
          </Texto>
        </Seccion>

        <Seccion titulo="Notificaciones">
          {negadas ? (
            <Aviso>
              <Texto>Están apagadas en este celular. Sin ellas no te podemos avisar si ganas.</Texto>
              <Enlace onPress={abrirAjustesTelefono}>Abrir ajustes del teléfono</Enlace>
            </Aviso>
          ) : null}
          <Grupo>
            {negadas ? null : (
              <Fila
                icono="notificaciones"
                titulo="En este celular"
                detalle={notif.estado === "concedido" ? "Activadas" : "Todavía sin activar"}
                derecha={
                  sinPedir ? (
                    <Boton compacto variante="secundario" onPress={() => router.push("/notificaciones/permiso")}>
                      Activar
                    </Boton>
                  ) : undefined
                }
              />
            )}
            {INTERRUPTORES.map((i, n) => (
              <View key={i.clave} style={{ borderBottomWidth: n < INTERRUPTORES.length - 1 ? 1 : 0, borderBottomColor: tema.borde }}>
                <Interruptor
                  etiqueta={i.texto}
                  icono={i.icono}
                  detalle={i.fijo}
                  activo={i.fijo ? true : valores[i.clave]}
                  deshabilitado={Boolean(i.fijo) || (negadas && i.clave !== "correo")}
                  onCambio={(v) => void cambiar(i.clave, v)}
                  testID={`interruptor-${i.clave}`}
                />
              </View>
            ))}
          </Grupo>
        </Seccion>

        <Seccion titulo="Idioma y país">
          <Grupo>
            <Fila icono="ubicacion" titulo={nombreIdioma(idioma)} detalle={pais === "CO" ? "Colombia · pesos colombianos" : nombrePais(pais)} onPress={() => router.push("/idioma-pais")} />
            <Fila icono="ubicacion" titulo={ciudad ? `${ciudad.nombre}, ${ciudad.departamento}` : "Elige tu ciudad"} detalle="Donde ves rifas" onPress={() => setLugar(true)} linea={false} />
          </Grupo>
        </Seccion>

        <Seccion titulo="Tu control">
          <Grupo>
            <Fila icono="reloj" titulo="Límites de gasto" detalle={control?.limites.length ? pegarPesos(control.limites.map((l) => `${pesos(l.valor, l.moneda)} por ${PERIODO[l.periodo].nombre}`).join(" · ")) : "Por día, semana o mes"} onPress={() => router.push("/perfil/control")} />
            <Fila icono="pausa" titulo={control?.estado === "pausa" ? "Estás en pausa" : "Tomar una pausa"} detalle={control?.pausa ? `Hasta el ${diaSinAno(control.pausa.hasta)}` : control ? rangoPausas(control.opciones) : "De 24 horas a 30 días"} onPress={() => router.push(control && control.estado !== "libre" ? "/perfil/control" : "/perfil/control/pausa")} />
            <Fila icono="bloquear" titulo="Autoexclusión" detalle={control?.estado === "autoexclusion" ? "Activa" : "6 meses o más"} onPress={() => router.push(control?.estado === "autoexclusion" ? "/perfil/control" : "/perfil/control/autoexclusion")} linea={false} />
          </Grupo>
        </Seccion>

        <Seccion titulo="Ayuda">
          <Grupo>
            <Fila icono="asistente" titulo="Preguntarle al Asistente" detalle="Responde a cualquier hora" onPress={() => router.push("/asistente")} />
            <Fila icono="preguntar" titulo="Preguntas frecuentes" onPress={() => router.push("/perfil/preguntas")} />
            <Fila icono="reportar" titulo="Abrir un reclamo" detalle="Pagos, boletos, premios o rifadores" onPress={() => router.push("/reclamo/nuevo")} />
            <Fila icono="documento" titulo="Mis reclamos" detalle={reclamos.length ? `${reclamos.length} en total` : "No tienes reclamos"} onPress={() => router.push("/reclamo")} />
            <Fila icono="qr" titulo="Verificar un boleto" onPress={() => router.push("/verificar")} linea={false} />
          </Grupo>
        </Seccion>

        <Seccion titulo="Legal">
          <Grupo>
            <Fila icono="documento" titulo="Términos y condiciones" onPress={() => void abrirDocumento("/legales/terminos.pdf")} />
            <Fila icono="candado" titulo="Tratamiento de datos" onPress={() => void abrirDocumento("/legales/politica-datos.pdf")} />
            <Fila icono="autorizacion" titulo="Autorizaciones que diste" onPress={() => void abrirDocumento("/cuenta/autorizaciones.pdf")} />
            <Fila icono="ojo" titulo="Privacidad de tu perfil" onPress={() => router.push("/perfil/privacidad")} linea={false} />
          </Grupo>
        </Seccion>

        <View style={{ gap: espacio[5] }}>
          <Boton bloque variante="secundario" icono="salir" onPress={() => setDialogo("sesion")}>
            Cerrar sesión
          </Boton>
          <Enlace centrado peligro onPress={() => void pedirEliminar()}>
            Eliminar mi cuenta
          </Enlace>
          <Texto nivel="datoPie" tono="2" alineacion="center">{`Clover ${version}`}</Texto>
        </View>
        <LineaResponsable />
      </Desplazable>

      <HojaLugar visible={lugar} onCerrar={() => setLugar(false)} />
      <HojaContacto
        cual={contacto}
        porConfirmar={comprador.celularPorConfirmar}
        onCerrar={() => setContacto(null)}
        onListo={(persona) => {
          carga.actualizar((d) => ({ ...d, comprador: persona }));
          setSesion(persona);
          avisar("Guardamos el cambio.");
        }}
      />
      <Dialogo
        visible={dialogo === "sesion"}
        titulo="¿Cerrar sesión?"
        texto="Tus boletos siguen a tu nombre. Para verlos, vuelves a ingresar con tu celular o tu correo."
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
          peligro: true,
          onPress: () => {
            if (confirmacion.trim() !== "ELIMINAR") return setErrorConfirmacion("Escribe ELIMINAR para confirmar.");
            void eliminar();
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setDialogo("nada") }}
      >
        <Campo
          etiqueta="Escribe ELIMINAR para confirmar"
          value={confirmacion}
          onChangeText={(t) => {
            setConfirmacion(t);
            setErrorConfirmacion(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          error={errorConfirmacion}
        />
      </Dialogo>
    </Pantalla>
  );
}
