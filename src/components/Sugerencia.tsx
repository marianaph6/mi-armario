import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { registrarUso } from '../db/acciones'
import { db, type Categoria, type Ocasion, type Outfit, type Prenda, type RegistroUso } from '../db/schema'
import { prendasDe } from '../lib/usePrendas'
import { CATEGORIAS, activa, categoriaDe, ocasionDe } from '../logic/catalogo'
import { armonia, clave, queFalta, sugerir, sugerirCon } from '../logic/sugerir'
import { AvisoUso } from './AvisoUso'
import { Chips } from './Chips'
import { FotoPrenda } from './FotoPrenda'
import { SelectorPrendas } from './SelectorPrendas'

interface Props {
  ocasion: Ocasion
  clima?: 'calor' | 'frio'
  /** id de una prenda que debe salir en todas las sugerencias */
  con?: number
  porId: Map<number, Prenda>
  outfits: Outfit[]
  usos: RegistroUso[]
  /** prendas planeadas para los próximos días */
  reservadas?: number[]
}

// en el tablero, las prendas que visten el cuerpo van grandes y los complementos, pequeños
const ORDEN: Categoria[] = ['superior', 'enterizo', 'bano', 'pijama', 'inferior', 'abrigo', 'calzado', 'accesorio']
const esPrincipal = (p: Prenda) => ['superior', 'enterizo', 'inferior', 'pijama'].includes(p.categoria) || (p.categoria === 'bano' && !['Salida de baño', 'Pareo'].includes(p.subtipo ?? ''))
const nombreDe = (p: Prenda) => p.nombre || p.subtipo || categoriaDe(p.categoria).label

