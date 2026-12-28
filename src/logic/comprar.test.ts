import { describe, expect, it } from 'vitest'
import type { Categoria } from '../db/schema'
import { basicosQueFaltan, combinables, parecidas } from './comprar'
import type { PrendaLogica } from './sugerir'

let sig = 1
const prenda = (categoria: Categoria, extra: Partial<PrendaLogica> = {}): PrendaLogica => ({
  id: sig++,
  categoria,
  colores: ['negro'],
  ocasiones: ['gym'],
  clima: 'todo',
  estado: 'limpia',
  usos: 0,
  creada: new Date(),
  ...extra,
})

describe('antes de comprar', () => {
  const leggingsNegros = prenda('inferior', { subtipo: 'Leggings' })
  const jeanNegro = prenda('inferior', { subtipo: 'Jean', ocasiones: ['salida'] })
  const leggingsRojos = prenda('inferior', { subtipo: 'Leggings', colores: ['rojo'] })
  const topNegro = prenda('superior')
  const topVerde = prenda('superior', { colores: ['verde'] })
  const closet = [jeanNegro, leggingsNegros, leggingsRojos, topNegro, topVerde]

  it('encuentra lo del mismo tipo y color, primero el mismo subtipo', () => {
    const r = parecidas(closet, { categoria: 'inferior', subtipo: 'Leggings', color: 'negro' })
    expect(r.map((p) => p.id)).toEqual([leggingsNegros.id, jeanNegro.id])
  })

  it('sin color compara por subtipo; sin nada, por tipo', () => {
    expect(parecidas(closet, { categoria: 'inferior', subtipo: 'Leggings' })).toHaveLength(2)
    expect(parecidas(closet, { categoria: 'inferior' })).toHaveLength(3)
    expect(parecidas(closet, { categoria: 'calzado' })).toHaveLength(0)
  })

  it('un color fuerte solo combina con neutros o con el mismo color', () => {
    const r = combinables(closet, { categoria: 'inferior', color: 'rojo' })
    expect(r.map((p) => p.id)).toEqual([topNegro.id])
    expect(combinables(closet, { categoria: 'inferior', color: 'negro' })).toHaveLength(2)
  })

  it('filtra las combinables por ocasión', () => {
    expect(combinables(closet, { categoria: 'superior', color: 'blanco', ocasion: 'salida' }).map((p) => p.id)).toEqual([jeanNegro.id])
  })

  it('lo que vas a donar o botar ya no cuenta como algo que tienes', () => {
    const saliendo = [prenda('inferior', { subtipo: 'Leggings', estado: 'donar' }), prenda('superior', { estado: 'botar' })]
    expect(parecidas(saliendo, { categoria: 'inferior', subtipo: 'Leggings' })).toEqual([])
    expect(combinables(saliendo, { categoria: 'inferior' })).toEqual([])
    // para arreglar sí sigue siendo tuya
    const porArreglar = prenda('inferior', { subtipo: 'Leggings', estado: 'arreglar' })
    expect(parecidas([porArreglar], { categoria: 'inferior', subtipo: 'Leggings' })).toEqual([porArreglar])
  })
})


describe('básicos que faltan', () => {
  it('no recomienda lo que ya tienes y pone primero lo que más combina', () => {
    const closet = [
      prenda('superior', { subtipo: 'Camiseta', colores: ['blanco'], ocasiones: ['casual'] }),
      prenda('superior', { subtipo: 'Blusa', colores: ['rojo'], ocasiones: ['casual'] }),
      prenda('inferior', { subtipo: 'Jean', colores: ['denim'], ocasiones: ['casual'] }),
    ]
    const { faltan, tienes } = basicosQueFaltan(closet)
    const ids = faltan.map((f) => f.basico.id)
    expect(ids).not.toContain('camiseta-blanca')
    expect(ids).not.toContain('jean')
    expect(tienes).toBe(2)
    // un inferior combina con las 2 blusas; una camiseta solo con el jean
    expect(ids.indexOf('pantalon-negro')).toBeLessThan(ids.indexOf('camiseta-negra'))
    // sin ropa de gym no recomienda lo del gym
    expect(ids).not.toContain('leggings')
  })

  it('lo que vas a donar no cuenta como que ya lo tienes', () => {
    const { faltan } = basicosQueFaltan([prenda('calzado', { subtipo: 'Tenis', colores: ['blanco'], estado: 'donar' })])
    expect(faltan.map((f) => f.basico.id)).toContain('tenis-blancos')
  })
})
