/** El en vivo de una rifa: un solo enlace para antes, durante y después. Se abre desde Rifas, la ficha, un aviso o un enlace. */
import { ErrorDatos, frenoDe } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Traducida } from "@/idiomas";
import { ErrorCarga } from "@/locales";
import { RifaOculta } from "../control/enCompra";
import { Centrado, Esperando, MarcoCuenta } from "../cuenta/piezas";
import { AlAire } from "./AlAire";
import { SinAire } from "./SinAire";
import { noExiste, useEnVivo } from "./usar-en-vivo";

export default function EnVivo() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  // Lo de quien mira (si lo sigue, si puede comentar) depende de su cuenta: primero se sabe si hay.
  const { cargandoSesion } = useApp();
  return <Traducida>{cargandoSesion ? <Marco>{ESPERANDO}</Marco> : <Pagina key={id} rifaId={id} />}</Traducida>;
}

const ESPERANDO = <Esperando etiqueta="Cargando el en vivo" altos={[264, 72]} />;

const Marco = ({ children, centrada }: { children: ReactNode; centrada?: boolean }) => (
  <MarcoCuenta titulo="En vivo" respaldo="/rifas" centrada={centrada}>
    {children}
  </MarcoCuenta>
);

function Pagina({ rifaId }: { rifaId: string }) {
  const vivo = useEnVivo(rifaId);
  const { pagina, ahora, error } = vivo;
  // La ficha viene con la página. Si no vino, se pide aparte.
  const seVe = vivo.verRifa === "si";
  const falta = seVe && pagina !== null && !pagina.ficha;
  const carga = useCarga(async (r) => (falta ? (await r.rifa(rifaId)).rifa : null), [rifaId, falta]);
  const ficha = seVe ? (pagina?.ficha ?? carga.datos ?? null) : null;

  if (pagina && !noExiste(error)) return ahora.enVivo ? <AlAire vivo={vivo} pagina={pagina} ahora={ahora} ficha={ficha} /> : <SinAire pagina={pagina} estado={ahora.estado} ficha={ficha} />;
  if (!error) return <Marco>{ESPERANDO}</Marco>;
  // Con la autoexclusión activa no se ven las rifas: decide el servidor.
  if (frenoDe(error)?.tipo === "autoexclusion") return <RifaOculta error={error} />;
  if (noExiste(error))
    return (
      <Marco centrada>
        <Centrado
          icono="buscar"
          tono="gris"
          titulo="Esta rifa ya no está"
          texto="El enlace está mal escrito o la rifa se retiró. Si compraste un boleto, sigue en Boletos."
          acciones={[
            { texto: "Ver rifas", onPress: () => router.navigate("/rifas") },
            { texto: "Mis boletos", onPress: () => router.navigate("/boletos") },
          ]}
        />
      </Marco>
    );
  if (error instanceof ErrorDatos && error.codigo === "sin_conexion")
    return (
      <Marco centrada>
        <Centrado icono="sin-red" tono="gris" titulo="Sin conexión" texto="Revisa tu conexión e inténtalo de nuevo." acciones={[{ texto: "Reintentar", onPress: vivo.reintentar }]} />
      </Marco>
    );
  return (
    <Marco centrada>
      <ErrorCarga onReintentar={vivo.reintentar} />
    </Marco>
  );
}
