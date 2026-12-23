import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface Props extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
  ornate?: boolean
}

export function Panel({ children, className, ornate = true, ...props }: Props) {
  return (
    <div
      className={cn(
        'panel-ornate panel-ornate-inner rounded-2xl',
        ornate && 'ornament-corners',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function PageFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('mx-auto w-[min(1040px,calc(100%-1.5rem))] py-6 sm:py-8', className)}>
      {children}
    </div>
  )
}

export function SectionTitle({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h3 className={cn('mb-3 font-display text-[0.82rem] uppercase tracking-[0.16em] text-gold', className)}>
      {children}
    </h3>
  )
}
