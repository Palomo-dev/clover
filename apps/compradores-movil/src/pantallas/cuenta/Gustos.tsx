/**
 * «Lo que te gusta» (tableros Gustos, GustoAjustar, GustoGuardado, GustosQue, GustosPausar, GustosPausado, GustosBorrar
 * y GustosVacio). La persona ve qué aprendimos y por qué, y lo cambia, lo apaga o lo borra.
 */
import { parteNivelGusto, textoNivelGusto, unirNombres, type AjusteGusto, type DetalleGusto, type Gusto, type Gustos } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Dialogo, Enlace, Fila, Grupo, Hoja, Icono, Interruptor, Tarjeta, Texto, TituloGrande, useTema, type NombreIcono } from "@/locales";
import { claro, color, espacio, radio } from "@/tema";
import { ChipGusto, DibujoGusto, FichasDetalle, useAlVolver } from "./gustos-comun";
import { Aparte, Centrado, ConSesion, Esperando, FilaRadio, MarcoCuenta, NoCargo, NotaIcono, useAvisoPropio } from "./piezas";
import { mensajeError } from "./textos";

type Capa = "que" | "pausar" | "borrar" | null;

/** Ancho de la barra por nivel, de 0 a 4. */
const BARRA = [0, 18, 38, 64, 92];
const LISTO = "Listo. Lo notas desde el próximo video.";
const elegir = () => router.push("/perfil/intereses");

function HojaAjustar({ gusto, onCerrar, onGuardar }: { gusto: Gusto; onCerrar: () => void; onGuardar: (a: AjusteGusto) => Promise<unknown> }) {
  const [valor, setValor] = useState<AjusteGusto>(gusto.ajuste);
  const [ocupado, setOcupado] = useState(false);
  const opciones: [AjusteGusto, string][] = [
    ["mas", "Mostrarme más"],
    ["normal", "Así está bien"],
    ["menos", "Mostrarme menos"],
    ["nunca", `No mostrarme ${gusto.nombre.toLowerCase()}`],
  ];
  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo={gusto.nombre}
      acciones={
        <Boton
          bloque
          cargando={ocupado}
          onPress={() => {
            setOcupado(true);
            void onGuardar(valor).finally(() => setOcupado(false));
          }}
        >
          Guardar
        </Boton>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingBottom: espacio[2] }}>
        <DibujoGusto nombre={gusto.nombre} tamano={56} />
        <Texto nivel="pie" tono="2" style={{ flex: 1 }}>
          {gusto.elegida && /^Lo elegiste/.test(gusto.motivo) ? `${gusto.motivo}.` : `Lo aprendimos por esto: ${gusto.motivo.charAt(0).toLowerCase()}${gusto.motivo.slice(1)}.`}
        </Texto>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={`Qué hacer con ${gusto.nombre}`}>
        {opciones.map(([id, texto], i) => (
          <FilaRadio key={id} texto={texto} elegida={valor === id} onPress={() => setValor(id)} linea={i < opciones.length - 1} />
        ))}
      </View>
    </Hoja>
  );
}

/** El ícono sale de lo que dice la frase: el servidor puede cambiar cuáles y cuántas manda. */
const DE_QUE: [RegExp, NombreIcono][] = [
  [/no me interesa/i, "cerrar"],
  [/mensaje/i, "mensajes"],
  [/ubicaci|ciudad/i, "ubicacion"],
  [/documento/i, "documento"],
  [/pagas|gastas/i, "tarjeta"],
  [/video|ves/i, "reproducir"],
  [/guardas/i, "guardar"],
  [/pregunt/i, "preguntar"],
  [/rifa/i, "boleto"],
  [/elig/i, "ajustes"],
];
const iconoDe = (frase: string): NombreIcono => DE_QUE.find(([re]) => re.test(frase))?.[1] ?? "info";

