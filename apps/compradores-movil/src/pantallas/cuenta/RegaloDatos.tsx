/** Dejar los datos para recibir el regalo (tableros RegaloDatos*, según sea plata, bono o producto) y revisarlos. */
import {
  ErrorDatos,
  fecha,
  limpiarDatosRegalo,
  nombreMedioRegalo,
  validarDatosRegalo,
  type CampoRegalo,
  type DatosRegalo,
  type MedioRegalo,
  type Regalo,
} from "@clover/datos-compradores";
import { Bloque, Campo as CampoBase, Icono as IconoBase, Selector } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Cabecera, Campo, Casilla, Datos, Desplazable, Hoja, Icono, Pantalla, PieFijo, ProveedorTema, Texto, TituloGrande, useTema, type NombreIcono } from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { claro, color, espacio, esquina } from "@/tema";
import { CajaRegalo, Centrado, ConSesion, Fallo, MarcoCuenta, NotaIcono, Pastilla } from "./piezas";
import { EsperaRegalo, useRegalo } from "./regalo-comun";
import { mensajeError, nombreCorto, pegarPesos, resumenDatos, tituloMio } from "./textos";

const MEDIOS: [MedioRegalo, NombreIcono][] = [
  ["nequi", "celular"],
  ["daviplata", "celular"],
  ["llave", "escanear"],
  ["cuenta", "banco"],
];
export const BANCOS = ["Bancolombia", "Banco de Bogotá", "Davivienda", "BBVA Colombia", "Banco de Occidente", "Banco Popular", "Banco AV Villas", "Banco Caja Social", "Banco Agrario", "Scotiabank Colpatria", "Banco Falabella", "Itaú", "Nu", "Lulo Bank"];
const TITULO = { dinero: "¿A dónde te lo envían?", bono: "¿A qué correo te lo envían?", producto: "¿A dónde te lo llevan?" } as const;

