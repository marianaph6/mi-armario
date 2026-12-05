import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { cambiarCategoria, cambiarOcasion, cambiarSubtipo, registrarUso, revisarLavado } from './acciones'
import { db, type Categoria } from './schema'

const prenda = (categoria: Categoria) =>
  db.prendas.add({ categoria, colores: [], ocasiones: ['casa'], clima: 'todo', estado: 'limpia', usos: 0, creada: new Date() } as never) as Promise<number>

beforeEach(() => Promise.all(db.tables.map((t) => t.clear())))

it('la ropa usada en cualquier ocasión queda para lavar y vuelve a limpia el día de lavado', async () => {
  const camiseta = await prenda('superior')
  const tenis = await prenda('calzado')
  await registrarUso({ ocasion: 'casa', prendaIds: [camiseta, tenis] })
  expect((await db.prendas.get(camiseta))?.estado).toBe('lavar')
  expect((await db.prendas.get(tenis))?.estado).toBe('limpia')

  // último lavado hace 8 días: ya pasó un día de lavado
  await db.meta.put({ clave: 'lavado', valor: { dias: [0, 1, 2, 3, 4, 5, 6], ultimo: Date.now() - 8 * 86_400_000 } })
  expect(await revisarLavado()).toBe(1)
  expect((await db.prendas.get(camiseta))?.estado).toBe('limpia')
  expect(await revisarLavado()).toBe(0)
})

it('cambia el tipo de varias prendas y borra el subtipo que ya no aplica', async () => {
  const a = await prenda('superior')
  const b = await prenda('inferior')
  const otra = await prenda('superior')
  await db.prendas.update(a, { subtipo: 'Camiseta' })
  await db.prendas.update(b, { subtipo: 'Jean' })
  await cambiarCategoria([a, b], 'inferior')
  const pa = await db.prendas.get(a)
  expect(pa?.categoria).toBe('inferior')
  expect(pa?.subtipo).toBeUndefined()
  expect(await db.prendas.get(b)).toMatchObject({ categoria: 'inferior', subtipo: 'Jean' })
  expect((await db.prendas.get(otra))?.categoria).toBe('superior')
  await cambiarSubtipo([a, b], 'Leggings')
  expect((await db.prendas.get(a))?.subtipo).toBe('Leggings')
  expect((await db.prendas.get(b))?.subtipo).toBe('Leggings')
})

it('pone y quita una ocasión sin dejar prendas sin ocasión', async () => {
  const a = await prenda('superior') // solo casa
  const b = await prenda('superior')
  await cambiarOcasion([a, b], 'gym', true)
  expect((await db.prendas.get(a))?.ocasiones).toEqual(['casa', 'gym'])
  await db.prendas.update(b, { ocasiones: ['gym'] })
  expect(await cambiarOcasion([a, b], 'gym', false)).toBe(1)
  expect((await db.prendas.get(a))?.ocasiones).toEqual(['casa'])
  expect((await db.prendas.get(b))?.ocasiones).toEqual(['gym'])
})
