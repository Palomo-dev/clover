/**
 * Municipios de Colombia con su código DANE (DIVIPOLA), departamento y coordenadas de la cabecera.
 *
 * Son Bogotá, las capitales de los otros 31 departamentos (la de Cundinamarca es Bogotá) y los municipios
 * grandes de las áreas metropolitanas y de cada región: 125 en total. Códigos, nombres y coordenadas copiados de la DIVIPOLA del DANE publicada en
 * datos.gov.co (conjunto `gdxc-w37w`), consultada el 01/12/2026; los nombres van en mayúsculas y
 * minúsculas. Sirven al repositorio de ejemplo y como respaldo mientras la API no tenga sus rutas.
 */
import type { MunicipioUbicado } from '../logica/registro';

type Fila = [codigoDane: string, nombre: string, latitud: number, longitud: number];

const ANTIOQUIA: Fila[] = [
  ['05001', 'Medellín', 6.246631, -75.581775],
  ['05042', 'Santa Fe de Antioquia', 6.556484, -75.826648],
  ['05045', 'Apartadó', 7.882968, -76.625279],
  ['05079', 'Barbosa', 6.439195, -75.331627],
  ['05088', 'Bello', 6.333587, -75.555245],
  ['05129', 'Caldas', 6.091077, -75.633673],
  ['05148', 'El Carmen de Viboral', 6.082885, -75.333901],
  ['05154', 'Caucasia', 7.977278, -75.197996],
  ['05212', 'Copacabana', 6.348557, -75.509384],
  ['05266', 'Envigado', 6.166695, -75.582192],
  ['05308', 'Girardota', 6.379472, -75.444238],
  ['05318', 'Guarne', 6.27787, -75.441612],
  ['05360', 'Itagüí', 6.175079, -75.612056],
  ['05376', 'La Ceja', 6.028062, -75.429433],
  ['05380', 'La Estrella', 6.145238, -75.637708],
  ['05440', 'Marinilla', 6.173995, -75.339345],
  ['05615', 'Rionegro', 6.147148, -75.377316],
  ['05631', 'Sabaneta', 6.149903, -75.615479],
  ['05837', 'Turbo', 8.089929, -76.728858],
];