function HojaQue({ gustos, visible, onCerrar }: { gustos: Gustos; visible: boolean; onCerrar: () => void }) {
  const tema = useTema();
  const filas = (textos: string[], si: boolean) =>
    textos.map((t, i) => <Fila key={t} icono={iconoDe(t)} titulo={t} linea={i < textos.length - 1} derecha={<Icono nombre={si ? "check" : "cerrar"} tamano={20} color={si ? color.sobreEnergia : tema.textoTerciario} />} />);
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      titulo="Qué usamos y qué no"
      acciones={
        <Boton bloque onPress={onCerrar}>
          Entendido
        </Boton>
      }
    >
      <View style={{ gap: espacio[3] }}>
        <View>{filas(gustos.usamos, true)}</View>
        <Texto nivel="h3" accessibilityRole="header">
          Nunca
        </Texto>
        <View>{filas(gustos.noUsamos, false)}</View>
        <Aparte>Lo de hace 90 días casi no cuenta. No le vendemos esto a nadie.</Aparte>
      </View>
    </Hoja>
  );
}

const MOSTRAR = [
  { clave: "cierranPronto", titulo: "Rifas que cierran pronto", apoyo: "Solo de lo que te gusta" },
  { clave: "nuevas", titulo: "Rifas nuevas", apoyo: "Para que también se conozcan" },
  { clave: "distinto", titulo: "Algo distinto", apoyo: "1 de cada 10, por si te sorprende" },
] as const;

/** Lo que mide el dibujo con su espacio: las fichas empiezan donde empieza el nombre. */
const SANGRIA = 36 + 14;

