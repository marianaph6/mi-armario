import { useEffect, useRef } from 'react'

interface Opcion<T extends string> {
  id: T
  label: string
  emoji?: string
}

interface Props<T extends string> {
  opciones: readonly Opcion<T>[]
  seleccion: readonly T[]
  onToggle: (id: T) => void
  /** una sola fila con desplazamiento horizontal (para filtros) */
  enFila?: boolean
  tamano?: 'sm' | 'md'
}

export function Chips<T extends string>({ opciones, seleccion, onToggle, enFila, tamano = 'md' }: Props<T>) {
  const fila = useRef<HTMLDivElement>(null)
  // en una fila con scroll, la opción elegida al abrir queda a la vista
  useEffect(() => {
    const el = fila.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (enFila && el && fila.current) fila.current.scrollLeft = el.offsetLeft - fila.current.clientWidth / 2 + el.clientWidth / 2
  }, [])
  return (
    <div ref={fila} className={enFila ? 'sin-barra relative -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5' : 'flex flex-wrap gap-2.5'}>
      {opciones.map((o) => {
        const activo = seleccion.includes(o.id)
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={activo}
            onClick={() => onToggle(o.id)}
            className={`shrink-0 rounded-full font-medium whitespace-nowrap transition-colors ${
              tamano === 'sm' ? 'px-3.5 py-2 text-sm' : 'px-4 py-2.5 text-[15px]'
            } ${activo ? 'bg-tinta text-papel' : enFila ? 'text-suave active:bg-linea' : 'bg-linea/60 text-tinta active:bg-linea'}`}
          >
            {o.emoji && <span aria-hidden className="mr-1.5">{o.emoji}</span>}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
