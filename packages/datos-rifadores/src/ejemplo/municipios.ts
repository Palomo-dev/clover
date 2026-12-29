/**
 * Municipios de ejemplo: los 33 departamentos del DANE con su cantidad de municipios, todos los de Antioquia y las
 * ciudades principales de los demás. Con la API salen los 1.122 de `GET /municipios`.
 */
import type { Departamento, Municipio } from '../tipos';

export const DEPARTAMENTOS: readonly Departamento[] = (
  [
    ['05', 'Antioquia', 125],
    ['08', 'Atlántico', 23],
    ['11', 'Bogotá, D.C.', 1],
    ['13', 'Bolívar', 46],
    ['15', 'Boyacá', 123],
    ['17', 'Caldas', 27],
    ['18', 'Caquetá', 16],
    ['19', 'Cauca', 42],
    ['20', 'Cesar', 25],
    ['23', 'Córdoba', 30],
    ['25', 'Cundinamarca', 116],
    ['27', 'Chocó', 31],
    ['41', 'Huila', 37],
    ['44', 'La Guajira', 15],
    ['47', 'Magdalena', 30],
    ['50', 'Meta', 29],
    ['52', 'Nariño', 64],
    ['54', 'Norte de Santander', 40],
    ['63', 'Quindío', 12],
    ['66', 'Risaralda', 14],
    ['68', 'Santander', 87],
    ['70', 'Sucre', 26],
    ['73', 'Tolima', 47],
    ['76', 'Valle del Cauca', 42],
    ['81', 'Arauca', 7],
    ['85', 'Casanare', 19],
    ['86', 'Putumayo', 13],
    ['88', 'San Andrés y Providencia', 2],
    ['91', 'Amazonas', 11],
    ['94', 'Guainía', 8],
    ['95', 'Guaviare', 4],
    ['97', 'Vaupés', 6],
    ['99', 'Vichada', 4],
  ] as const
).map(([codigo, nombre, municipios]) => ({ codigo, nombre, municipios }));

