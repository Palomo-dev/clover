/**
 * Raíz de la pestaña Perfil (sin código): quién eres en Clover, «Ver mi perfil público» y todo lo demás en tres
 * grupos: tu perfil, la atención a quienes te compran y tu cuenta. `?variante=` pendiente · cargando · error.
 */
import { InsigniaVerificado } from "@clover/ui-movil";
import { formatearCantidad, type Rifador } from "@clover/datos-rifadores";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useAlVolver } from "@/datos/alVolver";
import { olvidarSesionApi } from "@/datos/api";
import { olvidarFotos, useFotoPerfil } from "@/datos/fotos";
import { bandeja } from "@/flujos/f7/estado-bandeja";
import { descartarBorradorVideo } from "@/estado/borradorVideo";
import { borrarActas } from "@/flujos/f6/borradorActa";
import { useCarga, useRepositorio, useUltimos } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { nombreIdioma, useIdiomaApp } from "@/idiomas";
import { Avatar, Boton, Dialogo, ErrorCarga, Esqueleto, Fila, Grupo, LineaResponsable, Pantalla, Seccion, Texto, type NombreIcono } from "@/locales";
import { espacio } from "@/tema";
import { reiniciarAlta } from "@/flujos/f4/estado";
import { reiniciarF5 } from "@/flujos/f5/almacen";
import { paraAvatar } from "@/flujos/f7/perfil";

interface FilaPerfil {
  titulo: string;
  detalle?: string;
  icono: NombreIcono;
  ruta: string;
}

const ESTADO_VERIFICACION: Record<string, string> = {
  "En revisión manual": "Te avisamos apenas haya respuesta",
  Rechazada: "Hay algo por corregir",
};

const plural = (n: number, uno: string, varios: string) => `${formatearCantidad(n)} ${n === 1 ? uno : varios}`;

