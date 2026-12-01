/** C22 · Perfil de otro comprador. Solo lo que esa persona decidió mostrar; escribirle, seguirla o bloquearla. */
import { type PerfilComprador, type Privacidad } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { codigoError, useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Cabecera, Casilla, Dialogo, Esqueleto, Estado, Pantalla, Texto } from "@/locales";
import { espacio, margen } from "@/tema";
import { alternar, useEstadoF3 } from "./comun/estadoLocal";
import { CabeceraPerfil, ContenidoPublico } from "./comun/perfil";
import { MenuHoja } from "./comun/piezas";

interface DatosC22 {
  perfil: PerfilComprador;
  privacidad: Privacidad | null;
}

export default function C22OtroComprador() {
  const { id = "andres-m" } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const { avisar } = useApp();
  const { compradoresSeguidos } = useEstadoF3();
  const carga = useCarga<DatosC22>(async (r) => {
    const [perfil, privacidad] = await Promise.all([r.perfilComprador(id), r.privacidad().catch(() => null)]);
    return { perfil, privacidad };
  }, [id]);
  const [menu, setMenu] = useState(false);
  const [bloquear, setBloquear] = useState(false);
  const [reportarTambien, setReportarTambien] = useState(false);
  const [desbloquear, setDesbloquear] = useState(false);
  const [conTitulo, setConTitulo] = useState(false);

  const volver = router.canGoBack() ? () => router.back() : undefined;

  if (carga.estado === "cargando") {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera onAtras={volver} />
        <View style={{ paddingHorizontal: margen, gap: espacio[4] }} accessibilityRole="progressbar" accessibilityLabel="Cargando perfil">
          <Esqueleto alto={88} ancho={88} style={{ borderRadius: 44 }} />
          <Esqueleto alto={24} ancho="40%" />
          <Esqueleto alto={48} style={{ borderRadius: 24 }} />
          <Esqueleto alto={48} style={{ borderRadius: 24 }} />
        </View>
      </Pantalla>
    );
  }
  if (carga.estado === "error") {
    const noExiste = codigoError(carga.error) === "no_encontrado";
    return (
      <Pantalla sinZonaInferior>
        <Cabecera onAtras={volver} />
        {noExiste ? (
          <Estado icono="perfil" titulo="Este perfil ya no está disponible." />
        ) : (
          <Estado icono="error-circulo" titulo="No pudimos cargar este perfil." accion={{ texto: "Reintentar", onPress: carga.reintentar }} />
        )}
      </Pantalla>
    );
  }

  const { perfil, privacidad } = carga.datos;
  const alias = perfil.alias;
  const bloqueado = privacidad?.bloqueados.some((b) => b.id === id) ?? false;
  const sigue = compradoresSeguidos.includes(id);
  const conFoto = Boolean(perfil.intereses && perfil.intereses.length > 0);

  const escribirle = async () => {
    try {
      const conv = (await repo.conversaciones()).find((c) => c.contraparteId === id && c.tipo === "comprador");
      if (conv) router.push(`/chat/${conv.id}`);
      else router.push({ pathname: "/chat/[id]", params: { id: "nuevo", con: id } });
    } catch {
      avisar("No pudimos abrir la conversación. Intenta de nuevo.");
    }
  };

  const cambiarBloqueo = async (valor: boolean) => {
    try {
      if (valor) await repo.bloquear(id);
      else await repo.desbloquear(id);
      carga.actualizar((d) => {
        if (!d.privacidad) return d;
        const bloqueados = valor ? [...d.privacidad.bloqueados, { id, alias }] : d.privacidad.bloqueados.filter((b) => b.id !== id);
        return { ...d, privacidad: { ...d.privacidad, bloqueados } };
      });
      avisar(valor ? `Bloqueaste a ${alias}.` : `Desbloqueaste a ${alias}.`);
      if (valor && reportarTambien) router.push({ pathname: "/reportar", params: { tipo: "perfil", id } });
    } catch {
      avisar("No pudimos hacerlo. Intenta de nuevo.");
    }
  };

  const seguir = (valor: boolean) => {
    alternar("compradoresSeguidos", id, valor);
    if (valor) avisar(`Ahora sigues a ${alias}`);
  };

  return (
    <Pantalla sinZonaInferior>
      <Cabecera onAtras={volver} titulo={conTitulo ? alias : undefined} acciones={<BotonIcono icono="mas-opciones" etiqueta="Más opciones" onPress={() => setMenu(true)} />} />
      <ScrollView
        onScroll={(e) => setConTitulo(e.nativeEvent.contentOffset.y > 100)}
        scrollEventThrottle={32}
        contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: espacio[6], gap: espacio[5] }}
      >
        <CabeceraPerfil perfil={perfil} gris={bloqueado} />
        {bloqueado ? (
          <View style={{ gap: espacio[3] }} accessibilityLiveRegion="polite">
            <Texto>{`Bloqueaste a ${alias}. No puede escribirte ni ver tu perfil.`}</Texto>
            <Boton variante="secundario" bloque onPress={() => setDesbloquear(true)}>
              Desbloquear
            </Boton>
          </View>
        ) : (
          <>
            <ContenidoPublico perfil={perfil} conFoto={conFoto} />
            <View style={{ gap: espacio[2] }}>
              {perfil.aceptaMensajes ? (
                <Boton bloque onPress={() => void escribirle()}>
                  Escribirle
                </Boton>
              ) : (
                <Texto>{`${alias} solo recibe mensajes de personas que sigue.`}</Texto>
              )}
              {sigue ? (
                <Boton bloque variante="secundario" icono="siguiendo" onPress={() => seguir(false)}>
                  Siguiendo
                </Boton>
              ) : (
                <Boton bloque variante="secundario" onPress={() => seguir(true)}>
                  Seguir
                </Boton>
              )}
              <View style={{ flexDirection: "row", justifyContent: "center", gap: espacio[2] }}>
                <Boton variante="texto" icono="bloquear" onPress={() => setBloquear(true)}>
                  Bloquear
                </Boton>
                <Boton variante="texto" icono="reportar" onPress={() => router.push({ pathname: "/reportar", params: { tipo: "perfil", id } })}>
                  Reportar
                </Boton>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        opciones={[
          { texto: "Reportar perfil", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "perfil", id } }) },
          bloqueado ? { texto: "Desbloquear", icono: "bloquear", onPress: () => setDesbloquear(true) } : { texto: "Bloquear", icono: "bloquear", onPress: () => setBloquear(true) },
        ]}
      />
      <Dialogo
        visible={bloquear}
        titulo={`¿Bloquear a ${alias}?`}
        texto="No podrá escribirte, ver tu perfil ni invitarte a grupos. No le avisamos."
        confirmar={{
          texto: "Bloquear",
          onPress: () => {
            setBloquear(false);
            void cambiarBloqueo(true);
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setBloquear(false) }}
      >
        <Casilla marcada={reportarTambien} onCambio={setReportarTambien}>
          Reportar también este perfil
        </Casilla>
      </Dialogo>
      <Dialogo
        visible={desbloquear}
        titulo={`¿Desbloquear a ${alias}?`}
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
