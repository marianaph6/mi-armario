import type { Categoria, Ocasion } from '../db/schema'
import { COLORES, activa } from './catalogo'
import type { PrendaLogica } from './sugerir'

export interface Candidata {
  categoria: Categoria
  subtipo?: string
  color?: string
  ocasion?: Ocasion
}

const NEUTROS = new Set(COLORES.filter((c) => c.neutro).map((c) => c.id))

/** Con qué tipo de prenda se combina cada categoría. */
const PAREJA: Partial<Record<Categoria, Categoria>> = { superior: 'inferior', inferior: 'superior', enterizo: 'calzado' }
export const parejaDe = (c: Categoria) => PAREJA[c]

/**
 * Prendas del clóset parecidas a lo que se quiere comprar: mismo tipo y, si se indicaron,
 * mismo color y subtipo. Primero las más parecidas.
 */
export function parecidas<P extends PrendaLogica>(prendas: P[], c: Candidata): P[] {
  const mismoSubtipo = (p: P) => !!c.subtipo && p.subtipo === c.subtipo
  return prendas
    .filter((p) => activa(p) && p.categoria === c.categoria)
    .filter((p) => (c.color ? p.colores.includes(c.color) : c.subtipo ? mismoSubtipo(p) : true))
    .sort((a, b) => Number(mismoSubtipo(b)) - Number(mismoSubtipo(a)))
}

const combinan = (color: string | undefined, p: PrendaLogica) =>
  !color || NEUTROS.has(color) || p.colores.length === 0 || p.colores.every((x) => NEUTROS.has(x)) || p.colores.includes(color)

/** Prendas que ya tienes y que harían juego con la compra (por tipo, ocasión y color). */
export function combinables<P extends PrendaLogica>(prendas: P[], c: Candidata): P[] {
  const pareja = PAREJA[c.categoria]
  if (!pareja) return []
  return prendas.filter((p) => activa(p) && p.categoria === pareja && (!c.ocasion || p.ocasiones.includes(c.ocasion)) && combinan(c.color, p))
}

/** Un básico de clóset: qué prendas lo cuentan como "ya lo tienes" y por qué conviene. */
export interface Basico {
  id: string
  nombre: string
  categoria: Categoria
  subtipos: string[]
  /** colores que valen; vacío = cualquiera; 'neutros' = cualquier neutro */
  colores: string[] | 'neutros'
  porque: string
  /** solo se recomienda si ya usas la app para esa ocasión (los básicos del gym, por ejemplo) */
  ocasion?: Ocasion
}

