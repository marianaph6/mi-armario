import { diaISO, inicioDeHoy } from '../lib/fechas'
import { categoriaDe } from '../logic/catalogo'
import { tocaLavar, type ConfigLavado } from '../logic/lavado'
import { db, type Categoria, type Estado, type Ocasion } from './schema'

/** Tipos de prenda que van a la ropa sucia al usarlos (zapatos, abrigos y accesorios no). */
const SE_LAVA: Categoria[] = ['superior', 'inferior', 'enterizo', 'bano', 'pijama']

const masTarde = (a: Date | undefined, b: Date) => (a && a > b ? a : b)

/**
 * "Me lo pongo": guarda el uso y actualiza los contadores de cada prenda (y del outfit, si es uno guardado).
 * La ropa usada queda "para lavar" hasta el día de lavado. Con `fecha` de un día anterior queda como registro del pasado: no manda nada a lavar
 * y no pisa un `ultimoUso` más reciente.
 */
export async function registrarUso({ ocasion, prendaIds, outfitId, fecha }: { ocasion: Ocasion; prendaIds: number[]; outfitId?: number; fecha?: Date }) {
  const cuando = fecha ?? new Date()
  const esPasado = cuando < inicioDeHoy()
  await db.transaction('rw', db.prendas, db.outfits, db.usos, async () => {
    const prendas = (await db.prendas.bulkGet(prendaIds)).filter((p) => p !== undefined)
    // por ejemplo, un plan cuyas prendas ya se eliminaron: no deja un registro vacío en el historial
    if (prendas.length === 0) return
    const marcadasLavar =
      !esPasado ? prendas.filter((p) => p.estado === 'limpia' && SE_LAVA.includes(p.categoria)).map((p) => p.id) : []
    await db.usos.add({ fecha: cuando, ocasion, outfitId, prendaIds: prendas.map((p) => p.id), marcadasLavar })
    const outfit = outfitId !== undefined ? await db.outfits.get(outfitId) : undefined
    if (outfit) await db.outfits.update(outfit.id, { usos: outfit.usos + 1, ultimoUso: masTarde(outfit.ultimoUso, cuando) })
    for (const p of prendas) {
      await db.prendas.update(p.id, {
        usos: p.usos + 1,
        ultimoUso: masTarde(p.ultimoUso, cuando),
        ...(marcadasLavar.includes(p.id) ? { estado: 'lavar' as const } : {}),
      })
    }
  })
}

const masReciente = (fechas: Date[]) => (fechas.length ? new Date(Math.max(...fechas.map((f) => f.getTime()))) : undefined)

export async function deshacerUso(usoId: number) {
  await db.transaction('rw', db.prendas, db.outfits, db.usos, async () => {
    const uso = await db.usos.get(usoId)
    if (!uso) return
    await db.usos.delete(usoId)
    for (const pid of uso.prendaIds) {
      const p = await db.prendas.get(pid)
      if (!p) continue
      const resto = await db.usos.where('prendaIds').equals(pid).toArray()
      await db.prendas.update(pid, {
        usos: Math.max(0, p.usos - 1),
        ultimoUso: masReciente(resto.map((u) => u.fecha)),
        ...(uso.marcadasLavar?.includes(pid) && p.estado === 'lavar' ? { estado: 'limpia' as const } : {}),
      })
    }
    if (uso.outfitId !== undefined) {
      const o = await db.outfits.get(uso.outfitId)
      if (o) {
        const resto = await db.usos.where('outfitId').equals(o.id).toArray()
        await db.outfits.update(o.id, { usos: Math.max(0, o.usos - 1), ultimoUso: masReciente(resto.map((u) => u.fecha)) })
      }
    }
  })
}

/**
 * Corrige un registro ya guardado. Es el mismo registro (no borrar + crear), para que la nube lo vea como un cambio.
 * Lo que sigue en el registro conserva su estado; lo que se quita deja de estar para lavar si fue este uso el que lo marcó.
 */
