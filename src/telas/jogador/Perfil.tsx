import { useState, type FormEvent } from 'react'
import { CORES, type Cor, type Jogador } from '../../../comum/tipos.ts'
import { api, chaves, perfil } from '../../api.ts'
import { Aviso, Botao, EscolherCor, Way } from '../../componentes/ui.tsx'

/** Primeira vez: cria o jogador deste aparelho. Depois: troca apelido e cor. */
export function Perfil({ aoSalvar }: { aoSalvar: () => void }) {
  const atual = perfil.ler()
  const [apelido, setApelido] = useState(atual?.apelido ?? '')
  const [cor, setCor] = useState<Cor>(() => atual?.cor ?? CORES[1 + Math.floor(Math.random() * (CORES.length - 1))])
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    setSalvando(true)
    try {
      const novo = await api<Jogador & { chave?: string }>(atual ? 'PUT' : 'POST', '/jogador', { apelido, cor })
      if (novo.chave) chaves.guardar('jogador', novo.chave)
      perfil.guardar({ apelido: novo.apelido, cor: novo.cor })
      aoSalvar()
    } catch (e) {
      setErro((e as Error).message)
      setSalvando(false)
    }
  }

  return (
    <main className={`cor-${cor} pinta min-h-dvh transition-colors`}>
      <form onSubmit={salvar} className="mx-auto max-w-md px-5 pt-12 pb-10">
        <Way className="mx-auto w-36" humor={apelido.trim() ? 'feliz' : 'neutro'} />
        <h1 className="mt-5 text-center font-titulo text-3xl">{atual ? 'Seu perfil' : 'Como te chamamos?'}</h1>
        <div className="mt-8 grid gap-6 rounded-[2rem] bg-white p-5 text-tinta">
          <div>
            <label htmlFor="apelido" className="mb-1.5 block font-bold">Apelido no ranking</label>
            <input id="apelido" value={apelido} onChange={(e) => setApelido(e.target.value)} maxLength={20} required
              autoComplete="nickname" className="campo text-lg font-bold" />
          </div>
          <EscolherCor rotulo="Sua cor" valor={cor} aoMudar={setCor} />
          {erro && <Aviso>{erro}</Aviso>}
          <Botao type="submit" cor="tinta" tamanho="g" disabled={salvando}>{atual ? 'Salvar' : 'Começar a jogar'}</Botao>
        </div>
      </form>
    </main>
  )
}
