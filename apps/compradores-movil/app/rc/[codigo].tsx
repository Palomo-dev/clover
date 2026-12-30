/** Enlace del QR de un respaldo (`goclover.app/rc/00142`): lo abre en el verificador */
import { respaldoDeQr } from "@clover/datos-compradores";
import { Redirect, useLocalSearchParams } from "expo-router";

export default function EnlaceRespaldo() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  return <Redirect href={`/verificar/${respaldoDeQr(`/rc/${codigo}`) ?? encodeURIComponent(codigo)}`} />;
}
