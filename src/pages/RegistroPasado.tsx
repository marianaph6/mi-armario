import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AvisoUso, useAvisoUso } from '../components/AvisoUso'
import { Chips } from '../components/Chips'
import { Collage } from '../components/Collage'
import { Colores } from '../components/Colores'
import { SelectorPrendas } from '../components/SelectorPrendas'
import { editarUso, guardarPlan, leerPlanes, quitarPlan, registrarUso, type Plan } from '../db/acciones'
import { db, type Categoria, type Ocasion, type RegistroUso } from '../db/schema'
import { diaISO as aTexto, inicioDeHoy } from '../lib/fechas'
import { prendasDe } from '../lib/usePrendas'
import { CATEGORIAS, OCASIONES, ocasionDe } from '../logic/catalogo'

const OPC_CATEGORIA = [{ id: 'todas' as const, label: 'Todo' }, ...CATEGORIAS]
const mismas = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x))

export function RegistroPasado() {
  const navigate = useNavigate()
  const volver = () => navigate(deHoy || planear ? '/hoy' : '/mas/historial')
  const prendas = useLiveQuery(() => db.prendas.orderBy('creada').reverse().toArray(), [])
  const outfits = useLiveQuery(() => db.outfits.toArray(), [])

  const hoy = aTexto(new Date())
  // desde el recordatorio llega con ?dia=hoy; si no, por defecto es ayer
  const [params] = useSearchParams()
  const deHoy = params.get('dia') === 'hoy'
  // con ?planear=1 se programa un outfit para hoy o un día que viene (por defecto mañana); con ?plan=id se cambia uno
  const planId = params.has('plan') ? Number(params.get('plan')) : undefined
  const planear = params.has('planear') || planId !== undefined
  const [dia, setDia] = useState(aTexto(deHoy ? inicioDeHoy() : new Date(inicioDeHoy().getTime() + (planear ? 1 : -1) * 86_400_000)))
  const [ocasion, setOcasion] = useState<Ocasion | null>(OCASIONES.find((o) => o.id === params.get('ocasion'))?.id ?? null)
  const [seleccion, setSeleccion] = useState<number[]>([])
  const [outfitId, setOutfitId] = useState<number>()
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string>()
  const [cat, setCat] = useState<Categoria | 'todas'>('todas')
  const [color, setColor] = useState<string>()
  const [verTodo, setVerTodo] = useState(false)

  // con ?editar=id se corrige un registro que ya existe
  const editId = params.has('editar') ? Number(params.get('editar')) : undefined
  const [original, setOriginal] = useState<RegistroUso>()
  useEffect(() => {
    if (editId === undefined) return
    let vigente = true
    db.usos.get(editId).then((u) => {
      if (!vigente) return
      if (!u) return navigate('/mas/historial', { replace: true })
      setDia(aTexto(u.fecha))
      setOcasion(u.ocasion)
      setSeleccion(u.prendaIds)
      setOutfitId(u.outfitId)
      setOriginal(u)
    })
    return () => {
      vigente = false
    }
  }, [editId, navigate])

  const [plan, setPlan] = useState<Plan>()
  useEffect(() => {
    if (planId === undefined) return
    let vigente = true
    leerPlanes().then((planes) => {
      const p = planes.find((x) => x.id === planId)
      if (!vigente) return
      if (!p) return navigate('/hoy', { replace: true })
      setDia(p.dia)
      setOcasion(p.ocasion)
      setSeleccion(p.prendaIds)
      setOutfitId(p.outfitId)
      setPlan(p)
    })
    return () => {
      vigente = false
    }
  }, [planId, navigate])

  // al planear se avisa si la combinación se repite muy pronto (usada hace poco o ya planeada para otro día)
  const planes = useLiveQuery(() => (planear ? leerPlanes() : []), [planear])
  const otrosPlanes = planes?.filter((p) => p.id !== planId)
  const porId = new Map((prendas ?? []).map((p) => [p.id, p]))
  const aviso = useAvisoUso(prendasDe(seleccion, porId), porId, otrosPlanes)

  if (!prendas || !outfits || (editId !== undefined && !original) || (planId !== undefined && !plan)) return null

  // con la ocasión elegida salen solo sus prendas (y las ya elegidas), salvo que pida ver todo el clóset
  const deOcasion = prendas.filter((p) => !ocasion || p.ocasiones.includes(ocasion) || seleccion.includes(p.id))
  const ocultas = prendas.length - deOcasion.length
  const mostradas = verTodo ? prendas : deOcasion
  // solo se ofrecen filtros de tipos y colores que existen entre esas prendas
  const categorias = OPC_CATEGORIA.filter((c) => c.id === 'todas' || mostradas.some((p) => p.categoria === c.id))
  const colores = [...new Set(mostradas.flatMap((p) => p.colores))]
  const visibles = mostradas.filter((p) => (cat === 'todas' || p.categoria === cat) && (!color || p.colores.includes(color)))

  // al planear salen todos tus outfits (primero los de la ocasión); al registrar, solo los de la ocasión
  const guardados = planear ? [...outfits].sort((a, b) => Number(b.ocasion === ocasion) - Number(a.ocasion === ocasion)) : outfits.filter((o) => o.ocasion === ocasion)
  const falta = planear && (!dia || dia < hoy) ? 'Elige hoy o un día que viene' : !planear && (!dia || dia > hoy) ? 'Elige un día que ya pasó' : !ocasion ? 'Elige la ocasión' : seleccion.length === 0 ? (planear ? 'Elige qué te vas a poner' : 'Elige qué te pusiste') : null

  // con la versión de función, dos toques seguidos no se pisan
  const alternar = (pid: number) => setSeleccion((s) => (s.includes(pid) ? s.filter((x) => x !== pid) : [...s, pid]))
  // sigue contando como el outfit guardado solo si quedan exactamente sus prendas
  const elegido = outfits.find((o) => o.id === outfitId)
  if (outfitId !== undefined && elegido && !mismas(seleccion, elegido.prendaIds)) setOutfitId(undefined)

  async function guardar() {
    if (falta || !ocasion) return
    if (planear && aviso?.alerta && !confirm(`${aviso.alerta}. ¿Planearla igual?`)) return
    setGuardando(true)
    const [a, m, d] = dia.split('-').map(Number)
    try {
      // a mediodía para que el día no cambie por la zona horaria; si es hoy, la hora actual
      const fecha = dia === hoy ? new Date() : new Date(a, m - 1, d, 12)
      const datos = { ocasion, prendaIds: seleccion, outfitId }
      if (planear) await guardarPlan({ ...datos, dia, id: plan?.id })
      else if (original) await editarUso(original.id, { ...datos, fecha: dia === aTexto(original.fecha) ? original.fecha : fecha })
      else await registrarUso({ ...datos, fecha })
      volver()
    } catch {
      setError('No se pudo guardar.')
      setGuardando(false)
    }
  }

  return (
    <div className="mx-auto min-h-full max-w-lg px-4 pb-[calc(env(safe-area-inset-bottom)+11rem)]">
      <header className="encabezado flex items-center justify-between">
        <button type="button" onClick={volver} className="-ml-2 px-2 py-2 text-acento">
          ‹ Volver
        </button>
        <h1 className="font-serif text-xl">{plan ? 'Cambiar plan' : planear ? 'Planear un outfit' : original ? 'Editar registro' : deHoy ? '¿Qué te pusiste hoy?' : 'Registrar un día pasado'}</h1>
        {plan ? (
          <button type="button" onClick={() => quitarPlan(plan.id).then(volver)} className="-mr-2 px-2 py-2 text-red-700">
            Quitar
          </button>
        ) : (
          <span className="w-16" />
        )}
      </header>

      <div className="space-y-5">
        <label className="flex items-center justify-between gap-3 rounded-2xl bg-papel p-3">
          <span className="font-medium">¿Qué día?</span>
          <input
            type="date"
            value={dia}
            min={planear ? hoy : undefined}
            max={planear ? undefined : hoy}
            onChange={(e) => setDia(e.target.value)}
            className="rounded-xl border border-linea bg-fondo px-3 py-2 outline-none focus:border-tinta"
          />
        </label>

        <Chips
          opciones={OCASIONES}
          seleccion={ocasion ? [ocasion] : []}
          onToggle={(o) => {
            setOcasion(o)
            setOutfitId(undefined)
            // un filtro de la ocasión anterior podría dejar la lista vacía
            setCat('todas')
            setColor(undefined)
            setVerTodo(false)
          }}
        />

        {guardados.length > 0 && (
          <section>
            <h2 className="mb-2 text-[15px] font-semibold text-tinta">{planear ? 'Usar uno de tus outfits' : '¿Fue uno de tus outfits?'}</h2>
            <ul className="sin-barra -mx-4 flex gap-2 overflow-x-auto px-4">
              {guardados.map((o) => (
                <li key={o.id} className="w-24 shrink-0">
                  <button
                    type="button"
                    aria-pressed={outfitId === o.id}
                    onClick={() => {
                      setSeleccion(o.prendaIds)
                      setOutfitId(o.id)
                      setOcasion(o.ocasion)
                    }}
                    className={`block w-full rounded-xl ${outfitId === o.id ? 'ring-2 ring-acento ring-offset-2 ring-offset-fondo' : ''}`}
                  >
                    <Collage prendas={prendasDe(o.prendaIds, porId)} />
                  </button>
                  <p className="mt-1 truncate text-center text-xs text-suave">
                    {planear && `${ocasionDe(o.ocasion).emoji} `}
                    {o.nombre || `#${o.id}`}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {prendas.length === 0 ? (
          <p className="text-center text-suave">Tu clóset está vacío. Agrega prendas primero.</p>
        ) : (
          <>
            <p className="text-sm text-suave">{seleccion.length === 0 ? (planear ? 'Toca las prendas que te vas a poner:' : 'Toca las prendas que usaste:') : `${seleccion.length} ${seleccion.length === 1 ? 'prenda elegida' : 'prendas elegidas'}`}</p>
            <div className="space-y-3">
              <Chips opciones={categorias} seleccion={[cat]} onToggle={setCat} enFila tamano="sm" />
              {colores.length > 1 && <Colores ids={colores} seleccion={color ? [color] : []} onToggle={(c) => setColor(color === c ? undefined : c)} />}
            </div>
            {visibles.length === 0 ? (
              <p className="py-6 text-center text-suave">No hay prendas con esos filtros.</p>
            ) : (
              <SelectorPrendas prendas={visibles} seleccion={seleccion} alternar={alternar} />
            )}
            {ocasion && (ocultas > 0 || verTodo) && (
              <button
                type="button"
                onClick={() => {
                  setVerTodo(!verTodo)
                  setCat('todas')
                  setColor(undefined)
                }}
                className="w-full py-2 text-sm font-medium text-acento"
              >
                {verTodo ? `Ver solo prendas de ${ocasionDe(ocasion).label.toLowerCase()}` : `Ver todo el clóset (${ocultas} más)`}
              </button>
            )}
          </>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-linea bg-fondo/95 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur">
        <div className="mx-auto max-w-lg">
          {!original && seleccion.length > 0 && (
            <div className="-mt-1 mb-2">
              <AvisoUso prendas={prendasDe(seleccion, porId)} porId={porId} planes={planear ? otrosPlanes : undefined} />
            </div>
          )}
          {(error || falta) && <p className={`mb-2 text-center text-sm ${error ? 'text-red-700' : 'text-suave'}`}>{error ?? falta}</p>}
          <button
            type="button"
            disabled={!!falta || guardando}
            onClick={guardar}
            className="w-full rounded-full bg-acento px-4 py-3.5 font-semibold text-sobre-acento active:bg-acento-osc disabled:opacity-40"
          >
            {planear ? 'Guardar plan' : original ? 'Guardar cambios' : 'Guardar en el historial'}
          </button>
        </div>
      </div>
    </div>
  )
}
