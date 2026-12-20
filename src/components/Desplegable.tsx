/** Opción actual como texto con un ▾; el select invisible encima abre el selector nativo del iPhone. */
export function Desplegable<T extends string>({ opciones, valor, onCambio, etiqueta }: { opciones: readonly { id: T; label: string }[]; valor: T; onCambio: (id: T) => void; etiqueta: string }) {
  return (
    <label className="relative rounded-full py-2 text-sm font-medium text-tinta focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-acento">
      {opciones.find((o) => o.id === valor)?.label} <span className="text-suave">▾</span>
      <select value={valor} onChange={(e) => onCambio(e.target.value as T)} className="absolute inset-0 w-full opacity-0" aria-label={etiqueta}>
        {opciones.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
