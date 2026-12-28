import { describe, expect, it } from 'vitest'
import type { Categoria, Ocasion, Outfit, RegistroUso } from '../db/schema'
import { armonia, queFalta, sugerir, sugerirCon, type PrendaLogica } from './sugerir'

const AHORA = new Date(2026, 10, 16, 9, 0)
const hace = (dias: number) => new Date(AHORA.getTime() - dias * 86_400_000)

let sig = 1
const prenda = (categoria: Categoria, extra: Partial<PrendaLogica> = {}): PrendaLogica => ({
  id: sig++,
  categoria,
  colores: ['negro'],
  ocasiones: ['gym'],
  clima: 'todo',
  estado: 'limpia',
  usos: 0,
  creada: hace(100),
  ...extra,
})
const outfit = (prendaIds: number[], extra: Partial<Outfit> = {}): Outfit => ({
  id: sig++,
  prendaIds,
  ocasion: 'gym',
  favorito: false,
  creado: hace(50),
  usos: 0,
  ...extra,
})
const uso = (prendaIds: number[], dias: number, ocasion: Ocasion = 'gym'): RegistroUso => ({ id: sig++, fecha: hace(dias), ocasion, prendaIds })

const base = { outfits: [], usos: [], ocasion: 'gym' as Ocasion, ahora: AHORA, azar: () => 0 }
const categorias = (ids: number[], prendas: PrendaLogica[]) => ids.map((id) => prendas.find((p) => p.id === id)!.categoria).sort()

