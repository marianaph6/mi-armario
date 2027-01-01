import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { Colores } from '../components/Colores'
import { FotoPrenda } from '../components/FotoPrenda'
import { useObjectUrl } from '../lib/useObjectUrl'
import { db, type Categoria, type Clima, type Estado, type Ocasion, type Prenda } from '../db/schema'
import { eliminarPrenda } from '../db/acciones'
import { contadorDias } from '../lib/fechas'
import { prepararFoto } from '../lib/imagen'
import { prendasDe, usePrendasPorId } from '../lib/usePrendas'
import { CATEGORIAS, CLIMAS, COLORES, ESTADOS, OCASIONES, activa, categoriaDe, ocasionDe } from '../logic/catalogo'

function Campo({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-[15px] font-semibold text-tinta">
        {titulo}
        {ayuda && <span className="ml-2 text-sm font-normal text-suave">{ayuda}</span>}
      </h2>
      {children}
    </section>
  )
}

/** Lo que se puede editar, para saber si hay cambios sin guardar. */
const huella = (p: Partial<Prenda>) =>
  JSON.stringify([p.categoria, p.subtipo ?? '', p.colores, p.ocasiones, p.clima, p.estado, p.nombre ?? '', p.notas ?? ''])

const alternar = <T,>(lista: T[], x: T) => (lista.includes(x) ? lista.filter((y) => y !== x) : [...lista, x])

