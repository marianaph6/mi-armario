const DIA = 86_400_000

export interface ConfigLavado {
  /** días de la semana en que lavas (0 = domingo … 6 = sábado) */
  dias: number[]
  /** cuándo se revisó por última vez (ms); el lavado corre en el primer día de lavado después de esto */
  ultimo: number
}

export const DIAS_SEMANA = [
  { id: '1', label: 'Lun' },
  { id: '2', label: 'Mar' },
  { id: '3', label: 'Mié' },
  { id: '4', label: 'Jue' },
  { id: '5', label: 'Vie' },
  { id: '6', label: 'Sáb' },
  { id: '0', label: 'Dom' },
] as const

const inicioDelDia = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)

/** ¿Empezó algún día de lavado entre la última revisión y ahora? */
export function tocaLavar({ dias, ultimo }: ConfigLavado, ahora = Date.now()): boolean {
  if (dias.length === 0) return false
  // a lo sumo 7 días: en una semana completa siempre hay uno
  for (let d = inicioDelDia(ultimo) + DIA, i = 0; d <= ahora && i < 7; d = inicioDelDia(d + DIA * 1.5), i++) {
    if (dias.includes(new Date(d).getDay())) return true
  }
  return false
}

/** El próximo día de lavado a partir de mañana. */
export function proximoLavado(dias: number[], ahora = Date.now()): Date | undefined {
  if (dias.length === 0) return undefined
  for (let i = 1, d = inicioDelDia(ahora); i <= 7; i++) {
    d = inicioDelDia(d + DIA * 1.5)
    if (dias.includes(new Date(d).getDay())) return new Date(d)
  }
}