describe('sugerir', () => {
  it('arma superior + inferior + calzado solo con prendas de la ocasión', () => {
    const prendas = [
      prenda('superior'),
      prenda('inferior'),
      prenda('calzado'),
      prenda('superior', { ocasiones: ['oficina'] }),
      prenda('calzado', { ocasiones: ['salida'] }),
    ]
    const r = sugerir({ ...base, prendas })
    expect(r).toHaveLength(1)
    expect(categorias(r[0].prendaIds, prendas)).toEqual(['calzado', 'inferior', 'superior'])
    expect(r[0].prendaIds).toEqual([prendas[0].id, prendas[1].id, prendas[2].id])
  })

  it('no usa prendas para lavar', () => {
    const sucia = prenda('superior', { estado: 'lavar' })
    const limpia = prenda('superior')
    const prendas = [sucia, limpia, prenda('inferior'), prenda('calzado')]
    const r = sugerir({ ...base, prendas })
    expect(r.length).toBeGreaterThan(0)
    expect(r.every((s) => !s.prendaIds.includes(sucia.id))).toBe(true)
  })

  it('en casa no incluye calzado', () => {
    const prendas = [prenda('superior', { ocasiones: ['casa'] }), prenda('inferior', { ocasiones: ['casa'] }), prenda('calzado', { ocasiones: ['casa'] })]
    const r = sugerir({ ...base, ocasion: 'casa', prendas })
    expect(categorias(r[0].prendaIds, prendas)).toEqual(['inferior', 'superior'])
  })

  it('un enterizo vale como outfit; sin inferior no hay sugerencia', () => {
    const soloTop = [prenda('superior'), prenda('calzado')]
    expect(sugerir({ ...base, prendas: soloTop })).toEqual([])
    expect(queFalta(soloTop, 'gym')).toEqual(['inferior'])

    const conEnterizo = [...soloTop, prenda('enterizo')]
    const r = sugerir({ ...base, prendas: conEnterizo })
    expect(categorias(r[0].prendaIds, conEnterizo)).toEqual(['calzado', 'enterizo'])
    expect(queFalta(conEnterizo, 'gym')).toEqual([])
  })

  it('prefiere lo que lleva más tiempo sin usarse', () => {
    const olvidada = prenda('superior')
    const deAyer = prenda('superior', { usos: 8, ultimoUso: hace(1) })
    const prendas = [deAyer, olvidada, prenda('inferior'), prenda('calzado')]
    const r = sugerir({ ...base, prendas })
    expect(r[0].prendaIds).toContain(olvidada.id)
  })

  it('evita lo que ya planeaste para los próximos días', () => {
    const prendas = [prenda('superior'), prenda('superior'), prenda('inferior')]
    const [blusa, camisa] = prendas
    expect(sugerir({ ...base, prendas, reservadas: [blusa.id] })[0].prendaIds).toContain(camisa.id)
    expect(sugerir({ ...base, prendas, reservadas: [camisa.id] })[0].prendaIds).toContain(blusa.id)
  })

  it('no repite como primera opción el outfit usado en los últimos 7 días', () => {
    const [s1, s2, inf, cal] = [prenda('superior'), prenda('superior'), prenda('inferior'), prenda('calzado')]
    const usado = [s1.id, inf.id, cal.id]
    const r = sugerir({ ...base, prendas: [s1, s2, inf, cal], usos: [uso(usado, 3)] })
    expect(r[0].prendaIds).toContain(s2.id)
  })

  it('evita mezclar tres colores fuertes', () => {
    const inf = prenda('inferior', { colores: ['rojo'] })
    const cal = prenda('calzado', { colores: ['verde'] })
    const chillon = prenda('superior', { colores: ['fucsia'] })
    const neutro = prenda('superior', { colores: ['blanco'] })
    const r = sugerir({ ...base, prendas: [chillon, neutro, inf, cal] })
    expect(r[0].prendaIds).toContain(neutro.id)
  })

  it('no sugiere un outfit guardado a medias (sin prenda inferior)', () => {
    const s = prenda('superior')
    const cal = prenda('calzado')
    const r = sugerir({ ...base, prendas: [s, cal], outfits: [outfit([s.id, cal.id], { favorito: true })] })
    expect(r).toEqual([])
  })

  it('reconoce un outfit guardado y le da ventaja si es favorito', () => {
    const [s1, s2, inf, cal] = [prenda('superior'), prenda('superior'), prenda('inferior'), prenda('calzado')]
    const fav = outfit([s2.id, inf.id, cal.id], { favorito: true })
    const r = sugerir({ ...base, prendas: [s1, s2, inf, cal], outfits: [fav] })
    expect(r[0].outfitId).toBe(fav.id)
    expect(r[1].outfitId).toBeUndefined()
  })

  it('la siguiente opción cambia prendas respecto a la primera', () => {
    const prendas = [prenda('superior'), prenda('superior'), prenda('inferior'), prenda('inferior'), prenda('calzado')]
    const r = sugerir({ ...base, prendas })
    expect(r).toHaveLength(4)
    const repetidas = r[1].prendaIds.filter((id) => r[0].prendaIds.includes(id))
    expect(repetidas).toHaveLength(1) // solo el único par de tenis
  })

  it('no sugiere prendas para arreglar, donar ni botar', () => {
    const prendas = [
      prenda('superior', { estado: 'arreglar' }),
      prenda('superior', { estado: 'donar' }),
      prenda('superior', { estado: 'botar' }),
      prenda('superior'),
      prenda('inferior'),
    ]
    const r = sugerir({ ...base, prendas, cuantas: 10 })
    expect(r).toHaveLength(1)
    expect(r[0].prendaIds).toEqual([prendas[3].id, prendas[4].id])
  })

  it('en la playa un vestido de baño cuenta como outfit completo', () => {
    const banio = prenda('bano', { ocasiones: ['playa'] })
    const sandalias = prenda('calzado', { ocasiones: ['playa'] })
    const r = sugerir({ ...base, ocasion: 'playa', prendas: [banio, sandalias] })
    expect(r[0].prendaIds.sort()).toEqual([banio.id, sandalias.id].sort())
    expect(queFalta([banio], 'playa')).toEqual([])
    // fuera de la playa no se usa como base
    expect(sugerir({ ...base, ocasion: 'salida', prendas: [prenda('bano', { ocasiones: ['salida'] })] })).toEqual([])
  })

  it('en salidas suma capas y dos accesorios de distinto tipo', () => {
    const o = { ocasiones: ['salida' as Ocasion] }
    const chaqueta = prenda('abrigo', { ...o, subtipo: 'Chaqueta' })
    const bolsos = [prenda('accesorio', { ...o, subtipo: 'Bolso' }), prenda('accesorio', { ...o, subtipo: 'Bolso' })]
    const aretes = prenda('accesorio', { ...o, subtipo: 'Aretes' })
    const prendas = [prenda('superior', o), prenda('superior', o), prenda('inferior', o), prenda('calzado', o), chaqueta, ...bolsos, aretes]
    const r = sugerir({ ...base, ocasion: 'salida', prendas })
    expect(r.some((s) => s.prendaIds.includes(chaqueta.id))).toBe(true)
    expect(r.some((s) => !s.prendaIds.includes(chaqueta.id))).toBe(true)
    for (const s of r) {
      const acc = s.prendaIds.filter((id) => prendas.find((p) => p.id === id)!.categoria === 'accesorio')
      expect(acc).toHaveLength(2)
      expect(acc).toContain(aretes.id)
    }
    // en el gym no hay capas ni accesorios
    expect(sugerir({ ...base, prendas: [prenda('superior'), prenda('inferior'), prenda('abrigo'), prenda('accesorio')] })[0].prendaIds).toHaveLength(2)
  })

  it('no mezcla lo deportivo con lo formal', () => {
    const o = { ocasiones: ['salida' as Ocasion] }
    const leggings = prenda('inferior', { ...o, subtipo: 'Leggings' })
    const pantalon = prenda('inferior', { ...o, subtipo: 'Pantalón de vestir', usos: 3, ultimoUso: hace(2) })
    const r = sugerir({ ...base, ocasion: 'salida', prendas: [prenda('superior', o), leggings, pantalon, prenda('calzado', { ...o, subtipo: 'Tacones' })] })
    expect(r[0].prendaIds).toContain(pantalon.id)
  })

  it('en la playa la salida de baño va encima, no sola', () => {
    const o = { ocasiones: ['playa' as Ocasion] }
    const salida = prenda('bano', { ...o, subtipo: 'Salida de baño' })
    expect(sugerir({ ...base, ocasion: 'playa', prendas: [salida] })).toEqual([])
    const bikini = prenda('bano', { ...o, subtipo: 'Bikini' })
    const r = sugerir({ ...base, ocasion: 'playa', prendas: [salida, bikini] })
    expect(r.map((s) => s.prendaIds.sort())).toContainEqual([salida.id, bikini.id].sort())
  })
})

