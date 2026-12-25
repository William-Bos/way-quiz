import { useCallback, useEffect, useState } from 'react'
import type { Jogador } from '../comum/tipos.ts'

export class ErroApi extends Error {
  status: number
  constructor(status: number, mensagem: string) {
    super(mensagem)
    this.status = status
  }
}

type Papel = 'admin' | 'jogador'
const NOME_CHAVE: Record<Papel, string> = { admin: 'way.admin', jogador: 'way.jogador' }

export const chaves = {
  ler: (papel: Papel) => localStorage.getItem(NOME_CHAVE[papel]) ?? '',
  guardar: (papel: Papel, chave: string) => localStorage.setItem(NOME_CHAVE[papel], chave),
  apagar(papel: Papel) {
    localStorage.removeItem(NOME_CHAVE[papel])
    window.dispatchEvent(new Event('way:saiu'))
  },
}

export const perfil = {
  ler(): Jogador | null {
    const salvo = localStorage.getItem('way.perfil')
    return salvo && chaves.ler('jogador') ? JSON.parse(salvo) : null
  },
  guardar: (j: Jogador) => localStorage.setItem('way.perfil', JSON.stringify(j)),
}

export async function api<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  const papel: Papel = caminho.startsWith('/admin') ? 'admin' : 'jogador'
  let resposta: Response
  try {
    resposta = await fetch(`/api${caminho}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chaves.ler(papel)}` },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
  } catch {
    throw new ErroApi(0, 'Sem conexão. Confira a internet e tente de novo.')
  }
  if (resposta.status === 204) return undefined as T
  const dados = await resposta.json().catch(() => null)
  if (resposta.ok && dados) return dados as T
  if (resposta.status === 401 && caminho !== '/admin/entrar') chaves.apagar(papel)
  throw new ErroApi(resposta.status, dados?.erro ?? 'O servidor não respondeu. Tente de novo.')
}

/** Busca ao montar e, se pedido, de tempos em tempos enquanto a aba está visível. */
export function useBusca<T>(caminho: string, cadaMs = 0) {
  const [dados, setDados] = useState<T | null>(null)
  const [erro, setErro] = useState('')

  const buscar = useCallback(async (vale: () => boolean = () => true) => {
    try {
      const novos = await api<T>('GET', caminho)
      if (vale()) { setDados(novos); setErro('') }
    } catch (e) {
      if (vale()) setErro((e as Error).message)
    }
  }, [caminho])

  useEffect(() => {
    let vivo = true
    const vale = () => vivo
    void buscar(vale)
    const relogio = cadaMs ? setInterval(() => { if (!document.hidden) void buscar(vale) }, cadaMs) : undefined
    return () => { vivo = false; clearInterval(relogio) }
  }, [buscar, cadaMs])

  return { dados, setDados, erro, buscar }
}
