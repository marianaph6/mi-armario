import type { Categoria, Ocasion, Outfit, Prenda, RegistroUso } from '../db/schema'
import { COLORES } from './catalogo'

/** Lo que el motor necesita de una prenda (sin las fotos). */
export type PrendaLogica = Omit<Prenda, 'foto' | 'miniatura'>

export interface Sugerencia {
  prendaIds: number[]
  /** si coincide con un outfit guardado */
  outfitId?: number
  puntaje: number
}

export interface Entrada {
  prendas: PrendaLogica[]
  outfits: Outfit[]
  usos: RegistroUso[]
  ocasion: Ocasion
  /** cómo está el día; sin valor = templado */
  clima?: 'calor' | 'frio'
  ahora?: Date
  /** generador aleatorio 0..1 (se puede fijar en pruebas) */
  azar?: () => number
  cuantas?: number
  /** prendas guardadas en planes de los próximos días: se evitan para no gastarlas antes */
  reservadas?: number[]
}

const DIA = 86_400_000
const DIAS_TOPE = 30
const DIAS_SIN_REPETIR = 7
const MAX_POR_GRUPO = 12
const MAX_CAPAS = 4
/** Ocasiones en las que se puede sumar una capa encima (chaqueta, blazer, cárdigan…). */
const CON_CAPA: Ocasion[] = ['casa', 'oficina', 'casual', 'salida', 'evento', 'viaje']
/** Cuántos accesorios se suman según la ocasión. */
const ACCESORIOS: Partial<Record<Ocasion, number>> = { oficina: 1, casual: 1, viaje: 1, playa: 1, salida: 2, evento: 2 }
const CUBRE_BANO = new Set(['Salida de baño', 'Pareo'])
const DEPORTIVO = new Set(['Top deportivo', 'Sports bra', 'Leggings', 'Short deportivo', 'Biker', 'Tenis deportivos', 'Enterizo deportivo', 'Rompevientos'])
const FORMAL = new Set(['Blazer', 'Pantalón de vestir', 'Tacones', 'Vestido de fiesta', 'Mocasines', 'Gabardina'])

/** Tono (0–360°) de los colores con color de verdad; neutros, metales y estampado no tienen. */
const TONOS = new Map(
  COLORES.filter((c) => !c.neutro && c.hex.startsWith('#')).map((c) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.hex.slice(i, i + 2), 16) / 255)
    const max = Math.max(r, g, b)
    const d = max - Math.min(r, g, b)
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    return [c.id, (h * 60 + 360) % 360]
  }),
)
const nombreColor = (id: string) => (COLORES.find((c) => c.id === id)?.label ?? id).toLowerCase()

/** Qué tan bien combinan los colores de un outfit, y en pocas palabras por qué. */
export function armonia(combo: { colores: string[] }[]): { puntos: number; idea?: string } {
  const fuertes = [...new Set(combo.flatMap((p) => p.colores).filter((c) => TONOS.has(c)))]
  const estampados = combo.filter((p) => p.colores.includes('estampado')).length
  if (estampados > 1) return { puntos: -1.5 }
  const [a, b] = fuertes
  let r: { puntos: number; idea?: string }
  if (fuertes.length === 0) r = { puntos: 0.6, idea: estampados ? 'Estampado con neutros' : 'Todo en neutros' }
  else if (fuertes.length === 1)
    r =
      combo.filter((p) => p.colores.includes(a)).length > 1
        ? { puntos: 1.2, idea: `Monocromático en ${nombreColor(a)}` }
        : { puntos: 1, idea: `${estampados ? 'Estampado' : 'Neutros'} con un toque de ${nombreColor(a)}` }
  else if (fuertes.length === 2) {
    const d = Math.abs(TONOS.get(a)! - TONOS.get(b)!)
    const distancia = Math.min(d, 360 - d)
    const par = `${nombreColor(a)} y ${nombreColor(b)}`
    r = distancia <= 45 ? { puntos: 1, idea: `Tonos vecinos: ${par}` } : distancia >= 150 ? { puntos: 0.8, idea: `Contraste: ${par}` } : { puntos: -0.5 }
  } else r = { puntos: -2 }
  if (estampados && fuertes.length > 1) r.puntos -= 0.5
  return r
}

