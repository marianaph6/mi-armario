import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { FotoPrenda } from '../components/FotoPrenda'
import { deshacerUso } from '../db/acciones'
import { db, type Ocasion, type RegistroUso } from '../db/schema'
import { prendasDe, usePrendasPorId } from '../lib/usePrendas'
import { OCASIONES, categoriaDe, ocasionDe } from '../logic/catalogo'

/** Todo lo que te pusiste, día por día, del más reciente al más antiguo. */
export function Historial() {
  const porId = usePrendasPorId()
  const usos = useLiveQuery(() => db.usos.orderBy('fecha').reverse().toArray(), [])
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [ocasiones, setOcasiones] = useState<Ocasion[]>([])

  // fechas del input en formato AAAA-MM-DD, comparadas en hora local
  const aISO = (f: Date) => f.toLocaleDateString('sv')
  const filtrados = (usos ?? []).filter(
    (u) => (!desde || aISO(u.fecha) >= desde) && (!hasta || aISO(u.fecha) <= hasta) && (ocasiones.length === 0 || ocasiones.includes(u.ocasion)),
  )
  const usadas = OCASIONES.filter((o) => usos?.some((u) => u.ocasion === o.id))
  const hayFiltro = desde || hasta || ocasiones.length > 0

  const dias: { dia: string; usos: RegistroUso[] }[] = []
  for (const u of filtrados) {
    const dia = u.fecha.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    if (dias.at(-1)?.dia === dia) dias.at(-1)!.usos.push(u)
    else dias.push({ dia, usos: [u] })
  }

  return (
    <>
      <Link to="/mas" className="-ml-2 inline-block px-2 py-2 text-acento">
        ‹ Más
      </Link>
      <h1 className="mb-1 text-3xl font-bold tracking-tight">Historial</h1>
      <p className="mb-4 text-suave">Lo que te pusiste cada día. Si olvidaste registrar algún día, agrégalo aquí.</p>

      <Link
        to="/historial/nuevo"
        className="mb-5 block rounded-full bg-acento py-3 text-center font-semibold text-white active:bg-acento-osc"
      >
        + Registrar un día pasado
      </Link>

      {usos && usos.length > 0 && (
        <section className="mb-5 space-y-3" aria-label="Filtros">
          <div className="flex gap-2">
            <label className="flex-1 text-sm text-suave">
              Desde
              <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} className="mt-1 block w-full rounded-xl border border-linea bg-papel px-3 py-2 text-tinta" />
            </label>
            <label className="flex-1 text-sm text-suave">
              Hasta
              <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} className="mt-1 block w-full rounded-xl border border-linea bg-papel px-3 py-2 text-tinta" />
            </label>
          </div>
          {usadas.length > 1 && (
            <Chips
              opciones={usadas}
              seleccion={ocasiones}
              onToggle={(id) => setOcasiones((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))}
              enFila
              tamano="sm"
            />
          )}
          {hayFiltro && (
            <p className="flex items-center justify-between text-sm text-suave">
              {filtrados.length} {filtrados.length === 1 ? 'registro' : 'registros'}
              <button type="button" onClick={() => (setDesde(''), setHasta(''), setOcasiones([]))} className="py-1 font-semibold text-acento">
                Quitar filtros
              </button>
            </p>
          )}
        </section>
      )}

      {usos && usos.length === 0 && <p className="mt-10 text-center text-suave">Todavía no has registrado ningún outfit.</p>}
      {hayFiltro && filtrados.length === 0 && <p className="mt-10 text-center text-suave">No hay registros con esos filtros.</p>}

      {porId && (
        <div className="space-y-5">
          {dias.map(({ dia, usos }) => (
            <section key={dia}>
              <h2 className="mb-2 text-sm font-semibold text-suave first-letter:uppercase">{dia}</h2>
              <ul className="space-y-2">
                {usos.map((u) => (
                  <li key={u.id} className="flex items-center gap-3 rounded-2xl border border-linea bg-papel p-3">
                    <ul className="flex min-w-0 flex-1 gap-1.5 overflow-hidden">
                      {prendasDe(u.prendaIds, porId).map((p) => (
                        <li key={p.id} className="shrink-0">
                          <FotoPrenda blob={p.miniatura} alt={p.nombre || categoriaDe(p.categoria).label} className="h-14 w-11 rounded-md" />
                        </li>
                      ))}
                    </ul>
                    <div className="shrink-0 text-right text-xs text-suave">
                      <p className="font-medium text-tinta">
                        {ocasionDe(u.ocasion).emoji} {ocasionDe(u.ocasion).label}
                      </p>
                      <button
                        type="button"
                        onClick={() => confirm('¿Quitar este registro del historial?') && deshacerUso(u.id)}
                        className="py-1 text-acento"
                      >
                        Quitar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  )
}
