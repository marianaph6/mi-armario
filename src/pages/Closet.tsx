import { useLiveQuery } from 'dexie-react-hooks'
import { useLayoutEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { Desplegable } from '../components/Desplegable'
import { FotoPrenda } from '../components/FotoPrenda'
import { cambiarCategoria, cambiarEstado, cambiarOcasion, cambiarSubtipo } from '../db/acciones'
import { contadorDias, haceCuanto } from '../lib/fechas'
import { prendasDe, usePrendasPorId } from '../lib/usePrendas'
import { db, type Categoria, type Estado, type Ocasion, type Prenda } from '../db/schema'
import { ORDENES, comparar, type Orden } from '../logic/orden'
import { CATEGORIAS, COLORES, ESTADOS, OCASIONES, activa, categoriaDe, estadoDe } from '../logic/catalogo'

type FiltroCat = Categoria | 'todas'
type Campo = 'tipo' | 'subtipo' | 'ocasion' | 'estado'

const CAMPOS: { id: Campo; label: string }[] = [
  { id: 'tipo', label: 'Tipo' },
  { id: 'subtipo', label: 'Subtipo' },
  { id: 'ocasion', label: 'Ocasión' },
  { id: 'estado', label: 'Estado' },
]

/** Barra para cambiar de una vez el tipo, el subtipo, una ocasión o el estado de las prendas elegidas. */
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
      <div className="mx-auto max-w-lg space-y-3 overflow-hidden rounded-2xl bg-papel px-4 py-3.5 shadow-lg">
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
          {campo === 'estado' && <Chips opciones={ESTADOS} seleccion={comun(elegidas.map((p) => p.estado))} onToggle={(e) => cambiarEstado(ids, e)} enFila tamano="sm" />}
        </div>
        {campo === 'ocasion' && <p className="text-xs text-suave">{nota ?? 'Toca una ocasión para ponérsela a todas; si ya la tienen todas, se la quitas.'}</p>}
      </div>
    </div>
  )
}

const nombreDe = (p: Prenda) => p.nombre || p.subtipo || categoriaDe(p.categoria).label

/** Hoja con el último outfit en que usaste la prenda (se abre al tocar sus días sin usar). */
function UltimoOutfit({ prenda, onCerrar }: { prenda: Prenda; onCerrar: () => void }) {
  const porId = usePrendasPorId()
  const usos = useLiveQuery(() => db.usos.where('prendaIds').equals(prenda.id).reverse().sortBy('fecha'), [prenda.id])
  const uso = usos?.[0]
  if (!porId || !usos) return null
  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/40" onClick={onCerrar}>
      <div role="dialog" aria-label={`Último outfit con ${nombreDe(prenda)}`} onClick={(e) => e.stopPropagation()} className="mx-auto w-full max-w-lg rounded-t-3xl bg-fondo px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <h3 className="font-serif text-2xl">Último outfit con {nombreDe(prenda)}</h3>
        {uso ? (
          <>
            <p className="mt-1 text-sm text-suave first-letter:uppercase">
              {haceCuanto(uso.fecha)} · {uso.fecha.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })} · {OCASIONES.find((o) => o.id === uso.ocasion)?.label}
            </p>
            <ul className="sin-barra mt-4 flex gap-2 overflow-x-auto">
              {prendasDe(uso.prendaIds, porId).map((p) => (
                <li key={p.id} className="shrink-0">
                  <FotoPrenda blob={p.miniatura} alt={nombreDe(p)} className={`h-32 w-24 rounded-xl ${p.id === prenda.id ? 'ring-2 ring-acento ring-offset-2 ring-offset-fondo' : ''}`} />
                </li>
              ))}
            </ul>
            {usos.length > 1 && <p className="mt-3 text-sm text-suave">La has usado {usos.length} veces en total.</p>}
          </>
        ) : (
          <p className="mt-2 text-suave">Todavía no la has usado.</p>
        )}
        <div className="mt-5 flex gap-2">
          <Link to={`/closet/${prenda.id}`} className="flex-1 rounded-full border border-tinta py-3 text-center text-sm font-semibold">
            Ver prenda
          </Link>
          <button type="button" onClick={onCerrar} className="flex-1 rounded-full bg-tinta py-3 text-sm font-semibold text-papel">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}

const OPC_OCASION = [{ id: 'todas' as const, label: 'Toda ocasión' }, ...OCASIONES]
const OPC_CATEGORIA = [{ id: 'todas' as const, label: 'Todo' }, ...CATEGORIAS]
const OPC_ESTADO = [{ id: 'todos' as const, label: 'Todo estado' }, ...ESTADOS]