/** Un outfit viste el cuerpo entero: enterizo, vestido de baño, pijama o una prenda superior con una inferior. */
export const completo = (combo: PrendaLogica[]) => {
  const hay = (c: Categoria) => combo.some((p) => p.categoria === c)
  return hay('enterizo') || hay('pijama') || combo.some((p) => p.categoria === 'bano' && !CUBRE_BANO.has(p.subtipo ?? '')) || (hay('superior') && hay('inferior'))
}

export const clave = (ids: number[]) => [...ids].sort((a, b) => a - b).join('-')

// con calor no salen prendas marcadas para frío, y al revés
const disponibles = (prendas: PrendaLogica[], ocasion: Ocasion, clima?: Entrada['clima']) =>
  prendas.filter((p) => p.estado === 'limpia' && p.ocasiones.includes(ocasion) && (!clima || p.clima === 'todo' || p.clima === clima))

/** Si no se puede armar nada, dice qué tipos de prenda limpia faltan para esa ocasión. */
export function queFalta(prendas: PrendaLogica[], ocasion: Ocasion, clima?: Entrada['clima']): Categoria[] {
  const d = disponibles(prendas, ocasion, clima)
  const hay = (c: Categoria) => d.some((p) => p.categoria === c)
  if (hay('enterizo') || (hay('superior') && hay('inferior')) || (ocasion === 'playa' && hay('bano'))) return []
  return (['superior', 'inferior'] as const).filter((c) => !hay(c))
}

