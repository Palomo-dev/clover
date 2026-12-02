/**
 * R25 · Grupos. Lista de grupos que el rifador creó o administra y hoja «Crear un grupo»
 * (`repo.crearGrupo`). `?variante=` vacio · crear · invitar · cargando · error · limite · deslizada.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Share, View } from "react-native";
import { formatearCantidad } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, ErrorCarga, Hoja, Icono, Pantalla, Segmentado, Texto, Vacio } from "@/locales";
import { claro, espacio, margen } from "@/tema";
import { FilaConversacion, FilaDeslizable } from "@/flujos/f7/bandeja";
import { AvisoBreve, BloqueGris, CampoTexto, Esqueleto, useAvisoBreve } from "@/flujos/f7/comun";
import { GRUPOS_F7, MAX_GRUPOS, type GrupoF7 } from "@/flujos/f7/guion";
import { detectarContactos } from "@/flujos/f7/ocultos";

type Entrada = "invitacion" | "seguidores";

export default function Grupos() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  const carga = useCarga(async (r) => ({ grupos: await r.listarGrupos(), rifador: await r.obtenerRifador() }));
  const [nuevos, setNuevos] = useState<GrupoF7[]>([]);
  const [crear, setCrear] = useState(variante === "crear");
  const [invitar, setInvitar] = useState<string | null>(variante === "invitar" ? "Moteros del Valle" : null);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [entrada, setEntrada] = useState<Entrada>("invitacion");
  const [intento, setIntento] = useState(false);
  const [creando, setCreando] = useState(false);
  const toast = useAvisoBreve();

  const cabecera = { titulo: "Grupos", acciones: <BotonIcono icono="mas" etiqueta="Crear un grupo" onPress={() => setCrear(true)} /> };
  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        <ErrorCarga mensaje="No pudimos cargar tus grupos." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  const cargando = variante === "cargando" || carga.estado === "cargando";
  const grupos = variante === "vacio" ? nuevos : [...GRUPOS_F7, ...nuevos];
  const creados = variante === "limite" ? MAX_GRUPOS : grupos.filter((g) => g.rol === "Creado por ti").length;
  const enLimite = creados >= MAX_GRUPOS;
  const seguidores = carga.estado === "listo" ? carga.datos.rifador.seguidores : 0;

  const errorNombre = !nombre.trim() ? (intento ? "Escribe un nombre para el grupo." : null) : detectarContactos(nombre).includes("enlace-pago") ? "Ese nombre tiene un enlace. Quítalo." : null;
  const alCrear = async () => {
    setIntento(true);
    if (!nombre.trim() || errorNombre) return;
    setCreando(true);
    try {
      const g = await repo.crearGrupo({ nombre: nombre.trim(), descripcion: descripcion.trim() });
      setNuevos((ns) => [...ns, { id: g.id, nombre: g.nombre, rol: "Creado por ti", miembros: g.miembros, vista: "Creaste el grupo.", fecha: "30/11/2026", sinLeer: 0 }]);
      setCrear(false);
      setInvitar(g.nombre);
      toast.mostrar(`Creamos el grupo ${g.nombre}.`);
      setNombre("");
      setDescripcion("");
      setIntento(false);
    } finally {
      setCreando(false);
    }
  };

  const botonCrear = (
    <View style={{ gap: espacio[2] }}>
      <Boton texto="Crear un grupo" onPress={() => setCrear(true)} deshabilitado={enLimite} bloque />
      {enLimite ? (
        <Texto nivel="pie" tono="secundario">
          Ya creaste <Texto nivel="pie" mono tono="secundario">{MAX_GRUPOS}</Texto> grupos, el máximo. Para crear otro, cierra uno.
        </Texto>
      ) : null}
    </View>
  );

  return (
    <Pantalla cabecera={cabecera} contenidoStyle={{ paddingHorizontal: 0 }}>
      {cargando ? (
        <View style={{ gap: espacio[4], paddingHorizontal: margen }} accessibilityRole="progressbar" accessibilityLabel="Cargando tus grupos">
          {[0, 1].map((i) => (
            <View key={i} style={{ flexDirection: "row", gap: espacio[3] }}>
              <Esqueleto ancho={48} alto={48} />
              <View style={{ flex: 1, gap: espacio[2] }}>
                <Esqueleto ancho="60%" alto={14} />
                <Esqueleto alto={12} />
              </View>
            </View>
          ))}
        </View>
      ) : grupos.length === 0 ? (
        <View style={{ paddingHorizontal: margen }}>
          <Vacio
            icono="usuarios"
            titulo="Aún no tienes grupos"
            texto="Crea un grupo para conversar con tus seguidores. Ellos eligen si entran."
            accion={<Boton texto="Crear un grupo" onPress={() => setCrear(true)} />}
          />
        </View>
      ) : (
        <>
          <Texto tono="secundario" style={{ paddingHorizontal: margen }}>
            Grupos para conversar con tus seguidores. Las ventas y los pagos van siempre por la rifa, nunca por el grupo.
          </Texto>
          <View>
            {grupos.map((g, i) => (
              <FilaDeslizable
                key={g.id}
                abierta={variante === "deslizada" && i === 0}
                derecha={[
                  { texto: "Silenciar", icono: "silencio", onPress: () => toast.mostrar(`Silenciamos ${g.nombre}.`) },
                  { texto: "Ajustes", icono: "ajustes", oscura: true, onPress: () => toast.mostrar("Los ajustes del grupo llegan pronto.") },
                ]}
              >
                <FilaConversacion
                  onPress={() => router.push({ pathname: "/mensajes/[conversacion]", params: { conversacion: g.id === "GR-1" ? "CV-moteros" : g.id } })}
                  datos={{
                    titulo: g.nombre,
                    avatar: { tipo: "icono", icono: "usuarios" },
                    cuando: g.fecha,
                    sinLeer: g.sinLeer,
                    etiqueta: `${g.nombre}, ${g.rol}, ${formatearCantidad(g.miembros)} miembros, ${g.vista}${g.sinLeer ? `, ${g.sinLeer} sin leer` : ""}`,
                    segunda: (
                      <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center" }}>
                        <View
                          style={{
                            borderTopLeftRadius: 8,
                            borderBottomLeftRadius: 8,
                            borderBottomRightRadius: 8,
                            paddingHorizontal: espacio[2],
                            paddingVertical: 2,
                            backgroundColor: g.rol === "Creado por ti" ? claro.superficie2 : "transparent",
                            borderWidth: 1,
                            borderColor: g.rol === "Creado por ti" ? claro.superficie2 : claro.texto3,
                          }}
                        >
                          <Texto nivel="pie">{g.rol}</Texto>
                        </View>
                        <Texto nivel="pie" mono tono="secundario">
                          {formatearCantidad(g.miembros)} miembros
                        </Texto>
                      </View>
                    ),
                    vista: (
                      <Texto tono="secundario" numberOfLines={1}>
                        {g.vista}
                      </Texto>
                    ),
                  }}
                />
              </FilaDeslizable>
            ))}
          </View>
          <View style={{ paddingHorizontal: margen }}>{botonCrear}</View>
        </>
      )}

      <AvisoBreve texto={toast.aviso?.texto ?? ""} visible={Boolean(toast.aviso)} onCerrar={toast.cerrar} />

      <Hoja
        visible={crear}
        onCerrar={() => setCrear(false)}
        titulo="Crear un grupo"
        alta
        accion={
          <>
            <Boton texto="Crear" onPress={() => void alCrear()} deshabilitado={!nombre.trim() || Boolean(errorNombre)} cargando={creando} bloque />
            <Boton texto="Cancelar" variante="secundario" onPress={() => setCrear(false)} bloque />
          </>
        }
      >
        <View style={{ alignItems: "center", gap: espacio[2] }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: claro.superficie2, alignItems: "center", justifyContent: "center" }}>
            <Icono nombre="camara" tamano={24} />
          </View>
          <Boton texto="Agregar foto" variante="texto" onPress={() => toast.mostrar("Elige la foto del grupo desde tu galería.")} />
        </View>
        <CampoTexto etiqueta="Nombre del grupo" valor={nombre} onCambiar={setNombre} max={40} placeholder="Por ejemplo: Moteros del Valle" error={errorNombre} />
        <CampoTexto etiqueta="Descripción (opcional)" valor={descripcion} onCambiar={setDescripcion} max={200} placeholder="De qué se habla en el grupo" lineas={3} />
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="pie">Quién puede entrar</Texto>
          <Segmentado<Entrada>
            etiqueta="Quién puede entrar"
            opciones={[
              { valor: "invitacion", texto: "Con invitación" },
              { valor: "seguidores", texto: "Tus seguidores" },
            ]}
            valor={entrada}
            onCambiar={setEntrada}
          />
          <Texto nivel="pie" tono="secundario">
            {entrada === "invitacion" ? "Entra quien reciba el enlace y lo acepte." : seguidores === null ? "Cualquiera de tus seguidores puede pedir entrar." : `Cualquiera de tus ${formatearCantidad(seguidores)} seguidores puede pedir entrar.`}
          </Texto>
        </View>
        <BloqueGris texto="Solo mayores de 18 años. Nadie entra sin aceptar. En el grupo también se ocultan teléfonos y enlaces de pago." />
      </Hoja>

      <Hoja
        visible={Boolean(invitar)}
        onCerrar={() => setInvitar(null)}
        titulo="Invita a tu grupo"
        accion={
          <>
            <Boton texto="Compartir enlace" icono="compartir" onPress={() => void Share.share({ message: `Únete a ${invitar ?? ""} en Clover.` })} bloque />
            <Boton texto="Elegir entre tus seguidores" variante="secundario" onPress={() => setInvitar(null)} bloque />
            <Boton texto="Después" variante="texto" onPress={() => setInvitar(null)} bloque />
          </>
        }
      >
        <Texto>Comparte el enlace de {invitar} para que tus seguidores pidan entrar.</Texto>
      </Hoja>
    </Pantalla>
  );
}
