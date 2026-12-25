import { useState } from 'react'
import { Leitor, lerFoto } from '../../componentes/Leitor.tsx'
import { Voltar } from '../../componentes/Voltar.tsx'
import { som } from '../../efeitos.ts'
import { acharCodigo, ir } from '../../rota.ts'
import { CampoCodigo } from './Inicio.tsx'

export function Escanear() {
  const [semCamera, setSemCamera] = useState('')
  const [aviso, setAviso] = useState('')

  const leu = (texto: string) => {
    const codigo = acharCodigo(texto)
    if (!codigo) return setAviso('Esse QR code não é do Way Quiz. Procure o que tem a carinha.')
    som.leu()
    ir(`/c/${codigo}`, true)
  }
  const foto = async (arquivo?: File) => {
    if (!arquivo) return
    const texto = await lerFoto(arquivo).catch(() => null)
    if (texto) leu(texto)
    else setAviso('Não achamos um QR nessa foto. Chegue mais perto e tente de novo.')
  }

  return (
    <main className="min-h-dvh bg-tinta text-white">
      <div className="mx-auto max-w-md px-5 pt-5 pb-10">
        <Voltar para="/" />
        <h1 className="mt-4 mb-5 font-titulo text-3xl">Aponte para o QR</h1>
        {semCamera
          ? <p className="rounded-3xl bg-white/12 p-5 text-lg font-semibold">{semCamera}</p>
          : <Leitor aoLer={leu} aoFalhar={setSemCamera} />}
        <p role="status" className="mt-4 min-h-6 font-semibold text-amarelo">{aviso}</p>
        <label className="tecla cor-amarelo mt-2 mb-7 flex cursor-pointer justify-center rounded-3xl px-6 py-3.5 text-lg font-bold has-focus-visible:outline-3">
          Tirar foto do QR
          <input type="file" accept="image/*" capture="environment" className="sr-only"
            onChange={(e) => { void foto(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <CampoCodigo />
      </div>
    </main>
  )
}
