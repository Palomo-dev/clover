/**
 * C15 · Escáner de QR (`/verificar/escaner`). Cámara trasera con marco cuadrado de 240 × 240 y velo
 * al 60 %; lee solo QR (`barcodeScannerSettings`). Un QR de Clover cierra el escáner y muestra el
 * resultado en el verificador; un QR de otro sitio no abre nada. Antes, Permiso previo o estado negado.
 */
import { respaldoDeQr } from "@clover/datos-compradores";
import { CajaCamara } from "@clover/ui-movil";
import { type BarcodeScanningResult, CameraView } from "expo-camera";
import { Stack, router } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, Vibration, View } from "react-native";
import { Aviso, Boton, Pantalla, Texto } from "@/locales";
import { PermisoNegado } from "@/permisos/permisos";
import { color, espacio, margen } from "@/tema";
import { EncabezadoCamara, MarcoVisor } from "./comun/componentes";
import { ConCamara, type TextosCamara } from "./comun/ConCamara";
import { devolverEscaneo } from "./comun/estado";
import { codigoDeTexto } from "./comun/texto";
import { BotonLinterna } from "./comun/VisorCedula";

export default function C15Escaner() {
  const cerrar = () => (router.canGoBack() ? router.back() : router.replace("/verificar"));
  const escribir = () => {
    devolverEscaneo(null);
    cerrar();
  };
  const textos: TextosCamara = {
    previa: { texto: "La usamos solo para leer el QR del boleto. No tomamos fotos ni grabamos." },
    negado: { texto: "Para escanear el QR, activa la cámara en Ajustes. También puedes escribir el código.", alternativa: { texto: "Escribir el código", onPress: escribir } },
  };
  return (
    <ConCamara textos={textos} onCerrar={cerrar} onAhoraNo={escribir}>
      <Escaner onCerrar={cerrar} onEscribir={escribir} textos={textos} />
    </ConCamara>
  );
}

function Escaner({ onCerrar, onEscribir, textos }: { onCerrar: () => void; onEscribir: () => void; textos: TextosCamara }) {
  const [linterna, setLinterna] = useState(false);
  const [ajeno, setAjeno] = useState(false);
  const [sinCamara, setSinCamara] = useState(false);
  const leido = useRef(false);
  const ultimoAjeno = useRef("");

  function alLeer(r: BarcodeScanningResult) {
    if (leido.current) return;
    const codigo = codigoDeTexto(r.data) ?? respaldoDeQr(r.data);
    if (!codigo) {
      if (ultimoAjeno.current !== r.data) {
        ultimoAjeno.current = r.data;
        setAjeno(true);
      }
      return;
    }
    leido.current = true;
    Vibration.vibrate(30);
    devolverEscaneo(codigo);
    onCerrar();
  }

  if (sinCamara) {
    return (
      <Pantalla>
        <PermisoNegado forma="camara" titulo="La cámara está desactivada" texto={textos.negado.texto} alternativa={textos.negado.alternativa} />
      </Pantalla>
    );
  }

  return (
    <Pantalla negativa>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <EncabezadoCamara titulo="Escanear" onCerrar={onCerrar} derecha={<BotonLinterna encendida={linterna} onPress={() => setLinterna((v) => !v)} />} />
      <View style={{ flex: 1 }}>
        <CajaCamara>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={linterna}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={alLeer}
            onMountError={() => setSinCamara(true)}
          />
        </CajaCamara>
        <MarcoVisor
          ancho={240}
          alto={240}
          abajo={
            <View style={{ gap: espacio[3], alignItems: "center", alignSelf: "stretch" }} accessibilityLiveRegion="polite">
              <View style={{ gap: 2 }}>
                <Texto nivel="h3" alineacion="center">
                  Apunta al QR del boleto
                </Texto>
                <Texto alineacion="center" tono="2">
                  Lo lee solo
                </Texto>
              </View>
              {ajeno ? <Aviso style={{ alignSelf: "stretch" }}>Este QR no es de Clover.</Aviso> : null}
            </View>
          }
        />
      </View>
      <View style={{ paddingHorizontal: margen, paddingVertical: espacio[4], backgroundColor: color.estructura, alignItems: "center" }}>
        <Boton bloque variante="secundario" onPress={onEscribir}>
          Escribir el código
        </Boton>
      </View>
    </Pantalla>
  );
}
