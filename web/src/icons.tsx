// Inline stroke icons (24px grid), decorative: the buttons carry the text.

import type { ReactNode } from 'react'

function Icon({ size = 16, strokeWidth = 2, className, children }: {
  size?: number
  strokeWidth?: number
  className?: string
  children: ReactNode
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export const ChevronDown = () => (
  <Icon className="select-chevron">
    <path d="m6 9 6 6 6-6" />
  </Icon>
)

export const Swap = () => (
  <Icon size={18}>
    <path d="M7 4 3 8l4 4" />
    <path d="M3 8h14" />
    <path d="m17 20 4-4-4-4" />
    <path d="M21 16H7" />
  </Icon>
)

export const Close = () => (
  <Icon>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Icon>
)

export const ArrowRight = () => (
  <Icon size={18}>
    <path d="M5 12h14" />
    <path d="m13 6 6 6-6 6" />
  </Icon>
)

export const Spinner = () => (
  <Icon className="spin" strokeWidth={2.5}>
    <path d="M21 12a9 9 0 1 1-6.2-8.56" />
  </Icon>
)

export const Copy = () => (
  <Icon>
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </Icon>
)

export const Check = () => (
  <Icon strokeWidth={2.5} className="icon-ok">
    <path d="M20 6 9 17l-5-5" />
  </Icon>
)

export const Alert = () => (
  <Icon size={20} className="icon-err">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 8v4" />
    <path d="M12 16h.01" />
  </Icon>
)