const POR_DEPARTAMENTO: Record<string, Fila[]> = {
  Antioquia: ANTIOQUIA,
  Atlántico: [
    ['08001', 'Barranquilla', 10.977961, -74.815546],
    ['08296', 'Galapa', 10.919033, -74.870385],
    ['08433', 'Malambo', 10.857086, -74.776923],
    ['08573', 'Puerto Colombia', 11.015322, -74.888627],
    ['08638', 'Sabanalarga', 10.632091, -74.921256],
    ['08758', 'Soledad', 10.909921, -74.786054],
  ],
  'Bogotá, D.C.': [['11001', 'Bogotá, D.C.', 4.649251, -74.106992]],
  Bolívar: [
    ['13001', 'Cartagena de Indias', 10.385126, -75.496269],
    ['13052', 'Arjona', 10.25666, -75.344332],
    ['13430', 'Magangué', 9.263799, -74.766742],
    ['13836', 'Turbaco', 10.348316, -75.427249],
  ],
  Boyacá: [
    ['15001', 'Tunja', 5.53988, -73.355539],
    ['15176', 'Chiquinquirá', 5.61379, -73.818745],
    ['15238', 'Duitama', 5.822964, -73.03063],
    ['15516', 'Paipa', 5.779894, -73.11782],
    ['15759', 'Sogamoso', 5.723976, -72.924355],
  ],
  Caldas: [
    ['17001', 'Manizales', 5.057657, -75.491025],
    ['17174', 'Chinchiná', 4.985227, -75.607529],
    ['17873', 'Villamaría', 5.038925, -75.502487],
  ],
  Caquetá: [
    ['18001', 'Florencia', 1.618196, -75.609831],
    ['18753', 'San Vicente del Caguán', 2.119413, -74.767894],
  ],
  Cauca: [
    ['19001', 'Popayán', 2.459641, -76.599377],
    ['19698', 'Santander de Quilichao', 3.015008, -76.485141],
  ],
  Cesar: [
    ['20001', 'Valledupar', 10.460472, -73.259398],
    ['20011', 'Aguachica', 8.306811, -73.614027],
  ],
  Córdoba: [
    ['23001', 'Montería', 8.759789, -75.873096],
    ['23162', 'Cereté', 8.888532, -75.796093],
    ['23417', 'Lorica', 9.240789, -75.816084],
    ['23660', 'Sahagún', 8.943048, -75.445834],
  ],
  Cundinamarca: [
    ['25126', 'Cajicá', 4.920009, -74.02298],
    ['25175', 'Chía', 4.866508, -74.05],
    ['25214', 'Cota', 4.812564, -74.102569],
    ['25269', 'Facatativá', 4.813353, -74.350085],
    ['25286', 'Funza', 4.710412, -74.201528],
    ['25290', 'Fusagasugá', 4.336723, -74.37543],
    ['25307', 'Girardot', 4.313069, -74.798201],
    ['25377', 'La Calera', 4.721104, -73.968161],
    ['25430', 'Madrid', 4.732791, -74.265854],
    ['25473', 'Mosquera', 4.70653, -74.221154],
    ['25740', 'Sibaté', 4.492625, -74.257874],
    ['25754', 'Soacha', 4.579268, -74.215463],
    ['25758', 'Sopó', 4.915395, -73.943328],
    ['25785', 'Tabio', 4.916832, -74.096461],
    ['25799', 'Tenjo', 4.872014, -74.143724],
    ['25817', 'Tocancipá', 4.964641, -73.91207],
    ['25899', 'Zipaquirá', 5.025477, -73.994444],
  ],
  Chocó: [['27001', 'Quibdó', 5.682166, -76.638144]],
  Huila: [
    ['41001', 'Neiva', 2.935432, -75.277327],
    ['41298', 'Garzón', 2.196493, -75.627057],
    ['41551', 'Pitalito', 1.852631, -76.049441],
  ],
  'La Guajira': [
    ['44001', 'Riohacha', 11.528588, -72.911795],
    ['44430', 'Maicao', 11.378535, -72.242738],
    ['44847', 'Uribia', 11.711904, -72.265906],
  ],
  Magdalena: [
    ['47001', 'Santa Marta', 11.204679, -74.199829],
    ['47189', 'Ciénaga', 11.006654, -74.241286],
  ],
  Meta: [
    ['50001', 'Villavicencio', 4.126369, -73.622601],
    ['50006', 'Acacías', 3.990413, -73.766034],
    ['50313', 'Granada', 3.547147, -73.705815],
  ],
  Nariño: [
    ['52001', 'Pasto', 1.212352, -77.278795],
    ['52356', 'Ipiales', 0.827732, -77.646367],
    ['52835', 'San Andrés de Tumaco', 1.807399, -78.764073],
  ],
  'Norte de Santander': [
    ['54001', 'San José de Cúcuta', 7.905725, -72.508178],
    ['54405', 'Los Patios', 7.833186, -72.505612],
    ['54498', 'Ocaña', 8.248574, -73.35607],
    ['54518', 'Pamplona', 7.372802, -72.647714],
    ['54874', 'Villa del Rosario', 7.847672, -72.469758],
  ],
  Quindío: [
    ['63001', 'Armenia', 4.53598, -75.680786],
    ['63130', 'Calarcá', 4.520982, -75.646085],
    ['63190', 'Circasia', 4.617759, -75.636533],
    ['63401', 'La Tebaida', 4.453755, -75.786887],
  ],
  Risaralda: [
    ['66001', 'Pereira', 4.804985, -75.719711],
    ['66170', 'Dosquebradas', 4.833131, -75.675371],
    ['66400', 'La Virginia', 4.896624, -75.880394],
    ['66682', 'Santa Rosa de Cabal', 4.876271, -75.623268],
  ],
  Santander: [
    ['68001', 'Bucaramanga', 7.11647, -73.132562],
    ['68081', 'Barrancabermeja', 7.064857, -73.849243],
    ['68276', 'Floridablanca', 7.072329, -73.099104],
    ['68307', 'Girón', 7.070432, -73.166832],
    ['68547', 'Piedecuesta', 6.997245, -73.054795],
    ['68679', 'San Gil', 6.551952, -73.134776],
  ],
  Sucre: [
    ['70001', 'Sincelejo', 9.302322, -75.395445],
    ['70215', 'Corozal', 9.318749, -75.293048],
  ],
  Tolima: [
    ['73001', 'Ibagué', 4.432248, -75.19425],
    ['73268', 'Espinal', 4.151314, -74.885446],
  ],
  'Valle del Cauca': [
    ['76001', 'Santiago de Cali', 3.413686, -76.52133],
    ['76109', 'Buenaventura', 3.875708, -77.01074],
    ['76111', 'Guadalajara de Buga', 3.900736, -76.298979],
    ['76130', 'Candelaria', 3.408354, -76.346519],
    ['76147', 'Cartago', 4.742192, -75.924374],
    ['76364', 'Jamundí', 3.258751, -76.538472],
    ['76520', 'Palmira', 3.531544, -76.298846],
    ['76834', 'Tuluá', 4.085399, -76.197731],
    ['76892', 'Yumbo', 3.540097, -76.499893],
  ],
  Arauca: [
    ['81001', 'Arauca', 7.072726, -70.747408],
    ['81736', 'Saravena', 6.953926, -71.872812],
    ['81794', 'Tame', 6.453324, -71.754427],
  ],
  Casanare: [
    ['85001', 'Yopal', 5.327102, -72.396132],
    ['85010', 'Aguazul', 5.172641, -72.546838],
  ],
  Putumayo: [
    ['86001', 'Mocoa', 1.151172, -76.654238],
    ['86568', 'Puerto Asís', 0.505627, -76.496887],
  ],
  'Archipiélago de San Andrés, Providencia y Santa Catalina': [['88001', 'San Andrés', 12.578108, -81.707181]],
  Amazonas: [['91001', 'Leticia', -4.19895, -69.941721]],
  Guainía: [['94001', 'Inírida', 3.866764, -67.918613]],
  Guaviare: [['95001', 'San José del Guaviare', 2.565932, -72.639254]],
  Vaupés: [['97001', 'Mitú', 1.253151, -70.232641]],
  Vichada: [['99001', 'Puerto Carreño', 6.186636, -67.487095]],
};

/** Los municipios, ordenados por código DANE. */
export const municipios: readonly MunicipioUbicado[] = Object.entries(POR_DEPARTAMENTO)
  .flatMap(([departamento, filas]) =>
    filas.map(([codigoDane, nombre, latitud, longitud]) => ({ codigoDane, nombre, departamento, latitud, longitud })),
  )
  .sort((a, b) => a.codigoDane.localeCompare(b.codigoDane));

/** Municipio por su código DANE («05001»), con sus coordenadas; `undefined` si no está en la lista. */
export function municipioPorCodigo(codigoDane: string): MunicipioUbicado | undefined {
  return municipios.find((m) => m.codigoDane === codigoDane);
}
