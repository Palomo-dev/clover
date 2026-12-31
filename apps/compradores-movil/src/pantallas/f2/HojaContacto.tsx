/** C16 · Cambiar el celular o el correo: el dato nuevo y el código que le llega a ese dato. */
import { type Comprador, ErrorDatos } from "@clover/datos-compradores";
import { Campo as CampoBase, CodigoVerificacion } from "@clover/ui-movil";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, Campo, Enlace, Hoja, Texto } from "@/locales";
import { espacio } from "@/tema";

export type CualContacto = "celular" | "correo";

const ESPERA = 60;

function textoError(e: unknown, cual: CualContacto): string {
  const codigo = e instanceof ErrorDatos ? e.codigo : null;
  const suyo = e instanceof ErrorDatos && e.message && e.message !== codigo ? e.message : null;
  if (codigo === "destino_en_uso") return `Ese ${cual} ya es de otra cuenta. Usa otro o ingresa con esa cuenta.`;
  if (codigo === "codigo_invalido") return suyo ?? "El código no es correcto. Revísalo e intenta de nuevo.";
  if (codigo === "sin_conexion") return "No pudimos guardar el cambio. Revisa tu conexión e intenta de nuevo.";
  return suyo ?? "No pudimos guardar el cambio. Intenta de nuevo.";
}

export function HojaContacto({ cual, porConfirmar = "", onCerrar, onListo }: { cual: CualContacto | null; /** El celular de su registro: ya queda escrito. */ porConfirmar?: string; onCerrar: () => void; onListo: (persona: Comprador) => void }) {
  const repo = useRepositorio();
  // Se conserva mientras la hoja se cierra, para que el texto no cambie a la vista.
  const [ultimo, setUltimo] = useState<CualContacto>("celular");
  if (cual && cual !== ultimo) setUltimo(cual);
  const [escrito, setNuevo] = useState<string | null>(null);
  const nuevo = escrito ?? (ultimo === "celular" ? porConfirmar : "");
  const [codigo, setCodigo] = useState("");
  const [enviadoA, setEnviadoA] = useState<string | null>(null);
  const [restante, setRestante] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const celular = ultimo === "celular";

  useEffect(() => {
    if (!enviadoA || restante <= 0) return;
    const t = setTimeout(() => setRestante((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [enviadoA, restante]);

  const alDato = () => {
    setEnviadoA(null);
    setCodigo("");
    setError(null);
  };
  const cerrar = () => {
    alDato();
    setNuevo(null);
    onCerrar();
  };
  const intentar = async (accion: () => Promise<void>) => {
    if (ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      await accion();
    } catch (e) {
      // Un código malo se corrige ahí mismo; lo demás vuelve al dato.
      if (e instanceof ErrorDatos && e.codigo === "codigo_invalido") setCodigo("");
      else if (!(e instanceof ErrorDatos && e.codigo === "sin_conexion")) alDato();
      setError(textoError(e, ultimo));
    } finally {
      setOcupado(false);
    }
  };
  const enviar = () =>
    void intentar(async () => {
      const r = await repo.pedirCambioContacto(nuevo.trim());
      setCodigo("");
      setRestante(ESPERA);
      setEnviadoA(r.enviadoA);
    });
  const confirmar = (cifras: string) =>
    void intentar(async () => {
      const persona = await repo.confirmarCambioContacto(nuevo.trim(), cifras);
      cerrar();
      onListo(persona);
    });

  return (
    <Hoja
      visible={cual !== null}
      onCerrar={cerrar}
      titulo={enviadoA ? "Escribe el código" : celular ? "Cambia tu celular" : "Cambia tu correo"}
      testID="hoja-contacto"
      acciones={
        enviadoA ? (
          <Boton bloque cargando={ocupado} deshabilitado={codigo.length !== 6} onPress={() => confirmar(codigo)}>
            Confirmar
          </Boton>
        ) : (
          <Boton bloque cargando={ocupado} deshabilitado={!nuevo.trim()} onPress={enviar}>
            Enviar código
          </Boton>
        )
      }
    >
      {enviadoA ? (
        <View style={{ gap: espacio[5] }}>
          <Texto tono="2">{celular ? `Lo enviamos por SMS al ${enviadoA}.` : `Lo enviamos al correo ${enviadoA}.`}</Texto>
          <CampoBase etiqueta="Código de 6 cifras" error={error ?? undefined}>
            <CodigoVerificacion
              etiqueta="Código de 6 cifras"
              valor={codigo}
              deshabilitado={ocupado}
              alCambiar={(v) => {
                setCodigo(v);
                setError(null);
              }}
              alCompletar={confirmar}
            />
          </CampoBase>
          {restante > 0 ? <Texto tono="2">{`Reenviar en 00:${String(restante).padStart(2, "0")}`}</Texto> : <Enlace onPress={enviar}>Reenviar código</Enlace>}
          <Enlace onPress={alDato}>{celular ? "Cambiar número" : "Cambiar correo"}</Enlace>
        </View>
      ) : (
        <Campo
          etiqueta={celular ? "Número nuevo" : "Correo nuevo"}
          ayuda="Le enviamos un código para confirmar que es tuyo."
          value={nuevo}
          onChangeText={(v) => {
            setNuevo(v);
            setError(null);
          }}
          prefijo={celular ? "+57" : undefined}
          placeholder={celular ? "300 000 0000" : "nombre@correo.com"}
          keyboardType={celular ? "phone-pad" : "email-address"}
          textContentType={celular ? "telephoneNumber" : "emailAddress"}
          autoComplete={celular ? "tel" : "email"}
          autoCapitalize="none"
          autoCorrect={false}
          deshabilitado={ocupado}
          error={error}
          onSubmitEditing={() => (nuevo.trim() ? enviar() : undefined)}
        />
      )}
    </Hoja>
  );
}
