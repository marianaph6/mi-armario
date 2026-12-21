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

const DIA = 86_400_000

/**
 * Alerta para no repetir: la combinación ya está planeada para otro día, o te la pusiste hace una semana o menos.
 * `planeadaPara` es el nombre del día ("Mañana", "Jueves 24 dic"). Sin nada que avisar devuelve undefined.
 */
export function alertaRepetir(combinacion: Date | undefined, planeadaPara: string | undefined, ahora = new Date()) {
  if (planeadaPara) return `Ya planeaste esta combinación para ${planeadaPara === 'Hoy' || planeadaPara === 'Mañana' ? planeadaPara.toLowerCase() : `el ${planeadaPara.toLowerCase()}`}`
  if (!combinacion) return undefined
  const dias = Math.round((dia(ahora) - dia(combinacion)) / DIA)
  if (dias > DIAS_RECIENTE) return undefined
  return `Te pusiste esta combinación ${dias <= 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`}`
}