/** Resumen del estado del clóset; lleva a la pantalla donde se gestiona. */
function ResumenEstado({ prendas }: { prendas: Prenda[] }) {
  const cuenta = ESTADOS.map((e) => ({ ...e, n: prendas.filter((p) => p.estado === e.id).length }))
  const libres = cuenta[0].n
  const pendientes = cuenta.slice(1).filter((e) => e.n > 0)
  return (
    <Link to="/closet/estado" className="block text-sm text-suave">
      {libres} de {prendas.length} disponibles
      {pendientes.map((e) => ` · ${e.n} ${e.corto.toLowerCase()}`)} <span aria-hidden>›</span>
    </Link>
  )
}

// mientras la app está abierta, recuerda los filtros y por dónde ibas: al volver de una prenda sigues donde estabas
type Filtros = { cat: FiltroCat; ocasion: Ocasion | 'todas'; color: string; estado: Estado | 'todos' }
const SIN_FILTROS: Filtros = { cat: 'todas', ocasion: 'todas', color: 'todos', estado: 'todos' }
const recordado = { filtros: SIN_FILTROS, scroll: 0 }
/** Para buscar sin importar tildes ni mayúsculas. */
const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function Closet() {
  const prendas = useLiveQuery(() => db.prendas.orderBy('creada').reverse().toArray(), [])
  const [filtros, setFiltros] = useState(recordado.filtros)
  const { cat, ocasion, color, estado } = filtros
  const filtrar = (cambio: Partial<Filtros>) => {
    recordado.filtros = { ...filtros, ...cambio }
    setFiltros(recordado.filtros)
    window.scrollTo(0, 0)
  }
  const [orden, setOrden] = useState<Orden>(() => {
    try {
      // un orden guardado por una versión vieja de la app que ya no existe vuelve al de siempre
      const v = localStorage.getItem('orden-closet')
      return ORDENES.some((o) => o.id === v) ? (v as Orden) : 'nuevas'
    } catch {
      return 'nuevas'
    }
  })
  const ordenar = (o: Orden) => {
    setOrden(o)
    window.scrollTo(0, 0)
    try {
      localStorage.setItem('orden-closet', o)
    } catch {
      // sin almacenamiento: el orden solo dura mientras la app está abierta
    }
  }
  // null = modo normal; un arreglo = eligiendo prendas para cambiarlas en grupo
  const [elegidas, setElegidas] = useState<number[] | null>(null)
  const [busqueda, setBusqueda] = useState<string | null>(null)
  const buscado = sinTildes(busqueda?.trim() ?? '')
  const [verUso, setVerUso] = useState<Prenda>()
  const alternar = (id: number) => setElegidas((s) => (s!.includes(id) ? s!.filter((x) => x !== id) : [...s!, id]))

  const visibles = useMemo(
    () =>
      (prendas ?? [])
        .filter(
          (p) =>
            (cat === 'todas' || p.categoria === cat) &&
            (ocasion === 'todas' || p.ocasiones.includes(ocasion)) &&
            (color === 'todos' || p.colores.includes(color)) &&
            (estado === 'todos' || p.estado === estado) &&
            (!buscado || sinTildes([p.nombre, p.subtipo, p.notas, categoriaDe(p.categoria).label].join(' ')).includes(buscado)),
        )
        // lo que está de salida (donar o botar) va al final
        .sort((a, b) => Number(!activa(a)) - Number(!activa(b)) || comparar(orden)(a, b)),
    [prendas, cat, ocasion, color, estado, orden, buscado],
  )

  const cargado = prendas !== undefined
  useLayoutEffect(() => {
    if (!cargado) return
    window.scrollTo(0, recordado.scroll)
    recordado.scroll = 0
  }, [cargado])

  const total = prendas?.length ?? 0
  const todasVisibles = elegidas !== null && visibles.length > 0 && visibles.every((p) => elegidas.includes(p.id))
  // solo se muestran los filtros de tipos y colores que existen en el clóset
  const colores = [{ id: 'todos', label: 'Todo color' }, ...COLORES.filter((c) => c.id === color || prendas?.some((p) => p.colores.includes(c.id)))]
  const categorias = OPC_CATEGORIA.filter((c) => c.id === 'todas' || prendas?.some((p) => p.categoria === c.id))
  // igual con los estados: solo los que tiene alguna prenda (para donar, botar, arreglar…)
  const estados = OPC_ESTADO.filter((e) => e.id === 'todos' || e.id === estado || prendas?.some((p) => p.estado === e.id))

  return (
    <>
      <header className="encabezado">
        <div className="flex items-end justify-between">
          <h1 className="font-serif text-[2.1rem] leading-tight tracking-tight">Mi clóset</h1>
          {total > 0 && (
            <p className="flex items-center gap-3 pb-1 text-sm text-suave">
              {elegidas === null && (visibles.length === total ? `${total} ${total === 1 ? 'prenda' : 'prendas'}` : `${visibles.length} de ${total}`)}
              {elegidas === null && (
                <button type="button" onClick={() => setBusqueda(busqueda === null ? '' : null)} aria-label={busqueda === null ? 'Buscar prenda' : 'Cerrar búsqueda'} aria-pressed={busqueda !== null} className="-my-2 py-2 text-lg">
                  🔎
                </button>
              )}
              <button type="button" onClick={() => setElegidas(elegidas ? null : [])} className="-my-2 py-2 font-semibold text-acento">
                {elegidas ? 'Listo' : 'Seleccionar'}
              </button>
            </p>
          )}
        </div>
        {busqueda !== null && (
          <input
            type="search"
            autoFocus
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, tipo o nota"
            aria-label="Buscar prenda"
            className="mt-2 w-full rounded-xl bg-linea/60 px-3.5 py-2.5 text-[16px] outline-none placeholder:text-suave"
          />
        )}
        {total > 0 && (
          <>
            <div className="mt-3">
              <Chips opciones={categorias} seleccion={[cat]} onToggle={(cat) => filtrar({ cat })} enFila tamano="sm" />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-x-5 gap-y-1">
              <Desplegable opciones={OPC_OCASION} valor={ocasion} onCambio={(ocasion) => filtrar({ ocasion })} etiqueta="Filtrar por ocasión" />
              <Desplegable opciones={colores} valor={color} onCambio={(color) => filtrar({ color })} etiqueta="Filtrar por color" />
              <Desplegable opciones={estados} valor={estado} onCambio={(estado) => filtrar({ estado })} etiqueta="Filtrar por estado" />
              <Desplegable opciones={ORDENES} valor={orden} onCambio={ordenar} etiqueta="Ordenar prendas" />
            </div>
          </>
        )}
      </header>

      {prendas && total === 0 ? (
        <div className="mt-16 flex flex-col items-center text-center">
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

          {prendas && visibles.length === 0 ? (
            <div className="mt-16 text-center">
              <p className="text-suave">No hay prendas con esos filtros.</p>
              <button
                type="button"
                onClick={() => {
                  filtrar(SIN_FILTROS)
                  setBusqueda(null)
                }}
                className="mt-1 py-2 text-sm font-semibold text-acento"
              >
                Quitar filtros
              </button>
            </div>
          ) : (
            <ul className="mt-3 grid grid-cols-3 gap-x-2 gap-y-3">
              {visibles.map((p) => {
                const e = estadoDe(p.estado)
                const marcada = elegidas?.includes(p.id)
                return (
                  <li key={p.id}>
                    <Link
                      to={`/closet/${p.id}`}
                      onClick={(ev) => {
                        if (!elegidas) recordado.scroll = window.scrollY
                        else {
                          ev.preventDefault()
                          alternar(p.id)
                        }
                      }}
                      aria-pressed={elegidas ? marcada : undefined}
                      className={`relative block rounded-xl ${activa(p) || elegidas || estado !== 'todos' ? '' : 'opacity-50'} ${marcada ? 'ring-3 ring-acento ring-offset-2 ring-offset-fondo' : ''}`}
                    >
                      <FotoPrenda
                        blob={p.miniatura}
                        alt={p.nombre || p.subtipo || categoriaDe(p.categoria).label}
                        className="aspect-[3/4] rounded-xl"
                      />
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
                    {p.ultimoUso && !elegidas ? (
                      <button
                        type="button"
                        onClick={() => setVerUso(p)}
                        aria-label={`Usada ${haceCuanto(p.ultimoUso)}. Ver el último outfit`}
                        className="mt-0.5 block w-full py-0.5 text-center text-xs text-suave underline decoration-linea underline-offset-2"
                      >
                        {contadorDias(p.ultimoUso)}
                      </button>
                    ) : (
                      <p className="mt-1 text-center text-xs text-suave">{contadorDias(p.ultimoUso)}</p>
                    )}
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
          {verUso && <UltimoOutfit prenda={verUso} onCerrar={() => setVerUso(undefined)} />}
        </>
      )}
    </>
  )
}
