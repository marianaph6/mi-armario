import { describe, expect, it } from 'vitest'
import { proximoLavado, tocaLavar } from './lavado'

// 2026-11-28 es sábado; 29 domingo
const sab = new Date(2026, 10, 28, 20).getTime()
const dom = new Date(2026, 10, 29, 9).getTime()
const lun = new Date(2026, 10, 30, 9).getTime()

describe('tocaLavar', () => {
  it('corre el domingo si la última revisión fue antes', () => {
    expect(tocaLavar({ dias: [0], ultimo: sab }, dom)).toBe(true)
  })
  it('no corre dos veces el mismo domingo', () => {
    expect(tocaLavar({ dias: [0], ultimo: dom }, dom + 3600_000)).toBe(false)
  })
  it('no corre si no ha llegado el día', () => {
    expect(tocaLavar({ dias: [0], ultimo: sab - 3600_000 }, sab)).toBe(false)
  })
  it('corre aunque no hayas abierto la app el domingo', () => {
    expect(tocaLavar({ dias: [0], ultimo: sab }, lun)).toBe(true)
  })
  it('si pasó más de una semana siempre corre', () => {
    expect(tocaLavar({ dias: [3], ultimo: sab - 20 * 86_400_000 }, sab)).toBe(true)
  })
  it('sin días configurados nunca corre', () => {
    expect(tocaLavar({ dias: [], ultimo: 0 }, sab)).toBe(false)
  })
})

describe('proximoLavado', () => {
  it('el domingo siguiente', () => {
    expect(proximoLavado([0], sab)?.getDate()).toBe(29)
    expect(proximoLavado([0], dom)?.getDate()).toBe(6)
  })
})
