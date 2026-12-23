import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { cn } from '../../lib/cn'

export function Banner({
  tone,
  children,
  className,
}: {
  tone: 'error' | 'ok' | 'muted'
  children: ReactNode
  className?: string
}) {
  const Icon = tone === 'ok' ? CheckCircle2 : AlertTriangle
  return (
    <div
      className={cn(
        'my-2.5 flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm',
        tone === 'error' && 'bg-danger/12 text-[#f0c2c2]',
        tone === 'ok' && 'bg-moss/16 text-moss-bright',
        tone === 'muted' && 'bg-white/4 text-muted',
        className,
      )}
    >
      {tone !== 'muted' && <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
      <div>{children}</div>
    </div>
  )
}
