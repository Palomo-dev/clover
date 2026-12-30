/** Hablar con alguien y cómo ayudar a otra persona. La línea es la del país de la cuenta. */
import { lineaDeAyuda, type TuControl } from "@clover/datos-compradores";
import { Bloque, estiloFamilia } from "@clover/ui-movil";
import { router } from "expo-router";
import { Share } from "react-native";
import { Boton, Enlace, Fila, Grupo, Seccion, Tarjeta, Texto, TituloGrande } from "@/locales";
import { useIdioma } from "@/idiomas";
import { color, espacio } from "@/tema";
import { Aparte, MarcoCuenta } from "../cuenta/piezas";
import { conControl, Puntos, RUTA, useLlamar } from "./piezas";

function Contenido({ control }: { control: TuControl }) {
  const llamar = useLlamar(control.lineaAyuda);
  const linea = lineaDeAyuda(control.lineaAyuda);
  const libre = control.estado === "libre";
  return (
    <MarcoCuenta respaldo={RUTA} testID="ayuda-juego">
      <TituloGrande>No tienes que hacerlo a solas</TituloGrande>
      <Bloque tono="pino" style={{ gap: espacio[2] }}>
        <Texto nivel="cuerpoFuerte">{linea.rotulo}</Texto>
        <Texto accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} style={[estiloFamilia(800, "marca"), { fontSize: control.lineaAyuda.length > 4 ? 40 : 88, lineHeight: control.lineaAyuda.length > 4 ? 48 : 94, letterSpacing: -2, color: color.energia }]}>
          {control.lineaAyuda}
        </Texto>
        <Texto nivel="pie">{linea.largo}</Texto>
        <Boton bloque variante="compra" icono="celular" onPress={llamar} style={{ marginTop: espacio[2] }}>
          {`Llamar al ${control.lineaAyuda}`}
        </Boton>
      </Bloque>
      <Seccion titulo="Señales para parar">
        <Puntos
          puntos={[
            { icono: "banco", titulo: "Gastas plata de otra cosa", detalle: "Del arriendo, el mercado o una deuda" },
            { icono: "historial", titulo: "Compras para recuperar", detalle: "Lo que ya gastaste no vuelve con otro boleto" },
            { icono: "ojo-tachado", titulo: "Se lo escondes a alguien", detalle: "O dices que gastaste menos" },
            { icono: "reloj", titulo: "Piensas en eso todo el día", detalle: "Y te cuesta dejarlo" },
          ]}
        />
      </Seccion>
      {control.estado === "autoexclusion" ? null : (
        <Seccion titulo="Empieza hoy">
          <Grupo>
            {libre ? <Fila icono="reloj" titulo="Poner un límite" onPress={() => router.push(`${RUTA}/limite`)} /> : null}
            <Fila icono="pausa" titulo={libre ? "Tomar una pausa" : "Alargar la pausa"} onPress={() => router.push(`${RUTA}/pausa`)} />
            <Fila icono="bloquear" titulo="Autoexclusión" onPress={() => router.push(`${RUTA}/autoexclusion`)} linea={false} />
          </Grupo>
        </Seccion>
      )}
      <Enlace centrado onPress={() => router.push(`${RUTA}/ayuda-otra`)}>
        Me preocupa otra persona
      </Enlace>
    </MarcoCuenta>
  );
}
export default conControl(Contenido, "Hablar con alguien");

function Otra({ control }: { control: TuControl }) {
  const { t } = useIdioma();
  const llamar = useLlamar(control.lineaAyuda);
  const linea = lineaDeAyuda(control.lineaAyuda);
  const compartir = () => void Share.share({ message: `${t("Si comprar boletos dejó de ser un gusto, aquí hay ayuda.")} https://goclover.app/ayuda` }).catch(() => undefined);
  return (
    <MarcoCuenta respaldo={`${RUTA}/ayuda`} testID="ayuda-otra">
      <TituloGrande detalle="La autoexclusión solo la puede pedir cada quien. Tú sí puedes acompañar.">Cómo ayudar a alguien</TituloGrande>
      <Grupo>
        <Fila icono="mensajes" titulo="Háblalo en calma" detalle="Sin regaños y fuera del momento de comprar" />
        <Fila icono="banco" titulo="No le prestes para boletos" detalle="Ni pagues sus deudas de juego" />
        <Fila
          icono="celular"
          titulo={`Llamen a la ${linea.nombre}`}
          detalle={linea.familia}
          derecha={
            <Boton compacto etiqueta={`Llamar a la ${linea.nombre}`} onPress={llamar}>
              Llamar
            </Boton>
          }
        />
        <Fila icono="compartir" titulo="Comparte esta ayuda" detalle="Le llega el enlace, no quién lo pidió" onPress={compartir} linea={false} />
      </Grupo>
      <Seccion titulo="Si es menor de edad">
        <Tarjeta style={{ gap: espacio[3] }}>
          <Texto>En Clover no puede haber cuentas de menores. Cuéntanos y la cerramos.</Texto>
          <Boton bloque variante="secundario" onPress={() => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "cuenta", texto: t("Creo que esta cuenta es de una persona menor de edad: ") } })}>
            Reportar una cuenta
          </Boton>
        </Tarjeta>
      </Seccion>
      <Aparte>Por reserva no te decimos si alguien tiene cuenta, límites o autoexclusión.</Aparte>
    </MarcoCuenta>
  );
}
export const AyudaOtra = conControl(Otra, "Cómo ayudar a alguien");
