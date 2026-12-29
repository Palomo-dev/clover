/** Tomar una pausa o alargarla: se elige cuánto y rige al confirmar. Nadie la acorta. */
import { cantidad, diaYHora, hastaPausa, type OpcionPausa, type TuControl } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Grupo, Hoja, TituloGrande } from "@/locales";
import { FilaRadio, MarcoCuenta, NotaIcono } from "../cuenta/piezas";
import { compra } from "../f1/comun/compra";
import { NoAplica } from "./Parada";
import { conControl, Frase, Puntos, RUTA, SiFalla, useAccion } from "./piezas";

function Contenido({ control }: { control: TuControl }) {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const { ocupado, fallo, hacer, olvidarFallo } = useAccion();
  const [elegida, setElegida] = useState<OpcionPausa | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  if (control.estado === "autoexclusion") return <NoAplica />;
  const alarga = control.estado === "pausa";
  /* En pausa solo sirven las que terminan después de la que ya tiene. */
  const opciones = control.opciones.pausas.filter((p) => !control.pausa || Date.parse(p.hasta) > Date.parse(control.pausa.hasta));
  const enReserva = compra.enCurso()?.numeros.length ?? 0;
  const empezar = async () => {
    if (!elegida) return;
    if (!(await hacer(() => repo.tomarPausa(elegida.horas, "app")))) return;
    compra.setEnCurso(null);
    setConfirmando(false);
    avisar(alarga ? "Alargaste tu pausa" : "Tu pausa ya empezó");
    router.navigate(RUTA);
  };
  return (
    <MarcoCuenta
      respaldo={RUTA}
      testID="pausa"
      pie={
        <Boton bloque deshabilitado={!elegida} onPress={() => setConfirmando(true)}>
          Continuar
        </Boton>
      }
      capas={
        <Hoja
          visible={confirmando}
          onCerrar={() => (olvidarFallo(), setConfirmando(false))}
          titulo={alarga ? `Pausa de ${elegida?.nombre ?? ""} más` : `Pausa de ${elegida?.nombre ?? ""}`}
          bloqueada={ocupado}
          acciones={
            <View style={{ gap: 10 }}>
              <Boton bloque cargando={ocupado} onPress={() => void empezar()}>
                {alarga ? "Alargar la pausa" : "Empezar la pausa"}
              </Boton>
              <Boton bloque variante="secundario" deshabilitado={ocupado} onPress={() => (olvidarFallo(), setConfirmando(false))}>
                Ahora no
              </Boton>
            </View>
          }
        >
          {elegida ? <Frase fuerte={diaYHora(elegida.hasta)}>{alarga ? `Ahora termina el ${diaYHora(elegida.hasta)}.` : `Empieza ya y termina sola el ${diaYHora(elegida.hasta)}.`}</Frase> : null}
          {!alarga && enReserva > 0 ? (
            <NotaIcono icono="reloj" menta>
              {`Tienes ${cantidad(enReserva, "número")} en reserva sin pagar. ${enReserva === 1 ? "Queda libre." : "Quedan libres."}`}
            </NotaIcono>
          ) : null}
          <SiFalla>{fallo}</SiFalla>
        </Hoja>
      }
    >
      <TituloGrande detalle={alarga ? "Se cuenta desde hoy. Tus boletos siguen en juego." : "No puedes comprar hasta que termine. Tus boletos siguen en juego."}>{alarga ? "Alarga tu pausa" : "Toma una pausa"}</TituloGrande>
      {opciones.length > 0 ? (
        <Grupo>
          {opciones.map((p, i) => (
            <FilaRadio key={p.horas} texto={p.nombre} detalle={hastaPausa(new Date(), p.hasta)} elegida={elegida?.horas === p.horas} onPress={() => setElegida(p)} linea={i < opciones.length - 1} />
          ))}
        </Grupo>
      ) : (
        <NotaIcono icono="info">Ya tienes la pausa más larga. Si necesitas más tiempo, está la autoexclusión.</NotaIcono>
      )}
      <Puntos
        puntos={[
          { icono: "ojo-tachado", titulo: "No ves rifas en venta", detalle: "Tampoco avisos de rifas nuevas" },
          { icono: "candado", titulo: "No se puede acortar", detalle: "Ni pidiéndolo a soporte" },
        ]}
      />
    </MarcoCuenta>
  );
}
export default conControl(Contenido, "Toma una pausa");
