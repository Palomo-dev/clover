/** Enlace de un grupo (`goclover.app/g/<código>`): qué grupo es, sus reglas y pedir entrar. */
import { cantidad } from "@clover/datos-compradores";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { View } from "react-native";
import { codigoError, useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Icono, Texto } from "@/locales";
import { espacio } from "@/tema";
import { AvatarGrupo, useEntrarAGrupo } from "./gente-comun";
import { Aparte, Centrado, Esperando, MarcoCuenta, NoCargo, NotaIcono } from "./piezas";

export default function PantallaGrupoEnlace() {
  const { codigo = "" } = useLocalSearchParams<{ codigo: string }>();
  const { sesion, cargandoSesion, setDespuesDeIngresar } = useApp();
  const c = useCarga((r) => r.grupoPorEnlace(codigo), [codigo, sesion?.id]);
  const entradas = useEntrarAGrupo();
  const ingresar = () => {
    setDespuesDeIngresar(`/g/${encodeURIComponent(codigo)}`);
    router.push("/ingreso");
  };

  if (c.estado === "cargando" || cargandoSesion)
    return (
      <MarcoCuenta titulo="Grupo" respaldo="/mensajes">
        <Esperando etiqueta="Cargando el grupo" altos={[96, 40, 96]} />
      </MarcoCuenta>
    );
  if (c.estado === "error") {
    const yaNoSirve = codigoError(c.error) === "no_encontrado";
    return (
      <MarcoCuenta centrada respaldo="/mensajes">
        {yaNoSirve ? (
          <Centrado icono="enlace" titulo="Este enlace ya no sirve" texto="Venció, el grupo se cerró o quien administra cambió el enlace. Pide uno nuevo." acciones={[{ texto: "Ver otros grupos", onPress: () => router.replace("/comunidad") }]} />
        ) : !sesion && codigoError(c.error) === "sin_sesion" ? (
          <Centrado icono="usuarios" titulo="Te invitaron a un grupo" texto="Ingresa para ver el grupo y pedir entrar." acciones={[{ texto: "Ingresar", onPress: ingresar }]} />
        ) : (
          <NoCargo titulo="No cargó el grupo" onReintentar={c.reintentar} />
        )}
      </MarcoCuenta>
    );
  }

  const g = c.datos;
  const estado = entradas.estadoDe(g);
  const ocupado = entradas.ocupado === g.id;
  const ir = () => router.replace(`/grupo/${encodeURIComponent(g.id)}` as Href);
  const pie = !sesion ? (
    <Boton bloque onPress={ingresar}>
      Ingresar para pedir entrar
    </Boton>
  ) : estado === "miembro" ? (
    <Boton bloque onPress={ir}>
      Ir al grupo
    </Boton>
  ) : estado === "solicitado" ? (
    <Boton bloque variante="secundario" cargando={ocupado} onPress={() => void entradas.retirar(g)}>
      Retirar solicitud
    </Boton>
  ) : (
    <>
      <Boton bloque cargando={ocupado} onPress={() => void entradas.entrar(g, codigo).then((r) => r === "miembro" && ir())}>
        {estado === "invitado" ? "Entrar al grupo" : "Pedir entrar"}
      </Boton>
      <Boton bloque variante="texto" onPress={() => (router.canGoBack() ? router.back() : router.replace("/mensajes"))}>
        Ahora no
      </Boton>
    </>
  );
  return (
    <MarcoCuenta titulo="Grupo" respaldo="/mensajes" pie={pie} testID="grupo-enlace">
      <View style={{ gap: espacio[4], paddingTop: espacio[4] }}>
        <AvatarGrupo categoria={g.categoria} foto={g.foto} tamano={96} />
        <View style={{ gap: espacio[1] }}>
          <Texto nivel="h1">{g.nombre}</Texto>
          <Texto nivel="pieFuerte" tono="verde">
            {[cantidad(g.cantidadMiembros, "miembro"), g.categoria].filter(Boolean).join(" · ")}
          </Texto>
        </View>
        {g.descripcion ? <Texto>{g.descripcion}</Texto> : null}
      </View>
      <NotaIcono icono="info">{g.reglas ?? "Nada de ventas por fuera de Clover, teléfonos ni enlaces de pago."}</NotaIcono>
      {sesion && estado === "solicitado" ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: espacio[2] }}>
          <Icono nombre="reloj" tamano={20} />
          <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
            Ya pediste entrar. Quien administra el grupo decide.
          </Texto>
        </View>
      ) : null}
      {sesion && estado === "fuera" ? <Aparte>Quien administra el grupo ve tu alias y decide si entras.</Aparte> : null}
    </MarcoCuenta>
  );
}