describe('armonia', () => {
  const c = (...colores: string[][]) => colores.map((x) => ({ colores: x }))
  it('reconoce neutros, monocromático, tonos vecinos y contraste', () => {
    expect(armonia(c(['negro'], ['blanco'])).idea).toBe('Todo en neutros')
    expect(armonia(c(['negro'], ['rojo'])).idea).toBe('Neutros con un toque de rojo')
    expect(armonia(c(['azul'], ['azul'], ['blanco'])).idea).toBe('Monocromático en azul')
    expect(armonia(c(['rosado'], ['fucsia'])).idea).toBe('Tonos vecinos: rosado y fucsia')
    expect(armonia(c(['azul'], ['naranja'])).idea).toBe('Contraste: azul y naranja')
  })
  it('castiga tres colores fuertes o dos estampados', () => {
    expect(armonia(c(['rojo'], ['verde'], ['fucsia'])).puntos).toBeLessThan(0)
    expect(armonia(c(['estampado'], ['estampado'])).idea).toBeUndefined()
  })
})

describe('sugerir con el día y tu gusto', () => {
  const o = { ocasiones: ['casual' as Ocasion] }
  it('con calor deja fuera lo de frío y las capas; con frío prefiere llevar capa', () => {
    const suéter = prenda('superior', { ...o, clima: 'frio' })
    const camiseta = prenda('superior', { ...o, clima: 'calor' })
    const chaqueta = prenda('abrigo', o)
    const prendas = [suéter, camiseta, prenda('inferior', o), chaqueta]
    const calor = sugerir({ ...base, ocasion: 'casual', clima: 'calor', prendas })
    expect(calor.flatMap((s) => s.prendaIds)).not.toContain(suéter.id)
    expect(calor.flatMap((s) => s.prendaIds)).not.toContain(chaqueta.id)
    const frio = sugerir({ ...base, ocasion: 'casual', clima: 'frio', prendas })
    expect(frio[0].prendaIds).toContain(chaqueta.id)
    expect(frio.flatMap((s) => s.prendaIds)).not.toContain(camiseta.id)
  })

  it('las prendas que ya combinaste en un outfit guardado se buscan entre sí', () => {
    const [s1, s2, jean, falda, tenis, botas] = [prenda('superior', o), prenda('superior', o), prenda('inferior', o), prenda('inferior', o), prenda('calzado', o), prenda('calzado', o)]
    // guardaste s2 + falda + tenis y lo usaste hace poco: la mejor opción nueva repite al menos una pareja de ese outfit
    const guardado = outfit([s2.id, falda.id, tenis.id], { ocasion: 'casual', favorito: true })
    const r = sugerir({ ...base, ocasion: 'casual', prendas: [s1, s2, jean, falda, tenis, botas], outfits: [guardado], usos: [uso(guardado.prendaIds, 2, 'casual')] })
    expect(r[0].outfitId).toBeUndefined()
    expect(r[0].prendaIds.filter((id) => guardado.prendaIds.includes(id))).toHaveLength(2)
  })
})

