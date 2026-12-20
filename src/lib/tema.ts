export type Tema = 'auto' | 'claro' | 'oscuro'

const CLAVE = 'tema'
// color de la barra de estado del iPhone para cada tema (igual al fondo)
const BARRA = { claro: '#f8f6f8', oscuro: '#141016' }

export function leerTema(): Tema {
  try {
    return (localStorage.getItem(CLAVE) as Tema) || 'auto'
  } catch {
    return 'auto'
  }
}

/** Fija el tema (o vuelve a seguir al iPhone con 'auto') y lo recuerda. index.html lo aplica antes de pintar para que no parpadee. */
export function aplicarTema(tema: Tema) {
  const raiz = document.documentElement
  if (tema === 'auto') delete raiz.dataset.tema
  else raiz.dataset.tema = tema
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = tema === 'auto' ? (m.media.includes('dark') ? BARRA.oscuro : BARRA.claro) : BARRA[tema]
  })
  try {
    if (tema === 'auto') localStorage.removeItem(CLAVE)
    else localStorage.setItem(CLAVE, tema)
  } catch {
    // sin almacenamiento: el tema dura mientras la app está abierta
  }
}
