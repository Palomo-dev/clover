/**
 * Crear un regalo en tres pasos (qué, cuánto y cuándo) y revisarlo antes de confirmar.
 * Dinero, bono o producto. El dinero se puede apagar desde el panel: ahí se ve sin elegir, con la nota del servidor.
 * Tableros: RegaloNuevo, RegaloBonoTipo, RegaloProductoTipo, RegaloSinDinero, RegaloValor, RegaloBono, RegaloProducto,
 * RegaloValorError, RegaloOtro, RegaloOtroElegido, RegaloFecha, RegaloAhora, RegaloFechaError, RegaloQuienes,
 * RegaloConfirmar y RegaloError. `?variante=` (ejemplo): producto · dinero · valor-dinero · valor · valor-producto · valor-error · otro ·
 * otro-elegido · fecha · ahora · fecha-error · quienes · confirmar · error.
 */
import { agruparMiles, formatearPesos, validarRegalo, type ErroresRegalo, type InstanteISO, type RegalosDeRifa, type Rifa, type Rifador, type TipoRegalo } from "@clover/datos-rifadores";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { useAdjuntos } from "@/datos/adjuntos";
import { codigoServidor, mensajeServidor } from "@/datos/errores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { subirAlServidor } from "@/datos/subir";
import { CampoFecha, CampoHora } from "@/flujos/f6/CampoFecha";
import { leerFecha } from "@/flujos/f6/logica";
import { FilasDato, sinCorte, useAtras } from "@/flujos/f6/partes";
import { Dialogo, FilasEsqueleto } from "@/flujos/f7/comun";
import { BarraPasos, Bloque, Boton, BotonIcono, CajaIcono, Campo, Casilla, Chip, Enlace, ErrorCarga, Etiqueta, Fila, FilaChips, Grupo, Hoja, Icono, Lista, Pantalla, Seccion, Segmentado, Tarjeta, Texto, TituloGrande, Vacio } from "@/locales";
import { ahoraDe, NotaRegalo, rutaRegalo, rutaRegalos, TarjetaTipo } from "@/pantallas/regalos/comun";
import { diaYHora, fechaYHora, personas, soloDia, tituloRegalo } from "@/pantallas/regalos/logica";
import { claro, color, espacio, esquina } from "@/tema";

const VALORES = [50_000, 100_000, 200_000, 500_000];
const CANTIDADES = [1, 2, 3, 5];

interface Formulario {
  tipo: TipoRegalo;
  descripcion: string;
  valor: number;
  cantidad: number;
  cuando: "fecha" | "ahora";
  fecha: string;
  hora: string;
}
type Paso = 1 | 2 | 3 | 4;
type Capa = "otro" | "quienes" | "foto" | "error" | null;

const VACIO: Formulario = { tipo: "bono", descripcion: "", valor: 0, cantidad: 1, cuando: "fecha", fecha: "", hora: "18:00" };
const BONO: Formulario = { ...VACIO, descripcion: "Motos del Valle", valor: 100_000, cantidad: 2, fecha: "04/12/2026" };
const PREVIAS: Record<string, { paso: Paso; f?: Partial<Formulario>; capa?: Capa; revisado?: boolean }> = {
  producto: { paso: 1, f: { tipo: "producto" } },
  dinero: { paso: 1, f: { tipo: "dinero", descripcion: "" } },
  "valor-dinero": { paso: 2, f: { tipo: "dinero", descripcion: "" } },
  "confirmar-dinero": { paso: 4, f: { tipo: "dinero", descripcion: "" } },
  valor: { paso: 2 },
  "valor-producto": { paso: 2, f: { tipo: "producto", descripcion: "Casco integral", valor: 250_000, cantidad: 1 } },
  "valor-error": { paso: 2, f: { valor: 5_000 }, revisado: true },
  otro: { paso: 2, capa: "otro" },
  "otro-elegido": { paso: 2, f: { valor: 50_000, cantidad: 10 } },
  fecha: { paso: 3 },
  ahora: { paso: 3, f: { cuando: "ahora" } },
  "fecha-error": { paso: 3, f: { fecha: "15/01/2027" }, revisado: true },
  quienes: { paso: 3, capa: "quienes" },
  confirmar: { paso: 4 },
  error: { paso: 4, capa: "error" },
};