describe('sugerirCon', () => {
  const gym = () => [prenda('superior'), prenda('superior'), prenda('inferior'), prenda('enterizo'), prenda('calzado')]

  it('la prenda elegida sale en todas, aunque esté por lavar o sea de otra ocasión', () => {
    const blusa = prenda('superior', { estado: 'lavar', ocasiones: ['oficina'] })
    const prendas = [...gym(), blusa]
    const r = sugerirCon(blusa.id, { ...base, prendas })
    expect(r.length).toBeGreaterThan(0)
    for (const s of r) expect(categorias(s.prendaIds, prendas)).toEqual(['calzado', 'inferior', 'superior'])
    for (const s of r) expect(s.prendaIds).toContain(blusa.id)
  })

  it('un accesorio se suma a un outfit completo, sin repetir opciones', () => {
    const bolso = prenda('accesorio')
    const r = sugerirCon(bolso.id, { ...base, prendas: [...gym(), bolso] })
    expect(r.every((s) => s.prendaIds.includes(bolso.id) && s.prendaIds.length >= 3)).toBe(true)
    expect(new Set(r.map((s) => [...s.prendaIds].sort().join())).size).toBe(r.length)
  })

  it('si en la ocasión no hay con qué completarla, busca en el resto del clóset', () => {
    const blusa = prenda('superior', { ocasiones: ['oficina'] })
    const jean = prenda('inferior', { ocasiones: ['casual'] })
    const r = sugerirCon(blusa.id, { ...base, ocasion: 'oficina', prendas: [blusa, jean] })
    expect(r[0].prendaIds.sort()).toEqual([blusa.id, jean.id].sort())
  })

  it('sin nada con qué combinarla, sale sola', () => {
    const blusa = prenda('superior')
    expect(sugerirCon(blusa.id, { ...base, prendas: [blusa] })).toMatchObject([{ prendaIds: [blusa.id] }])
  })
})
