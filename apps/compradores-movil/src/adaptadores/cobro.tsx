/**
 * Pagar sin salir de la app (C6 y C31), con una pasarela de verdad. Lo escrito vive en esta pantalla: el número de la
 * tarjeta va del teléfono a la pasarela (`codigoDeTarjeta`) y Clover nunca lo recibe.
 */
import { buscarBanco, COBRO_VACIO, ErrorDatos, MEDIOS_PAGO, revisarCobro, type CamposCobro, type ErroresCobro, type FormularioCobro, type MedioPago, type ResultadoPago } from "@clover/datos-compradores";
import { Campo as CampoGrupo, CodigoVerificacion } from "@clover/ui-movil";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, Campo, Casilla, Chip, FilaChips, Segmentado } from "../locales/controles";
import { Tarjeta } from "../locales/bloques";
import { Icono } from "../locales/Icono";
import { Texto, useTema } from "../locales/Texto";
import { espacio } from "../tema";

const CUOTAS = [1, 2, 3, 6, 12] as const;

const cifras = (t: string, tope: number) => t.replace(/\D/g, "").slice(0, tope);
const enGrupos = (t: string, cortes: number[]) => cortes.map((c, i) => t.slice(cortes[i - 1] ?? 0, c)).filter(Boolean);
const TARJETA = (t: string) => enGrupos(cifras(t, 19), [4, 8, 12, 16, 19]).join(" ");
/** El teléfono puede llenarlo con el año completo: «12/2029». */
const VENCE = (t: string) => {
  const n = cifras(t, 6);
  return enGrupos(n.length === 6 ? n.slice(0, 2) + n.slice(4) : n.slice(0, 4), [2, 4]).join("/");
};
const CELULAR = (t: string) => enGrupos(cifras(t.replace(/^\s*\+57/, ""), 10), [3, 6, 10]).join(" ");

export const tituloCobro = (medio: MedioPago) => `Paga con ${medio === "tarjeta" ? "tarjeta" : MEDIOS_PAGO[medio]}`;

const abrirEnlace = (url: string) => void WebBrowser.openBrowserAsync(url, { dismissButtonStyle: "close" }).catch(() => Linking.openURL(url).catch(() => undefined));

export type ComoSePaga = { estado: "cargando" | "simulado" | "afuera" } | { estado: "dentro"; formulario: FormularioCobro };

/** Cómo se paga esa reserva con ese medio: aquí mismo o en la página de la pasarela. */
export function useComoSePaga(reservaId: string | undefined, medio: MedioPago | undefined): ComoSePaga {
  const repo = useRepositorio();
  const clave = reservaId && medio ? `${reservaId} ${medio}` : "";
  const [listo, setListo] = useState<{ clave: string; como: ComoSePaga } | null>(null);
  useEffect(() => {
    if (!reservaId || !medio) return;
    let vigente = true;
    const poner = (como: ComoSePaga) => vigente && setListo({ clave, como });
    repo
      .pagoExterno()
      .then(async (externo) => {
        if (!externo) return poner({ estado: "simulado" });
        const formulario = await repo.formularioPago(reservaId, medio);
        poner(formulario ? { estado: "dentro", formulario } : { estado: "afuera" });
      })
      .catch(() => poner({ estado: "afuera" }));
    return () => {
      vigente = false;
    };
  }, [repo, reservaId, medio, clave]);
  return listo?.clave === clave ? listo.como : { estado: "cargando" };
}

/** Daviplata, después de «Recibir el código»: la persona escribe el que le llegó por mensaje de texto. */
export interface PasoCodigo {
  ocupado: boolean;
  /** «Ese no es. Te queda 1 intento.» */
  error: string | null;
  aviso: string | null;
  /** Cambia con cada código pedido: las casillas empiezan vacías. */
  vuelta: number;
  alEntregar: (codigo: string) => void;
  alPedirOtro: () => void;
}

const SIN_PASO = { error: null, aviso: null, ocupado: false };