const CAMISETAS = ['Camiseta', 'Top', 'Esqueleto', 'Crop top', 'Body', 'Polo']
export const BASICOS: Basico[] = [
  { id: 'camiseta-blanca', nombre: 'Camiseta blanca', categoria: 'superior', subtipos: CAMISETAS, colores: ['blanco'], porque: 'Va con todo: jeans, faldas y debajo de una chaqueta.' },
  { id: 'camiseta-negra', nombre: 'Camiseta negra', categoria: 'superior', subtipos: CAMISETAS, colores: ['negro'], porque: 'La base más fácil para cualquier día.' },
  { id: 'camisa-blanca', nombre: 'Camisa o blusa blanca', categoria: 'superior', subtipos: ['Camisa', 'Blusa'], colores: ['blanco'], porque: 'Vuelve elegante un jean y sirve para la oficina.' },
  { id: 'jean', nombre: 'Jean azul', categoria: 'inferior', subtipos: ['Jean'], colores: ['denim', 'azul', 'celeste'], porque: 'El inferior que más combinaciones te da.' },
  { id: 'pantalon-negro', nombre: 'Pantalón negro', categoria: 'inferior', subtipos: ['Pantalón', 'Pantalón de vestir', 'Palazzo', 'Cargo'], colores: ['negro'], porque: 'Para oficina, salidas y cuando no sabes qué ponerte.' },
  { id: 'falda', nombre: 'Falda neutra', categoria: 'inferior', subtipos: ['Falda', 'Falda corta'], colores: 'neutros', porque: 'Cambia por completo tus mismas blusas y camisetas.' },
  { id: 'vestido', nombre: 'Vestido negro o neutro', categoria: 'enterizo', subtipos: ['Vestido', 'Vestido largo', 'Vestido de fiesta'], colores: 'neutros', porque: 'Un outfit completo en una sola prenda.' },
  { id: 'blazer', nombre: 'Blazer neutro', categoria: 'abrigo', subtipos: ['Blazer'], colores: 'neutros', porque: 'Una capa que arregla cualquier outfit.' },
  { id: 'chaqueta-jean', nombre: 'Chaqueta de jean', categoria: 'abrigo', subtipos: ['Chaqueta de jean'], colores: [], porque: 'La capa casual que combina con casi todo.' },
  { id: 'cardigan', nombre: 'Cárdigan neutro', categoria: 'abrigo', subtipos: ['Cárdigan'], colores: 'neutros', porque: 'Abriga sin quitarle estilo al outfit.' },
  { id: 'tenis-blancos', nombre: 'Tenis blancos', categoria: 'calzado', subtipos: ['Tenis'], colores: ['blanco'], porque: 'Van con jeans, vestidos y faldas.' },
  { id: 'zapato-cerrado', nombre: 'Zapatos cerrados negros o café', categoria: 'calzado', subtipos: ['Botines', 'Botas', 'Mocasines', 'Baletas', 'Tacones'], colores: ['negro', 'cafe'], porque: 'Para la oficina, el frío y las salidas.' },
  { id: 'sandalias', nombre: 'Sandalias', categoria: 'calzado', subtipos: ['Sandalias', 'Plataformas'], colores: [], porque: 'Para el calor y la playa.' },
  { id: 'bolso', nombre: 'Bolso neutro', categoria: 'accesorio', subtipos: ['Bolso'], colores: 'neutros', porque: 'Uno que combine con todo te ahorra pensar.' },
  { id: 'leggings', nombre: 'Leggings negros', categoria: 'inferior', subtipos: ['Leggings', 'Biker'], colores: ['negro'], porque: 'El básico del gym que va con cualquier top.', ocasion: 'gym' },
  { id: 'top-deportivo', nombre: 'Top deportivo', categoria: 'superior', subtipos: ['Top deportivo', 'Sports bra'], colores: [], porque: 'Para entrenar cómoda todos los días.', ocasion: 'gym' },
]

/** Con qué tipos de prenda se arma un outfit alrededor de cada categoría. */
const ACOMPANA: Record<Categoria, Categoria[]> = {
  superior: ['inferior'],
  inferior: ['superior'],
  enterizo: ['calzado', 'abrigo'],
  abrigo: ['superior', 'enterizo'],
  calzado: ['superior', 'enterizo'],
  accesorio: ['superior', 'enterizo'],
  bano: [],
  pijama: [],
}

const loTiene = (b: Basico, p: PrendaLogica) =>
  activa(p) && p.categoria === b.categoria && b.subtipos.includes(p.subtipo ?? '') && (b.colores === 'neutros' ? p.colores.some((c) => NEUTROS.has(c)) : !b.colores.length || p.colores.some((c) => b.colores.includes(c)))

/**
 * Básicos que no tienes, primero los que más outfits nuevos te darían
 * (los que combinan con más prendas que ya tienes).
 */
export function basicosQueFaltan(prendas: PrendaLogica[]) {
  const usadas = new Set(prendas.flatMap((p) => p.ocasiones))
  const aplican = BASICOS.filter((b) => !b.ocasion || usadas.has(b.ocasion))
  const faltan = aplican
    .filter((b) => !prendas.some((p) => loTiene(b, p)))
    .map((b) => ({ basico: b, combinaCon: prendas.filter((p) => activa(p) && ACOMPANA[b.categoria].includes(p.categoria)).length }))
    .sort((a, b) => b.combinaCon - a.combinaCon)
  return { faltan, tienes: aplican.length - faltan.length, total: aplican.length }
}