export default function Perfil() {
  const { setAltaHecha } = useApp();
  const repo = useRepositorio();
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const [saliendo, setSaliendo] = useState(variante === "salir");
  const rifador = useCarga((r) => r.obtenerRifador());
  // Los detalles de las filas son de apoyo: si fallan, la fila sale sin ellos.
  const cuentas = useCarga(async (r) => {
    const [videos, grupos, rifas, pais] = await Promise.all([
      r.listarVideos().catch(() => null),
      r.listarGrupos().catch(() => null),
      r.listarRifas().catch(() => null),
      Promise.all([r.listarPaises(), r.obtenerPreferenciasRegion()]).then(
        ([paises, region]) => paises.find((p) => p.codigo === region.pais)?.nombre,
        () => undefined,
      ),
    ]);
    const enVenta = rifas?.filter((x) => x.estado === "En venta") ?? [];
    const automaticas = rifas ? (await Promise.all(enVenta.map((x) => r.obtenerAutomaticas(x.id).catch(() => null)))).filter((x) => x?.activa).length : null;
    return { videos, grupos, automaticas, pais };
  });
  useAlVolver(() => {
    rifador.recargar();
    cuentas.recargar();
  });
  const idioma = useIdiomaApp();
  const leido = useUltimos(rifador.datos);
  const pendiente = variante === "pendiente" && repo.origen === "ejemplo";
  const datos: Rifador | null = !leido || variante === "cargando" ? null : pendiente ? { ...leido, verificado: false, rifasRealizadas: 0, premiosEntregados: 0 } : leido;
  const foto = useFotoPerfil(datos?.fotoRef);
  const apoyo = useUltimos(cuentas.datos);

  const cerrarSesion = () => {
    setSaliendo(false);
    // El servidor la anula si hay conexión; el token de este celular se borra siempre.
    // Ninguna firma ni foto de un acta a medias se queda en el celular.
    borrarActas();
    descartarBorradorVideo();
    void repo.cerrarSesion().catch(() => undefined);
    olvidarFotos();
    bandeja.olvidar();
    if (repo.origen === "api") olvidarSesionApi();
    reiniciarAlta();
    reiniciarF5();
    setAltaHecha(false);
    router.replace("/alta/bienvenida");
  };

  if (variante === "error" || (rifador.estado === "error" && !leido)) {
    return (
      <Pantalla cabecera={{ titulo: "Perfil", grande: true }}>
        <ErrorCarga titulo="No pudimos cargar tu perfil" onReintentar={rifador.reintentar} />
      </Pantalla>
    );
  }

  const { videos, grupos, automaticas, pais } = pendiente ? { videos: [], grupos: [], automaticas: 0, pais: apoyo?.pais } : (apoyo ?? { videos: null, grupos: null, automaticas: null, pais: undefined });
  const sinVerificar = datos !== null && !datos.verificado;
  const enRevision = videos?.filter((v) => v.estado === "En revisión").length ?? 0;
  const cuenta = datos?.cuentaBancaria;

  const secciones: { titulo: string; filas: FilaPerfil[] }[] = [
    {
      titulo: "Tu perfil",
      filas: [
        { titulo: "Perfil público", detalle: "Foto, nombre y descripción", icono: "perfil", ruta: "/cuenta/perfil-publico" },
        {
          titulo: "Mis videos",
          detalle: sinVerificar && !videos?.length ? "Podrás subirlos cuando te verifiquemos" : videos ? [plural(videos.length, "video", "videos"), enRevision ? `${formatearCantidad(enRevision)} en revisión` : ""].filter(Boolean).join(" · ") : undefined,
          icono: "video",
          ruta: "/videos",
        },
      ],
    },
    {
      titulo: "Atención",
      filas: [
        { titulo: "Respuestas automáticas", detalle: automaticas === null ? undefined : automaticas === 0 ? "Sin configurar" : `Encendidas para ${plural(automaticas, "rifa", "rifas")}`, icono: "automatica", ruta: "/cuenta/respuestas-automaticas" },
        { titulo: "Grupos", detalle: grupos ? (grupos.length ? plural(grupos.length, "grupo", "grupos") : "Crea el primero") : undefined, icono: "usuarios", ruta: "/cuenta/grupos" },
      ],
    },
    {
      titulo: "Tu cuenta",
      filas: [
        { titulo: "Historial y documentos", detalle: datos ? (datos.rifasRealizadas ? plural(datos.rifasRealizadas, "rifa realizada", "rifas realizadas") : "Aún sin rifas terminadas") : undefined, icono: "historial", ruta: "/cuenta/historial" },
        { titulo: "Datos bancarios", detalle: cuenta ? `${cuenta.banco} · termina en ${cuenta.terminaEn}` : undefined, icono: "banco", ruta: "/cuenta/datos-bancarios" },
        { titulo: "Notificaciones", icono: "notificaciones", ruta: "/cuenta/notificaciones" },
        { titulo: "Idioma y país", detalle: [nombreIdioma(idioma), pais].filter(Boolean).join(" · "), icono: "ubicacion", ruta: "/cuenta/idioma" },
        { titulo: "Soporte", icono: "info", ruta: "/cuenta/historial?segmento=soporte" },
      ],
    },
  ];

  return (
    <Pantalla
      cabecera={{ titulo: "Perfil", grande: true }}
      contenidoStyle={{ gap: 28 }}
      encima={
        <Dialogo
          visible={saliendo}
          titulo="¿Cerrar sesión?"
          texto="Tus rifas siguen en venta. Vuelves a entrar con tu correo."
          confirmar={{ texto: "Cerrar sesión", peligro: true, onPress: cerrarSesion }}
          cancelar={{ texto: "Seguir aquí", onPress: () => setSaliendo(false) }}
        />
      }
    >
      <View style={{ gap: 18 }}>
        {datos ? (
          <View style={{ flexDirection: "row", gap: espacio[4], alignItems: "center" }}>
            <Avatar nombre={paraAvatar(datos.nombre)} tamano={72} imagen={foto} />
            <View style={{ flex: 1 }}>
              <Texto nivel="h2">{datos.nombre}</Texto>
              {datos.verificado ? (
                <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
                  <InsigniaVerificado tamano={16} decorativo />
                  <Texto nivel="pieFuerte" tono="verde">
                    Rifador verificado
                  </Texto>
                </View>
              ) : null}
              <Texto nivel="pie" tono="secundario">
                {datos.ciudad ? `${datos.ciudad} · ` : ""}En Clover desde {datos.enCloverDesde.split("-").reverse().join("/")}
              </Texto>
            </View>
          </View>
        ) : (
          <View accessible accessibilityLabel="Cargando tu perfil" style={{ flexDirection: "row", gap: espacio[4], alignItems: "center" }}>
            <Esqueleto ancho={72} alto={72} />
            <View style={{ flex: 1, gap: espacio[2] }}>
              <Esqueleto ancho="80%" alto={20} />
              <Esqueleto ancho="50%" alto={12} />
            </View>
          </View>
        )}
        {sinVerificar ? (
          <Grupo>
            <Fila icono="reloj" titulo="Verificación pendiente" detalle={ESTADO_VERIFICACION[datos.verificacion?.estado ?? ""] ?? "Mira qué te falta"} onPress={() => router.push("/alta/estado")} />
          </Grupo>
        ) : (
        <Boton texto="Ver mi perfil público" variante="secundario" onPress={() => router.push({ pathname: "/cuenta/perfil-publico", params: { variante: "completa" } })} bloque />
        )}
      </View>

      {secciones.map((s) => (
        <Seccion key={s.titulo} titulo={s.titulo}>
          <Grupo>
            {s.filas.map((f) => (
              <Fila key={f.titulo} titulo={f.titulo} detalle={f.detalle} icono={f.icono} onPress={() => router.push(f.ruta as Href)} />
            ))}
          </Grupo>
        </Seccion>
      ))}

      <View style={{ gap: espacio[5] }}>
        <Boton texto="Cerrar sesión" variante="secundario" bloque onPress={() => setSaliendo(true)} />
        <LineaResponsable />
      </View>
    </Pantalla>
  );
}