export function sugerir({ prendas, outfits, usos, ocasion, clima, ahora = new Date(), azar = Math.random, cuantas = 10, reservadas = [] }: Entrada): Sugerencia[] {
  const hoy = new Date(ahora).setHours(0, 0, 0, 0)
  const diasSinUsar = (p: PrendaLogica) =>
    p.ultimoUso ? Math.min(DIAS_TOPE, Math.max(0, Math.floor((hoy - new Date(p.ultimoUso).setHours(0, 0, 0, 0)) / DIA))) : DIAS_TOPE

  const porId = new Map(prendas.map((p) => [p.id, p]))
  const limpias = disponibles(prendas, ocasion, clima)
  // si hay muchas prendas, se combinan solo las que llevan más tiempo guardadas
  const grupo = (c: Categoria) =>
    limpias
      .filter((p) => p.categoria === c)
      .sort((a, b) => diasSinUsar(b) - diasSinUsar(a) || a.usos - b.usos)
      .slice(0, MAX_POR_GRUPO)

  const superiores = grupo('superior')
  const inferiores = grupo('inferior')
  const enterizos = grupo('enterizo')
  // en la playa, un vestido de baño también es un outfit completo; la salida de baño o el pareo van encima
  const banos = ocasion === 'playa' ? grupo('bano') : []
  const cubre = (p: PrendaLogica) => CUBRE_BANO.has(p.subtipo ?? '')
  const calzados = ocasion === 'casa' ? [] : grupo('calzado')
  const capas = (ocasion === 'playa' ? banos.filter(cubre) : CON_CAPA.includes(ocasion) && clima !== 'calor' ? grupo('abrigo') : []).slice(0, MAX_CAPAS)

  const bases: PrendaLogica[][] = [
    ...superiores.flatMap((s) => inferiores.map((i) => [s, i])),
    ...enterizos.map((e) => [e]),
    ...banos.filter((b) => !cubre(b)).map((b) => [b]),
  ]
  const combos = new Map<string, PrendaLogica[]>()
  for (const base of bases) {
    for (const conZapatos of calzados.length ? calzados.map((c) => [...base, c]) : [base]) {
      for (const combo of [conZapatos, ...capas.map((c) => [...conZapatos, c])]) combos.set(clave(combo.map((p) => p.id)), combo)
    }
  }

  // los outfits guardados de la ocasión también compiten, aunque no sigan la plantilla
  const guardados = new Map<string, Outfit>()
  for (const o of outfits) {
    if (o.ocasion !== ocasion) continue
    const piezas = o.prendaIds.map((id) => porId.get(id))
    if (piezas.length === 0 || piezas.some((p) => !p || p.estado !== 'limpia')) continue
    // un outfit guardado a medias (solo la blusa y los zapatos) no se sugiere como si estuviera completo
    if (!completo(piezas as PrendaLogica[])) continue
    const k = clave(o.prendaIds)
    guardados.set(k, o)
    if (!combos.has(k)) combos.set(k, piezas as PrendaLogica[])
  }

  // tu gusto: prendas que ya combinaste en outfits guardados se atraen (las favoritas, el doble)
  const pares = new Map<string, number>()
  for (const o of outfits) {
    const ids = [...o.prendaIds].sort((a, b) => a - b)
    ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => pares.set(`${a}-${b}`, (pares.get(`${a}-${b}`) ?? 0) + (o.favorito ? 2 : 1))))
  }
  const afinidad = (combo: PrendaLogica[]) => {
    const ids = combo.map((p) => p.id).sort((a, b) => a - b)
    let total = 0
    ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => (total += pares.get(`${a}-${b}`) ?? 0)))
    return Math.min(1.2, total * 0.35)
  }

  const desde = hoy - DIAS_SIN_REPETIR * DIA
  const recientes = new Set(usos.filter((u) => u.fecha.getTime() >= desde).map((u) => clave(u.prendaIds)))
  const usadasHoy = new Set(usos.filter((u) => u.fecha.getTime() >= hoy).flatMap((u) => u.prendaIds))

  const puntuar = (k: string, combo: PrendaLogica[]) => {
    const n = combo.length
    // rotación: premia lo que lleva más tiempo sin usarse y lo poco usado
    let puntaje = (combo.reduce((s, p) => s + diasSinUsar(p), 0) / n / DIAS_TOPE) * 3
    puntaje += combo.reduce((s, p) => s + 1 / (1 + p.usos), 0) / n
    puntaje -= combo.filter((p) => usadasHoy.has(p.id)).length * 2
    puntaje -= combo.filter((p) => reservadas.includes(p.id)).length * 1.5
    puntaje += armonia(combo).puntos
    // estilo: lo deportivo no va con lo formal (leggings con tacones)
    const subtipos = combo.map((p) => p.subtipo ?? '')
    if (subtipos.some((s) => DEPORTIVO.has(s)) && subtipos.some((s) => FORMAL.has(s))) puntaje -= 2
    // la capa es una variación, salvo con frío, que es casi obligatoria
    if (combo.some((p) => p.categoria === 'abrigo' || cubre(p))) puntaje += clima === 'frio' ? 1.2 : -0.3
    if (!guardados.has(k)) puntaje += afinidad(combo)
    // un poco de azar para que "Otra opción" muestre cosas distintas cada vez
    puntaje += azar() * 0.5
    if (combo.some((p) => p.clima === 'calor') && combo.some((p) => p.clima === 'frio')) puntaje -= 2
    if (recientes.has(k)) puntaje -= 3
    const guardado = guardados.get(k)
    if (guardado) puntaje += guardado.favorito ? 1.5 : 0.5
    return puntaje
  }

  const candidatos = [...combos].map(([k, combo]) => ({ k, combo, puntaje: puntuar(k, combo) })).sort((a, b) => b.puntaje - a.puntaje)
  if (candidatos.length === 0) return []

  // la primera sale al azar entre las 5 mejores; las siguientes evitan repetir prendas ya mostradas
  const elegidos: typeof candidatos = []
  const vistas = new Map<number, number>()
  const tomar = (i: number) => {
    const [c] = candidatos.splice(i, 1)
    elegidos.push(c)
    for (const p of c.combo) vistas.set(p.id, (vistas.get(p.id) ?? 0) + 1)
  }
  tomar(Math.floor(azar() * Math.min(5, candidatos.length)))
  while (elegidos.length < cuantas && candidatos.length > 0) {
    let mejor = 0
    let mejorValor = -Infinity
    candidatos.forEach((c, i) => {
      const valor = c.puntaje - c.combo.reduce((s, p) => s + (vistas.get(p.id) ?? 0), 0) * 0.8
      if (valor > mejorValor) {
        mejorValor = valor
        mejor = i
      }
    })
    tomar(mejor)
  }

  // accesorios al final: el que mejor combina con cada outfit, sin repetir subtipo y variando entre sugerencias
  const cuantosAcc = ACCESORIOS[ocasion] ?? 0
  const accesorios = cuantosAcc ? grupo('accesorio') : []
  const accUsados = new Map<number, number>()
  const completar = (combo: PrendaLogica[]) => {
    const extra: PrendaLogica[] = []
    // zapatos y accesorio del mismo color (por ejemplo, botines y cinturón café) se ven pensados
    const zapatos = new Set(combo.filter((p) => p.categoria === 'calzado').flatMap((p) => p.colores))
    const valor = (a: PrendaLogica) =>
      armonia([...combo, a]).puntos +
      (a.colores.some((c) => zapatos.has(c)) ? 0.4 : 0) +
      diasSinUsar(a) / DIAS_TOPE +
      azar() * 0.5 -
      (accUsados.get(a.id) ?? 0)
    for (const { a } of accesorios.map((a) => ({ a, v: valor(a) })).sort((x, y) => y.v - x.v)) {
      if (extra.length >= cuantosAcc) break
      if (a.subtipo && extra.some((e) => e.subtipo === a.subtipo)) continue
      extra.push(a)
      accUsados.set(a.id, (accUsados.get(a.id) ?? 0) + 1)
    }
    return [...combo, ...extra]
  }

  return elegidos.map((c) => ({
    prendaIds: (guardados.has(c.k) ? c.combo : completar(c.combo)).map((p) => p.id),
    outfitId: guardados.get(c.k)?.id,
    puntaje: c.puntaje,
  }))
}