export function PrendaForm() {
  const { id } = useParams()
  const editId = id ? Number(id) : undefined
  const navigate = useNavigate()
  // vuelve a la pantalla de donde venías; si la app se abrió justo aquí, al clóset
  const { key } = useLocation()
  const volver = () => (key === 'default' ? navigate('/closet') : navigate(-1))
  const inputFoto = useRef<HTMLInputElement>(null)

  const [cargando, setCargando] = useState(editId !== undefined)
  const [fotos, setFotos] = useState<{ foto: Blob; miniatura: Blob } | null>(null)
  /** al editar, la foto solo se guarda (y se vuelve a subir a la nube) si se eligió otra */
  const [fotoNueva, setFotoNueva] = useState(false)
  /** fotos elegidas de una vez que faltan por registrar */
  const [cola, setCola] = useState<File[]>([])
  const [procesando, setProcesando] = useState(false)
  // un doble toque en Guardar no crea la prenda dos veces
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string>()
  const [categoria, setCategoria] = useState<Categoria | null>(null)
  const [subtipo, setSubtipo] = useState<string>()
  const [colores, setColores] = useState<string[]>([])
  const [ocasiones, setOcasiones] = useState<Ocasion[]>([])
  const [clima, setClima] = useState<Clima>('todo')
  const [estado, setEstado] = useState<Estado>('limpia')
  const [nombre, setNombre] = useState('')
  const [notas, setNotas] = useState('')
  const [aviso, setAviso] = useState<string>()
  const [uso, setUso] = useState<{ usos: number; ultimoUso?: Date }>()

  const [original, setOriginal] = useState<string>()
  const sinGuardar =
    editId === undefined ? fotos !== null || cola.length > 0 : fotoNueva || huella({ categoria: categoria ?? undefined, subtipo, colores, ocasiones, clima, estado, nombre, notas }) !== original
  const puedeSalir = () => !sinGuardar || confirm('¿Salir sin guardar los cambios?')

  const porId = usePrendasPorId()
  const usos = useLiveQuery(() => (editId === undefined ? [] : db.usos.where('prendaIds').equals(editId).reverse().sortBy('fecha')), [editId])

  const vista = useObjectUrl(fotos?.foto)

  useEffect(() => {
    if (editId === undefined) return
    let vigente = true
    db.prendas.get(editId).then((p) => {
      if (!vigente) return
      if (!p) return navigate('/closet', { replace: true })
      // recién llegada de la nube puede tener solo la miniatura (o ninguna, mientras baja): se muestra lo que haya
      if (p.foto || p.miniatura) setFotos({ foto: (p.foto ?? p.miniatura)!, miniatura: (p.miniatura ?? p.foto)! })
      setCategoria(p.categoria)
      setSubtipo(p.subtipo)
      setColores(p.colores)
      setOcasiones(p.ocasiones)
      setClima(p.clima)
      setEstado(p.estado)
      setNombre(p.nombre ?? '')
      setNotas(p.notas ?? '')
      setOriginal(huella(p))
      setUso({ usos: p.usos, ultimoUso: p.ultimoUso })
      setCargando(false)
    })
    return () => {
      vigente = false
    }
  }, [editId, navigate])

  async function elegirFoto(archivo?: File) {
    if (!archivo) return
    setProcesando(true)
    setError(undefined)
    try {
      setFotos(await prepararFoto(archivo))
      setFotoNueva(true)
    } catch {
      setError('No se pudo leer esa foto. Intenta con otra.')
    } finally {
      setProcesando(false)
      if (inputFoto.current) inputFoto.current.value = ''
    }
  }

  function elegirFotos(archivos: File[]) {
    const [primera, ...resto] = archivos
    setCola([...cola, ...resto])
    elegirFoto(primera)
  }

  /** Limpia lo propio de la prenda (conserva tipo y ocasiones) y pasa a la foto que sigue, si hay. */
  function siguiente() {
    const [foto, ...resto] = cola
    setFotos(null)
    setColores([])
    setNombre('')
    setNotas('')
    setError(undefined)
    setCola(resto)
    elegirFoto(foto)
    window.scrollTo({ top: 0 })
  }

  const falta = !fotos && editId === undefined ? 'Agrega una foto' : !categoria ? 'Elige el tipo de prenda' : ocasiones.length === 0 ? 'Elige al menos una ocasión' : colores.length === 0 ? 'Elige el color' : null

  async function guardar(yOtra: boolean) {
    if ((!fotos && editId === undefined) || !categoria || falta || guardando) return
    setGuardando(true)
    const datos = {
      ...(fotoNueva || editId === undefined ? fotos : {}),
      categoria,
      subtipo,
      colores,
      ocasiones,
      clima,
      estado,
      nombre: nombre.trim() || undefined,
      notas: notas.trim() || undefined,
    }
    try {
      if (editId !== undefined) await db.prendas.update(editId, datos)
      else await db.prendas.add({ ...datos, usos: 0, creada: new Date() })
    } catch {
      setError('No se pudo guardar. Revisa el espacio libre del celular.')
      return
    } finally {
      setGuardando(false)
    }
    if (yOtra) {
      siguiente()
      setAviso('Prenda guardada ✓')
      setTimeout(() => setAviso(undefined), 2000)
    } else {
      volver()
    }
  }

  async function eliminar() {
    if (editId === undefined || !confirm('¿Eliminar esta prenda? También se quitará de tus outfits.')) return
    await eliminarPrenda(editId)
    volver()
  }

  if (cargando) return null

  const subtipos = CATEGORIAS.find((c) => c.id === categoria)?.subtipos ?? []

  return (
    <div className="mx-auto min-h-full max-w-lg px-4 pb-[calc(env(safe-area-inset-bottom)+7.5rem)]">
      <header className="encabezado flex items-center justify-between">
        <button type="button" onClick={() => puedeSalir() && volver()} className="-ml-2 px-2 py-2 text-acento">
          ‹ Volver
        </button>
        <h1 className="font-serif text-xl">{editId !== undefined ? 'Editar prenda' : 'Nueva prenda'}</h1>
        {editId !== undefined ? (
          <button type="button" onClick={eliminar} aria-label="Eliminar prenda" className="-mr-2 w-16 py-2 text-right text-xl">
            🗑️
          </button>
        ) : (
          <span className="w-16" />
        )}
      </header>

      <input ref={inputFoto} type="file" accept="image/*" multiple={editId === undefined} className="hidden" onChange={(e) => elegirFotos([...(e.target.files ?? [])])} />

      <div className="space-y-6">
        <button
          type="button"
          onClick={() => inputFoto.current?.click()}
          className="relative mx-auto flex aspect-[3/4] w-3/5 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-linea bg-papel"
        >
          {vista ? (
            <>
              <img src={vista} alt="Foto de la prenda" className="h-full w-full object-cover" />
              <span className="absolute bottom-2 rounded-full bg-black/70 px-3 py-1 text-xs font-medium text-white">Cambiar foto</span>
            </>
          ) : (
            <span className="px-4 text-center text-suave">
              <span className="mb-2 block text-4xl">📷</span>
              {procesando ? 'Preparando foto…' : 'Toca para tomar una foto o elegir varias'}
            </span>
          )}
          {procesando && vista && <span className="absolute inset-0 flex items-center justify-center bg-papel/70 text-sm">Preparando foto…</span>}
        </button>

        {cola.length > 0 && (
          <p className="-mt-3 text-center text-sm text-suave">
            {cola.length === 1 ? 'Queda 1 foto más' : `Quedan ${cola.length} fotos más`}
          </p>
        )}

        {uso && (
          <p className="-mt-3 text-center text-sm text-suave">
            {uso.ultimoUso ? (
              <>
                Usada <span className="font-semibold text-tinta">{contadorDias(uso.ultimoUso) === 'hoy' ? 'hoy' : `hace ${contadorDias(uso.ultimoUso)}`}</span> · {uso.usos} {uso.usos === 1 ? 'vez' : 'veces'}
              </>
            ) : (
              'Todavía no la has usado'
            )}
          </p>
        )}

        {editId !== undefined && activa({ estado }) && (
          <Link
            to={`/hoy?prenda=${editId}&ocasion=${ocasiones[0] ?? 'casa'}`}
            onClick={(e) => !puedeSalir() && e.preventDefault()}
            className="-mt-3 block text-center text-sm font-semibold text-acento"
          >
            Armar un outfit con esta prenda
          </Link>
        )}

        <Campo titulo="Tipo">
          <Chips
            opciones={CATEGORIAS}
            seleccion={categoria ? [categoria] : []}
            onToggle={(c) => {
              setCategoria(c)
              if (c !== categoria) setSubtipo(undefined)
            }}
          />
          {subtipos.length > 0 && (
            <div className="mt-3">
              <Chips
                opciones={subtipos.map((s) => ({ id: s, label: s }))}
                seleccion={subtipo ? [subtipo] : []}
                onToggle={(s) => setSubtipo(subtipo === s ? undefined : s)}
                tamano="sm"
              />
            </div>
          )}
        </Campo>

        <Campo titulo="Para" ayuda="puedes elegir varias">
          <Chips opciones={OCASIONES} seleccion={ocasiones} onToggle={(o) => setOcasiones(alternar(ocasiones, o))} />
        </Campo>

        <Campo titulo="Color" ayuda="uno o dos">
          <Colores seleccion={colores} onToggle={(c) => setColores(alternar(colores, c))} />
          {colores.length > 0 && (
            <p className="mt-2 text-sm text-suave">{colores.map((c) => COLORES.find((x) => x.id === c)?.label).join(' · ')}</p>
          )}
        </Campo>

        <Campo titulo="Clima">
          <Chips opciones={CLIMAS} seleccion={[clima]} onToggle={setClima} tamano="sm" />
        </Campo>

        {editId !== undefined && (
          <Campo titulo="Estado" ayuda="solo las disponibles salen en las sugerencias">
            <Chips
              opciones={ESTADOS}
              seleccion={[estado]}
              onToggle={setEstado}
              tamano="sm"
            />
          </Campo>
        )}

        <Campo titulo="Nombre y notas" ayuda="opcional">
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Leggings negros de tiro alto"
            className="w-full rounded-xl border border-linea bg-papel px-4 py-3 outline-none focus:border-tinta"
          />
          <textarea
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Notas: marca, talla, con qué combina…"
            rows={2}
            className="mt-2 w-full rounded-xl border border-linea bg-papel px-4 py-3 outline-none focus:border-tinta"
          />
        </Campo>

        {porId && usos && usos.length > 0 && (
          <Campo titulo="Últimas veces que la usaste">
            <ul className="space-y-3">
              {usos.slice(0, 5).map((u) => (
                <li key={u.id} className="flex items-center gap-3">
                  <ul className="flex min-w-0 flex-1 gap-1.5 overflow-hidden">
                    {prendasDe(u.prendaIds, porId).map((p) => (
                      <li key={p.id} className="shrink-0">
                        <FotoPrenda blob={p.miniatura} alt={p.nombre || p.subtipo || categoriaDe(p.categoria).label} className="h-14 w-11 rounded-md" />
                      </li>
                    ))}
                  </ul>
                  <p className="shrink-0 text-right text-xs text-suave">
                    <span className="block font-medium text-tinta">{ocasionDe(u.ocasion).label}</span>
                    {u.fecha.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </li>
              ))}
            </ul>
          </Campo>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-linea bg-fondo/95 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur">
        <div className="mx-auto max-w-lg">
          {(error || aviso || falta) && (
            <p className={`mb-2 text-center text-sm ${error ? 'text-red-700' : aviso ? 'text-green-700' : 'text-suave'}`}>
              {error ?? aviso ?? falta}
            </p>
          )}
          <div className="flex gap-2">
            {editId === undefined && (
              <button
                type="button"
                disabled={procesando || guardando || (cola.length === 0 && !!falta)}
                onClick={() => (cola.length ? siguiente() : guardar(true))}
                className="flex-1 rounded-full border border-tinta px-4 py-3.5 font-semibold disabled:opacity-40"
              >
                {cola.length ? 'Saltar' : 'Guardar y otra'}
              </button>
            )}
            <button
              type="button"
              disabled={!!falta || procesando || guardando}
              onClick={() => guardar(cola.length > 0)}
              className="flex-1 rounded-full bg-acento px-4 py-3.5 font-semibold text-sobre-acento active:bg-acento-osc disabled:opacity-40"
            >
              {cola.length ? 'Guardar y seguir' : 'Guardar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
