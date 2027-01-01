import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { cambiarCategoria, cambiarOcasion, cambiarEstado, cambiarSubtipo, deshacerUso, editarUso, guardarPlan, leerPlanes, registrarUso, usarPlan, revisarLavado } from './acciones'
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

it('corrige un registro sin perder contadores ni mandar a limpio lo que sigue usado', async () => {
  const a = await prenda('superior')
  const b = await prenda('superior')
  const jean = await prenda('inferior')
  await registrarUso({ ocasion: 'casa', prendaIds: [a, jean] })
  const [uso] = await db.usos.toArray()
  // era la otra blusa, y fue para el gym
  await editarUso(uso.id, { ocasion: 'gym', prendaIds: [b, jean], fecha: uso.fecha })
  expect(await db.usos.toArray()).toMatchObject([{ id: uso.id, uid: uso.uid, ocasion: 'gym', prendaIds: [b, jean], marcadasLavar: [jean, b] }])
  expect(await db.prendas.get(a)).toMatchObject({ usos: 0, estado: 'limpia' })
  expect((await db.prendas.get(a))?.ultimoUso).toBeUndefined()
  expect(await db.prendas.get(b)).toMatchObject({ usos: 1, estado: 'lavar', ultimoUso: uso.fecha })
  expect(await db.prendas.get(jean)).toMatchObject({ usos: 1, estado: 'lavar' })
  // pasarlo a un día anterior cambia la fecha de uso, pero no lava la ropa
  const antier = new Date(Date.now() - 2 * 86_400_000)
  await editarUso(uso.id, { ocasion: 'gym', prendaIds: [b, jean], fecha: antier })
  expect(await db.prendas.get(b)).toMatchObject({ usos: 1, estado: 'lavar', ultimoUso: antier })
})

it('deshacer un uso limpia lo que ese uso mandó a lavar, pero respeta lo que ya marcaste para donar', async () => {
  const a = await prenda('superior')
  const jean = await prenda('inferior')
  await registrarUso({ ocasion: 'casa', prendaIds: [a, jean] })
  await cambiarEstado([jean], 'donar')
  await deshacerUso((await db.usos.toArray())[0].id)
  expect(await db.prendas.get(a)).toMatchObject({ usos: 0, estado: 'limpia' })
  expect(await db.prendas.get(jean)).toMatchObject({ usos: 0, estado: 'donar' })
})

it('planear: los días pasados se descartan, se puede cambiar un plan y al usarlo pasa al historial', async () => {
  const blusa = await prenda('superior')
  const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('sv')
  await db.meta.put({ clave: 'planes', valor: [{ id: 1, dia: dia(-1), ocasion: 'casa', prendaIds: [blusa] }] })
  await guardarPlan({ dia: dia(3), ocasion: 'gym', prendaIds: [blusa] })
  await guardarPlan({ dia: dia(0), ocasion: 'casa', prendaIds: [blusa] })
  let planes = await leerPlanes()
  expect(planes.map((p) => p.dia)).toEqual([dia(0), dia(3)])
  await guardarPlan({ ...planes[1], ocasion: 'oficina' })
  planes = await leerPlanes()
  expect(planes).toHaveLength(2)
  expect(planes[1].ocasion).toBe('oficina')
  await usarPlan(planes[0])
  expect(await leerPlanes()).toHaveLength(1)
  expect(await db.usos.toArray()).toMatchObject([{ ocasion: 'casa', prendaIds: [blusa] }])
})

it('un doble toque en "Lo que planeé" lo registra una sola vez', async () => {
  const blusa = await prenda('superior')
  await guardarPlan({ dia: new Date().toLocaleDateString('sv'), ocasion: 'casa', prendaIds: [blusa] })
  const [plan] = await leerPlanes()
  await Promise.all([usarPlan(plan), usarPlan(plan)])
  expect(await db.usos.count()).toBe(1)
  expect((await db.prendas.get(blusa))?.usos).toBe(1)
})

it('no deja un registro vacío si ninguna de las prendas existe', async () => {
  await registrarUso({ ocasion: 'casa', prendaIds: [999] })
  expect(await db.usos.count()).toBe(0)
})
