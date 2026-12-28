import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../db/schema'
import { categoriaDe, colorDe } from '../logic/catalogo'
import { basicosQueFaltan, type Basico } from '../logic/comprar'

// el color que se guarda en la lista de deseos: el primero que vale (en neutros, negro)
const colorDeseo = (b: Basico) => (b.colores === 'neutros' ? 'negro' : b.colores[0])
const muestra = (b: Basico) => (b.colores === 'neutros' ? ['negro', 'beige', 'blanco'] : b.colores.slice(0, 3))

/** Básicos que le faltan al clóset para sacarle más outfits a lo que ya tienes. */
export function Basicos() {
  const prendas = useLiveQuery(() => db.prendas.toArray(), [])
  const deseos = useLiveQuery(() => db.deseos.toArray(), [])
  if (!prendas || !deseos) return null
  const { faltan, tienes, total } = basicosQueFaltan(prendas)
  const enLista = new Set(deseos.map((d) => d.descripcion))

  return (
    <>
      <header className="encabezado">
        <Link to="/mas" className="-ml-2 inline-block px-2 py-1 text-acento">
          ‹ Más
        </Link>
        <h1 className="font-serif text-[2.1rem] leading-tight tracking-tight">Básicos que te faltan</h1>
      </header>
      <p className="mb-2 text-suave">Prendas comodín que combinan con lo que ya tienes. Primero las que más outfits nuevos te darían.</p>
      <div className="mb-5">
        <p className="mb-1 text-sm font-medium">
          Tienes {tienes} de {total} básicos
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-linea" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={tienes} aria-label="Básicos que ya tienes">
          <div className="h-full rounded-full bg-acento" style={{ width: `${(tienes / total) * 100}%` }} />
        </div>
      </div>

      {faltan.length === 0 ? (
        <p className="rounded-2xl bg-papel p-4 text-center">🎉 Ya tienes todos los básicos. Antes de comprar algo nuevo, revísalo en Antes de comprar.</p>
      ) : (
        <ul className="space-y-2">
          {faltan.map(({ basico: b, combinaCon }) => {
            const guardado = enLista.has(b.nombre)
            return (
              <li key={b.id} className="flex items-start gap-3 rounded-2xl bg-papel p-3.5">
                <span aria-hidden className="text-2xl">
                  {categoriaDe(b.categoria).emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{b.nombre}</p>
                  <p className="text-sm text-suave">{b.porque}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-suave">
                    {muestra(b).map((c) => (
                      <span key={c} title={colorDe(c)?.label} className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: colorDe(c)?.hex }} />
                    ))}
                    {combinaCon > 0 && <span className="ml-1">Combina con {combinaCon === 1 ? '1 prenda tuya' : `${combinaCon} prendas tuyas`}</span>}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={guardado}
                  onClick={() => db.deseos.add({ descripcion: b.nombre, categoria: b.categoria, color: colorDeseo(b), nota: b.subtipos[0] })}
                  className="shrink-0 rounded-full bg-tinta px-3 py-1.5 text-sm font-semibold text-papel disabled:bg-transparent disabled:text-suave"
                >
                  {guardado ? 'En deseos ✓' : '+ Deseos'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <Link to="/mas/comprar" className="mt-5 block py-2 text-center text-sm font-medium text-acento">
        🛍️ Ver mi lista de deseos
      </Link>
    </>
  )
}
