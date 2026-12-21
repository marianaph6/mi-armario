import { useLiveQuery } from 'dexie-react-hooks'
import type { Plan } from '../db/acciones'
import { db, type Prenda } from '../db/schema'
import { haceCuanto, nombreDia } from '../lib/fechas'
import { categoriaDe, estadoDe } from '../logic/catalogo'
import { alertaRepetir, ultimosUsos } from '../logic/avisos'

const nombre = (p: Prenda) => p.nombre || p.subtipo || categoriaDe(p.categoria).label
const corta = (f: Date) => f.toLocaleDateString('es', { day: 'numeric', month: 'short' })
const fechaDe = (dia: string) => {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(a, m - 1, d, 12)
}

/** Lo que hay que avisar de un outfit; con `planes` (los de otros días) también avisa si ya está planeado. */
export function useAvisoUso(prendas: Prenda[], porId: Map<number, Prenda>, planes: Plan[] = []) {
  const ids = prendas.map((p) => p.id)
  const usos = useLiveQuery(() => (ids.length ? db.usos.where('prendaIds').anyOf(ids).distinct().toArray() : []), [ids.join()])
  if (!usos || prendas.length === 0) return undefined
  const r = ultimosUsos(prendas, usos, porId)
  // los planes se comparan igual que los usos: como si fueran registros con la fecha del día planeado
  const planeada = ultimosUsos(prendas, planes.map((p) => ({ id: p.id, fecha: fechaDe(p.dia), ocasion: p.ocasion, prendaIds: p.prendaIds })), porId).combinacion
  return { ...r, alerta: r.aplica ? alertaRepetir(r.combinacion, planeada && nombreDia(planeada.toLocaleDateString('sv'))) : undefined }
}

/** Avisos al elegir un outfit: si lo repites muy pronto, cuándo lo usaste, qué prendas usaste hace poco y cuáles no están disponibles. */
export function AvisoUso({ prendas, porId, planes }: { prendas: Prenda[]; porId: Map<number, Prenda>; planes?: Plan[] }) {
  const aviso = useAvisoUso(prendas, porId, planes)
  if (!aviso) return null
  const { aplica, combinacion, recientes, alerta } = aviso
  const noDisponibles = prendas.filter((p) => p.estado !== 'limpia')
  return (
    <div role="status" className="mt-3 space-y-1 text-center text-sm text-suave">
      {alerta ? (
        <p className="rounded-xl bg-acento-claro px-3 py-2 font-semibold text-acento-osc">Ojo: {alerta}</p>
      ) : (
        aplica && <p>{combinacion ? `Te pusiste esta combinación ${haceCuanto(combinacion)} (${corta(combinacion)})` : 'Nunca te has puesto esta combinación'}</p>
      )}
      {recientes.length > 0 && <p>Usadas hace poco: {recientes.map((p) => `${nombre(p)} ${haceCuanto(p.ultimoUso)}`).join(', ')}</p>}
      {noDisponibles.length > 0 && (
        <p className="font-medium text-acento-osc">{noDisponibles.map((p) => `${nombre(p)}: ${estadoDe(p.estado).label.toLowerCase()}`).join(', ')}</p>
      )}
    </div>
  )
}
