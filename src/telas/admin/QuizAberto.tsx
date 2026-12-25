import { useState } from 'react'
import type { QuizAdminCompleto, Situacao } from '../../../comum/tipos.ts'
import { api, useBusca } from '../../api.ts'
import { Aviso, Botao, Carregando } from '../../componentes/ui.tsx'
import { Voltar } from '../../componentes/Voltar.tsx'
import { Ajustes } from './Ajustes.tsx'
import { NOME_SITUACAO } from './Admin.tsx'
import { FolhaQr } from './FolhaQr.tsx'
import { Perguntas } from './Perguntas.tsx'
import { VerResultados } from './VerResultados.tsx'

const ABAS = [['perguntas', 'Perguntas'], ['qr', 'QR codes'], ['resultados', 'Resultados'], ['ajustes', 'Ajustes']]
const TROCA: Record<Situacao, [Situacao, string]> = {
  rascunho: ['aberto', 'Abrir para jogar'],
  aberto: ['encerrado', 'Encerrar'],
  encerrado: ['aberto', 'Reabrir'],
}

export function QuizAberto({ id, aba }: { id: string; aba: string }) {
  const { dados: quiz, setDados, erro, buscar } = useBusca<QuizAdminCompleto>(`/admin/quizzes/${id}`)
  const [falha, setFalha] = useState('')
  if (!quiz) return <Carregando erro={erro} aoTentar={() => buscar()} />

  const [proxima, acao] = TROCA[quiz.situacao]
  const trocar = async () => {
    setFalha('')
    try {
      setDados(await api<QuizAdminCompleto>('PUT', `/admin/quizzes/${id}`, { ...quiz, situacao: proxima }))
    } catch (e) {
      setFalha((e as Error).message)
    }
  }

  return (
    <>
      <div className="nao-imprime">
        <Voltar para="/admin">Seus quizzes</Voltar>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-3">
          <h1 className="font-titulo text-3xl leading-tight">{quiz.titulo}</h1>
          <span className={`rounded-lg px-2.5 py-1 text-sm font-bold ${quiz.situacao === 'aberto' ? 'bg-verde text-white' : 'bg-linha'}`}>
            {NOME_SITUACAO[quiz.situacao]}
          </span>
          <Botao cor={quiz.situacao === 'aberto' ? 'branco' : 'verde'} tamanho="p" className="ml-auto" onClick={trocar}>{acao}</Botao>
        </div>
        {falha && <div className="mt-3"><Aviso>{falha}</Aviso></div>}
        <nav className="mt-6 mb-7 flex gap-1 overflow-x-auto border-b-3 border-linha" aria-label="Partes do quiz">
          {ABAS.map(([chave, nome]) => (
            <a key={chave} href={`#/admin/quiz/${id}/${chave}`} aria-current={aba === chave ? 'page' : undefined}
              className="rounded-t-2xl px-4 py-2.5 font-bold whitespace-nowrap text-tinta-suave aria-[current=page]:bg-tinta aria-[current=page]:text-white">
              {nome}
            </a>
          ))}
        </nav>
      </div>
      {aba === 'qr' ? <FolhaQr quiz={quiz} />
        : aba === 'resultados' ? <VerResultados quiz={quiz} aoZerar={() => buscar()} />
        : aba === 'ajustes' ? <Ajustes quiz={quiz} aoSalvar={setDados} />
        : <Perguntas quiz={quiz} aoMudar={setDados} />}
    </>
  )
}
