import { useState, type FormEvent } from 'react'
import type { QuizJogador } from '../../../comum/tipos.ts'
import { perfil, useBusca } from '../../api.ts'
import { Botao, Way } from '../../componentes/ui.tsx'
import { acharCodigo, ir } from '../../rota.ts'

export function CampoCodigo() {
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const codigo = acharCodigo(texto)
    if (codigo) ir(`/c/${codigo}`)
    else setErro('O código tem 6 letras e números. Ele fica embaixo do QR.')
  }
  return (
    <form onSubmit={enviar}>
      <label htmlFor="codigo" className="mb-1.5 block font-bold">Ou digite o código</label>
      <div className="flex gap-2.5">
        <input id="codigo" value={texto} onChange={(e) => { setTexto(e.target.value.toUpperCase()); setErro('') }} maxLength={6}
          autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="ABC234"
          className="campo min-w-0 flex-1 text-lg font-bold tracking-widest text-tinta" />
        <Botao type="submit" cor="rosa">Ir</Botao>
      </div>
      {erro && <p role="alert" className="mt-2 font-semibold">{erro}</p>}
    </form>
  )
}

function MeusQuizzes() {
  const { dados } = useBusca<QuizJogador[]>('/meus-quizzes')
  if (!dados?.length) return null
  return (
    <section className="mt-10">
      <h2 className="mb-3 font-titulo text-xl">Seus quizzes</h2>
      <ul className="grid gap-3">
        {dados.map((q) => {
          const feitas = q.casas.filter((c) => c.estado === 'acertou' || c.estado === 'errou').length
          return (
            <li key={q.codigo}>
              <button type="button" onClick={() => ir(`/quiz/${q.codigo}`)}
                className={`tecla cor-${q.cor} w-full rounded-3xl p-4 text-left`}>
                <span className="block text-lg font-bold">{q.titulo}</span>
                <span className="block font-medium">{feitas} de {q.casas.length} respondidas, {q.pontos} pontos</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function Inicio() {
  const eu = perfil.ler()
  return (
    <main className="min-h-dvh bg-amarelo">
      <div className="mx-auto max-w-md px-5 pt-6 pb-12">
        <header className="flex items-center justify-between">
          <span className="font-titulo text-xl">Way Quiz</span>
          {eu
            ? <button type="button" onClick={() => ir('/perfil')} className={`tecla cor-${eu.cor} rounded-2xl px-3.5 py-1.5 font-bold`}>{eu.apelido}</button>
            : <a href="#/admin" className="rounded-lg px-2 py-1 font-bold underline underline-offset-4">Sou organizador</a>}
        </header>
        <Way className="mx-auto mt-8 w-52 animate-pular" />
        <h1 className="mt-5 text-center font-titulo text-[2.1rem] leading-[1.1]">Ache o QR, responda e pontue</h1>
        <Botao cor="rosa" tamanho="g" className="mt-7 w-full text-xl" onClick={() => ir('/escanear')}>
          <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M7 12h10" />
          </svg>
          Escanear QR code
        </Botao>
        <div className="mt-7"><CampoCodigo /></div>
        {eu && <MeusQuizzes />}
        {eu && <a href="#/admin" className="mt-10 block text-center font-bold underline underline-offset-4">Sou organizador</a>}
      </div>
    </main>
  )
}
