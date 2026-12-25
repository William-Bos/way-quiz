import { useState, type FormEvent } from 'react'
import type { DadosPergunta, QuizAdminCompleto } from '../../../comum/tipos.ts'
import { api } from '../../api.ts'
import { Opcoes } from '../../componentes/Opcoes.tsx'
import { Aviso, Botao, LETRAS } from '../../componentes/ui.tsx'

const VAZIA: DadosPergunta = {
  enunciado: '', opcoes: ['', '', '', ''], correta: 0, pontos: 100, tempo: 30, explicacao: '', dica: '',
}
const TEMPOS = [0, 10, 15, 20, 30, 45, 60, 90, 120]

type Edicao = { id: number | null; dados: DadosPergunta }

export function Perguntas({ quiz, aoMudar }: { quiz: QuizAdminCompleto; aoMudar: (quiz: QuizAdminCompleto) => void }) {
  const [edicao, setEdicao] = useState<Edicao>(() => {
    const primeira = quiz.perguntas[0]
    return primeira ? { id: primeira.id, dados: primeira } : { id: null, dados: VAZIA }
  })
  const [erro, setErro] = useState('')
  const [recado, setRecado] = useState('')
  const [apagar, setApagar] = useState(false)

  const abrir = (nova: Edicao) => { setEdicao(nova); setErro(''); setRecado(''); setApagar(false) }
  const d = edicao.dados
  const mudar = (parte: Partial<DadosPergunta>) => { setEdicao({ ...edicao, dados: { ...d, ...parte } }); setRecado('') }
  const numero = edicao.id ? quiz.perguntas.findIndex((p) => p.id === edicao.id) + 1 : quiz.perguntas.length + 1

  const tentar = async (acao: () => Promise<void>) => {
    setErro('')
    try { await acao() } catch (e) { setErro((e as Error).message) }
  }
  const salvar = (e: FormEvent) => {
    e.preventDefault()
    void tentar(async () => {
      if (edicao.id) {
        aoMudar(await api('PUT', `/admin/perguntas/${edicao.id}`, d))
        setRecado('Salvo')
      } else {
        aoMudar(await api('POST', `/admin/quizzes/${quiz.id}/perguntas`, d))
        abrir({ id: null, dados: VAZIA })
        setRecado(`Pergunta ${numero} criada. Já pode escrever a próxima.`)
        document.getElementById('enunciado')?.focus()
      }
    })
  }
  const mover = (id: number, para: 'cima' | 'baixo') =>
    tentar(async () => aoMudar(await api('POST', `/admin/perguntas/${id}/mover`, { para })))
  const remover = () => tentar(async () => {
    const novo = await api<QuizAdminCompleto>('DELETE', `/admin/perguntas/${edicao.id}`)
    aoMudar(novo)
    abrir(novo.perguntas[0] ? { id: novo.perguntas[0].id, dados: novo.perguntas[0] } : { id: null, dados: VAZIA })
  })
  const tirarOpcao = (i: number) => mudar({
    opcoes: d.opcoes.filter((_, j) => j !== i),
    correta: d.correta === i ? 0 : d.correta > i ? d.correta - 1 : d.correta,
  })

  return (
    <div className="grid items-start gap-7 lg:grid-cols-[17rem_1fr_19rem]">
      <section aria-label="Lista de perguntas">
        <ol className="grid gap-2">
          {quiz.perguntas.map((p, i) => (
            <li key={p.id} className={`flex items-stretch rounded-2xl ${p.id === edicao.id ? 'bg-tinta text-white' : 'bg-white'}`}>
              <button type="button" onClick={() => abrir({ id: p.id, dados: p })} aria-current={p.id === edicao.id || undefined}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-3 text-left">
                <span className="font-titulo">{i + 1}</span>
                <span className="line-clamp-2 leading-snug font-semibold">{p.enunciado}</span>
              </button>
              <span className="grid shrink-0 content-center pr-1.5">
                {(['cima', 'baixo'] as const).map((para) => (
                  <button key={para} type="button" onClick={() => mover(p.id, para)} aria-label={`Mover pergunta ${i + 1} para ${para}`}
                    disabled={para === 'cima' ? i === 0 : i === quiz.perguntas.length - 1} className="rounded p-1.5 disabled:opacity-25">
                    <svg viewBox="0 0 12 8" className={`w-3 ${para === 'baixo' ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.5 6.5L6 2l4.5 4.5" /></svg>
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ol>
        <Botao cor="rosa" className="mt-4 w-full" onClick={() => abrir({ id: null, dados: VAZIA })}>Nova pergunta</Botao>
      </section>

      <form onSubmit={salvar} className="grid gap-5 rounded-[2rem] bg-white p-6">
        <h2 className="font-titulo text-xl">{edicao.id ? `Pergunta ${numero}` : 'Nova pergunta'}</h2>
        <div>
          <label htmlFor="enunciado" className="mb-1.5 block font-bold">O que você quer perguntar?</label>
          <textarea id="enunciado" value={d.enunciado} onChange={(e) => mudar({ enunciado: e.target.value })} maxLength={220} rows={2} required className="campo text-lg" />
        </div>
        <fieldset>
          <legend className="font-bold">Opções</legend>
          <p className="mb-2.5 text-tinta-suave">Clique na letra da resposta certa.</p>
          <div className="grid gap-2.5">
            {d.opcoes.map((opcao, i) => (
              <div key={i} className="flex items-center gap-2.5">
                <label className={`grid size-11 shrink-0 place-items-center rounded-xl font-titulo has-focus-visible:outline-3 has-focus-visible:outline-azul ${d.correta === i ? 'bg-verde text-white' : 'bg-linha text-tinta-suave'}`}>
                  <input type="radio" name="correta" className="sr-only" checked={d.correta === i} onChange={() => mudar({ correta: i })}
                    aria-label={`${LETRAS[i]} é a resposta certa`} />
                  {LETRAS[i]}
                </label>
                <input value={opcao} maxLength={100} required aria-label={`Opção ${LETRAS[i]}`}
                  onChange={(e) => mudar({ opcoes: d.opcoes.map((o, j) => (j === i ? e.target.value : o)) })} className="campo" />
                {d.opcoes.length > 2 && (
                  <button type="button" onClick={() => tirarOpcao(i)} aria-label={`Tirar a opção ${LETRAS[i]}`}
                    className="shrink-0 rounded-lg p-2 text-tinta-suave hover:text-erro">
                    <svg viewBox="0 0 14 14" className="w-3.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" /></svg>
                  </button>
                )}
              </div>
            ))}
          </div>
          {d.opcoes.length < 4 && (
            <button type="button" onClick={() => mudar({ opcoes: [...d.opcoes, ''] })} className="mt-3 font-bold text-azul underline underline-offset-4">Adicionar opção</button>
          )}
        </fieldset>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="pontos" className="mb-1.5 block font-bold">Pontos</label>
            <input id="pontos" type="number" min={1} max={1000} value={d.pontos || ''} onChange={(e) => mudar({ pontos: Number(e.target.value) })} required className="campo" />
          </div>
          <div>
            <label htmlFor="tempo" className="mb-1.5 block font-bold">Tempo</label>
            <select id="tempo" value={d.tempo} onChange={(e) => mudar({ tempo: Number(e.target.value) })} className="campo">
              {TEMPOS.map((t) => <option key={t} value={t}>{t ? `${t} segundos` : 'Sem limite'}</option>)}
            </select>
          </div>
        </div>
        {quiz.modo === 'caca' && (
          <div>
            <label htmlFor="dica" className="mb-1.5 block font-bold">Pista de onde está o QR</label>
            <input id="dica" value={d.dica} onChange={(e) => mudar({ dica: e.target.value })} maxLength={120} placeholder="Opcional. Ex.: perto do telescópio" className="campo" />
          </div>
        )}
        <div>
          <label htmlFor="explicacao" className="mb-1.5 block font-bold">Explicação depois da resposta</label>
          <textarea id="explicacao" value={d.explicacao} onChange={(e) => mudar({ explicacao: e.target.value })} maxLength={300} rows={2} placeholder="Opcional" className="campo" />
        </div>
        {erro && <Aviso>{erro}</Aviso>}
        <div className="flex flex-wrap items-center gap-4">
          <Botao type="submit" cor="azul">{edicao.id ? 'Salvar' : 'Criar pergunta'}</Botao>
          <span role="status" className="font-bold text-verde">{recado}</span>
          {edicao.id && (apagar
            ? <span className="ml-auto flex gap-2"><Botao cor="rosa" tamanho="p" onClick={remover}>Apagar de vez</Botao><Botao cor="branco" tamanho="p" onClick={() => setApagar(false)}>Manter</Botao></span>
            : <button type="button" onClick={() => setApagar(true)} className="ml-auto font-bold text-erro underline underline-offset-4">Apagar</button>)}
        </div>
      </form>

      <aside className="hidden lg:block">
        <h2 className="mb-2 text-center font-bold text-tinta-suave">No celular fica assim</h2>
        <div inert className={`cor-${quiz.cor} pinta rounded-[2.5rem] border-8 border-tinta p-4 pb-6`}>
          <div className="flex justify-between text-sm font-bold"><span>{quiz.titulo}</span><span className="shrink-0 pl-3">Nº {numero}</span></div>
          <p className="my-6 font-titulo text-lg leading-snug wrap-break-word">{d.enunciado || 'Sua pergunta aparece aqui'}</p>
          <p className="mb-2 text-sm font-bold">Vale {d.pontos} pontos{d.tempo ? `, ${d.tempo} segundos` : ''}</p>
          <Opcoes opcoes={d.opcoes} />
        </div>
      </aside>
    </div>
  )
}
