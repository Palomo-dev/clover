/** C23 · Privacidad. Qué se ve del perfil, quién puede escribir y a quién tiene bloqueado Laura. */
import { type Privacidad, type Visibilidad } from "@clover/datos-compradores";
import { router, useNavigation } from "expo-router";
import { volverAtras } from "@/navegacion/volver";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Cabecera, Dialogo, Esqueleto, Estado, Interruptor, Pantalla, Texto, useAtrasAndroid, useTema } from "@/locales";
import { espacio, margen } from "@/tema";
import { iniciales } from "./comun/datos";
import { AvatarF3, BotonOpcion, Nota, PieSobrePestanas } from "./comun/piezas";

type Preferencias = Omit<Privacidad, "bloqueados">;

const OPCIONES_ESCRIBIR: { valor: Visibilidad; texto: string }[] = [
  { valor: "todos", texto: "Todos" },
  { valor: "seguidos", texto: "Personas que sigo" },
  { valor: "nadie", texto: "Nadie" },
];

function iguales(a: Preferencias, b: Preferencias): boolean {
  return (
    a.perfilVisible === b.perfilVisible &&
    a.mostrarFoto === b.mostrarFoto &&
    a.mostrarIntereses === b.mostrarIntereses &&
    a.mostrarPremios === b.mostrarPremios &&
    a.mostrarSiguiendo === b.mostrarSiguiendo &&
    a.quienPuedeEscribir === b.quienPuedeEscribir
  );
}