/** Outfit sugerido para la ocasión. Se monta con `key={ocasion}` para empezar de cero al cambiar de ocasión. */
export function Sugerencia({ ocasion, clima, con, porId, outfits, usos, reservadas }: Props) {
  const generar = () => {
    const entrada = { prendas: [...porId.values()], outfits, usos, ocasion, clima, reservadas }
    return con === undefined ? sugerir(entrada) : sugerirCon(con, entrada)
  }
  const [lista, setLista] = useState(generar)
  const [indice, setIndice] = useState(0)
  const [piezas, setPiezas] = useState<number[]>(() => lista[0]?.prendaIds ?? [])
  const [registrado, setRegistrado] = useState(false)
  // tipo que se está viendo en la hoja para elegir prendas; null = cerrada
  const [eligiendo, setEligiendo] = useState<Categoria | 'todas' | null>(null)
  const [verTodo, setVerTodo] = useState(false)

  const etiqueta = ocasionDe(ocasion).label.toLowerCase()
  const actuales = prendasDe(piezas, porId).sort((a, b) => ORDEN.indexOf(a.categoria) - ORDEN.indexOf(b.categoria))
  const guardado = outfits.find((o) => o.ocasion === ocasion && clave(o.prendaIds) === clave(piezas))

  function mostrar(nueva: typeof lista, i: number) {
    setLista(nueva)
    setIndice(i)
    setPiezas(nueva[i]?.prendaIds ?? [])
    setRegistrado(false)
  }
  // al terminar la lista (o después de registrar) se calcula de nuevo con los datos al día
  const otra = () => (registrado || indice + 1 >= lista.length ? mostrar(generar(), 0) : mostrar(lista, indice + 1))

  // se bloquea al instante (no al volver a dibujar): un doble toque no registra ni guarda dos veces
  const ocupado = useRef(false)
  async function meLoPongo() {
    if (registrado || ocupado.current) return
    ocupado.current = true
    setRegistrado(true)
    await registrarUso({ ocasion, prendaIds: piezas, outfitId: guardado?.id })
      .catch(() => setRegistrado(false))
      .finally(() => (ocupado.current = false))
  }

  const guardar = () => {
    if (ocupado.current) return
    ocupado.current = true
    db.outfits.add({ ocasion, prendaIds: piezas, favorito: false, usos: 0, creado: new Date() }).finally(() => (ocupado.current = false))
  }

  const alternar = (id: number) => setPiezas((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  // primero lo disponible, luego lo marcado para esta ocasión y lo que lleva más tiempo sin usarse
  const elegibles = [...porId.values()]
    .filter((p) => activa(p) || piezas.includes(p.id))
    .sort(
      (a, b) =>
        Number(a.estado !== 'limpia') - Number(b.estado !== 'limpia') ||
        Number(!a.ocasiones.includes(ocasion)) - Number(!b.ocasiones.includes(ocasion)) ||
        (a.ultimoUso?.getTime() ?? 0) - (b.ultimoUso?.getTime() ?? 0),
    )
  // solo lo marcado para la ocasión (y lo ya elegido), salvo que pida ver todo el clóset
  const deOcasion = elegibles.filter((p) => p.ocasiones.includes(ocasion) || piezas.includes(p.id))
  const ocultas = elegibles.length - deOcasion.length
  const mostradas = verTodo ? elegibles : deOcasion
  const tipos = [{ id: 'todas' as const, label: 'Todo' }, ...CATEGORIAS.filter((c) => mostradas.some((p) => p.categoria === c.id))]

  const hoja = eligiendo && (
    <div key="hoja" className="fixed inset-0 z-30 flex items-end bg-black/40" onClick={() => setEligiendo(null)}>
      <div
        role="dialog"
        aria-label="Elegir prendas"
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex h-[85%] w-full max-w-lg flex-col rounded-t-3xl bg-fondo px-4 pt-5"
      >
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="font-serif text-2xl">{verTodo ? 'Todo tu clóset' : `Prendas de ${etiqueta}`}</h3>
          <p className="text-sm text-suave" aria-live="polite">
            {piezas.length} {piezas.length === 1 ? 'elegida' : 'elegidas'}
          </p>
        </div>
        <Chips opciones={tipos} seleccion={[eligiendo]} onToggle={setEligiendo} enFila />
        <div className="-mx-4 mt-3 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-1 pb-4">
          <SelectorPrendas prendas={mostradas.filter((p) => eligiendo === 'todas' || p.categoria === eligiendo)} seleccion={piezas} alternar={alternar} />
          {(ocultas > 0 || verTodo) && (
            <button type="button" onClick={() => (setVerTodo(!verTodo), setEligiendo('todas'))} className="w-full py-2 text-sm font-medium text-acento">
              {verTodo ? `Ver solo prendas de ${etiqueta}` : `Ver todo el clóset (${ocultas} más)`}
            </button>
          )}
        </div>
        <div className="pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <button type="button" onClick={() => setEligiendo(null)} className="w-full rounded-full bg-acento py-3.5 font-semibold text-sobre-acento active:bg-acento-osc">
            Listo
          </button>
        </div>
      </div>
    </div>
  )

  if (actuales.length === 0) {
    const faltan = queFalta([...porId.values()], ocasion, clima).map((c) => categoriaDe(c).label.toLowerCase())
    return (
      <div className="py-10 text-center">
        <p className="font-serif text-2xl">{lista.length ? 'Elige qué ponerte' : `No pude armar un outfit de ${etiqueta}`}</p>
        {!lista.length && (
          <p className="mx-auto mt-2 max-w-xs text-sm text-suave">
            {faltan.length > 0 ? `Te falta ropa limpia marcada para ${etiqueta}: ${faltan.join(' e ')}.` : 'Ya te mostré todas las combinaciones posibles.'}
          </p>
        )}
        {elegibles.length > 0 ? (
          <button type="button" onClick={() => setEligiendo('todas')} className="mt-5 rounded-full bg-acento px-6 py-3 text-sm font-semibold text-sobre-acento">
            Elegir prendas
          </button>
        ) : (
          <Link to="/closet/nueva" className="mt-5 inline-block rounded-full bg-acento px-6 py-3 text-sm font-semibold text-sobre-acento">
            Agregar prenda
          </Link>
        )}
        {faltan.length > 0 && !lista.length && (
          <Link to="/mas/basicos" className="mt-3 block py-2 text-sm font-medium text-acento">
            🧩 Ver básicos que te faltan
          </Link>
        )}
        {hoja}
      </div>
    )
  }

  const grandes = actuales.filter(esPrincipal)
  const chicas = actuales.filter((p) => !esPrincipal(p))
  const idea = armonia(actuales).idea

  const pieza = (p: Prenda, grande: boolean) => (
    <button
      type="button"
      disabled={registrado}
      onClick={() => setEligiendo(p.categoria)}
      aria-label={`Cambiar ${nombreDe(p)}`}
      className="block w-full"
    >
      <FotoPrenda blob={p.miniatura} alt={nombreDe(p)} className={grande ? 'aspect-[4/5] rounded-2xl' : 'aspect-[3/4] rounded-xl'} />
    </button>
  )

  return (
    <div>
      {/* tablero tipo lookbook: con una sola prenda principal, los complementos van a su lado */}
      {grandes.length === 1 ? (
        <div className="grid grid-cols-2 gap-2">
          {pieza(grandes[0], true)}
          <ul className="grid grid-cols-2 content-start gap-2">
            {chicas.map((p) => (
              <li key={p.id}>{pieza(p, false)}</li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <ul className={`grid gap-2 ${grandes.length === 2 || grandes.length === 4 ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {grandes.map((p) => (
              <li key={p.id}>{pieza(p, true)}</li>
            ))}
          </ul>
          {chicas.length > 0 && (
            <ul className="mt-2 grid grid-cols-4 gap-2">
              {chicas.map((p) => (
                <li key={p.id}>{pieza(p, false)}</li>
              ))}
            </ul>
          )}
        </>
      )}

      {idea && <p className="mt-3 text-center font-serif text-[17px] text-suave italic">{idea}</p>}
      {!registrado && <AvisoUso prendas={actuales} porId={porId} />}

      <div className="mt-5 flex gap-3">
        <button type="button" onClick={otra} className="flex-1 rounded-full bg-linea/70 py-3.5 text-sm font-semibold active:bg-linea">
          🔄 {registrado ? 'Sugerir otro' : 'Otra opción'}
        </button>
        <button
          type="button"
          onClick={meLoPongo}
          disabled={registrado}
          className="flex-[1.4] rounded-full bg-acento py-3.5 text-sm font-semibold text-sobre-acento active:bg-acento-osc disabled:bg-linea disabled:text-suave"
        >
          {registrado ? 'Registrado ✓' : '👗 Me lo pongo'}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-x-8 gap-y-1 text-sm font-medium text-acento">
        {!registrado && (
          <button type="button" onClick={() => setEligiendo('todas')} className="py-2">
            ✏️ Elegir prendas
          </button>
        )}
        {guardado ? (
          <span className="py-2 text-suave">⭐ Guardado</span>
        ) : (
          actuales.length >= 2 && (
            <button type="button" onClick={guardar} className="py-2">
              ⭐ Guardar outfit
            </button>
          )
        )}
      </div>

      {hoja}
    </div>
  )
}