/** Sugerencias armadas alrededor de una prenda: sale en todas, aunque esté por lavar o no sea de la ocasión. */
export function sugerirCon(id: number, entrada: Entrada): Sugerencia[] {
  const fija = entrada.prendas.find((p) => p.id === id)
  if (!fija) return sugerir(entrada)
  // se quitan las que ocuparían su lugar (otra blusa, o un vestido en vez de la blusa)
  const cuerpo: Categoria[] = ['superior', 'inferior', 'enterizo', 'bano']
  const sobra = (c: Categoria) =>
    c === fija.categoria || (cuerpo.includes(fija.categoria) && cuerpo.includes(c) && !(['superior', 'inferior'].includes(c) && ['superior', 'inferior'].includes(fija.categoria)))
  const prendas = entrada.prendas.flatMap((p): PrendaLogica[] =>
    p.id === id ? [{ ...p, estado: 'limpia', ocasiones: [entrada.ocasion], clima: 'todo' }] : sobra(p.categoria) ? [] : [p],
  )
  const unicas = new Map<string, Sugerencia>()
  const juntar = (ps: PrendaLogica[]) => {
    for (const s of sugerir({ ...entrada, prendas: ps })) {
      const con = s.prendaIds.includes(id) ? s : { prendaIds: [...s.prendaIds, id], puntaje: s.puntaje }
      if (!unicas.has(clave(con.prendaIds))) unicas.set(clave(con.prendaIds), con)
    }
  }
  juntar(prendas)
  // si en esa ocasión no hay con qué completarla (una blusa sin pantalón de oficina), se busca en todo el clóset
  if (!unicas.size) juntar(prendas.map((p) => ({ ...p, ocasiones: [...p.ocasiones, entrada.ocasion] })))
  // sin nada con qué combinarla sale sola, para completarla a mano
  return unicas.size ? [...unicas.values()] : [{ prendaIds: [id], puntaje: 0 }]
}
