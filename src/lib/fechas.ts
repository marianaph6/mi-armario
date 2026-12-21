export function inicioDeHoy() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

/** Días de calendario desde esa fecha hasta hoy (0 = hoy). */
export const diasDesde = (fecha: Date) => Math.max(0, Math.round((inicioDeHoy().getTime() - new Date(fecha).setHours(0, 0, 0, 0)) / 86_400_000))

/** Contador corto para la foto de la prenda: "hoy", "1 día", "12 días" o "sin usar". */
export function contadorDias(fecha?: Date) {
  if (!fecha) return 'sin usar'
  const dias = diasDesde(fecha)
  return dias === 0 ? 'hoy' : `${dias} ${dias === 1 ? 'día' : 'días'}`
}

/** "hoy", "ayer", "hace 5 días"… o "sin estrenar" si nunca se ha usado. */
export function haceCuanto(fecha?: Date) {
  if (!fecha) return 'sin estrenar'
  const dias = diasDesde(fecha)
  if (dias <= 0) return 'hoy'
  if (dias === 1) return 'ayer'
  if (dias < 14) return `hace ${dias} días`
  if (dias < 60) return `hace ${Math.floor(dias / 7)} semanas`
  return `hace ${Math.floor(dias / 30)} meses`
}

export const hora = (fecha: Date) => fecha.toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' })

/** 'AAAA-MM-DD' en hora local (el formato de <input type="date">). */
export const diaISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** "Mañana", "Hoy" o "Lunes 22 dic" para un día 'AAAA-MM-DD'. */
export function nombreDia(dia: string) {
  const [a, m, d] = dia.split('-').map(Number)
  const fecha = new Date(a, m - 1, d)
  const dias = Math.round((fecha.getTime() - inicioDeHoy().getTime()) / 86_400_000)
  if (dias === 0) return 'Hoy'
  if (dias === 1) return 'Mañana'
  const texto = fecha.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' })
  return texto[0].toUpperCase() + texto.slice(1)
}
