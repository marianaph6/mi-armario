import { expect, test } from 'vitest'
import { comparar } from './orden'

const dia = (n: number) => new Date(2026, 0, n)
const prendas = [
  { id: 'nunca', usos: 0, creada: dia(5) },
  { id: 'mucho', usos: 9, ultimoUso: dia(20), creada: dia(1) },
  { id: 'poco', usos: 2, ultimoUso: dia(10), creada: dia(3) },
  { id: 'reciente', usos: 2, ultimoUso: dia(25), creada: dia(4) },
]
const ids = (o: Parameters<typeof comparar>[0]) => [...prendas].sort(comparar(o)).map((p) => p.id)

test('ordena por fecha de agregada, usos y tiempo sin usar', () => {
  expect(ids('nuevas')).toEqual(['nunca', 'reciente', 'poco', 'mucho'])
  expect(ids('antiguas')).toEqual(['mucho', 'poco', 'reciente', 'nunca'])
  expect(ids('menos')).toEqual(['nunca', 'poco', 'reciente', 'mucho'])
  expect(ids('mas')).toEqual(['mucho', 'reciente', 'poco', 'nunca'])
  expect(ids('olvidadas')).toEqual(['nunca', 'poco', 'mucho', 'reciente'])
})
