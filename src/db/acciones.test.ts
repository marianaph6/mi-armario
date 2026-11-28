import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { registrarUso, revisarLavado } from './acciones'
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
