// Pruebas de @clover/ui-movil: por defecto «reducir movimiento» está activo,
// para que los bucles de Animated (Giro, Esqueleto) no dejen a act() esperando.
// Las pruebas que validan la animación lo apagan con jest.spyOn.
const { AccessibilityInfo } = require("react-native");
jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
