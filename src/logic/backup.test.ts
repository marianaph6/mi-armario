import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { guardarPlan, leerPlanes } from '../db/acciones'
import { db } from '../db/schema'
import { crearRespaldo, restaurarRespaldo } from './backup'

it('la copia de seguridad guarda y devuelve los planes', async () => {
  const id = await db.prendas.add({ categoria: 'superior', colores: [], ocasiones: ['casa'], clima: 'todo', estado: 'limpia', usos: 0, creada: new Date() } as never)
  const manana = new Date(Date.now() + 86_400_000).toLocaleDateString('sv')
  await guardarPlan({ dia: manana, ocasion: 'casa', prendaIds: [id as number] })
  const copia = await crearRespaldo()
  await db.meta.delete('planes')
  await restaurarRespaldo(copia)
  expect(await leerPlanes()).toMatchObject([{ dia: manana, prendaIds: [id] }])
})
