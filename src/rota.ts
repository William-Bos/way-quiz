import { useSyncExternalStore } from 'react'

const assinar = (avisar: () => void) => {
  window.addEventListener('hashchange', avisar)
  return () => window.removeEventListener('hashchange', avisar)
}

export const useRota = () => useSyncExternalStore(assinar, () => location.hash.slice(1) || '/')

export function ir(rota: string, trocar = false) {
  if (trocar) location.replace(`#${rota}`)
  else location.hash = rota
  window.scrollTo(0, 0)
}

export const linkDoCodigo = (endereco: string, codigo: string) => `${endereco.replace(/\/+$/, '')}/#/c/${codigo}`

/** Aceita o link do QR ou só o código. O endereço não importa: o app sempre pergunta ao próprio servidor. */
export function acharCodigo(texto: string): string | null {
  const limpo = texto.trim()
  const achado = /#\/c\/([A-Za-z0-9]{6})$/.exec(limpo) ?? /^([A-Za-z0-9]{6})$/.exec(limpo)
  return achado ? achado[1].toUpperCase() : null
}
