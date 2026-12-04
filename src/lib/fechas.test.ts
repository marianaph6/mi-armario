import { expect, test } from 'vitest'
import { contadorDias, diasDesde } from './fechas'

const hace = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  d.setHours(23, 0, 0, 0) // a última hora: igual cuenta como ese día
  return d
}

test('cuenta días de calendario, no horas', () => {
  expect(diasDesde(hace(0))).toBe(0)
  expect(diasDesde(hace(1))).toBe(1)
  expect(diasDesde(hace(40))).toBe(40)
})

test('contador corto para la foto', () => {
  expect(contadorDias()).toBe('sin usar')
  expect(contadorDias(hace(0))).toBe('hoy')
  expect(contadorDias(hace(1))).toBe('1 día')
  expect(contadorDias(hace(12))).toBe('12 días')
})