export default function NuevoRegalo() {
  const { id, variante = "" } = useLocalSearchParams<{ id: string; variante?: string }>();
  const carga = useCarga(async (r) => {
    const [rifa, de, rifador, ahora] = await Promise.all([r.obtenerRifa(id), r.obtenerRegalos(id), r.obtenerRifador(), ahoraDe(r)]);
    return { rifa, de, rifador, ahora };
  }, [id]);
  if (carga.estado === "listo" && carga.datos.de.puedeCrear) return <Asistente key={variante} {...carga.datos} variante={variante} />;
  return (
    <Pantalla cabecera={{}}>
      {carga.estado === "cargando" ? (
        <FilasEsqueleto bloque={40} filas={3} etiqueta="Abriendo el regalo" />
      ) : carga.estado === "error" ? (
        <ErrorCarga titulo="No pudimos abrir el regalo" onReintentar={carga.reintentar} />
      ) : (
        <Vacio icono="regalo" titulo="Por ahora no puedes crear otro regalo" texto={carga.datos.de.impedimento?.mensaje} accion={<Boton bloque texto="Volver a tus regalos" onPress={() => router.replace(rutaRegalos(id))} />} />
      )}
    </Pantalla>
  );
}

function Asistente({ rifa, de, rifador, ahora, variante }: { rifa: Rifa; de: RegalosDeRifa; rifador: Rifador; ahora: InstanteISO; variante: string }) {
  const repo = useRepositorio();
  const previa = repo.origen === "ejemplo" ? PREVIAS[variante] : undefined;
  const [paso, setPaso] = useState<Paso>(previa?.paso ?? 1);
  const [f, setF] = useState<Formulario>(previa ? { ...BONO, ...previa.f } : { ...VACIO, tipo: de.tipos.some((t) => t.tipo === "dinero" && t.disponible) ? "dinero" : "bono" });
  const [capa, setCapa] = useState<Capa>(previa?.capa ?? null);
  const [sinDinero, setSinDinero] = useState(false);
  const [revisado, setRevisado] = useState(previa?.revisado ?? false);
  const [acepta, setAcepta] = useState(previa?.paso === 4);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState("");
  const [otra, setOtra] = useState(10);
  const foto = useAdjuntos("foto_regalo");
  /** El mismo intento no crea dos regalos aunque se repita el envío. */
  const clave = useRef("");
  const fotoSubida = useRef<{ uri: string; ref: string } | null>(null);

  const cambiar = (c: Partial<Formulario>) => {
    setF((x) => ({ ...x, ...c }));
    setFallo("");
    clave.current = "";
  };
  const deDinero = de.tipos.find((t) => t.tipo === "dinero");
  const dinero = deDinero?.disponible ?? false;
  const fecha = leerFecha(f.fecha);
  const hora = /^([01]\d|2[0-3]):[0-5]\d$/.test(f.hora) ? f.hora : null;
  const elegirEn: InstanteISO | undefined = f.cuando === "fecha" && fecha && hora ? `${fecha}T${hora}:00-05:00` : undefined;
  const errores = (enFecha: boolean): ErroresRegalo => validarRegalo({ tipo: f.tipo, descripcion: f.descripcion, valor: f.valor, cantidad: f.cantidad, enFecha, ...(elegirEn ? { elegirEn } : {}) }, de, ahora, formatearPesos, soloDia);
  const visibles = revisado ? errores(paso === 3 && f.cuando === "fecha") : {};
  const titulo = tituloRegalo(f.tipo, f.cantidad, f.valor, f.descripcion);
  const total = f.valor * f.cantidad;

  const salir = () => (router.canGoBack() ? router.back() : router.replace(rutaRegalos(rifa.id)));
  const atras = () => {
    setRevisado(false);
    if (paso === 1) salir();
    else setPaso((paso - 1) as Paso);
  };
  // El botón «atrás» de Android devuelve un paso, no cierra el formulario.
  useAtras(paso > 1, atras);

  const seguir = () => {
    const e = errores(paso === 3 && f.cuando === "fecha");
    if (paso > 1 && Object.keys(e).length) return setRevisado(true);
    setRevisado(false);
    setPaso((paso + 1) as Paso);
  };

  const crear = async () => {
    if (!acepta) return setFallo("Marca que lo entregas en 3 días.");
    setEnviando(true);
    setFallo("");
    clave.current ||= `RG-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    try {
      const elegida = f.tipo === "producto" ? foto.archivos[0] : undefined;
      if (elegida && fotoSubida.current?.uri !== elegida.uri) fotoSubida.current = { uri: elegida.uri, ref: await subirAlServidor(repo, "foto_regalo", elegida) };
      const r = await repo.crearRegalo(rifa.id, {
        tipo: f.tipo,
        descripcion: f.descripcion.trim(),
        valor: f.valor,
        cantidad: f.cantidad,
        ...(elegida && fotoSubida.current ? { fotoRef: fotoSubida.current.ref } : {}),
        ...(elegirEn ? { elegirEn } : {}),
        acepta,
        clave: clave.current,
      });
      router.replace(`${rutaRegalo(rifa.id, r.codigo)}?nuevo=1`);
    } catch (e) {
      setEnviando(false);
      // Sin respuesta del servidor se repite con la misma clave; con un «no», se dice tal cual y es otro intento.
      if (!codigoServidor(e) && !mensajeServidor(e)) return setCapa("error");
      clave.current = "";
      setFallo(mensajeServidor(e) ?? "No pudimos crear el regalo. Intenta de nuevo.");
    }
  };

  const hojas = (
    <>
      <Hoja visible={capa === "otro"} onCerrar={() => setCapa(null)} titulo="¿Cuántos ganadores?" accion={<Boton bloque texto={`Usar ${otra}`} onPress={() => (cambiar({ cantidad: otra }), setCapa(null))} />}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-around" }}>
          <BotonIcono relleno icono="menos" etiqueta="Uno menos" deshabilitado={otra <= 1} onPress={() => setOtra(otra - 1)} />
          <Texto nivel="display" accessibilityRole="text" accessibilityLiveRegion="polite" accessibilityLabel={`${otra} ganadores`}>
            {String(otra)}
          </Texto>
          <BotonIcono relleno icono="mas" etiqueta="Uno más" deshabilitado={otra >= de.ganadoresMaximo} onPress={() => setOtra(otra + 1)} />
        </View>
        <Texto nivel="pie" tono="secundario" centrado>
          {`Hasta ${de.ganadoresMaximo} por ronda.`}
        </Texto>
      </Hoja>
      <Hoja visible={capa === "quienes"} onCerrar={() => setCapa(null)} titulo="¿Quiénes participan?" accion={<Boton bloque texto="Entendido" onPress={() => setCapa(null)} />}>
        <Lista suelta>
          <Fila icono="perfil" titulo="Una oportunidad por persona" detalle={`${personas(de.participan)}, la misma probabilidad`} />
          <Fila icono="bloquear" titulo="Quedan por fuera" detalle="Tú, tu equipo y quienes comparten tu cuenta bancaria o tu dirección" />
        </Lista>
        <NotaRegalo>También cuentan quienes compren antes de la hora elegida.</NotaRegalo>
      </Hoja>
      <Hoja visible={capa === "foto"} onCerrar={() => setCapa(null)} titulo="Foto del producto">
        <Lista suelta>
          <Fila icono="camara" titulo="Tomar una foto" onPress={() => (setCapa(null), void foto.tomar())} />
          <Fila icono="imagen" titulo="Elegir de mis fotos" onPress={() => (setCapa(null), void foto.elegir())} />
          {foto.archivos.length ? <Fila icono="eliminar" titulo="Quitar la foto" onPress={() => (setCapa(null), foto.vaciar())} /> : null}
        </Lista>
      </Hoja>
      <Dialogo
        visible={capa === "error"}
        titulo="No pudimos crear el regalo"
        texto="Se cortó la conexión. Tus datos siguen aquí. Si vuelves a intentar, no se crea dos veces."
        botones={[
          { texto: "Intentar de nuevo", principal: true, onPress: () => (setCapa(null), void crear()) },
          { texto: "Cerrar", onPress: () => setCapa(null) },
        ]}
        onCerrar={() => setCapa(null)}
      />
      {foto.dialogo}
    </>
  );

  if (paso === 4) {
    const ahoraMismo = f.cuando === "ahora";
    return (
      <Pantalla cabecera={{ atras }} encima={hojas} accion={
          <>
            {fallo ? (
              <Texto nivel="pie" tono="error" accessibilityLiveRegion="assertive">
                {fallo}
              </Texto>
            ) : null}
            <Boton bloque variante="compra" cargando={enviando} texto={ahoraMismo ? "Elegir ahora" : "Programar el regalo"} onPress={() => void crear()} />
          </>
        }>
        <TituloGrande>Revisa tu regalo</TituloGrande>
        <View style={{ gap: 10 }}>
          <Texto nivel="pieFuerte" tono="verde">
            Así les llega a tus compradores
          </Texto>
          <Bloque tono="trebol" style={{ gap: espacio[1] }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: espacio[3] }}>
              <CajaIcono icono="regalo" style={{ width: 52, height: 52, backgroundColor: color.estructura }}>
                <Icono nombre="regalo" tamano={24} color={color.protagonista} />
              </CajaIcono>
              <Etiqueta tipo="activa" texto="Regalo" />
            </View>
            <Texto nivel="pieFuerte">{rifador.nombre}</Texto>
            <Texto nivel="h1" accessibilityRole="text">
              {sinCorte(titulo)}
            </Texto>
            <Texto nivel="cuerpoFuerte">{ahoraMismo ? "Hoy mismo" : elegirEn ? diaYHora(elegirEn) : ""}</Texto>
            <Texto nivel="cuerpoFuerte">Ya participas por tener un boleto.</Texto>
          </Bloque>
          <Tarjeta style={{ paddingVertical: 6 }}>
            <FilasDato
              filas={[
                ...(f.tipo === "bono" ? [{ concepto: "Para usar en", valor: f.descripcion.trim() }] : []),
                { concepto: "Participan", valor: personas(de.participan) },
                { concepto: "Se elige", valor: elegirEn ? fechaYHora(elegirEn) : "Apenas confirmes" },
                { concepto: "Vas a entregar", valor: formatearPesos(total), fuerte: true },
              ]}
            />
          </Tarjeta>
        </View>
        <Casilla marcada={acepta} onCambiar={(v) => (setAcepta(v), setFallo(""))}>
          {de.compromiso}
        </Casilla>
        <NotaRegalo>{f.tipo === "dinero" ? "Se lo pasas tú, directo a su Nequi, Daviplata, llave o cuenta. Clover no recibe esa plata ni cobra por esto." : "Clover no cobra por esto."}</NotaRegalo>
      </Pantalla>
    );
  }

  return (
    <Pantalla
      cabecera={{ atras, acciones: <Enlace onPress={salir}>Cancelar</Enlace> }}
      bajoCabecera={<BarraPasos actual={paso} total={3} nombre={(["Qué", "Cuánto", "Cuándo"] as const)[paso - 1] ?? ""} derecha={rifa.titulo.length > 22 ? `${rifa.titulo.slice(0, 21).trimEnd()}…` : rifa.titulo} />}
      accion={<Boton bloque iconoFinal="adelante" texto={paso === 3 ? "Revisar" : "Continuar"} deshabilitado={Object.keys(visibles).length > 0} onPress={seguir} />}
      encima={hojas}
    >
      {paso === 1 ? (
        <>
          <TituloGrande>¿Qué vas a regalar?</TituloGrande>
          <View role="radiogroup" aria-label="¿Qué vas a regalar?" style={{ gap: 10 }}>
            <TarjetaTipo
              icono="tarjeta"
              titulo="Dinero"
              detalle="A su Nequi o cuenta"
              marcado={f.tipo === "dinero"}
              apagado={!dinero}
              derecha={dinero ? undefined : <Etiqueta texto="No disponible" tipo="pendiente" />}
              onPress={() => (!dinero ? setSinDinero(true) : f.tipo === "dinero" ? undefined : cambiar({ tipo: "dinero", descripcion: "" }))}
            />
            <TarjetaTipo icono="boleto" titulo="Bono de compra" detalle="Para usar en una tienda" marcado={f.tipo === "bono"} onPress={() => (setSinDinero(false), f.tipo === "bono" ? undefined : cambiar({ tipo: "bono", descripcion: "" }))} />
            <TarjetaTipo icono="regalo" titulo="Producto" detalle="Casco, accesorios, lo que quieras" marcado={f.tipo === "producto"} onPress={() => (setSinDinero(false), f.tipo === "producto" ? undefined : cambiar({ tipo: "producto", descripcion: "" }))} />
            {sinDinero ? (
              <Tarjeta style={{ flexDirection: "row", gap: 14 }}>
                <Icono nombre="info" tamano={24} />
                <Texto nivel="pie" style={{ flex: 1 }} accessibilityLiveRegion="polite">
                  {deDinero?.nota ?? "Regalar dinero no está disponible por ahora."}
                </Texto>
              </Tarjeta>
            ) : null}
          </View>
        </>
      ) : paso === 2 ? (
        <>
          <TituloGrande>{f.tipo === "bono" ? "¿Qué bono es?" : f.tipo === "producto" ? "¿Qué producto es?" : "¿Cuánto para cada ganador?"}</TituloGrande>
          {f.tipo === "dinero" ? null : (
            <Campo etiqueta={f.tipo === "bono" ? "Para usar en" : "Producto"} value={f.descripcion} maxLength={160} placeholder={f.tipo === "bono" ? "Nombre de la tienda" : "Casco integral"} error={visibles.descripcion} onChangeText={(descripcion) => cambiar({ descripcion })} />
          )}
          <View style={{ gap: espacio[3] }}>
            {f.tipo === "producto" ? null : (
              <FilaChips>
                {VALORES.map((v) => (
                  <Chip key={v} texto={formatearPesos(v)} activo={f.valor === v} onPress={() => cambiar({ valor: v })} />
                ))}
              </FilaChips>
            )}
            <Campo
              etiqueta={f.tipo === "producto" ? "Cuánto vale" : f.tipo === "dinero" ? "Cuánto recibe cada uno" : "Cuánto vale cada uno"}
              value={f.valor ? agruparMiles(f.valor) : ""}
              prefijo="$"
              keyboardType="number-pad"
              inputMode="numeric"
              ayuda={`Mínimo ${formatearPesos(de.valorMinimo)}`}
              error={visibles.valor}
              onChangeText={(t) => cambiar({ valor: Number(t.replace(/\D/g, "").slice(0, 10)) })}
            />
          </View>
          {f.tipo === "producto" ? (
            <View style={{ gap: espacio[2] }}>
              <Pressable
                onPress={() => setCapa("foto")}
                accessibilityRole="button"
                accessibilityLabel={foto.archivos.length ? "Cambiar la foto del producto" : "Agregar una foto del producto"}
                style={[{ minHeight: 92, borderWidth: foto.archivos.length ? 0 : 2, borderStyle: "dashed", borderColor: claro.bordeCampo, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, overflow: "hidden" }, esquina.tarjeta]}
              >
                {foto.archivos[0] ? (
                  <Image source={{ uri: foto.archivos[0].uri }} accessibilityIgnoresInvertColors resizeMode="cover" style={{ width: "100%", height: 180 }} />
                ) : (
                  <>
                    <Icono nombre="camara" tamano={24} />
                    <Texto nivel="cuerpoFuerte">Agregar una foto</Texto>
                  </>
                )}
              </Pressable>
              {foto.error ? (
                <Texto nivel="pie" tono="error" accessibilityLiveRegion="polite">
                  {foto.error}
                </Texto>
              ) : null}
            </View>
          ) : null}
          <Seccion titulo="¿Cuántos ganadores?">
            <View role="radiogroup" aria-label="¿Cuántos ganadores?" style={{ flexDirection: "row", gap: espacio[2] }}>
              {CANTIDADES.filter((n) => n <= de.ganadoresMaximo).map((n) => (
                <Cantidad key={n} texto={String(n)} marcada={f.cantidad === n} etiqueta={`${n} ${n === 1 ? "ganador" : "ganadores"}`} onPress={() => cambiar({ cantidad: n })} />
              ))}
              <Cantidad
                texto={CANTIDADES.includes(f.cantidad) ? "Otro" : String(f.cantidad)}
                marcada={!CANTIDADES.includes(f.cantidad)}
                etiqueta={CANTIDADES.includes(f.cantidad) ? "Otra cantidad" : `${f.cantidad} ganadores, cambiar`}
                onPress={() => (setOtra(CANTIDADES.includes(f.cantidad) ? Math.min(10, de.ganadoresMaximo) : f.cantidad), setCapa("otro"))}
              />
            </View>
            {visibles.cantidad ? (
              <Texto nivel="pie" tono="error">
                {visibles.cantidad}
              </Texto>
            ) : null}
            {f.tipo === "producto" ? <NotaRegalo>El envío lo pagas tú. La talla se la pedimos a quien gane.</NotaRegalo> : null}
            {f.valor ? (
              <Tarjeta>
                <View accessible accessibilityLabel={`Vas a entregar ${formatearPesos(total)}: ${f.cantidad} por ${formatearPesos(f.valor)}`} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3], flexWrap: "wrap" }}>
                  <View>
                    <Texto nivel="h3" accessibilityRole="text">
                      Vas a entregar
                    </Texto>
                    <Texto nivel="pie" tono="secundario">
                      {`${f.cantidad} × ${formatearPesos(f.valor)}`}
                    </Texto>
                  </View>
                  <Texto nivel="h2" accessibilityRole="text">
                    {formatearPesos(total)}
                  </Texto>
                </View>
              </Tarjeta>
            ) : null}
          </Seccion>
        </>
      ) : (
        <>
          <TituloGrande>¿Cuándo se elige?</TituloGrande>
          <Segmentado
            etiqueta="¿Cuándo se elige?"
            opciones={[
              { valor: "fecha", texto: "En una fecha" },
              { valor: "ahora", texto: "Ahora mismo" },
            ]}
            valor={f.cuando}
            onCambiar={(cuando) => (setRevisado(false), cambiar({ cuando }))}
          />
          {f.cuando === "fecha" ? (
            <>
              <CampoFecha
                etiqueta="Fecha"
                valor={f.fecha}
                onCambiar={(v) => cambiar({ fecha: v })}
                minimo={ahora.slice(0, 10)}
                {...(de.antesDe ? { maximo: de.antesDe.slice(0, 10), ayuda: `Antes del ${soloDia(de.antesDe)}, cuando cierran las ventas` } : {})}
                error={visibles.elegirEn}
              />
              <CampoHora valor={f.hora} onCambiar={(v) => cambiar({ hora: v })} />
            </>
          ) : (
            <Tarjeta style={{ flexDirection: "row", gap: 14 }}>
              <Icono nombre="azar" tamano={24} />
              <Texto nivel="pie" style={{ flex: 1 }}>
                Al confirmar, el sistema elige y les avisa de una vez.
              </Texto>
            </Tarjeta>
          )}
          <Seccion titulo="Participan">
            <Grupo>
              <Fila icono="perfil" titulo="Todos los que ya compraron" detalle={`${personas(de.participan)} · una oportunidad cada una`} onPress={() => setCapa("quienes")} />
            </Grupo>
            <NotaRegalo>Tú, tu equipo y quienes comparten tu cuenta bancaria o tu dirección quedan por fuera.</NotaRegalo>
          </Seccion>
        </>
      )}
    </Pantalla>
  );
}

function Cantidad({ texto, marcada, etiqueta, onPress }: { texto: string; marcada: boolean; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      role="radio"
      aria-checked={marcada}
      accessibilityState={{ checked: marcada }}
      accessibilityLabel={etiqueta}
      style={({ pressed }) => [{ flex: 1, minHeight: 58, alignItems: "center", justifyContent: "center", backgroundColor: marcada ? claro.accion : claro.superficieElevada, borderWidth: marcada ? 0 : 1, borderColor: claro.borde }, esquina.celda, pressed ? { opacity: 0.8 } : null]}
    >
      <Texto nivel={/\d/.test(texto) ? "h3" : "pieFuerte"} accessibilityRole="text" style={marcada ? { color: claro.sobreAccion } : null}>
        {texto}
      </Texto>
    </Pressable>
  );
}