export default function C23Privacidad() {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const tema = useTema();
  const navigation = useNavigation();
  const carga = useCarga((r) => r.privacidad(), []);
  const [editado, setEditado] = useState<Preferencias | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState(false);
  const [salir, setSalir] = useState(false);
  const [aDesbloquear, setADesbloquear] = useState<{ id: string; alias: string } | null>(null);
  const permitirSalida = useRef(false);

  const guardado = carga.datos ?? null;
  const actual: Preferencias | null = editado ?? guardado;
  const cambios = Boolean(guardado && editado && !iguales(guardado, editado));

  const volver = () => {
    if (cambios) return setSalir(true);
    if (router.canGoBack()) router.back();
  };
  useAtrasAndroid(() => {
    if (!cambios) return false;
    setSalir(true);
    return true;
  });
  // Gesto de volver (iOS) o atrás del navegador con cambios: pregunta antes de salir.
  useEffect(() => {
    const nav = navigation as unknown as { addListener: (evento: "beforeRemove", f: (e: { preventDefault: () => void }) => void) => () => void };
    const sub = nav.addListener("beforeRemove", (e) => {
      if (!cambios || permitirSalida.current) return;
      e.preventDefault();
      setSalir(true);
    });
    return sub;
  }, [navigation, cambios]);

  const cambiar = (parcial: Partial<Preferencias>) => {
    if (!actual) return;
    setEditado({ ...actual, ...parcial });
    setErrorGuardar(false);
  };

  const guardar = async () => {
    if (!guardado || !editado) return;
    setGuardando(true);
    setErrorGuardar(false);
    try {
      const nuevo: Privacidad = { ...editado, bloqueados: guardado.bloqueados };
      await repo.guardarPrivacidad(nuevo);
      carga.actualizar(() => nuevo);
      setEditado(null);
      avisar("Guardamos tus cambios.");
    } catch {
      setErrorGuardar(true);
    } finally {
      setGuardando(false);
    }
  };

  const desbloquear = async (b: { id: string; alias: string }) => {
    try {
      await repo.desbloquear(b.id);
      carga.actualizar((p) => ({ ...p, bloqueados: p.bloqueados.filter((x) => x.id !== b.id) }));
      avisar(`Desbloqueaste a ${b.alias}.`);
    } catch {
      avisar("No pudimos hacerlo. Intenta de nuevo.");
    }
  };

  if (carga.estado === "cargando" || !actual || !guardado) {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera titulo="Privacidad" onAtras={() => volverAtras("/perfil")} />
        {carga.estado === "error" ? (
          <Estado icono="error-circulo" titulo="No pudimos cargar tu privacidad." accion={{ texto: "Reintentar", onPress: carga.reintentar }} />
        ) : (
          <View style={{ paddingHorizontal: margen, gap: espacio[6] }} accessibilityRole="progressbar" accessibilityLabel="Cargando tu privacidad">
            {[0, 1, 2].map((i) => (
              <View key={i} style={{ gap: espacio[3] }}>
                <Esqueleto alto={24} ancho="60%" />
                <Esqueleto alto={48} />
                <Esqueleto alto={48} />
              </View>
            ))}
          </View>
        )}
      </Pantalla>
    );
  }

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Privacidad" onAtras={volver} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: espacio[6], gap: espacio[6] }}>
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="h3" accessibilityRole="header">
            Qué se ve en tu perfil
          </Texto>
          <View style={{ borderTopWidth: 1, borderTopColor: tema.linea }}>
            <FilaInterruptor etiqueta="Alias" detalle="Siempre visible" activo onCambio={() => undefined} deshabilitado />
            <FilaInterruptor etiqueta="Foto" activo={actual.mostrarFoto} onCambio={(v) => cambiar({ mostrarFoto: v })} />
            <FilaInterruptor etiqueta="Intereses" activo={actual.mostrarIntereses} onCambio={(v) => cambiar({ mostrarIntereses: v })} />
            <FilaInterruptor etiqueta="A quién sigues" activo={actual.mostrarSiguiendo} onCambio={(v) => cambiar({ mostrarSiguiendo: v })} />
            <FilaInterruptor
              etiqueta="Premios ganados"
              detalle="Muestra la rifa y el número, nunca el valor que cobraste ni tus datos."
              activo={actual.mostrarPremios}
              onCambio={(v) => cambiar({ mostrarPremios: v })}
            />
          </View>
          <Nota>Tu nombre, documento, celular, correo y boletos nunca se muestran a otros compradores.</Nota>
        </View>

        <View style={{ gap: espacio[2] }} accessibilityRole="radiogroup" accessibilityLabel="Quién puede escribirte">
          <Texto nivel="h3" accessibilityRole="header">
            Quién puede escribirte
          </Texto>
          {OPCIONES_ESCRIBIR.map((o) => (
            <BotonOpcion key={o.valor} texto={o.texto} elegido={actual.quienPuedeEscribir === o.valor} onPress={() => cambiar({ quienPuedeEscribir: o.valor })} />
          ))}
          <Texto nivel="pie" tono="2">
            No cambia los canales de tus rifas, los grupos en los que ya estás ni los avisos de Clover. Las invitaciones a grupos siguen esta misma regla.
          </Texto>
        </View>

        <View style={{ gap: espacio[2] }}>
          <Texto nivel="h3" accessibilityRole="header">{`Bloqueados · ${guardado.bloqueados.length}`}</Texto>
          {guardado.bloqueados.length === 0 ? (
            <Texto tono="2">No has bloqueado a nadie.</Texto>
          ) : (
            guardado.bloqueados.map((b) => (
              <View key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56, borderBottomWidth: 1, borderBottomColor: tema.linea }}>
                <AvatarF3 iniciales={iniciales(b.alias)} tamano={40} />
                <Texto style={{ flex: 1 }}>{b.alias}</Texto>
                <Boton variante="texto" etiqueta={`Desbloquear a ${b.alias}`} onPress={() => setADesbloquear(b)}>
                  Desbloquear
                </Boton>
              </View>
            ))
          )}
          <Texto nivel="pie" tono="2">
            Las personas bloqueadas no pueden escribirte, ver tu perfil ni invitarte a grupos. No les avisamos.
          </Texto>
        </View>
        {errorGuardar ? <Aviso tono="alerta">No pudimos guardar tus cambios. Revisa tu conexión e intenta de nuevo.</Aviso> : null}
      </ScrollView>
      <PieSobrePestanas>
        <Boton bloque deshabilitado={!cambios} cargando={guardando} onPress={() => void guardar()}>
          {guardando ? "Guardando…" : "Guardar"}
        </Boton>
      </PieSobrePestanas>

      <Dialogo
        visible={salir}
        titulo="¿Salir sin guardar?"
        texto="Tus cambios de privacidad no se guardarán."
        confirmar={{
          texto: "Salir sin guardar",
          onPress: () => {
            setSalir(false);
            permitirSalida.current = true;
            setEditado(null);
            if (router.canGoBack()) router.back();
          },
        }}
        cancelar={{ texto: "Seguir editando", onPress: () => setSalir(false) }}
      />
      <Dialogo
        visible={aDesbloquear !== null}
        titulo={`¿Desbloquear a ${aDesbloquear?.alias ?? ""}?`}
        texto="Podrá volver a escribirte según lo que elegiste arriba."
        confirmar={{
          texto: "Desbloquear",
          onPress: () => {
            const b = aDesbloquear;
            setADesbloquear(null);
            if (b) void desbloquear(b);
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setADesbloquear(null) }}
      />
    </Pantalla>
  );
}

function FilaInterruptor(props: { etiqueta: string; detalle?: string; activo: boolean; onCambio: (v: boolean) => void; deshabilitado?: boolean }) {
  const tema = useTema();
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: tema.linea }}>
      <Interruptor {...props} />
    </View>
  );
}
