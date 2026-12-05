export type Orden = 'nuevas' | 'antiguas' | 'menos' | 'mas' | 'olvidadas'

export const ORDENES: { id: Orden; label: string }[] = [
  { id: 'nuevas', label: 'Agregadas hace poco' },
  { id: 'antiguas', label: 'Agregadas hace más tiempo' },
  { id: 'menos', label: 'Menos usadas' },
  { id: 'mas', label: 'Más usadas' },
  { id: 'olvidadas', label: 'Más tiempo sin usar' },
]

type ConUso = { usos: number; ultimoUso?: Date; creada: Date }

const t = (f?: Date) => (f ? new Date(f).getTime() : 0)

/** Comparador para `sort`. "Más tiempo sin usar" pone primero las que nunca se han usado. */
export const comparar =
  (orden: Orden) =>
  (a: ConUso, b: ConUso): number => {
    switch (orden) {
      case 'nuevas':
        return t(b.creada) - t(a.creada)
      case 'antiguas':
        return t(a.creada) - t(b.creada)
      case 'menos':
        return a.usos - b.usos || t(a.ultimoUso) - t(b.ultimoUso)
      case 'mas':
        return b.usos - a.usos || t(b.ultimoUso) - t(a.ultimoUso)
      case 'olvidadas':
        return t(a.ultimoUso) - t(b.ultimoUso)
    }
  }