export async function editarUso(usoId: number, { ocasion, prendaIds, outfitId, fecha }: { ocasion: Ocasion; prendaIds: number[]; outfitId?: number; fecha: Date }) {
  await db.transaction('rw', db.prendas, db.outfits, db.usos, async () => {
    const antes = await db.usos.get(usoId)
    if (!antes) return
    const prendas = (await db.prendas.bulkGet(prendaIds)).filter((p) => p !== undefined)
    const ids = prendas.map((p) => p.id)
    const marcadas = antes.marcadasLavar ?? []
    const aLavar =
      fecha >= inicioDeHoy()
        ? prendas.filter((p) => !antes.prendaIds.includes(p.id) && p.estado === 'limpia' && SE_LAVA.includes(p.categoria)).map((p) => p.id)
        : []
    await db.usos.update(usoId, { ocasion, outfitId, fecha, prendaIds: ids, marcadasLavar: [...marcadas.filter((x) => ids.includes(x)), ...aLavar] })

    for (const pid of new Set([...antes.prendaIds, ...ids])) {
      const p = await db.prendas.get(pid)
      if (!p) continue
      const resto = await db.usos.where('prendaIds').equals(pid).toArray()
      const sale = !ids.includes(pid)
      await db.prendas.update(pid, {
        usos: Math.max(0, p.usos + Number(!sale) - Number(antes.prendaIds.includes(pid))),
        ultimoUso: masReciente(resto.map((u) => u.fecha)),
        ...(aLavar.includes(pid) ? { estado: 'lavar' as const } : {}),
        ...(sale && marcadas.includes(pid) && p.estado === 'lavar' ? { estado: 'limpia' as const } : {}),
      })
    }
    for (const oid of new Set([antes.outfitId, outfitId])) {
      const o = oid !== undefined ? await db.outfits.get(oid) : undefined
      if (!o) continue
      const resto = await db.usos.where('outfitId').equals(o.id).toArray()
      await db.outfits.update(o.id, {
        usos: Math.max(0, o.usos + Number(oid === outfitId) - Number(oid === antes.outfitId)),
        ultimoUso: masReciente(resto.map((u) => u.fecha)),
      })
    }
  })
}

/** Elimina prendas y las quita de los outfits; un outfit que queda vacío también se elimina. */
export async function eliminarPrendas(ids: number[]) {
  if (ids.length === 0) return
  const fuera = new Set(ids)
  await db.transaction('rw', db.prendas, db.outfits, async () => {
    await db.prendas.bulkDelete(ids)
    const afectados = await db.outfits.filter((o) => o.prendaIds.some((x) => fuera.has(x))).toArray()
    for (const o of afectados) {
      const prendaIds = o.prendaIds.filter((x) => !fuera.has(x))
      if (prendaIds.length) await db.outfits.update(o.id, { prendaIds })
      else await db.outfits.delete(o.id)
    }
  })
}

export const eliminarPrenda = (id: number) => eliminarPrendas([id])

/** Cambia el estado de varias prendas (por ejemplo, "ya lavé todo" o "marcar para donar"). */
export async function cambiarEstado(ids: number[], estado: Estado) {
  await db.transaction('rw', db.prendas, async () => {
    for (const id of ids) await db.prendas.update(id, { estado })
  })
}

/** Pasa varias prendas a otro tipo; el subtipo se borra si no existe en el tipo nuevo. */
export async function cambiarCategoria(ids: number[], categoria: Categoria) {
  const subtipos = categoriaDe(categoria).subtipos
  await db.transaction('rw', db.prendas, async () => {
    for (const p of await db.prendas.bulkGet(ids)) {
      if (p) await db.prendas.update(p.id, { categoria, subtipo: p.subtipo && subtipos.includes(p.subtipo) ? p.subtipo : undefined })
    }
  })
}

export async function cambiarSubtipo(ids: number[], subtipo: string) {
  await db.transaction('rw', db.prendas, async () => {
    for (const id of ids) await db.prendas.update(id, { subtipo })
  })
}

