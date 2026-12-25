import { useEffect, useReducer, useState, type FormEvent, type ReactNode } from 'react'
import type { QuizAdmin } from '../../../comum/tipos.ts'
import { api, chaves, useBusca } from '../../api.ts'
import { Aviso, Botao, Carregando, Way } from '../../componentes/ui.tsx'
import { Voltar } from '../../componentes/Voltar.tsx'
import { ir } from '../../rota.ts'
import { Ajustes } from './Ajustes.tsx'
import { QuizAberto } from './QuizAberto.tsx'

function Entrar({ aoEntrar }: { aoEntrar: () => void }) {
  const { dados: acesso, erro: semServidor, buscar } = useBusca<{ precisaCriar: boolean; senhaTeste?: string }>('/admin/primeiro-acesso')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  if (!acesso) return <Carregando erro={semServidor} aoTentar={() => buscar()} />
  const criar = acesso.precisaCriar
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    try {
      chaves.guardar('admin', (await api<{ chave: string }>('POST', criar ? '/admin/primeiro-acesso' : '/admin/entrar', { senha })).chave)
      aoEntrar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }
  return (
    <main className="grid min-h-dvh place-items-center bg-azul p-5">
      <form onSubmit={enviar} className="grid w-full max-w-sm gap-5">
        <Way className="mx-auto w-32 text-white" />
        <h1 className="text-center font-titulo text-3xl text-white">Área do organizador</h1>
        <div className="grid gap-4 rounded-[2rem] bg-white p-5">
          <div>
            <label htmlFor="senha" className="mb-1.5 block font-bold">{criar ? 'Crie a senha do organizador' : 'Senha'}</label>
            <input id="senha" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required autoFocus
              autoComplete={criar ? 'new-password' : 'current-password'} minLength={criar ? 8 : undefined}
              aria-describedby={criar ? 'sobre-senha' : undefined} className="campo" />
            {criar && <p id="sobre-senha" className="mt-1.5 text-sm text-tinta-suave">Pelo menos 8 caracteres. Guarde bem: é ela que abre esta área daqui para frente.</p>}
          </div>
          {acesso.senhaTeste && (
            <p className="rounded-xl bg-amarelo px-4 py-3 font-semibold">
              Modo de teste: a senha é {acesso.senhaTeste}. O que você criar some depois de um tempo sem uso.
            </p>
          )}
          {erro && <Aviso>{erro}</Aviso>}
          <Botao type="submit" cor="amarelo" tamanho="g">{criar ? 'Criar senha e entrar' : 'Entrar'}</Botao>
        </div>
        <a href="#/" className="text-center font-bold text-white underline underline-offset-4">Quero jogar</a>
      </form>
    </main>
  )
}

export const NOME_SITUACAO = { rascunho: 'Rascunho', aberto: 'Aberto', encerrado: 'Encerrado' }

function Lista() {
  const { dados, erro, buscar } = useBusca<QuizAdmin[]>('/admin/quizzes')
  if (!dados) return <Carregando erro={erro} aoTentar={() => buscar()} />
  return (
    <>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-titulo text-3xl">Seus quizzes</h1>
        <Botao cor="rosa" onClick={() => ir('/admin/novo')}>Criar quiz</Botao>
      </div>
      {!dados.length && (
        <div className="grid justify-items-center gap-4 rounded-[2rem] bg-white p-10 text-center">
          <Way humor="uau" className="w-24" />
          <p className="max-w-sm text-lg font-semibold">Nenhum quiz ainda. Crie o primeiro, escreva as perguntas e imprima os QR codes.</p>
        </div>
      )}
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {dados.map((q) => (
          <li key={q.id}>
            <button type="button" onClick={() => ir(`/admin/quiz/${q.id}/perguntas`)}
              className={`tecla cor-${q.cor} flex h-full min-h-52 w-full flex-col items-start rounded-[2rem] p-5 text-left`}>
              <span className="flex w-full items-center justify-between">
                <Way className="w-14" humor={q.situacao === 'aberto' ? 'feliz' : 'neutro'} />
                <span className="rounded-lg bg-white px-2.5 py-1 text-sm font-bold text-tinta">{NOME_SITUACAO[q.situacao]}</span>
              </span>
              <span className="mt-4 mb-3 block font-titulo text-xl leading-tight">{q.titulo}</span>
              <span className="mt-auto block font-semibold">
                {q.totalPerguntas} {q.totalPerguntas === 1 ? 'pergunta' : 'perguntas'}, {q.jogadores} {q.jogadores === 1 ? 'jogador' : 'jogadores'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

function Moldura({ children }: { children: ReactNode }) {
  const sair = async () => {
    await api('POST', '/admin/sair').catch(() => {})
    chaves.apagar('admin')
  }
  return (
    <div className="min-h-dvh">
      <header className="nao-imprime bg-tinta text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-5 px-5 py-3">
          <a href="#/admin" className="flex items-center gap-2.5 font-titulo text-lg"><Way className="w-9 text-amarelo" />Way Quiz</a>
          <a href="#/" className="ml-auto font-semibold hover:underline">Ver como jogador</a>
          <button type="button" onClick={sair} className="font-semibold hover:underline">Sair</button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 print:max-w-none print:p-0">{children}</main>
    </div>
  )
}

export default function Admin({ rota }: { rota: string }) {
  const [, redesenhar] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    window.addEventListener('way:saiu', redesenhar)
    return () => window.removeEventListener('way:saiu', redesenhar)
  }, [])
  if (!chaves.ler('admin')) return <Entrar aoEntrar={redesenhar} />

  const [, , tela, id, aba = 'perguntas'] = rota.split('/')
  return (
    <Moldura>
      {tela === 'novo' ? (
        <div className="max-w-2xl">
          <Voltar para="/admin">Seus quizzes</Voltar>
          <h1 className="mt-2 mb-6 font-titulo text-3xl">Novo quiz</h1>
          <Ajustes aoSalvar={(q) => ir(`/admin/quiz/${q.id}/perguntas`, true)} />
        </div>
      ) : tela === 'quiz' ? <QuizAberto key={id} id={id} aba={aba} /> : <Lista />}
    </Moldura>
  )
}
