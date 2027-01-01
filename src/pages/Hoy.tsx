import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Chips } from '../components/Chips'
import { Collage } from '../components/Collage'
import { Desplegable } from '../components/Desplegable'
import { FotoPrenda } from '../components/FotoPrenda'
import { AvisoUso } from '../components/AvisoUso'
import { Sugerencia } from '../components/Sugerencia'
import { deshacerUso, leerPlanes, registrarUso, usarPlan } from '../db/acciones'
import { db, type Ocasion, type Outfit } from '../db/schema'
import { DIAS_AVISO, diasSinRespaldo } from '../logic/backup'
import { useEstadoSync } from '../sync/sincronizacion'
import { haceCuanto, hora, inicioDeHoy, nombreDia } from '../lib/fechas'
import { prendasDe, usePrendasPorId } from '../lib/usePrendas'
import { ESTADOS, OCASIONES, categoriaDe, ocasionDe } from '../logic/catalogo'

type Clima = 'calor' | 'templado' | 'frio'
const CLIMAS_DIA: { id: Clima; label: string }[] = [
  { id: 'calor', label: 'Calor' },
  { id: 'templado', label: 'Templado' },
  { id: 'frio', label: 'Frío' },
]

// el clima elegido vale solo por hoy: mañana vuelve a "templado"
const CLAVE_CLIMA = 'clima-del-dia'
const hoyISO = () => new Date().toLocaleDateString('sv')
function leerClima(): Clima {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_CLIMA) ?? 'null')
    return (g?.dia === hoyISO() && g.clima) || 'templado'
  } catch {
    return 'templado'
  }
}
function guardarClima(clima: Clima) {
  try {
    localStorage.setItem(CLAVE_CLIMA, JSON.stringify({ dia: hoyISO(), clima }))
  } catch {
    // sin almacenamiento: el clima dura mientras la app está abierta
  }
}

// "No me cambié": esconde el recordatorio hasta mañana
const CLAVE_SIN_REGISTRO = 'hoy-sin-registro'
function leerSinRegistro() {
  try {
    return localStorage.getItem(CLAVE_SIN_REGISTRO) === hoyISO()
  } catch {
    return false
  }
}

