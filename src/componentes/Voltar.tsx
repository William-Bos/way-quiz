export function Voltar({ para, children = 'Voltar' }: { para: string; children?: string }) {
  return (
    <a href={`#${para}`} className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-bold">
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      {children}
    </a>
  )
}
