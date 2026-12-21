import type { Categoria, RegistroUso } from '../db/schema'

/** Lo que define un outfit; zapatos y accesorios pueden variar y sigue siendo "la misma combinación". */
const CUERPO: Categoria[] = ['superior', 'inferior', 'enterizo', 'bano', 'pijama', 'abrigo']
export const DIAS_RECIENTE = 7

type ConUso = { id: number; categoria: Categoria; ultimoUso?: Date }

const dia = (f: Date) => new Date(f).setHours(0, 0, 0, 0)

/**
 * Para avisar al elegir un outfit: cuándo te pusiste esa combinación por última vez (si tiene al menos dos prendas que la definan)
 * y qué prendas usaste en los últimos días.
 */
export function ultimosUsos<P extends ConUso>(prendas: P[], usos: RegistroUso[], porId: Map<number, ConUso>, ahora = new Date()) {
  const esCuerpo = (id: number) => {
    const c = porId.get(id)?.categoria
    return !c || CUERPO.includes(c) // una prenda que ya no existe cuenta, para no confundir combinaciones
  }
  const conCuerpo = prendas.some((p) => CUERPO.includes(p.categoria))
  const base = (ids: number[]) => [...new Set(conCuerpo ? ids.filter(esCuerpo) : ids)].sort((a, b) => a - b).join('-')
  const clave = base(prendas.map((p) => p.id))
  const aplica = clave.includes('-')
  const fechas = aplica ? usos.filter((u) => base(u.prendaIds) === clave).map((u) => u.fecha.getTime()) : []
  const recientes = prendas
    .filter((p) => p.ultimoUso && dia(ahora) - dia(p.ultimoUso) <= DIAS_RECIENTE * 86_400_000)
    .sort((a, b) => b.ultimoUso!.getTime() - a.ultimoUso!.getTime())
  return { aplica, combinacion: fechas.length ? new Date(Math.max(...fechas)) : undefined, recientes }
}