function Medios({ valor, onCambio }: { valor: MedioRegalo; onCambio: (m: MedioRegalo) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Dónde lo recibes" style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
      {MEDIOS.map(([id, icono]) => {
        const elegido = valor === id;
        return (
          <Pressable
            key={id}
            onPress={() => onCambio(id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: elegido, selected: elegido }}
            accessibilityLabel={nombreMedioRegalo(id)}
            style={({ pressed }) => [
              { flexBasis: "46%", flexGrow: 1, minHeight: 84, padding: 14, gap: espacio[2], justifyContent: "space-between", backgroundColor: elegido ? color.estructura : claro.superficieElevada, borderWidth: 2, borderColor: elegido ? color.estructura : claro.borde, opacity: pressed ? 0.8 : 1 },
              esquina.chica,
            ]}
          >
            <IconoBase nombre={icono} tamano={24} color={elegido ? color.sobreEstructura : claro.texto} />
            <Texto nivel="h3" style={{ fontSize: 15, color: elegido ? color.sobreEstructura : claro.texto }}>
              {nombreMedioRegalo(id)}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
}

function CampoSelector({ etiqueta, valor, opciones, marcador, error, onCambio }: { etiqueta: string; valor: string; opciones: { valor: string; etiqueta: string }[]; marcador: string; error?: string; onCambio: (v: string) => void }) {
  return (
    <CampoBase etiqueta={etiqueta} error={error}>
      <Selector etiqueta={etiqueta} marcador={marcador} valor={valor || undefined} opciones={opciones} alCambiar={onCambio} />
    </CampoBase>
  );
}

function Formulario({ regalo }: { regalo: Regalo }) {
  const repo = useRepositorio();
  const { sesion, avisar } = useApp();
  const tema = useTema();
  const quien = nombreCorto(regalo.rifador);
  const m = regalo.mio;
  const [d, setD] = useState<DatosRegalo>(() => ({
    ...(regalo.tipo === "dinero" ? { medio: "nequi" as const, titular: sesion ? `${sesion.nombre} ${sesion.apellido}` : "" } : {}),
    ...(regalo.tipo === "bono" ? { correo: sesion?.correo ?? "" } : {}),
    ...m?.datos,
  }));
  const [errores, setErrores] = useState<Partial<Record<CampoRegalo, string>>>({});
  const [revisando, setRevisando] = useState(false);
  const [acepta, setAcepta] = useState(false);
  const [faltaAceptar, setFaltaAceptar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const cambiar = (c: Partial<DatosRegalo>) => {
    setD((x) => ({ ...x, ...c }));
    setErrores((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in c))));
  };
  const volver = () => volverAtras(`/regalos/${encodeURIComponent(regalo.id)}`);

  const revisar = () => {
    const e = validarDatosRegalo(regalo.tipo, d);
    setErrores(e);
    if (Object.keys(e).length > 0) return;
    setFallo(null);
    setRevisando(true);
  };
  const enviar = async () => {
    if (!acepta) return setFaltaAceptar(true);
    setOcupado(true);
    setFallo(null);
    try {
      await repo.dejarDatosRegalo(regalo.id, limpiarDatosRegalo(regalo.tipo, d));
      setRevisando(false);
      avisar(`Listo. ${quien} ya tiene tus datos.`);
      router.dismissTo(`/regalos/${encodeURIComponent(regalo.id)}`);
    } catch (e) {
      const campo = e instanceof ErrorDatos ? (e.detalle as { campo?: string } | undefined)?.campo : undefined;
      if (campo && campo in d) {
        setErrores({ [campo as CampoRegalo]: mensajeError(e, "Revisa este dato.") });
        setRevisando(false);
      } else setFallo(mensajeError(e, "No pudimos enviar tus datos. Intenta otra vez."));
      setOcupado(false);
    }
  };

  const medio = d.medio ?? "nequi";
  return (
    <Pantalla sinZonaInferior testID="regalo-datos">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Cabecera titulo="Tu regalo" onAtras={volver} />
        <Desplazable contentContainerStyle={{ gap: espacio[5] }}>
          <TituloGrande detalle={`Solo lo ve ${quien} y se borra 30 días después.`}>{TITULO[regalo.tipo]}</TituloGrande>

          {regalo.tipo === "bono" ? (
            <>
              <Bloque tono="menta" style={{ padding: 20, gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: espacio[4] }}>
                  <CajaRegalo />
                  <Pastilla texto="Bono" />
                </View>
                <Texto nivel="rotulo">{regalo.nombre}</Texto>
                <Texto nivel="h1">{pegarPesos(tituloMio(m?.que ?? regalo.que))}</Texto>
                {regalo.descripcion || regalo.bonoVence ? <Texto nivel="pie">{[regalo.descripcion, regalo.bonoVence ? `Vence el ${fecha(regalo.bonoVence)}.` : ""].filter(Boolean).join(" ")}</Texto> : null}
              </Bloque>
              <Campo etiqueta="Correo" ayuda="El bono llega aquí y queda guardado en Tus regalos." error={errores.correo} value={d.correo ?? ""} onChangeText={(correo) => cambiar({ correo })} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={false} />
            </>
          ) : regalo.tipo === "producto" ? (
            <>
              <View style={[{ flexDirection: "row", alignItems: "center", gap: 14, padding: espacio[4], backgroundColor: tema.superficieElevada, borderWidth: 1, borderColor: tema.borde }, esquina.tarjeta]}>
                <CajaRegalo tamano={44} />
                <View style={{ flex: 1 }}>
                  <Texto nivel="h3">{pegarPesos(tituloMio(m?.que ?? regalo.que))}</Texto>
                  <Texto nivel="pie" tono="2">{`El envío lo paga ${quien}`}</Texto>
                </View>
              </View>
              <Campo etiqueta="Dirección" ayuda="Con barrio, torre y apartamento." error={errores.direccion} value={d.direccion ?? ""} onChangeText={(direccion) => cambiar({ direccion })} autoComplete="street-address" />
              <Campo etiqueta="Ciudad" error={errores.ciudad} value={d.ciudad ?? ""} onChangeText={(ciudad) => cambiar({ ciudad })} />
              {!m || m.pide.includes("talla") ? <Campo etiqueta="Talla (opcional)" error={errores.talla} value={d.talla ?? ""} onChangeText={(talla) => cambiar({ talla })} autoCapitalize="characters" /> : null}
            </>
          ) : (
            <>
              <Medios valor={medio} onCambio={(nuevo) => cambiar({ medio: nuevo, numero: "" })} />
              {medio === "llave" ? (
                <Campo etiqueta="Tu llave" ayuda="Sirve la de cualquier banco." placeholder="Celular, cédula, correo o @alias" error={errores.llave} value={d.llave ?? ""} onChangeText={(llave) => cambiar({ llave })} autoCapitalize="none" autoCorrect={false} />
              ) : medio === "cuenta" ? (
                <>
                  <CampoSelector etiqueta="Banco" marcador="Elige el banco" valor={d.banco ?? ""} error={errores.banco} opciones={BANCOS.map((b) => ({ valor: b, etiqueta: b }))} onCambio={(banco) => cambiar({ banco })} />
                  <CampoSelector
                    etiqueta="Tipo de cuenta"
                    marcador="Elige una"
                    valor={d.tipoCuenta ?? ""}
                    error={errores.tipoCuenta}
                    opciones={[
                      { valor: "ahorros", etiqueta: "Ahorros" },
                      { valor: "corriente", etiqueta: "Corriente" },
                    ]}
                    onCambio={(v) => cambiar({ tipoCuenta: v === "corriente" ? "corriente" : "ahorros" })}
                  />
                  <Campo etiqueta="Número de cuenta" keyboardType="number-pad" error={errores.numero} value={d.numero ?? ""} onChangeText={(numero) => cambiar({ numero })} />
                </>
              ) : (
                <Campo etiqueta={`Número de ${nombreMedioRegalo(medio)}`} keyboardType="number-pad" autoComplete="tel" error={errores.numero} value={d.numero ?? ""} onChangeText={(numero) => cambiar({ numero })} />
              )}
              <Campo etiqueta="A nombre de" ayuda="Tiene que ser tuya." error={errores.titular} value={d.titular ?? ""} onChangeText={(titular) => cambiar({ titular })} autoComplete="name" sufijo={<Icono nombre="candado" tamano={20} color={tema.textoTerciario} />} />
              {medio === "cuenta" ? <Campo etiqueta="Documento del titular" ayuda="El banco lo pide para pasarte la plata." error={errores.documento} value={d.documento ?? ""} onChangeText={(documento) => cambiar({ documento })} autoComplete="off" /> : null}
            </>
          )}
          <NotaIcono menta>Con esto basta. No des claves, códigos ni el número de tu tarjeta.</NotaIcono>
        </Desplazable>
      </KeyboardAvoidingView>
      <PieFijo>
        <Boton bloque onPress={revisar}>
          Revisar
        </Boton>
      </PieFijo>
      <Hoja
        visible={revisando}
        onCerrar={() => setRevisando(false)}
        bloqueada={ocupado}
        titulo="¿Está bien así?"
        testID="regalo-revisar"
        acciones={
          <>
            <Boton bloque cargando={ocupado} onPress={() => void enviar()}>
              Enviar mis datos
            </Boton>
            <Boton bloque variante="secundario" deshabilitado={ocupado} onPress={() => setRevisando(false)}>
              Corregir
            </Boton>
          </>
        }
      >
        <View style={{ gap: espacio[4] }}>
          <Datos pares={resumenDatos(regalo, limpiarDatosRegalo(regalo.tipo, d)).map((p) => ({ ...p, valor: pegarPesos(p.valor) }))} />
          <Casilla
            marcada={acepta}
            onCambio={(v) => {
              setAcepta(v);
              setFaltaAceptar(false);
            }}
            error={faltaAceptar ? "Márcala para poder enviarlos." : undefined}
          >
            {`Le doy estos datos a ${quien} solo para recibir el regalo.`}
          </Casilla>
          {fallo ? <Fallo>{fallo}</Fallo> : null}
        </View>
      </Hoja>
    </Pantalla>
  );
}

function Carga({ id }: { id: string }) {
  const c = useRegalo(id);
  if (c.estado !== "listo") return <EsperaRegalo carga={c} />;
  if (c.datos.mio?.puede.dejarDatos)
    return (
      <ProveedorTema nombre="claro">
        <Formulario regalo={c.datos} />
      </ProveedorTema>
    );
  const ver = () => router.dismissTo(`/regalos/${encodeURIComponent(id)}`);
  return (
    <MarcoCuenta respaldo="/regalos" centrada>
      <Centrado icono="candado" tono="gris" titulo="Tus datos ya no se pueden cambiar" texto="Este regalo ya se envió o ya se cerró." acciones={[{ texto: "Ver el regalo", onPress: ver }]} />
    </MarcoCuenta>
  );
}

export default function RegaloDatos() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  return (
    <ConSesion ruta={`/regalos/${encodeURIComponent(id)}/datos`} texto="Entra con la cuenta que compró para dejar tus datos.">
      <Carga id={id} />
    </ConSesion>
  );
}
