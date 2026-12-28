import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Respaldo } from '../components/Respaldo'
import { aplicarTema, leerTema, type Tema } from '../lib/tema'
import { useEstadoSync, type Fase } from '../sync/sincronizacion'

const GRUPOS = [
  {
    titulo: 'Tu ropa',
    items: [
      { to: '/mas/historial', emoji: '📅', titulo: 'Historial', texto: 'Lo que te pusiste cada día' },
      { to: '/mas/estadisticas', emoji: '📊', titulo: 'Estadísticas', texto: 'Qué usas y qué tienes olvidado' },
      { to: '/mas/basicos', emoji: '🧩', titulo: 'Básicos que te faltan', texto: 'Lo que completaría tu clóset' },
      { to: '/mas/comprar', emoji: '🛍️', titulo: 'Antes de comprar', texto: '¿Ya tienes algo parecido?' },
    ],
  },
  {
    titulo: 'Tu app',
    items: [
      { to: '/mas/cuenta', emoji: '☁️', titulo: 'Tu cuenta', texto: 'Tu clóset en la nube y en otros equipos' },
      { to: '/mas/ayuda', emoji: '📲', titulo: 'Instalar y widget', texto: 'Ícono en el inicio y atajo de un toque' },
    ],
  },
]

// en el menú se ve de un vistazo si la nube está al día
const ESTADO_NUBE: Partial<Record<Fase, string>> = { 'al-dia': '✅ Todo guardado en la nube', sincronizando: '🔄 Sincronizando…', error: '⚠️ No se pudo sincronizar: toca para ver' }

const TEMAS: { id: Tema; label: string }[] = [
  { id: 'auto', label: 'Automático' },
  { id: 'claro', label: 'Claro' },
  { id: 'oscuro', label: 'Oscuro' },
]

export function Mas() {
  const sync = useEstadoSync()
  const [tema, setTema] = useState(leerTema)
  const [protegido, setProtegido] = useState<boolean>()
  const [usoMb, setUsoMb] = useState<number>()

  useEffect(() => {
    navigator.storage?.persisted?.().then(setProtegido)
    navigator.storage?.estimate?.().then((e) => setUsoMb((e.usage ?? 0) / 1024 / 1024))
  }, [])

  return (
    <>
      <header className="encabezado">
        <h1 className="font-serif text-[2.1rem] leading-tight tracking-tight">Más</h1>
      </header>

      {/* lista agrupada al estilo de Ajustes del iPhone: menos cajas, más fácil de recorrer */}
      {GRUPOS.map((g) => (
        <section key={g.titulo} className="mb-5">
          <h2 className="mb-2 px-1 text-[15px] font-semibold">{g.titulo}</h2>
          <nav className="divide-y divide-linea overflow-hidden rounded-2xl bg-papel">
            {g.items.map((x) => (
              <Link key={x.to} to={x.to} className="flex items-center gap-3 px-3.5 py-3 active:bg-linea">
                <span aria-hidden className="text-xl">
                  {x.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{x.titulo}</span>
                  <span className={`block truncate text-sm ${x.to === '/mas/cuenta' && sync.fase === 'error' ? 'font-semibold text-acento-osc' : 'text-suave'}`}>
                    {(x.to === '/mas/cuenta' && ESTADO_NUBE[sync.fase]) || x.texto}
                  </span>
                </span>
                <span className="text-xl text-suave" aria-hidden>
                  ›
                </span>
              </Link>
            ))}
          </nav>
        </section>
      ))}

      <section className="mb-5">
        <h2 className="mb-2 px-1 text-[15px] font-semibold">Apariencia</h2>
        <div className="flex rounded-full bg-linea/60 p-0.5 text-sm" role="radiogroup" aria-label="Apariencia">
          {TEMAS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={tema === t.id}
              onClick={() => (setTema(t.id), aplicarTema(t.id))}
              className={`flex-1 rounded-full py-2 font-medium transition-colors ${tema === t.id ? 'bg-papel text-tinta shadow-sm' : 'text-suave'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tema === 'auto' && <p className="mt-1.5 px-1 text-xs text-suave">Cambia sola con el modo claro u oscuro de tu iPhone.</p>}
      </section>

      <section className="rounded-2xl bg-papel p-4">
        <h2 className="text-[15px] font-semibold">Tus datos</h2>
        <p className="mt-1 text-sm text-suave">Las prendas y fotos se guardan en este celular y, si inicias sesión en Tu cuenta, también en tu nube privada.</p>
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-suave">Espacio usado</dt>
            <dd>{usoMb === undefined ? '…' : `${usoMb.toFixed(1)} MB`}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-suave">Protección contra borrado</dt>
            <dd>{protegido === undefined ? '…' : protegido ? 'Activa' : 'No activa'}</dd>
          </div>
        </dl>
        {protegido === false && (
          <p className="mt-3 rounded-xl bg-acento-claro p-3 text-sm">
            Para proteger tus datos, instala la app: en Safari toca Compartir y luego "Agregar a pantalla de inicio".
          </p>
        )}
      </section>

      <div className="mt-4">
        <Respaldo />
      </div>
    </>
  )
}
