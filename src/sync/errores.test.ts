import { expect, it } from 'vitest'
import { motivoError } from './errores'

it('explica la causa del error de sincronización', () => {
  expect(motivoError({ message: 'JWT expired', code: 'PGRST301' }).sesion).toBe(true)
  expect(motivoError({ message: 'Invalid Refresh Token: Refresh Token Not Found', status: 400 }).sesion).toBe(true)
  expect(motivoError(new TypeError('Load failed')).texto).toMatch(/conexión/)
  const otro = motivoError({ message: 'duplicate key value violates unique constraint' })
  expect(otro.sesion).toBeUndefined()
  expect(otro.texto).toContain('duplicate key')
})
