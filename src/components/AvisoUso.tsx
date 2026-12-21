import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Prenda } from '../db/schema'
import { haceCuanto } from '../lib/fechas'
import { categoriaDe, estadoDe } from '../logic/catalogo'
import { DIAS_RECIENTE, ultimosUsos } from '../logic/avisos'

const nombre = (p: Prenda) => p.nombre || p.subtipo || categoriaDe(p.categoria).label
const corta = (f: Date) => f.toLocaleDateString('es', { day: 'numeric', month: 'short' })

/** Avisos al elegir un outfit: cuándo lo usaste por última vez, qué prendas usaste hace poco y cuáles no están disponibles. */
export function AvisoUso({ prendas, porId }: { prendas: Prenda[]; porId: Map<number, Prenda> }) {
  const ids = prendas.map((p) => p.id)
  const usos = useLiveQuery(() => (ids.length ? db.usos.where('prendaIds').anyOf(ids).distinct().toArray() : []), [ids.join()])
  if (!usos || prendas.length === 0) return null

  const { aplica, combinacion, recientes } = ultimosUsos(prendas, usos, porId)
  const reciente = combinacion && Date.now() - combinacion.getTime() < DIAS_RECIENTE * 86_400_000
  const noDisponibles = prendas.filter((p) => p.estado !== 'limpia')
  return (
    <div role="status" className="mt-3 space-y-0.5 text-center text-sm text-suave">
      {aplica && (
        <p className={reciente ? 'font-medium text-acento-osc' : ''}>
          {combinacion ? `Te pusiste esta combinación ${haceCuanto(combinacion)} (${corta(combinacion)})` : 'Nunca te has puesto esta combinación'}
        </p>
      )}
      {recientes.length > 0 && <p>Usadas hace poco: {recientes.map((p) => `${nombre(p)} ${haceCuanto(p.ultimoUso)}`).join(', ')}</p>}
      {noDisponibles.length > 0 && (
        <p className="font-medium text-acento-osc">{noDisponibles.map((p) => `${nombre(p)}: ${estadoDe(p.estado).label.toLowerCase()}`).join(', ')}</p>
      )}
    </div>
  )
}
