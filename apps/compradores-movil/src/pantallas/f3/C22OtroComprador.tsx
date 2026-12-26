/** C22 · Perfil de otro comprador. Solo lo que esa persona decidió mostrar; escribirle, seguirla o bloquearla. */
import { type PerfilComprador, type Privacidad } from "@clover/datos-compradores";
import { router, useCanGoBack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { codigoError, useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, BotonIcono, Cabecera, Casilla, Desplazable, Dialogo, ErrorCarga, Esqueleto, Estado, Pantalla, Texto } from "@/locales";
import { espacio, margen } from "@/tema";
import { HojaInvitarAGrupo } from "@/pantallas/cuenta/HojaInvitar";
import { NotaIcono } from "@/pantallas/cuenta/piezas";
import { iniciales } from "./comun/datos";
import { CabeceraPerfil, ContenidoPublico, cifrasDePerfil } from "./comun/perfil";
import { Cifras, MenuHoja } from "./comun/piezas";

interface DatosC22 {
  perfil: PerfilComprador;
  privacidad: Privacidad | null;
}

export default function C22OtroComprador() {
  const { id: idDeRuta = "andres-m" } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const { avisar, conCuenta } = useApp();
  const hayAtras = useCanGoBack();
  const carga = useCarga<DatosC22>(async (r) => {
    const [perfil, privacidad] = await Promise.all([r.perfilComprador(idDeRuta), r.privacidad().catch(() => null)]);
    return { perfil, privacidad };
  }, [idDeRuta]);
  const [menu, setMenu] = useState(false);
  const [bloquear, setBloquear] = useState(false);
  const [reportarTambien, setReportarTambien] = useState(false);
  const [desbloquear, setDesbloquear] = useState(false);
  const [dejar, setDejar] = useState(false);
  const [invitar, setInvitar] = useState(false);

  const volver = hayAtras ? () => router.back() : undefined;

  if (carga.estado === "cargando") {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera onAtras={volver} />
        <View style={{ paddingHorizontal: margen, gap: espacio[4] }} accessibilityRole="progressbar" accessibilityLabel="Cargando perfil">
          <Esqueleto alto={72} ancho={72} style={{ borderRadius: 36 }} />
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
          <Estado icono="perfil" titulo="Este perfil ya no está" texto="La persona cerró su cuenta o cambió su alias." />
        ) : (
          <ErrorCarga onReintentar={carga.reintentar} />
        )}
      </Pantalla>
    );
  }

  const { perfil, privacidad } = carga.datos;
  /* La ruta puede traer el alias (desde un grupo): aquí se usa siempre el id. */
  const { id, alias } = perfil;
  const bloqueado = privacidad?.bloqueados.some((b) => b.id === id) ?? false;
  const sigue = perfil.loSigo ?? false;
  const amigos = sigue && (perfil.meSigue ?? false);
  const cifras = cifrasDePerfil(perfil);
  const conFoto = Boolean(perfil.intereses && perfil.intereses.length > 0);

  const escribirle = async () => {
    try {
      const conv = (await repo.conversaciones()).find((c) => c.contraparteId === id && c.tipo === "comprador" && c.solicitud !== "recibida");
      if (conv) router.push(`/chat/${conv.id}`);
      else router.push({ pathname: "/chat/[id]", params: { id: "nuevo", con: id } });
    } catch {
      avisar("No pudimos abrir la conversación. Intenta de nuevo.", "falla");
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
      avisar("No pudimos hacerlo. Intenta de nuevo.", "falla");
    }
  };

  const seguir = async (valor: boolean) => {
    const poner = (loSigo: boolean) => carga.actualizar((d) => ({ ...d, perfil: { ...d.perfil, loSigo } }));
    poner(valor);
    try {
      await repo.seguir(id, valor);
      if (valor) avisar(perfil.meSigue ? `Ahora ${alias} y tú son amigos.` : `Ahora sigues a ${alias}`);
    } catch {
      poner(!valor);
      avisar("No pudimos hacerlo. Intenta de nuevo.", "falla");
    }
  };

  return (
    <Pantalla sinZonaInferior>
      <Cabecera onAtras={volver} acciones={<BotonIcono variante="relleno" icono="mas-opciones" etiqueta="Más opciones" onPress={() => setMenu(true)} />} />
      <Desplazable>
        <View style={{ gap: espacio[4] }}>
          <CabeceraPerfil iniciales={iniciales(alias)} nombre={alias} detalle={perfil.ciudad} foto={perfil.foto} gris={bloqueado} />
          {bloqueado || cifras.length === 0 ? null : <Cifras cifras={cifras} />}
        </View>
        {bloqueado ? (
          <View style={{ gap: espacio[4] }} accessibilityLiveRegion="polite">
            <Aviso icono="bloquear">{`Bloqueaste a ${alias}. No puede escribirte ni ver tu perfil.`}</Aviso>
            <Boton variante="secundario" bloque onPress={() => setDesbloquear(true)}>
              Desbloquear
            </Boton>
          </View>
        ) : (
          <>
            <View style={{ gap: espacio[3] }}>
              <View style={{ flexDirection: "row", gap: espacio[2] }}>
                {sigue && perfil.aceptaMensajes ? (
                  <Boton style={{ flex: 1, paddingHorizontal: espacio[3] }} icono="mensajes" onPress={() => conCuenta(`Es para escribirle a ${alias} y ver su respuesta.`, () => void escribirle())}>
                    Escribirle
                  </Boton>
                ) : null}
                {sigue ? (
                  <Boton style={{ flex: 1, paddingHorizontal: espacio[3] }} variante="secundario" icono="siguiendo" etiqueta={`${amigos ? "Amigos" : "Siguiendo"}. Dejar de seguir a ${alias}`} onPress={() => setDejar(true)}>
                    {amigos ? "Amigos" : "Siguiendo"}
                  </Boton>
                ) : (
                  <Boton style={{ flex: perfil.meSigue ? 1.4 : 1, paddingHorizontal: espacio[3] }} icono={perfil.meSigue ? undefined : "seguir"} onPress={() => void seguir(true)}>
                    {perfil.meSigue ? "Seguir también" : "Seguir"}
                  </Boton>
                )}
                {!sigue && perfil.aceptaMensajes ? (
                  <Boton style={{ flex: 1, paddingHorizontal: espacio[3] }} variante="secundario" onPress={() => conCuenta(`Es para escribirle a ${alias} y ver su respuesta.`, () => void escribirle())}>
                    Escribirle
                  </Boton>
                ) : null}
                {perfil.aceptaMensajes ? <View style={{ alignSelf: "center" }}><BotonIcono variante="relleno" icono="usuarios" etiqueta={`Invitar a ${alias} a un grupo`} onPress={() => conCuenta(`Es para invitar a ${alias} a un grupo.`, () => setInvitar(true))} /></View> : null}
              </View>
              {perfil.aceptaMensajes && perfil.notaMensajes ? (
                <Texto nivel="rotulo" tono="2">
                  {perfil.notaMensajes}
                </Texto>
              ) : null}
              {perfil.aceptaMensajes ? null : (
                <Aviso icono="candado" titulo="Prefiere la reserva">
                  {perfil.notaMensajes ?? `${alias} solo recibe mensajes de quien sigue.`}
                </Aviso>
              )}
            </View>
            {perfil.enComun ? <NotaIcono menta icono="usuarios">{perfil.enComun}</NotaIcono> : null}
            <ContenidoPublico perfil={perfil} conFoto={conFoto} />
          </>
        )}
      </Desplazable>

      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        titulo={alias}
        opciones={[
          { texto: "Reportar perfil", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "perfil", id } }) },
          bloqueado ? { texto: "Desbloquear", icono: "bloquear", onPress: () => setDesbloquear(true) } : { texto: "Bloquear", detalle: "No podrá escribirte ni ver tu perfil", icono: "bloquear", onPress: () => conCuenta(`Es para bloquear a ${alias}.`, () => setBloquear(true)) },
        ]}
      />
      <Dialogo
        visible={bloquear}
        titulo={`¿Bloquear a ${alias}?`}
        texto="No podrá escribirte, ver tu perfil ni invitarte a grupos. No le avisamos."
        confirmar={{
          texto: "Bloquear",
          peligro: true,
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
      <HojaInvitarAGrupo visible={invitar} onCerrar={() => setInvitar(false)} persona={{ id, alias }} yaEsta={(perfil.grupos ?? []).filter((g) => g.tuTambien).map((g) => g.id)} />
      <Dialogo
        visible={dejar}
        titulo={`¿Dejar de seguir a ${alias}?`}
        texto="Si te escribe, le llega como solicitud. No le avisamos."
        confirmar={{
          texto: "Dejar de seguir",
          onPress: () => {
            setDejar(false);
            void seguir(false);
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setDejar(false) }}
      />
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
