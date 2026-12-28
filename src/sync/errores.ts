/** Por qué falló una vuelta de sincronización, en palabras para la persona. `sesion` = hay que renovar o volver a entrar. */
export function motivoError(e: unknown): { texto: string; sesion?: boolean } {
  const x = e as { message?: string; status?: number; code?: string } | undefined
  const msg = x?.message ?? String(e)
  if (x?.status === 401 || x?.code === 'PGRST301' || /jwt|refresh token|not authenticated|session/i.test(msg)) {
    return { texto: 'Tu sesión venció. Entra otra vez en Más → Tu cuenta.', sesion: true }
  }
  if (e instanceof TypeError || /failed to fetch|load failed|network/i.test(msg)) {
    return { texto: 'No hay conexión con la nube. Se vuelve a intentar en un minuto.' }
  }
  return { texto: `No se pudo sincronizar (${msg.slice(0, 80)}). Se vuelve a intentar en un minuto.` }
}
