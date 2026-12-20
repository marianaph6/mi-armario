import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { FotoPrenda } from '../components/FotoPrenda'
import { deshacerUso } from '../db/acciones'
import { db, type Ocasion, type RegistroUso } from '../db/schema'
import { prendasDe, usePrendasPorId } from '../lib/usePrendas'
import { OCASIONES, categoriaDe, ocasionDe } from '../logic/catalogo'

// fechas en formato AAAA-MM-DD (el del input de fecha), en hora local
const aISO = (f: Date) => f.toLocaleDateString('sv')
const haceDias = (n: number) => new Date(Date.now() - n * 86_400_000)

type Periodo = 'todo' | '7' | '30' | 'mes' | 'fechas'
const PERIODOS: { id: Periodo; label: string; desde?: () => string }[] = [
  { id: 'todo', label: 'Todo' },
  { id: '7', label: '7 días', desde: () => aISO(haceDias(6)) },
  { id: '30', label: '30 días', desde: () => aISO(haceDias(29)) },
  { id: 'mes', label: 'Este mes', desde: () => aISO(new Date()).slice(0, 8) + '01' },
  { id: 'fechas', label: 'Elegir fechas' },
]

const campoFecha =
  'h-10 w-full min-w-0 appearance-none rounded-full border border-linea bg-papel px-3 text-center text-sm text-tinta [&::-webkit-date-and-time-value]:text-center'

/** Todo lo que te pusiste, día por día, del más reciente al más antiguo. */
export function Historial() {
  const porId = usePrendasPorId()
  const usos = useLiveQuery(() => db.usos.orderBy('fecha').reverse().toArray(), [])
  const [periodo, setPeriodo] = useState<Periodo>('todo')
  const [desdeElegido, setDesde] = useState(() => aISO(haceDias(30)))
  const [hasta, setHasta] = useState(() => aISO(new Date()))
  const [ocasiones, setOcasiones] = useState<Ocasion[]>([])

  const desde = periodo === 'fechas' ? desdeElegido : PERIODOS.find((p) => p.id === periodo)!.desde?.() ?? ''
  const hastaFiltro = periodo === 'fechas' ? hasta : ''
  const filtrados = (usos ?? []).filter(
    (u) => (!desde || aISO(u.fecha) >= desde) && (!hastaFiltro || aISO(u.fecha) <= hastaFiltro) && (ocasiones.length === 0 || ocasiones.includes(u.ocasion)),
  )
  const usadas = OCASIONES.filter((o) => usos?.some((u) => u.ocasion === o.id))
  const hayFiltro = periodo !== 'todo' || ocasiones.length > 0

  const dias: { dia: string; usos: RegistroUso[] }[] = []
  for (const u of filtrados) {
    const dia = u.fecha.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    if (dias.at(-1)?.dia === dia) dias.at(-1)!.usos.push(u)
    else dias.push({ dia, usos: [u] })
  }

  return (
    <>
      <header className="encabezado">
        <Link to="/mas" className="-ml-2 inline-block px-2 py-1 text-acento">
          ‹ Más
        </Link>
        <h1 className="font-serif text-[2.1rem] leading-tight tracking-tight">Historial</h1>
      </header>
      <p className="mb-4 text-suave">Lo que te pusiste cada día. Si olvidaste registrar algún día, agrégalo aquí.</p>

      <Link
        to="/historial/nuevo"
        className="mb-5 block rounded-full bg-acento py-3 text-center font-semibold text-sobre-acento active:bg-acento-osc"
      >
        + Registrar un día pasado
      </Link>

      {usos && usos.length > 0 && (
        <section className="mb-5 space-y-2.5" aria-label="Filtros">
          <Chips opciones={PERIODOS} seleccion={[periodo]} onToggle={setPeriodo} enFila tamano="sm" />
          {periodo === 'fechas' && (
            <div className="flex items-center gap-2">
              <input type="date" aria-label="Desde" value={desdeElegido} max={hasta} onChange={(e) => e.target.value && setDesde(e.target.value)} className={campoFecha} />
              <span className="shrink-0 text-suave" aria-hidden>
                –
              </span>
              <input type="date" aria-label="Hasta" value={hasta} min={desdeElegido} onChange={(e) => e.target.value && setHasta(e.target.value)} className={campoFecha} />
            </div>
          )}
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
              <button type="button" onClick={() => (setPeriodo('todo'), setOcasiones([]))} className="py-1 font-semibold text-acento">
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
                  <li key={u.id} className="flex items-center gap-3 rounded-2xl bg-papel p-3">
                    <ul className="flex min-w-0 flex-1 gap-1.5 overflow-hidden">
                      {prendasDe(u.prendaIds, porId).map((p) => (
                        <li key={p.id} className="shrink-0">
                          <FotoPrenda blob={p.miniatura} alt={p.nombre || categoriaDe(p.categoria).label} className="h-14 w-11 rounded-md" />
                        </li>
                      ))}
                    </ul>
                    <div className="shrink-0 text-right text-xs text-suave">
                      <p className="font-medium text-tinta">
                        {ocasionDe(u.ocasion).label}
                      </p>
                      <Link to={`/historial/nuevo?editar=${u.id}`} className="mr-3 inline-block py-1 text-acento">
                        Editar
                      </Link>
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
