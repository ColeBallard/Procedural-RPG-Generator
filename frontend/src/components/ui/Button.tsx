import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

type Variant = 'gold' | 'ghost' | 'danger' | 'panel'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  icon?: ReactNode
}

const VARIANTS: Record<Variant, string> = {
  gold: 'bg-linear-to-b from-[#d4b36a] to-[#8d6a2f] text-[#1a1208] border-[#e6c98a] font-semibold shadow-[0_8px_20px_rgb(141_106_47_/_0.28)] hover:brightness-110',
  ghost: 'bg-transparent text-ivory border-line hover:border-gold/70 hover:bg-white/5',
  danger: 'bg-danger/10 text-[#f0c2c2] border-danger/50 hover:bg-danger/20',
  panel: 'bg-panel-raised text-ivory border-line hover:border-gold/60',
}

export function Button({ variant = 'panel', icon, className, children, type = 'button', ...props }: Props) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full border px-3.5 py-2 text-sm tracking-wide transition duration-200 disabled:cursor-not-allowed disabled:opacity-45',
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </button>
  )
}
