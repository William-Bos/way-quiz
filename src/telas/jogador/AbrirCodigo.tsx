import { useEffect, useState } from 'react'
import { api } from '../../api.ts'
import { Botao, Carregando, Way } from '../../componentes/ui.tsx'
import { ir } from '../../rota.ts'

/** Destino de todo QR code: descobre se é de um quiz ou de uma pergunta. */
export function AbrirCodigo({ codigo }: { codigo: string }) {
  const [erro, setErro] = useState('')
  useEffect(() => {
    api<{ tipo: 'quiz' | 'pergunta' }>('GET', `/codigo/${codigo}`)
      .then(({ tipo }) => ir(`/${tipo}/${codigo}`, true))
      .catch((e: Error) => setErro(e.message))
  }, [codigo])

  if (!erro) return <Carregando />
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-5 bg-amarelo p-8 text-center">
      <Way humor="triste" className="w-32" />
      <h1 className="max-w-xs font-titulo text-2xl">{erro}</h1>
      <Botao cor="rosa" tamanho="g" onClick={() => ir('/escanear', true)}>Escanear outro</Botao>
      <a href="#/" className="font-bold underline underline-offset-4">Ir para o início</a>
    </main>
  )
}