/** Código sin el departamento y nombre, por departamento. */
const LISTA: Record<string, string> = {
  '05': '001 Medellín|002 Abejorral|004 Abriaquí|021 Alejandría|030 Amagá|031 Amalfi|034 Andes|036 Angelópolis|038 Angostura|040 Anorí|042 Santa Fé de Antioquia|044 Anzá|045 Apartadó|051 Arboletes|055 Argelia|059 Armenia|079 Barbosa|086 Belmira|088 Bello|091 Betania|093 Betulia|101 Ciudad Bolívar|107 Briceño|113 Buriticá|120 Cáceres|125 Caicedo|129 Caldas|134 Campamento|138 Cañasgordas|142 Caracolí|145 Caramanta|147 Carepa|148 El Carmen de Viboral|150 Carolina|154 Caucasia|172 Chigorodó|190 Cisneros|197 Cocorná|206 Concepción|209 Concordia|212 Copacabana|234 Dabeiba|237 Donmatías|240 Ebéjico|250 El Bagre|264 Entrerríos|266 Envigado|282 Fredonia|284 Frontino|306 Giraldo|308 Girardota|310 Gómez Plata|313 Granada|315 Guadalupe|318 Guarne|321 Guatapé|347 Heliconia|353 Hispania|360 Itagüí|361 Ituango|364 Jardín|368 Jericó|376 La Ceja|380 La Estrella|390 La Pintada|400 La Unión|411 Liborina|425 Maceo|440 Marinilla|467 Montebello|475 Murindó|480 Mutatá|483 Nariño|490 Necoclí|495 Nechí|501 Olaya|541 Peñol|543 Peque|576 Pueblorrico|579 Puerto Berrío|585 Puerto Nare|591 Puerto Triunfo|604 Remedios|607 Retiro|615 Rionegro|628 Sabanalarga|631 Sabaneta|642 Salgar|647 San Andrés de Cuerquía|649 San Carlos|652 San Francisco|656 San Jerónimo|658 San José de la Montaña|659 San Juan de Urabá|660 San Luis|664 San Pedro de los Milagros|665 San Pedro de Urabá|667 San Rafael|670 San Roque|674 San Vicente Ferrer|679 Santa Bárbara|686 Santa Rosa de Osos|690 Santo Domingo|697 El Santuario|736 Segovia|756 Sonsón|761 Sopetrán|789 Támesis|790 Tarazá|792 Tarso|809 Titiribí|819 Toledo|837 Turbo|842 Uramita|847 Urrao|854 Valdivia|856 Valparaíso|858 Vegachí|861 Venecia|873 Vigía del Fuerte|885 Yalí|887 Yarumal|890 Yolombó|893 Yondó|895 Zaragoza',
  '08': '001 Barranquilla|433 Malambo|638 Sabanalarga|758 Soledad',
  '11': '001 Bogotá, D.C.',
  '13': '001 Cartagena de Indias|244 El Carmen de Bolívar|430 Magangué',
  '15': '001 Tunja|176 Chiquinquirá|238 Duitama|759 Sogamoso',
  '17': '001 Manizales|380 La Dorada|486 Neira|873 Villamaría',
  '18': '001 Florencia',
  '19': '001 Popayán|698 Santander de Quilichao',
  '20': '001 Valledupar|011 Aguachica',
  '23': '001 Montería|417 Lorica',
  '25': '175 Chía|269 Facatativá|286 Funza|290 Fusagasugá|307 Girardot|473 Mosquera|754 Soacha|899 Zipaquirá',
  '27': '001 Quibdó',
  '41': '001 Neiva|551 Pitalito',
  '44': '001 Riohacha|430 Maicao',
  '47': '001 Santa Marta|189 Ciénaga',
  '50': '001 Villavicencio|006 Acacías',
  '52': '001 Pasto|356 Ipiales|694 San Pedro de Cartago|835 San Andrés de Tumaco',
  '54': '001 San José de Cúcuta|498 Ocaña|518 Pamplona',
  '63': '001 Armenia|130 Calarcá',
  '66': '001 Pereira|170 Dosquebradas|682 Santa Rosa de Cabal',
  '68': '001 Bucaramanga|081 Barrancabermeja|276 Floridablanca|307 Girón|547 Piedecuesta',
  '70': '001 Sincelejo|215 Corozal|717 San Pedro',
  '73': '001 Ibagué|268 Espinal',
  '76': '001 Santiago de Cali|109 Buenaventura|111 Guadalajara de Buga|147 Cartago|364 Jamundí|520 Palmira|670 San Pedro|834 Tuluá|892 Yumbo',
  '81': '001 Arauca',
  '85': '001 Yopal',
  '86': '001 Mocoa',
  '88': '001 San Andrés',
  '91': '001 Leticia',
  '94': '001 Inírida',
  '95': '001 San José del Guaviare',
  '97': '001 Mitú',
  '99': '001 Puerto Carreño',
};

const nombreDe = (codigo: string) => DEPARTAMENTOS.find((d) => d.codigo === codigo)?.nombre ?? '';

export const MUNICIPIOS: readonly Municipio[] = Object.entries(LISTA).flatMap(([dep, lista]) =>
  lista.split('|').map((x) => ({ codigo: `${dep}${x.slice(0, 3)}`, nombre: x.slice(4), departamentoCodigo: dep, departamento: nombreDe(dep) })),
);

const llano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Como el servidor: cada palabra debe estar en el nombre del municipio o del departamento. */
export function buscarMunicipiosEjemplo(texto: string, departamento?: string): Municipio[] {
  const palabras = llano(texto).split(/\s+/).filter(Boolean);
  return MUNICIPIOS.filter((m) => (!departamento || m.departamentoCodigo === departamento) && palabras.every((p) => llano(`${m.nombre} ${m.departamento}`).includes(p) || m.codigo.startsWith(p))).slice(0, 100);
}
