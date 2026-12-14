import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { FotoPrenda } from '../components/FotoPrenda'
import { cambiarCategoria, cambiarOcasion, cambiarSubtipo } from '../db/acciones'
import { contadorDias } from '../lib/fechas'
import { db, type Categoria, type Ocasion, type Prenda } from '../db/schema'
import { ORDENES, comparar, type Orden } from '../logic/orden'
import { CATEGORIAS, ESTADOS, OCASIONES, activa, categoriaDe, estadoDe } from '../logic/catalogo'

type FiltroCat = Categoria | 'todas'
type Campo = 'tipo' | 'subtipo' | 'ocasion'

const CAMPOS: { id: Campo; label: string }[] = [
  { id: 'tipo', label: 'Tipo' },
  { id: 'subtipo', label: 'Subtipo' },
  { id: 'ocasion', label: 'Ocasión' },
]

/** Barra para cambiar de una vez el tipo, el subtipo o una ocasión de las prendas elegidas. */
function EditarVarias({ elegidas, todas, onTodas, onTipoCambiado }: { elegidas: Prenda[]; todas: boolean; onTodas: () => void; onTipoCambiado: () => void }) {
  const [campo, setCampo] = useState<Campo>('tipo')
  const [nota, setNota] = useState<string>()
  const ids = elegidas.map((p) => p.id)
  const n = ids.length
  const tipos = [...new Set(elegidas.map((p) => p.categoria))]
  const subtipos = tipos.length === 1 ? categoriaDe(tipos[0]).subtipos.map((s) => ({ id: s, label: s })) : []
  const comun = <T,>(valores: T[]) => (n > 0 && valores.every((v) => v === valores[0]) ? [valores[0]] : [])

  async function tipo(c: Categoria) {
    if (!confirm(`¿Pasar ${n} ${n === 1 ? 'prenda' : 'prendas'} a ${categoriaDe(c).label}?`)) return
    await cambiarCategoria(ids, c)
    onTipoCambiado()
  }

  async function ocasion(o: Ocasion) {
    const saltadas = await cambiarOcasion(ids, o, !elegidas.every((p) => p.ocasiones.includes(o)))
    setNota(saltadas ? `${saltadas} ${saltadas === 1 ? 'prenda la conservó' : 'prendas la conservaron'} porque es su única ocasión.` : undefined)
  }

  return (
    <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] z-10 px-3">
      <div className="mx-auto max-w-lg space-y-2.5 rounded-2xl border border-linea bg-papel p-3 shadow-lg">
        <p className="flex items-center justify-between text-sm">
          <span className="font-semibold">{n === 0 ? 'Toca las prendas' : `${n} ${n === 1 ? 'elegida' : 'elegidas'}`}</span>
          <button type="button" onClick={onTodas} className="-my-2 py-2 font-semibold text-acento">
            {todas ? 'Ninguna' : 'Todas'}
          </button>
        </p>
        <div className="flex rounded-full bg-fondo p-0.5 text-sm" role="tablist">
          {CAMPOS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={campo === c.id}
              onClick={() => (setCampo(c.id), setNota(undefined))}
              className={`flex-1 rounded-full py-1.5 font-medium ${campo === c.id ? 'bg-papel text-tinta shadow-sm' : 'text-suave'}`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className={n ? '' : 'pointer-events-none opacity-40'}>
          {campo === 'tipo' && <Chips opciones={CATEGORIAS} seleccion={comun(elegidas.map((p) => p.categoria))} onToggle={tipo} enFila tamano="sm" />}
          {campo === 'subtipo' &&
            (n > 0 && subtipos.length === 0 ? (
              <p className="py-1.5 text-sm text-suave">Elige prendas de un mismo tipo para cambiarles el subtipo.</p>
            ) : (
              <Chips opciones={subtipos} seleccion={comun(elegidas.map((p) => p.subtipo ?? ''))} onToggle={(s) => cambiarSubtipo(ids, s)} enFila tamano="sm" />
            ))}
          {campo === 'ocasion' && (
            <Chips
              opciones={OCASIONES}
              seleccion={OCASIONES.filter((o) => n > 0 && elegidas.every((p) => p.ocasiones.includes(o.id))).map((o) => o.id)}
              onToggle={ocasion}
              enFila
              tamano="sm"
            />
          )}
        </div>
        {campo === 'ocasion' && <p className="text-xs text-suave">{nota ?? 'Toca una ocasión para ponérsela a todas; si ya la tienen todas, se la quitas.'}</p>}
      </div>
    </div>
  )
}

const OPC_CATEGORIA = [{ id: 'todas' as const, label: 'Todo' }, ...CATEGORIAS]

/** Resumen del estado del clóset; lleva a la pantalla donde se gestiona. */
function ResumenEstado({ prendas }: { prendas: Prenda[] }) {
  const total = prendas.length
  const cuenta = ESTADOS.map((e) => ({ ...e, n: prendas.filter((p) => p.estado === e.id).length }))
  const libres = cuenta[0].n
  const pendientes = cuenta.slice(1).filter((e) => e.n > 0)
  return (
    <Link to="/closet/estado" className="mb-4 block rounded-2xl border border-linea bg-papel p-3 active:bg-linea">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm">
          <span className="font-semibold">{libres}</span> <span className="text-suave">de {total} disponibles</span>
        </p>
        <p className="flex shrink-0 items-center gap-2 text-sm text-suave">
          {pendientes.length === 0
            ? 'Todo listo'
            : pendientes.map((e) => (
                <span key={e.id} aria-label={`${e.n} ${e.corto.toLowerCase()}`}>
                  {e.emoji} {e.n}
                </span>
              ))}
          <span className="text-lg leading-none">›</span>
        </p>
      </div>
      <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-linea">
        {cuenta.map((e) => (e.n ? <span key={e.id} style={{ width: `${(e.n / total) * 100}%`, background: e.color }} /> : null))}
      </div>
    </Link>
  )
}

export function Closet() {
  const prendas = useLiveQuery(() => db.prendas.orderBy('creada').reverse().toArray(), [])
  const [cat, setCat] = useState<FiltroCat>('todas')
  const [ocasion, setOcasion] = useState<Ocasion | null>(null)
  const [orden, setOrden] = useState<Orden>(() => {
    try {
      return (localStorage.getItem('orden-closet') as Orden) || 'nuevas'
    } catch {
      return 'nuevas'
    }
  })
  const ordenar = (o: Orden) => {
    setOrden(o)
    try {
      localStorage.setItem('orden-closet', o)
    } catch {
      // sin almacenamiento: el orden solo dura mientras la app está abierta
    }
  }
  // null = modo normal; un arreglo = eligiendo prendas para cambiarlas en grupo
  const [elegidas, setElegidas] = useState<number[] | null>(null)
  const alternar = (id: number) => setElegidas((s) => (s!.includes(id) ? s!.filter((x) => x !== id) : [...s!, id]))

  const visibles = useMemo(
    () =>
      (prendas ?? [])
        .filter((p) => (cat === 'todas' || p.categoria === cat) && (ocasion === null || p.ocasiones.includes(ocasion)))
        // lo que está de salida (donar o botar) va al final
        .sort((a, b) => Number(!activa(a)) - Number(!activa(b)) || comparar(orden)(a, b)),
    [prendas, cat, ocasion, orden],
  )

  const total = prendas?.length ?? 0
  const todasVisibles = elegidas !== null && visibles.length > 0 && visibles.every((p) => elegidas.includes(p.id))
  // solo se muestran los filtros de tipos que existen en el clóset
  const categorias = OPC_CATEGORIA.filter((c) => c.id === 'todas' || prendas?.some((p) => p.categoria === c.id))

  return (
    <>
      <header className="mb-4 flex items-end justify-between">
        <h1 className="font-serif text-[2rem] leading-tight font-semibold tracking-tight">Mi clóset</h1>
        {total > 0 && (
          <p className="flex items-center gap-3 pb-1 text-sm text-suave">
            {elegidas === null && (visibles.length === total ? `${total} ${total === 1 ? 'prenda' : 'prendas'}` : `${visibles.length} de ${total}`)}
            <button type="button" onClick={() => setElegidas(elegidas ? null : [])} className="-my-2 py-2 font-semibold text-acento">
              {elegidas ? 'Listo' : 'Seleccionar'}
            </button>
          </p>
        )}
      </header>

      {prendas && total === 0 ? (
        <div className="mt-16 flex flex-col items-center text-center">
          <div className="mb-4 text-6xl">👚</div>
          <h2 className="text-xl font-semibold">Tu clóset está vacío</h2>
          <p className="mt-2 max-w-xs text-suave">
            Tómale una foto a cada prenda. Con eso la app podrá armarte outfits y ayudarte a usar todo lo que tienes.
          </p>
          <Link to="/closet/nueva" className="mt-6 rounded-full bg-acento px-6 py-3.5 font-semibold text-sobre-acento active:bg-acento-osc">
            Agregar mi primera prenda
          </Link>
        </div>
      ) : (
        <>
          {prendas && <ResumenEstado prendas={prendas} />}

          <div className="space-y-2">
            <Chips opciones={categorias} seleccion={[cat]} onToggle={setCat} enFila tamano="sm" />
            <Chips
              opciones={OCASIONES}
              seleccion={ocasion ? [ocasion] : []}
              onToggle={(id) => setOcasion(ocasion === id ? null : id)}
              enFila
              tamano="sm"
            />
            <p className="flex justify-end text-sm text-suave">
              <label className="relative py-1">
                Ordenar: <span className="font-semibold text-acento">{ORDENES.find((o) => o.id === orden)?.label} ▾</span>
                {/* el select invisible encima abre el selector nativo del iPhone */}
                <select value={orden} onChange={(e) => ordenar(e.target.value as Orden)} className="absolute inset-0 opacity-0" aria-label="Ordenar prendas">
                  {ORDENES.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            </p>
          </div>

          {prendas && visibles.length === 0 ? (
            <p className="mt-16 text-center text-suave">No hay prendas con esos filtros.</p>
          ) : (
            <ul className="mt-4 grid grid-cols-3 gap-2">
              {visibles.map((p) => {
                const e = estadoDe(p.estado)
                const marcada = elegidas?.includes(p.id)
                return (
                  <li key={p.id}>
                    <Link
                      to={`/closet/${p.id}`}
                      onClick={(ev) => elegidas && (ev.preventDefault(), alternar(p.id))}
                      aria-pressed={elegidas ? marcada : undefined}
                      className={`relative block rounded-xl ${activa(p) || elegidas ? '' : 'opacity-50'} ${marcada ? 'ring-3 ring-acento ring-offset-2 ring-offset-fondo' : ''}`}
                    >
                      <FotoPrenda
                        blob={p.miniatura}
                        alt={p.nombre || p.subtipo || categoriaDe(p.categoria).label}
                        className="aspect-[3/4] rounded-xl"
                      />
                      <span
                        className="absolute bottom-1.5 left-1.5 rounded-full bg-papel/90 px-1.5 py-0.5 text-[11px] leading-tight font-medium text-tinta"
                        aria-label={p.ultimoUso ? `Usada hace ${contadorDias(p.ultimoUso)}` : 'Sin usar'}
                      >
                        {contadorDias(p.ultimoUso)}
                      </span>
                      {elegidas && (
                        <span
                          aria-hidden
                          className={`absolute top-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 text-sm font-bold ${marcada ? 'border-acento bg-acento text-sobre-acento' : 'border-white bg-black/20'}`}
                        >
                          {marcada && '✓'}
                        </span>
                      )}
                      {p.estado !== 'limpia' && (
                        <span className="absolute top-1.5 right-1.5 rounded-full bg-papel/90 px-1.5 py-0.5 text-xs" aria-label={e.label} title={e.label}>
                          {e.emoji}
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}

          {elegidas ? (
            <EditarVarias
              elegidas={(prendas ?? []).filter((p) => elegidas.includes(p.id))}
              todas={todasVisibles}
              onTodas={() => setElegidas(todasVisibles ? [] : visibles.map((p) => p.id))}
              onTipoCambiado={() => setElegidas(null)}
            />
          ) : (
          <Link
            to="/closet/nueva"
            aria-label="Agregar prenda"
            className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-10 flex h-14 w-14 items-center justify-center rounded-full bg-acento text-3xl leading-none font-light text-sobre-acento shadow-lg shadow-acento/30 active:bg-acento-osc"
          >
            +
          </Link>
          )}
          {elegidas && <div className="h-44" />}
        </>
      )}
    </>
  )
}