function FilaGusto({ gusto, linea, ocupado, onPress, onQuitar }: { gusto: Gusto; linea: boolean; ocupado: boolean; onPress: () => void; onQuitar: (d: DetalleGusto) => void }) {
  const tema = useTema();
  const nivel = textoNivelGusto(gusto.nivel);
  return (
    <View style={{ borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${gusto.nombre}, ${nivel}. ${gusto.motivo}`}
        accessibilityHint="Cambia cuánto te la mostramos"
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 80, paddingVertical: espacio[3], opacity: pressed ? 0.6 : 1 })}
      >
        <DibujoGusto nombre={gusto.nombre} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[2] }}>
            <Texto nivel="cuerpoFuerte" style={{ flexShrink: 1 }}>
              {gusto.nombre}
            </Texto>
            <Texto nivel="rotulo" tono="verde">
              {nivel}
            </Texto>
          </View>
          <View style={{ height: 8, borderRadius: radio.pildora, backgroundColor: claro.superficieHundida, overflow: "hidden" }}>
            <View style={{ height: 8, borderRadius: radio.pildora, width: `${BARRA[parteNivelGusto(gusto.nivel)] ?? 0}%`, backgroundColor: color.protagonista }} />
          </View>
          <Texto nivel="rotulo" tono="2" style={{ fontWeight: "500" }}>
            {gusto.motivo}
          </Texto>
        </View>
        <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} />
      </Pressable>
      {gusto.detalles?.length ? (
        <View style={{ paddingLeft: SANGRIA, paddingBottom: espacio[3] }}>
          <FichasDetalle detalles={gusto.detalles} deshabilitado={ocupado} onQuitar={onQuitar} />
        </View>
      ) : null}
    </View>
  );
}

function Contenido() {
  const repo = useRepositorio();
  const { sesion } = useApp();
  const aviso = useAvisoPropio();
  const c = useCarga((r) => r.gustos(), [sesion?.id]);
  const [capa, setCapa] = useState<Capa>(null);
  const [ajustando, setAjustando] = useState<Gusto | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useAlVolver(() => void c.refrescar());

  if (c.estado === "error")
    return (
      <MarcoCuenta centrada>
        <NoCargo titulo="No pudimos cargar tus gustos" onReintentar={c.reintentar} />
      </MarcoCuenta>
    );
  if (c.estado !== "listo")
    return (
      <MarcoCuenta>
        <TituloGrande detalle="Según lo que haces en Clover.">Lo que te gusta</TituloGrande>
        <Esperando etiqueta="Cargando tus gustos" altos={[340, 90, 200]} />
      </MarcoCuenta>
    );

  const gustos = c.datos;
  const cerrar = () => setCapa(null);
  const elegidas = gustos.categorias.filter((g) => g.elegida).map((g) => g.nombre);

  /** Cambia algo y pinta lo que contesta el servidor. */
  const cambiar = async (accion: () => Promise<Gustos>, listo?: string): Promise<boolean> => {
    setOcupado(true);
    try {
      const nuevo = await accion();
      c.actualizar(() => nuevo);
      if (listo) aviso.mostrar(listo);
      return true;
    } catch (e) {
      aviso.mostrar(mensajeError(e, "No pudimos guardar el cambio. Intenta otra vez."), "falla");
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const quitar = (d: DetalleGusto) => void cambiar(() => repo.quitarDetalleGusto(d.tipo, d.codigo), `Quitamos ${d.nombre}.`);

  const capas = (
    <>
      {ajustando ? (
        <HojaAjustar
          gusto={ajustando}
          onCerrar={() => setAjustando(null)}
          onGuardar={async (ajuste) => {
            await cambiar(() => repo.ajustarGusto(ajustando.codigo, { ajuste }), LISTO);
            // Con error también se cierra: el aviso dice qué pasó y queda a la vista.
            setAjustando(null);
          }}
        />
      ) : null}
      <HojaQue gustos={gustos} visible={capa === "que"} onCerrar={cerrar} />
      <Dialogo
        visible={capa === "pausar"}
        titulo="¿Dejar de aprender?"
        texto={`${elegidas.length ? `Te mostramos solo lo que elegiste: ${unirNombres(elegidas)}.` : "Te mostramos las rifas por tu ciudad y por fecha de sorteo."} Lo aprendido se guarda por si vuelves.`}
        cancelar={{ texto: "Seguir igual", onPress: cerrar }}
        confirmar={{
          texto: "Dejar de aprender",
          onPress: () => {
            cerrar();
            void cambiar(() => repo.guardarGustos({ aprender: false }));
          },
        }}
      />
      <Dialogo
        visible={capa === "borrar"}
        titulo="¿Borrar lo aprendido?"
        texto="Empezamos de cero con lo que elegiste. Tus boletos, guardados y mensajes no cambian. No se puede deshacer."
        cancelar={{ texto: "Cancelar", onPress: cerrar }}
        confirmar={{
          texto: "Borrar",
          peligro: true,
          onPress: () => {
            cerrar();
            void cambiar(() => repo.borrarGustos(), "Borramos lo aprendido.");
          },
        }}
      />
      {aviso.nodo}
    </>
  );

  if (gustos.aprender && gustos.categorias.length === 0)
    return (
      <MarcoCuenta centrada capas={capas}>
        <Centrado
          icono="ojo"
          titulo="Empezamos de cero"
          texto="Ve algunos videos y guarda lo que te guste. En unos minutos te mostramos cosas más tuyas."
          acciones={[
            { texto: "Ir a Descubrir", onPress: () => router.navigate("/descubrir") },
            { texto: "Elegir mis gustos", onPress: elegir },
          ]}
        />
      </MarcoCuenta>
    );

  const aprender = (
    <Tarjeta>
      <Interruptor
        etiqueta="Aprender de lo que hago"
        detalle={gustos.aprender ? "Si lo apagas, usamos solo lo que tú elijas" : "Está apagado"}
        activo={gustos.aprender}
        deshabilitado={ocupado}
        onCambio={(si) => (si ? void cambiar(() => repo.guardarGustos({ aprender: true })) : setCapa("pausar"))}
      />
    </Tarjeta>
  );
  const borrar = gustos.hayAprendido;

  return (
    <MarcoCuenta
      acciones={<BotonIcono variante="relleno" icono="info" etiqueta="Qué usamos y qué no" onPress={() => setCapa("que")} />}
      refrescar={{ actualizando: c.actualizando, onRefresh: () => void c.recargar() }}
      capas={capas}
      testID="gustos"
    >
      <TituloGrande detalle={gustos.aprender ? "Según lo que haces en Clover. Toca una para cambiarla." : "Solo lo que tú elegiste."}>Lo que te gusta</TituloGrande>
      {gustos.aprender ? (
        <>
          <View style={{ gap: espacio[4] }}>
            <Grupo>
              {gustos.categorias.map((g, i) => (
                <FilaGusto key={g.codigo} gusto={g} linea={i < gustos.categorias.length - 1} ocupado={ocupado} onPress={() => setAjustando(g)} onQuitar={quitar} />
              ))}
            </Grupo>
            <Enlace onPress={elegir}>Agregar otra</Enlace>
          </View>
          {gustos.temas?.length ? (
            <View style={{ gap: espacio[3] }}>
              <View style={{ gap: espacio[1] }}>
                <Texto nivel="h2">Para qué te gustan</Texto>
                <Texto nivel="pie" tono="2">
                  Por lo que se dice en los videos que ves. Toca la X para quitar uno.
                </Texto>
              </View>
              <FichasDetalle detalles={gustos.temas} deshabilitado={ocupado} onQuitar={quitar} />
            </View>
          ) : null}
          {gustos.contenidos?.length ? (
            <View style={{ gap: espacio[3] }}>
              <Texto nivel="h2">Videos que más ves</Texto>
              <FichasDetalle detalles={gustos.contenidos} deshabilitado={ocupado} onQuitar={quitar} />
            </View>
          ) : null}
          {aprender}
          <View style={{ gap: espacio[3] }}>
            <Texto nivel="h2">Qué más te mostramos</Texto>
            <Tarjeta>
              {MOSTRAR.map((m) => (
                <Interruptor key={m.clave} etiqueta={m.titulo} detalle={m.apoyo} activo={gustos.mostrar[m.clave]} deshabilitado={ocupado} onCambio={(si) => void cambiar(() => repo.guardarGustos({ [m.clave]: si }))} />
              ))}
            </Tarjeta>
          </View>
          {gustos.mostramosMenos?.length ? (
            <View style={{ gap: espacio[3] }}>
              <Texto nivel="h2">Te mostramos menos</Texto>
              <Grupo>
                {gustos.mostramosMenos.map((x, i) => (
                  <Fila key={x} icono="ojo-tachado" titulo={x} linea={i < (gustos.mostramosMenos?.length ?? 0) - 1} />
                ))}
              </Grupo>
              <Aparte>Siguen saliendo, más abajo. Se quita al borrar lo aprendido.</Aparte>
            </View>
          ) : null}
        </>
      ) : (
        <>
          <View style={{ gap: espacio[4] }}>
            {elegidas.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
                {elegidas.map((n) => (
                  <ChipGusto key={n} nombre={n} />
                ))}
              </View>
            ) : (
              <Aparte>Todavía no eliges ninguna.</Aparte>
            )}
            <Enlace onPress={elegir}>Editar</Enlace>
          </View>
          {aprender}
          <NotaIcono icono="info">Las rifas salen por lo que elegiste, por tu ciudad y por fecha de sorteo.</NotaIcono>
        </>
      )}
      <Grupo>
        <Fila icono="rifas" titulo="Ver las rifas para mí" onPress={() => router.push("/para-ti")} />
        <Fila icono="ojo" titulo="Qué usamos y qué no" linea={borrar} onPress={() => setCapa("que")} />
        {borrar ? <Fila icono="eliminar" titulo="Borrar lo aprendido" linea={false} onPress={() => setCapa("borrar")} /> : null}
      </Grupo>
    </MarcoCuenta>
  );
}

export default function PantallaGustos() {
  return (
    <ConSesion ruta="/gustos" texto="Para ver y cambiar lo que te mostramos necesitas tu cuenta.">
      <Contenido />
    </ConSesion>
  );
}