/** Pone o quita una ocasión a varias prendas. Ninguna queda sin ocasión: devuelve cuántas se saltó por eso. */
export async function cambiarOcasion(ids: number[], ocasion: Ocasion, poner: boolean) {
  let saltadas = 0
  await db.transaction('rw', db.prendas, async () => {
    for (const p of await db.prendas.bulkGet(ids)) {
      if (!p || p.ocasiones.includes(ocasion) === poner) continue
      if (!poner && p.ocasiones.length === 1) saltadas++
      else await db.prendas.update(p.id, { ocasiones: poner ? [...p.ocasiones, ocasion] : p.ocasiones.filter((o) => o !== ocasion) })
    }
  })
  return saltadas
}

export async function marcarTodoLimpio() {
  const ids = (await db.prendas.where('estado').equals('lavar').primaryKeys()) as number[]
  await cambiarEstado(ids, 'limpia')
}

// --- Día de lavado ---

const CLAVE_LAVADO = 'lavado'

export async function leerLavado(): Promise<ConfigLavado> {
  return ((await db.meta.get(CLAVE_LAVADO))?.valor as ConfigLavado | undefined) ?? { dias: [], ultimo: Date.now() }
}

/** Guarda los días; cuenta desde ahora para no lavar de golpe al configurarlo. */
export async function guardarDiasLavado(dias: number[]) {
  await db.meta.put({ clave: CLAVE_LAVADO, valor: { dias, ultimo: Date.now() } satisfies ConfigLavado })
}

/** Si ya llegó un día de lavado, la ropa "para lavar" vuelve a estar limpia. Devuelve cuántas prendas lavó. */
export async function revisarLavado(): Promise<number> {
  return db.transaction('rw', db.meta, db.prendas, async () => {
    const config = await leerLavado()
    if (!tocaLavar(config)) return 0
    const ids = (await db.prendas.where('estado').equals('lavar').primaryKeys()) as number[]
    for (const id of ids) await db.prendas.update(id, { estado: 'limpia' })
    await db.meta.put({ clave: CLAVE_LAVADO, valor: { ...config, ultimo: Date.now() } satisfies ConfigLavado })
    return ids.length
  })
}

// --- Planes: outfits programados para un día ---
// shortcut: se guardan solo en este celular (no van a la nube ni a la copia de seguridad); para sincronizarlos hace falta una tabla en Supabase

export interface Plan {
  id: number
  /** 'AAAA-MM-DD' */
  dia: string
  ocasion: Ocasion
  prendaIds: number[]
  outfitId?: number
}

const CLAVE_PLANES = 'planes'
const todosLosPlanes = async () => ((await db.meta.get(CLAVE_PLANES))?.valor as Plan[] | undefined) ?? []

/** Los planes de hoy en adelante, en orden; los de días que ya pasaron no se muestran. */
export async function leerPlanes(): Promise<Plan[]> {
  const hoy = diaISO(new Date())
  return (await todosLosPlanes()).filter((p) => p.dia >= hoy).sort((a, b) => a.dia.localeCompare(b.dia) || a.id - b.id)
}

/** Crea un plan o, con `id`, cambia uno que ya existe. */
export async function guardarPlan(plan: Omit<Plan, 'id'> & { id?: number }) {
  await db.transaction('rw', db.meta, async () => {
    // el id no se repite aunque se guarden dos planes en el mismo milisegundo
    const otros = (await leerPlanes()).filter((p) => p.id !== plan.id)
    await db.meta.put({ clave: CLAVE_PLANES, valor: [...otros, { ...plan, id: plan.id ?? Math.max(Date.now(), ...otros.map((p) => p.id + 1)) }] satisfies Plan[] })
  })
}

export async function quitarPlan(id: number) {
  await db.transaction('rw', db.meta, async () => {
    await db.meta.put({ clave: CLAVE_PLANES, valor: (await leerPlanes()).filter((p) => p.id !== id) })
  })
}

/** "Me lo pongo" de un plan: queda en el historial y deja de estar planeado. */
export async function usarPlan(plan: Plan) {
  // todo junto: con un doble toque la segunda vez ya no encuentra el plan y no registra otra vez
  await db.transaction('rw', db.meta, db.prendas, db.outfits, db.usos, async () => {
    if (!(await leerPlanes()).some((p) => p.id === plan.id)) return
    await quitarPlan(plan.id)
    await registrarUso({ ocasion: plan.ocasion, prendaIds: plan.prendaIds, outfitId: plan.outfitId })
  })
}
