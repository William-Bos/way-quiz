import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { QuizAdminCompleto } from '../../../comum/tipos.ts'
import { api } from '../../api.ts'
import { Aviso, Botao, Way } from '../../componentes/ui.tsx'
import { linkDoCodigo } from '../../rota.ts'

interface Cartao { codigo: string; chamada: string; nota: string }

function CartaoQr({ cartao, quiz, endereco }: { cartao: Cartao; quiz: QuizAdminCompleto; endereco: string }) {
  const [imagem, setImagem] = useState('')
  useEffect(() => {
    let vivo = true
    void QRCode.toDataURL(linkDoCodigo(endereco, cartao.codigo), {
      width: 720, margin: 3, errorCorrectionLevel: 'M', color: { dark: '#1c1147', light: '#ffffff' },
    }).then((url) => { if (vivo) setImagem(url) })
    return () => { vivo = false }
  }, [endereco, cartao.codigo])

  return (
    <li className="break-inside-avoid">
      <div className={`cor-${quiz.cor} pinta rounded-[2rem] p-4 text-center`}>
        <div className="flex items-center justify-center gap-2.5">
          <Way className="w-10" />
          <span className="font-titulo text-xl">{cartao.chamada}</span>
        </div>
        {imagem && <img src={imagem} alt={`QR code de ${cartao.chamada}, código ${cartao.codigo}`} className="mt-3 w-full rounded-2xl" />}
        <p className="mt-3 text-sm leading-tight font-bold">{quiz.titulo}</p>
        <p className="mt-1 text-sm font-medium">Escaneie ou digite <strong className="tracking-widest">{cartao.codigo}</strong></p>
      </div>
      <div className="nao-imprime mt-2.5 px-1">
        <p className="line-clamp-2 text-sm text-tinta-suave">{cartao.nota}</p>
        <a href={imagem} download={`qr-${cartao.chamada.toLowerCase().replace(/\s+/g, '-')}-${cartao.codigo}.png`}
          className="font-bold text-azul underline underline-offset-4">Baixar imagem</a>
      </div>
    </li>
  )
}

export function FolhaQr({ quiz }: { quiz: QuizAdminCompleto }) {
  const [endereco, setEndereco] = useState('')
  const [erro, setErro] = useState('')
  useEffect(() => {
    api<{ endereco: string }>('GET', '/admin/endereco').then((r) => setEndereco(r.endereco)).catch((e: Error) => setErro(e.message))
  }, [])

  if (!quiz.perguntas.length)
    return <p className="rounded-[2rem] bg-white p-8 text-lg font-semibold">Escreva a primeira pergunta para gerar os QR codes.</p>

  const entrada: Cartao = {
    codigo: quiz.codigo, chamada: 'Comece aqui',
    nota: quiz.modo === 'caca' ? 'Coloque na entrada: mostra a cartela e as pistas.' : 'É só este: ele abre o quiz com todas as perguntas.',
  }
  const cartoes = quiz.modo === 'sequencia' ? [entrada]
    : [entrada, ...quiz.perguntas.map((p, i) => ({ codigo: p.codigo, chamada: `Pergunta ${i + 1}`, nota: p.enunciado }))]

  return (
    <>
      <div className="nao-imprime mb-7 flex flex-wrap items-end gap-5">
        <div className="min-w-64 flex-1">
          <label htmlFor="endereco" className="mb-1 block font-bold">Endereço dentro do QR</label>
          <input id="endereco" value={endereco} onChange={(e) => setEndereco(e.target.value)} inputMode="url" spellCheck={false}
            aria-describedby="sobre-endereco" className="campo" />
          <p id="sobre-endereco" className="mt-1.5 text-sm text-tinta-suave">
            É o que a câmera comum do celular abre. Pelo leitor do Way Quiz, o QR funciona em qualquer endereço.
          </p>
        </div>
        <Botao cor="rosa" tamanho="g" onClick={() => window.print()}>{cartoes.length > 1 ? 'Imprimir todos' : 'Imprimir'}</Botao>
      </div>
      {erro && <Aviso>{erro}</Aviso>}
      {quiz.situacao !== 'aberto' && (
        <p className="nao-imprime mb-6 rounded-2xl bg-amarelo px-4 py-3 font-semibold">Este quiz não está aberto. Os QR codes só funcionam depois que você abrir.</p>
      )}
      {endereco && (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-2 print:gap-[8mm]">
          {cartoes.map((c) => <CartaoQr key={c.codigo} cartao={c} quiz={quiz} endereco={endereco} />)}
        </ul>
      )}
    </>
  )
}
