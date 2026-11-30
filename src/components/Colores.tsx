import { COLORES } from '../logic/catalogo'

/** `ids`: mostrar solo esos colores (por ejemplo, los que hay en el clóset, para filtrar). */
export function Colores({ seleccion, onToggle, ids }: { seleccion: readonly string[]; onToggle: (id: string) => void; ids?: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {COLORES.filter((c) => !ids || ids.includes(c.id)).map((c) => {
        const activo = seleccion.includes(c.id)
        return (
          <button
            key={c.id}
            type="button"
            aria-label={c.label}
            aria-pressed={activo}
            title={c.label}
            onClick={() => onToggle(c.id)}
            className={`h-10 w-10 rounded-full border border-black/10 transition-shadow ${activo ? 'ring-2 ring-tinta ring-offset-2 ring-offset-crema' : ''}`}
            style={{ background: c.hex }}
          />
        )
      })}
    </div>
  )
}
