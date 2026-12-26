/** C23 · Privacidad. Qué se ve del perfil, quién puede escribir y a quién tiene bloqueado Laura. */
import { type Privacidad, type Visibilidad } from "@clover/datos-compradores";
import { router, useNavigation } from "expo-router";
import { volverAtras } from "@/navegacion/volver";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Cabecera, Desplazable, Dialogo, Dock, ErrorCarga, Esqueleto, Fila, Grupo, Icono, Interruptor, Pantalla, Seccion, Texto, useAtrasAndroid, useTema, type NombreIcono } from "@/locales";
import { FilaRadio } from "@/pantallas/cuenta/piezas";
import { espacio, margen } from "@/tema";
import { iniciales } from "./comun/datos";
import { AvatarF3, Nota } from "./comun/piezas";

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
    (a.mostrarGrupos ?? false) === (b.mostrarGrupos ?? false) &&
    (a.mostrarRifas ?? false) === (b.mostrarRifas ?? false) &&
    a.quienPuedeEscribir === b.quienPuedeEscribir
  );
}

export default function C23Privacidad() {
  const repo = useRepositorio();
  const { avisar } = useApp();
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
    if (!guardado || !editado) return false;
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
      return false;
    } finally {
      setGuardando(false);
    }
    return true;
  };

  const irse = () => {
    permitirSalida.current = true;
    if (router.canGoBack()) router.back();
  };

  const desbloquear = async (b: { id: string; alias: string }) => {
    try {
      await repo.desbloquear(b.id);
      carga.actualizar((p) => ({ ...p, bloqueados: p.bloqueados.filter((x) => x.id !== b.id) }));
      avisar(`Desbloqueaste a ${b.alias.replace(/\.$/, "")}.`);
    } catch {
      avisar("No pudimos hacerlo. Intenta de nuevo.", "falla");
    }
  };

  if (carga.estado === "cargando" || !actual || !guardado) {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera titulo="Privacidad" onAtras={() => volverAtras("/perfil")} />
        {carga.estado === "error" ? (
          <ErrorCarga onReintentar={carga.reintentar} />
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
      <Desplazable>
        <Seccion titulo="Qué ven otros compradores">
          <Grupo>
            <Fila icono="perfil" titulo="Alias" detalle="Siempre visible" derecha={<Icono nombre="candado" tamano={20} />} />
            <FilaInterruptor icono="imagen" etiqueta="Foto" activo={actual.mostrarFoto} onCambio={(v) => cambiar({ mostrarFoto: v })} />
            <FilaInterruptor icono="guardar" etiqueta="Intereses" activo={actual.mostrarIntereses} onCambio={(v) => cambiar({ mostrarIntereses: v })} />
            <FilaInterruptor icono="usuarios" etiqueta="Grupos" activo={actual.mostrarGrupos ?? false} onCambio={(v) => cambiar({ mostrarGrupos: v })} />
            <FilaInterruptor icono="boleto" etiqueta="Rifas en las que voy" detalle="Nunca tus números ni cuánto gastas" activo={actual.mostrarRifas ?? false} onCambio={(v) => cambiar({ mostrarRifas: v })} />
            <FilaInterruptor icono="seguir" etiqueta="A quién sigo" activo={actual.mostrarSiguiendo} onCambio={(v) => cambiar({ mostrarSiguiendo: v })} />
            <FilaInterruptor icono="ganador" etiqueta="Premios ganados" detalle="La rifa, nunca el valor" activo={actual.mostrarPremios} onCambio={(v) => cambiar({ mostrarPremios: v })} sinLinea />
          </Grupo>
          <Nota>Tu nombre, documento, celular, correo y lo que gastas nunca se muestran.</Nota>
        </Seccion>

        <Seccion titulo="Quién puede escribirte">
          <View accessibilityRole="radiogroup" accessibilityLabel="Quién puede escribirte">
            <Grupo>
              {OPCIONES_ESCRIBIR.map((o, i) => (
                <FilaRadio
                  key={o.valor}
                  texto={o.texto}
                  detalle={o.valor === "seguidos" ? "Los demás te mandan una solicitud y tú decides" : undefined}
                  elegida={actual.quienPuedeEscribir === o.valor}
                  onPress={() => cambiar({ quienPuedeEscribir: o.valor })}
                  linea={i < OPCIONES_ESCRIBIR.length - 1}
                />
              ))}
            </Grupo>
          </View>
          <Nota>Vale también para las invitaciones a grupos. Los canales de tus rifas, tus grupos y los avisos de Clover siguen igual.</Nota>
        </Seccion>

        <Seccion titulo="Lo que Clover aprende">
          <Grupo>
            <Fila icono="guardar" titulo="Lo que te gusta" detalle="Míralo, cámbialo o apágalo" linea={false} onPress={() => router.push("/gustos")} />
          </Grupo>
        </Seccion>

        <Seccion titulo={`Bloqueados · ${guardado.bloqueados.length}`}>
          {guardado.bloqueados.length === 0 ? (
            <Texto tono="2">No has bloqueado a nadie.</Texto>
          ) : (
            <Grupo>
              {guardado.bloqueados.map((b, i) => (
                <Fila
                  key={b.id}
                  titulo={b.alias}
                  detalle={b.desde}
                  izquierda={<AvatarF3 iniciales={iniciales(b.alias)} tamano={40} gris />}
                  linea={i < guardado.bloqueados.length - 1}
                  derecha={
                    <Boton compacto variante="secundario" etiqueta={`Desbloquear a ${b.alias}`} onPress={() => setADesbloquear(b)}>
                      Desbloquear
                    </Boton>
                  }
                />
              ))}
            </Grupo>
          )}
          <Nota>No pueden escribirte, ver tu perfil ni invitarte a grupos. No les avisamos.</Nota>
        </Seccion>
        {errorGuardar ? <Aviso tono="alerta">No pudimos guardar tus cambios. Revisa tu conexión e intenta de nuevo.</Aviso> : null}
      </Desplazable>
      <Dock>
        <Boton bloque deshabilitado={!cambios} cargando={guardando} onPress={() => void guardar()}>
          {guardando ? "Guardando…" : "Guardar"}
        </Boton>
      </Dock>

      <Dialogo
        visible={salir}
        onCerrar={() => setSalir(false)}
        titulo="¿Salir sin guardar?"
        texto="Cambiaste tu privacidad y todavía no la guardas."
        confirmar={{
          texto: "Guardar y salir",
          onPress: () => {
            setSalir(false);
            void guardar().then((ok) => {
              if (ok) irse();
            });
          },
        }}
        cancelar={{
          texto: "Salir sin guardar",
          onPress: () => {
            setSalir(false);
            setEditado(null);
            irse();
          },
        }}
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

function FilaInterruptor({ sinLinea, ...props }: { icono: NombreIcono; etiqueta: string; detalle?: string; activo: boolean; onCambio: (v: boolean) => void; deshabilitado?: boolean; sinLinea?: boolean }) {
  const tema = useTema();
  return (
    <View style={{ minHeight: 56, justifyContent: "center", borderBottomWidth: sinLinea ? 0 : 1, borderBottomColor: tema.borde }}>
      <Interruptor {...props} />
    </View>
  );
}