/** El paso del código en una reserva. `paso` es null mientras no se está esperando uno. */
export function usePasoCodigo(
  reservaId: string,
  cada: {
    /** Pasados `esperaMs`, la pasarela todavía no dice cómo quedó. */
    alEsperar: () => void;
    esperaMs: number;
    /** No era, o no se pudo entregar: se vuelve a las casillas. */
    alVolver: () => void;
    alTerminar: (pago: Exclude<ResultadoPago, { estado: "codigo" }>) => void;
  },
) {
  const repo = useRepositorio();
  const [estado, setEstado] = useState<{ reservaId: string; vuelta: number; ocupado: boolean; error: string | null; aviso: string | null } | null>(null);
  const abrir = () => setEstado((e) => ({ reservaId, vuelta: (e?.vuelta ?? 0) + 1, ...SIN_PASO }));
  const poner = (c: { ocupado: boolean } | { error: string }) => setEstado((e) => e && { ...e, ...SIN_PASO, ...c });
  const falla = (e: unknown) => poner({ error: e instanceof ErrorDatos && e.message ? e.message : "No pudimos confirmar el pago. Inténtalo de nuevo." });
  const entregar = async (codigo: string) => {
    poner({ ocupado: true });
    const espera = setTimeout(cada.alEsperar, cada.esperaMs);
    try {
      const pago = await repo.entregarCodigoPago(reservaId, codigo);
      clearTimeout(espera);
      if (pago.estado === "codigo") {
        abrir();
        cada.alVolver();
      } else {
        setEstado(null);
        cada.alTerminar(pago);
      }
    } catch (e) {
      clearTimeout(espera);
      falla(e);
      cada.alVolver();
    }
  };
  const pedirOtro = async () => {
    poner({ ocupado: true });
    try {
      await repo.pedirOtroCodigoPago(reservaId);
      setEstado((e) => e && { ...e, ...SIN_PASO, vuelta: e.vuelta + 1, aviso: "Te enviamos otro código." });
    } catch (e) {
      falla(e);
    }
  };
  const paso: PasoCodigo | null =
    estado?.reservaId === reservaId
      ? { ocupado: estado.ocupado, error: estado.error, aviso: estado.aviso, vuelta: estado.vuelta, alEntregar: (c) => void entregar(c), alPedirOtro: () => void pedirOtro() }
      : null;
  return { paso, abrir, cerrar: () => setEstado(null) };
}

/** Lámina «Escribe el código»: las seis casillas, «Pagar» y «Pedir otro código». */
export function FormularioCodigo({ paso, ...resto }: { paso: PasoCodigo; total: string; textoBoton?: string; breve?: boolean }) {
  return <CasillasCodigo key={paso.vuelta} paso={paso} {...resto} />;
}

function CasillasCodigo({ paso, total, textoBoton = "Pagar", breve }: { paso: PasoCodigo; total: string; textoBoton?: string; breve?: boolean }) {
  const [codigo, setCodigo] = useState("");
  const [faltan, setFaltan] = useState(false);
  const error = faltan ? "Escribe las 6 cifras." : paso.error;
  const pagar = () => {
    setFaltan(codigo.length < 6);
    if (codigo.length === 6) paso.alEntregar(codigo);
  };
  return (
    <View style={{ gap: espacio[4] }}>
      {breve ? null : <CabezaCobro total={total} />}
      <Texto tono="2">Te lo envió Daviplata por mensaje de texto. Al escribirlo, apruebas el pago.</Texto>
      <CampoGrupo etiqueta="Código de 6 cifras" error={error ?? undefined} ayuda="No se lo des a nadie. Clover no lo guarda.">
        <CodigoVerificacion
          autoFocus
          etiqueta="Código de 6 cifras"
          valor={codigo}
          deshabilitado={paso.ocupado}
          alCambiar={(v) => {
            setCodigo(v);
            setFaltan(false);
          }}
        />
      </CampoGrupo>
      {paso.aviso && !error ? (
        <Texto nivel="pieFuerte" accessibilityLiveRegion="polite">
          {paso.aviso}
        </Texto>
      ) : null}
      <Boton variante="compra" bloque cargando={paso.ocupado} onPress={pagar} dato={total} etiqueta={`${textoBoton} ${total}`}>
        {textoBoton}
      </Boton>
      <Boton variante="secundario" bloque deshabilitado={paso.ocupado} onPress={paso.alPedirOtro}>
        Pedir otro código
      </Boton>
    </View>
  );
}