export function Hoy() {
  const [params, setParams] = useSearchParams()
  const param = params.get('ocasion')
  const [clima, setClima] = useState<Clima>(leerClima)

  const porId = usePrendasPorId()
  const todos = useLiveQuery(() => db.outfits.toArray(), [])
  const usosRecientes = useLiveQuery(() => db.usos.where('fecha').aboveOrEqual(new Date(inicioDeHoy().getTime() - 8 * 86_400_000)).toArray(), [])
  // sin ocasión elegida, se abre con la que más usas: así ves un outfit apenas entras
  const frecuencia = (o: Ocasion) => usosRecientes?.filter((u) => u.ocasion === o).length ?? 0
  const masUsada = [...OCASIONES].sort((a, b) => frecuencia(b.id) - frecuencia(a.id))[0]
  const ocasion = OCASIONES.find((o) => o.id === param)?.id ?? (usosRecientes?.length ? masUsada.id : 'casa')
  const outfits = todos?.filter((o) => o.ocasion === ocasion)
  // llega desde una prenda: las sugerencias se arman alrededor de ella
  const con = porId?.get(Number(params.get('prenda')))
  const usosHoy = usosRecientes?.filter((u) => u.fecha >= inicioDeHoy()).sort((a, b) => b.fecha.getTime() - a.fecha.getTime())
  const planes = useLiveQuery(leerPlanes, [])
  const planesHoy = planes?.filter((p) => p.dia === hoyISO())
  const proximos = planes?.filter((p) => p.dia > hoyISO())
  const reservadas = proximos?.flatMap((p) => p.prendaIds)
  const sinRespaldo = useLiveQuery(diasSinRespaldo, []) ?? 0
  // con la sesión abierta y la nube al día, tu ropa ya está guardada: no hace falta la copia manual
  const fase = useEstadoSync().fase
  const enNube = fase === 'al-dia' || fase === 'sincronizando'
  const [recien, setRecien] = useState<number>()
  const [sinRegistro, setSinRegistro] = useState(leerSinRegistro)
  // desde las 6 p. m. (o al abrir con el atajo del recordatorio) pregunta qué te pusiste si no hay nada registrado
  const recordar = usosHoy?.length === 0 && !sinRegistro && (params.get('recordatorio') === '1' || new Date().getHours() >= 18)
  function noMeCambie() {
    setSinRegistro(true)
    try {
      localStorage.setItem(CLAVE_SIN_REGISTRO, hoyISO())
    } catch {
      // sin almacenamiento: el aviso vuelve a salir la próxima vez
    }
  }

  const fecha = new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })

  // primero lo que lleva más tiempo sin usarse; al final lo que tiene prendas no disponibles (para lavar, arreglar…)
  const tieneSucias = (o: Outfit) => o.prendaIds.some((id) => { const p = porId?.get(id); return !!p && p.estado !== 'limpia' })
  const ordenados = [...(outfits ?? [])].sort(
    (a, b) => Number(tieneSucias(a)) - Number(tieneSucias(b)) || (a.ultimoUso?.getTime() ?? 0) - (b.ultimoUso?.getTime() ?? 0),
  )

  // se bloquea al instante (no al volver a dibujar): un doble toque no lo registra dos veces
  const registrando = useRef(false)
  async function meLoPongo(o: Outfit) {
    if (registrando.current) return
    registrando.current = true
    setRecien(o.id)
    await registrarUso({ ocasion: o.ocasion, prendaIds: o.prendaIds, outfitId: o.id }).finally(() => (registrando.current = false))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <header className="encabezado">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-suave first-letter:uppercase">{fecha}</p>
          {/* arriba y en el encabezado fijo para que planear esté siempre a la mano */}
          <Link to={`/historial/nuevo?planear=1&ocasion=${ocasion}`} className="shrink-0 rounded-full bg-acento-claro px-3.5 py-1.5 text-sm font-semibold text-acento-osc active:bg-linea">
            📅 Planear outfit
          </Link>
        </div>
        <div className="flex items-center justify-between">
          <h1 className="font-serif text-[2.1rem] leading-tight tracking-tight">¿Qué me pongo?</h1>
          <Desplegable opciones={CLIMAS_DIA} valor={clima} onCambio={(c) => (setClima(c), guardarClima(c))} etiqueta="Cómo está el día" />
        </div>
      </header>

      {recordar && (
        <section className="mb-5 rounded-2xl bg-acento-claro p-4" aria-label="Recordatorio">
          <h2 className="font-serif text-xl">¿Qué te pusiste hoy?</h2>
          {planesHoy?.[0] && (
            <button
              type="button"
              onClick={() => usarPlan(planesHoy[0])}
              className="mt-3 w-full rounded-full bg-acento py-2.5 text-sm font-semibold text-sobre-acento active:bg-acento-osc"
            >
              Lo que planeé para {ocasionDe(planesHoy[0].ocasion).label.toLowerCase()}
            </button>
          )}
          <div className="mt-3 flex gap-2">
            <Link
              to={`/historial/nuevo?dia=hoy&ocasion=${ocasion}`}
              className={`flex-[1.4] rounded-full py-2.5 text-center text-sm font-semibold ${planesHoy?.[0] ? 'bg-papel' : 'bg-acento text-sobre-acento active:bg-acento-osc'}`}
            >
              {planesHoy?.[0] ? 'Otra cosa' : 'Elegir lo que me puse'}
            </Link>
            <button type="button" onClick={noMeCambie} className="flex-1 rounded-full py-2.5 text-sm font-medium">
              No me cambié
            </button>
          </div>
        </section>
      )}

      {porId &&
        planesHoy?.map((p) => (
          <section key={p.id} className="mb-5 rounded-2xl bg-papel p-4" aria-label="Plan de hoy">
            <div className="flex items-baseline justify-between">
              <h2 className="text-[15px] font-semibold">Para hoy planeaste · {ocasionDe(p.ocasion).label}</h2>
              <Link to={`/historial/nuevo?plan=${p.id}`} className="-my-2 py-2 text-sm font-medium text-acento">
                Cambiar
              </Link>
            </div>
            <ul className="sin-barra mt-3 flex gap-2 overflow-x-auto">
              {prendasDe(p.prendaIds, porId).map((x) => (
                <li key={x.id} className="shrink-0">
                  <FotoPrenda blob={x.miniatura} alt={x.nombre || x.subtipo || categoriaDe(x.categoria).label} className="h-24 w-18 rounded-lg" />
                </li>
              ))}
            </ul>
            <AvisoUso prendas={prendasDe(p.prendaIds, porId)} porId={porId} />
            <button type="button" onClick={() => usarPlan(p)} className="mt-3 w-full rounded-full bg-tinta py-3 text-sm font-semibold text-papel">
              Me lo pongo
            </button>
          </section>
        ))}

      {sinRespaldo > DIAS_AVISO && !enNube && (
        <Link to="/mas" className="mb-5 flex justify-between gap-3 text-sm text-acento">
          <span>💾 Llevas {sinRespaldo} días sin copia de seguridad</span>
          <span aria-hidden>›</span>
        </Link>
      )}

      {/* se dibuja cuando ya se sabe la ocasión que más usas, para que la fila quede centrada en ella */}
      {usosRecientes && (
        <Chips
          opciones={OCASIONES}
          seleccion={[ocasion]}
          onToggle={(id) => {
            setRecien(undefined)
            setParams({ ocasion: id, ...(con ? { prenda: String(con.id) } : {}) }, { replace: true })
          }}
          enFila
        />
      )}

      {ocasion && porId && todos && outfits && usosRecientes && planes && (
        <section className="mt-6">
          {con && (
            <p className="mb-3 flex items-center justify-between gap-3 text-sm text-suave">
              <span className="truncate">
                Outfits con <span className="font-semibold text-tinta">{con.nombre || con.subtipo || categoriaDe(con.categoria).label}</span>
              </span>
              <button type="button" onClick={() => setParams({ ocasion }, { replace: true })} className="-my-2 shrink-0 py-2 font-semibold text-acento">
                Ver todos
              </button>
            </p>
          )}
          <Sugerencia key={`${ocasion}-${clima}-${con?.id}`} con={con?.id} ocasion={ocasion} clima={clima === 'templado' ? undefined : clima} porId={porId} outfits={todos} usos={usosRecientes} reservadas={reservadas} />

      {porId && proximos && proximos.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-[15px] font-semibold text-tinta">Próximos días</h2>
          <ul className="divide-y divide-linea rounded-2xl bg-papel px-3">
            {proximos.map((p) => {
              // avisa a tiempo si algo de lo planeado está para lavar, arreglar…
              const noListas = ESTADOS.slice(1)
                .map((e) => ({ e, n: prendasDe(p.prendaIds, porId).filter((x) => x.estado === e.id).length }))
                .filter((x) => x.n > 0)
              return (
              <li key={p.id}>
                <Link to={`/historial/nuevo?plan=${p.id}`} className="flex items-center gap-3 py-2.5">
                  <div className="w-24 shrink-0">
                    <p className="text-sm font-semibold">{nombreDia(p.dia)}</p>
                    <p className="text-xs text-suave">{ocasionDe(p.ocasion).label}</p>
                    {noListas.length > 0 && <p className="text-xs font-medium text-acento-osc">⚠️ {noListas.map(({ e, n }) => `${n} ${e.corto.toLowerCase()}`).join(' · ')}</p>}
                  </div>
                  <ul className="flex min-w-0 flex-1 gap-1.5 overflow-hidden">
                    {prendasDe(p.prendaIds, porId).map((x) => (
                      <li key={x.id} className="shrink-0">
                        <FotoPrenda blob={x.miniatura} alt={x.nombre || x.subtipo || categoriaDe(x.categoria).label} className="h-14 w-11 rounded-md" />
                      </li>
                    ))}
                  </ul>
                  <span className="text-xl text-suave" aria-hidden>
                    ›
                  </span>
                </Link>
              </li>
              )
            })}
          </ul>
        </section>
      )}

      {porId && usosHoy && usosHoy.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-[15px] font-semibold text-tinta">Hoy te pusiste</h2>
          <ul className="space-y-3">
            {usosHoy.map((u) => (
              <li key={u.id} className="flex items-center gap-3">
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
                  <p>{hora(u.fecha)}</p>
                  <Link to={`/historial/nuevo?editar=${u.id}&dia=hoy`} className="mr-3 inline-block py-1 text-acento">
                    Editar
                  </Link>
                  <button type="button" onClick={() => {
                      setRecien(undefined)
                      deshacerUso(u.id)
                    }} className="py-1 text-acento">
                    Deshacer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}


          {ordenados.length > 0 && (
            <>
              <h2 className="mt-8 mb-3 text-[15px] font-semibold text-tinta">Tus outfits guardados</h2>
              <ul className="space-y-4">
                {ordenados.map((o) => {
                  const prendas = prendasDe(o.prendaIds, porId)
                  const noDisponibles = ESTADOS.slice(1)
                    .map((e) => ({ e, n: prendas.filter((p) => p.estado === e.id).length }))
                    .filter((x) => x.n > 0)
                  return (
                    <li key={o.id} className="flex items-center gap-4">
                      <Link to={`/outfits/${o.id}?desde=hoy`} className="w-24 shrink-0">
                        <Collage prendas={prendas} />
                      </Link>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <p className="truncate font-semibold">
                          {o.favorito && '⭐ '}
                          {o.nombre || `${ocasionDe(o.ocasion).label} #${o.id}`}
                        </p>
                        <p className="text-sm text-suave first-letter:uppercase">
                          {o.ultimoUso ? `Usado ${haceCuanto(o.ultimoUso)}` : 'Sin estrenar'}
                        </p>
                        {noDisponibles.length > 0 && (
                          <p className="mt-0.5 text-sm text-acento-osc">
                            {noDisponibles.map(({ e, n }) => `${n} ${e.corto.toLowerCase()}`).join(' · ')}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => meLoPongo(o)}
                          disabled={recien === o.id}
                          className="mt-1 self-start py-1.5 text-sm font-semibold text-acento disabled:text-suave"
                        >
                          {recien === o.id ? 'Registrado ✓' : 'Me lo pongo'}
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          )}

          <Link to={`/outfits/nuevo?ocasion=${ocasion}&desde=hoy`} className="mt-6 block py-2 text-center text-sm font-medium text-acento">
            Crear un outfit de {ocasionDe(ocasion).label.toLowerCase()}
          </Link>
          <Link to="/historial/nuevo" className="block py-2 text-center text-sm text-suave">
            Registrar otro día
          </Link>
        </section>
      )}
    </>
  )
}
