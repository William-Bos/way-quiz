import { useState, type FormEvent } from 'react'
import type { DadosQuiz, Modo, QuizAdminCompleto } from '../../../comum/tipos.ts'
import { api } from '../../api.ts'
import { Aviso, Botao, EscolherCor } from '../../componentes/ui.tsx'
import { ir } from '../../rota.ts'

const MODOS: [Modo, string, string][] = [
  ['caca', 'Caça aos QR codes', 'Cada pergunta tem o seu QR. Espalhe pelo lugar e a pessoa vai achando.'],
  ['sequencia', 'Um QR só', 'Um QR abre o quiz e as perguntas vêm uma depois da outra.'],
]

export function Ajustes({ quiz, aoSalvar }: { quiz?: QuizAdminCompleto; aoSalvar: (quiz: QuizAdminCompleto) => void }) {
  const [d, setD] = useState<DadosQuiz>(() => ({
    titulo: quiz?.titulo ?? '', descricao: quiz?.descricao ?? '', cor: quiz?.cor ?? 'rosa', modo: quiz?.modo ?? 'caca',
    situacao: quiz?.situacao ?? 'rascunho',
  }))
  const [erro, setErro] = useState('')
  const [salvo, setSalvo] = useState(false)
  const [apagando, setApagando] = useState(false)
  const mudar = (parte: Partial<DadosQuiz>) => { setD({ ...d, ...parte }); setSalvo(false) }

  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    try {
      // A situação é trocada no topo da página; aqui vale a que está no ar.
      const corpo = { ...d, situacao: quiz?.situacao ?? 'rascunho' }
      aoSalvar(await api<QuizAdminCompleto>(quiz ? 'PUT' : 'POST', `/admin/quizzes${quiz ? `/${quiz.id}` : ''}`, corpo))
      setSalvo(true)
    } catch (e) {
      setErro((e as Error).message)
    }
  }
  const apagar = async () => {
    try {
      await api('DELETE', `/admin/quizzes/${quiz!.id}`)
      ir('/admin', true)
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <form onSubmit={salvar} className="grid max-w-2xl gap-6 rounded-[2rem] bg-white p-6">
      <div>
        <label htmlFor="titulo" className="mb-1.5 block font-bold">Nome do quiz</label>
        <input id="titulo" value={d.titulo} onChange={(e) => mudar({ titulo: e.target.value })} maxLength={60} required
          placeholder="Ex.: Caça ao QR da festa junina" className="campo" />
      </div>
      <div>
        <label htmlFor="descricao" className="mb-1.5 block font-bold">Recado para quem vai jogar</label>
        <textarea id="descricao" value={d.descricao} onChange={(e) => mudar({ descricao: e.target.value })} maxLength={200} rows={2}
          placeholder="Opcional" className="campo" />
      </div>
      <fieldset>
        <legend className="mb-2 font-bold">Como funciona</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {MODOS.map(([modo, nome, texto]) => (
            <label key={modo} className="rounded-2xl border-3 border-linha p-4 has-checked:border-azul has-checked:bg-azul/8 has-focus-visible:outline-3 has-focus-visible:outline-azul">
              <input type="radio" name="modo" className="sr-only" checked={d.modo === modo} onChange={() => mudar({ modo })} />
              <span className="block text-lg font-bold">{nome}</span>
              <span className="text-tinta-suave">{texto}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <EscolherCor rotulo="Cor do quiz" valor={d.cor} aoMudar={(cor) => mudar({ cor })} />
      {erro && <Aviso>{erro}</Aviso>}
      <div className="flex flex-wrap items-center gap-4">
        <Botao type="submit" cor="azul">{quiz ? 'Salvar' : 'Criar e escrever perguntas'}</Botao>
        {salvo && <span role="status" className="font-bold text-verde">Salvo</span>}
        {quiz && !apagando && (
          <button type="button" onClick={() => setApagando(true)} className="ml-auto font-bold text-erro underline underline-offset-4">Apagar quiz</button>
        )}
      </div>
      {apagando && (
        <div className="rounded-2xl border-3 border-erro p-4">
          <p className="mb-3 font-semibold">Apagar o quiz leva junto as perguntas e os resultados, e os QR impressos param de funcionar.</p>
          <div className="flex gap-3">
            <Botao cor="rosa" tamanho="p" onClick={apagar}>Apagar de vez</Botao>
            <Botao cor="branco" tamanho="p" onClick={() => setApagando(false)}>Manter</Botao>
          </div>
        </div>
      )}
    </form>
  )
}