function CabezaCobro({ total }: { total: string }) {
  return (
    <View style={{ gap: espacio[2] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
        <Icono nombre="candado" tamano={16} />
        <Texto nivel="pieFuerte" tono="2">
          Formulario de la pasarela de pagos
        </Texto>
      </View>
      <Texto nivel="h1" accessibilityLabel={`Total: ${total}`}>
        {total}
      </Texto>
    </View>
  );
}

export interface PropsFormularioCobro {
  formulario: FormularioCobro;
  medio: MedioPago;
  /** «$ 80.000» */
  total: string;
  pagando: boolean;
  /** Lo que la pasarela no aceptó: va bajo el primer campo. */
  error?: string | null;
  onCobrar: (campos: CamposCobro) => void;
  onCancelar?: () => void;
  textoBoton?: string;
  /** Sin el rótulo ni el valor en grande: la pantalla ya los muestra. */
  breve?: boolean;
}

export function FormularioCobroPasarela({ formulario, medio, total, pagando, error, onCobrar, onCancelar, textoBoton = "Pagar", breve }: PropsFormularioCobro) {
  const [campos, setCampos] = useState<CamposCobro>(COBRO_VACIO);
  const [errores, setErrores] = useState<ErroresCobro>({});
  const [escrito, setEscrito] = useState("");
  const poner = <C extends keyof CamposCobro>(campo: C, valor: CamposCobro[C]) => {
    setCampos((c) => ({ ...c, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
  };
  const cobrar = () => {
    const faltan = revisarCobro(medio, campos);
    setErrores(faltan);
    if (Object.keys(faltan).length === 0) onCobrar(campos);
  };
  const comunes = { editable: !pagando } as const;
  return (
    <View style={{ gap: espacio[4] }}>
      {breve ? null : <CabezaCobro total={total} />}
      {medio === "tarjeta" ? (
        <>
          <Campo
            etiqueta="Número de la tarjeta"
            placeholder="0000 0000 0000 0000"
            keyboardType="number-pad"
            mono
            autoComplete="cc-number"
            value={campos.numero}
            onChangeText={(t) => poner("numero", TARJETA(t))}
            error={errores.numero ?? error ?? undefined}
            {...comunes}
          />
          <View style={{ flexDirection: "row", gap: espacio[3] }}>
            <Campo style={{ flex: 1 }} etiqueta="Vence" placeholder="MM/AA" keyboardType="number-pad" mono autoComplete="cc-exp" value={campos.vence} onChangeText={(t) => poner("vence", VENCE(t))} error={errores.vence} {...comunes} />
            <Campo
              style={{ flex: 1 }}
              etiqueta="CVV"
              placeholder="000"
              ayuda="Los 3 números del respaldo."
              keyboardType="number-pad"
              mono
              secureTextEntry
              autoComplete="cc-csc"
              value={campos.cvv}
              onChangeText={(t) => poner("cvv", cifras(t, 4))}
              error={errores.cvv}
              {...comunes}
            />
          </View>
          <Campo etiqueta="Nombre como aparece en la tarjeta" autoCapitalize="characters" autoComplete="name" value={campos.nombre} onChangeText={(t) => poner("nombre", t.slice(0, 60))} error={errores.nombre} {...comunes} />
          <View style={{ gap: 6 }}>
            <Texto nivel="pieFuerte">Cuotas</Texto>
            <FilaChips>
              {CUOTAS.map((c) => (
                <Chip key={c} activo={campos.cuotas === c} onPress={() => poner("cuotas", c)} deshabilitado={pagando}>
                  {c === 1 ? "1 cuota" : `${c} cuotas`}
                </Chip>
              ))}
            </FilaChips>
            <Texto nivel="pie" tono="2">
              Solo con tarjeta de crédito.
            </Texto>
          </View>
        </>
      ) : medio === "pse" ? (
        <>
          <Segmentado
            etiqueta="Tipo de persona"
            valor={campos.persona}
            onCambio={(v) => poner("persona", v)}
            opciones={[
              { valor: "natural", texto: "Natural" },
              { valor: "juridica", texto: "Jurídica" },
            ]}
          />
          <View>
            <Campo
              etiqueta="Banco"
              placeholder="Busca tu banco"
              autoComplete="off"
              autoCorrect={false}
              value={escrito}
              onChangeText={(t) => {
                setEscrito(t);
                poner("banco", "");
              }}
              ayuda="Te llevamos a tu banco y vuelves aquí al terminar."
              error={errores.banco ?? error ?? undefined}
              {...comunes}
            />
            {escrito.trim() && !campos.banco ? (
              <Bancos
                hallados={buscarBanco(formulario.bancos, escrito)}
                onElegir={(codigo, nombre) => {
                  setEscrito(nombre);
                  poner("banco", codigo);
                }}
              />
            ) : null}
          </View>
        </>
      ) : medio === "daviplata" ? (
        <>
          <Tarjeta gris>
            <Texto nivel="cuerpoFuerte">{formulario.documento ?? ""}</Texto>
            <Texto nivel="pie" tono="2">
              La cédula de tu registro
            </Texto>
          </Tarjeta>
          <Texto nivel="pie" tono="2">
            Te llega un código por mensaje de texto al celular de tu Daviplata.
          </Texto>
          {error ? (
            <Texto nivel="pieFuerte" tono="error" accessibilityLiveRegion="polite">
              {error}
            </Texto>
          ) : null}
        </>
      ) : (
        <Campo
          etiqueta={`Celular ${MEDIOS_PAGO[medio]}`}
          placeholder="300 000 0000"
          keyboardType="phone-pad"
          mono
          autoComplete="tel"
          value={campos.celular}
          onChangeText={(t) => poner("celular", CELULAR(t))}
          ayuda="Te llega una notificación para aprobar el pago."
          error={errores.celular ?? error ?? undefined}
          {...comunes}
        />
      )}
      <Casilla marcada={campos.acepta} onCambio={(v) => poner("acepta", v)} error={errores.acepta}>
        <Texto nivel="pie">
          Acepto los{" "}
          <Enlazado onPress={() => abrirEnlace(formulario.terminosUrl)}>términos de la pasarela</Enlazado> y el <Enlazado onPress={() => abrirEnlace(formulario.datosUrl)}>uso de mis datos</Enlazado> para este pago.
        </Texto>
      </Casilla>
      {medio === "daviplata" ? (
        <Boton variante="compra" bloque cargando={pagando} onPress={cobrar}>
          Recibir el código
        </Boton>
      ) : (
        <Boton variante="compra" bloque cargando={pagando} onPress={cobrar} dato={total} etiqueta={`${textoBoton} ${total}`}>
          {textoBoton}
        </Boton>
      )}
      {onCancelar ? (
        <Boton variante="secundario" bloque deshabilitado={pagando} onPress={onCancelar}>
          Cancelar
        </Boton>
      ) : null}
    </View>
  );
}

function Enlazado({ onPress, children }: { onPress: () => void; children: string }) {
  return (
    <Texto nivel="pieFuerte" tono="verde" style={{ textDecorationLine: "underline" }} role="link" onPress={onPress}>
      {children}
    </Texto>
  );
}

function Bancos({ hallados, onElegir }: { hallados: { codigo: string; nombre: string }[]; onElegir: (codigo: string, nombre: string) => void }) {
  const tema = useTema();
  if (hallados.length === 0)
    return (
      <Texto nivel="pie" tono="2" style={{ paddingVertical: espacio[3] }}>
        No encontramos ese banco.
      </Texto>
    );
  return (
    <View>
      {hallados.map((b) => (
        <Pressable key={b.codigo} role="button" accessibilityLabel={b.nombre} onPress={() => onElegir(b.codigo, b.nombre)} style={({ pressed }) => ({ minHeight: 48, justifyContent: "center", borderBottomWidth: 1, borderBottomColor: tema.borde, opacity: pressed ? 0.6 : 1 })}>
          <Texto>{b.nombre}</Texto>
        </Pressable>
      ))}
    </View>
  );
}
