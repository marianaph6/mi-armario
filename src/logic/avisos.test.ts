import { describe, expect, it } from 'vitest'
import type { Categoria, RegistroUso } from '../db/schema'
import { alertaRepetir, ultimosUsos } from './avisos'

const AHORA = new Date(2026, 11, 20, 9)
const hace = (d: number) => new Date(AHORA.getTime() - d * 86_400_000)
const p = (id: number, categoria: Categoria, ultimo?: number) => ({ id, categoria, ultimoUso: ultimo === undefined ? undefined : hace(ultimo) })
const uso = (prendaIds: number[], dias: number): RegistroUso => ({ id: dias, fecha: hace(dias), ocasion: 'casual', prendaIds })

describe('ultimosUsos', () => {
  const blusa = p(1, 'superior', 2)
  const jean = p(2, 'inferior', 20)
  const falda = p(3, 'inferior')
  const tenis = p(4, 'calzado', 1)
  const porId = new Map([blusa, jean, falda, tenis].map((x) => [x.id, x]))
  const usos = [uso([1, 2, 4], 20), uso([1, 2], 40), uso([1, 3], 9)]

  it('encuentra la última vez de la combinación aunque cambien los zapatos', () => {
    const r = ultimosUsos([blusa, jean], usos, porId, AHORA)
    expect(r.aplica).toBe(true)
    expect(r.combinacion).toEqual(hace(20))
  })

  it('una combinación nueva no tiene fecha, y avisa las prendas usadas en la última semana', () => {
    const r = ultimosUsos([blusa, falda, tenis], [uso([1, 2], 3)], porId, AHORA)
    expect(r.combinacion).toBeUndefined()
    expect(r.recientes.map((x) => x.id)).toEqual([4, 1])
  })

  it('con una sola prenda de vestir no habla de combinación', () => {
    expect(ultimosUsos([blusa, tenis], usos, porId, AHORA).aplica).toBe(false)
  })
})

describe('alertaRepetir', () => {
  it('avisa si la usaste hace una semana o menos, o si ya está planeada', () => {
    expect(alertaRepetir(hace(2), undefined, AHORA)).toBe('Te pusiste esta combinación hace 2 días')
    expect(alertaRepetir(hace(1), undefined, AHORA)).toBe('Te pusiste esta combinación ayer')
    expect(alertaRepetir(hace(20), undefined, AHORA)).toBeUndefined()
    expect(alertaRepetir(undefined, undefined, AHORA)).toBeUndefined()
    expect(alertaRepetir(hace(20), 'Jueves 24 dic', AHORA)).toBe('Ya planeaste esta combinación para el jueves 24 dic')
    expect(alertaRepetir(undefined, 'Mañana', AHORA)).toBe('Ya planeaste esta combinación para mañana')
  })
})
