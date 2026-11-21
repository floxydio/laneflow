import type { StepKind } from '../types'

export const KIND_COLOR: Record<StepKind, string> = {
  start: '#ff6d5a', action: '#5b8def', decision: '#2fb8a6', system: '#a77bf0', data: '#e0a63b', external: '#8a94a8', end: '#e5534b',
}

const P: Record<StepKind, React.ReactNode> = {
  start: <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  action: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></>,
  decision: <path d="M3 12h5l5-7h8M8 12l5 7h8" />,
  system: <><path d="m4 17 6-5-6-5" /><path d="M12 19h8" /></>,
  data: <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>,
  external: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  end: <rect x="6" y="6" width="12" height="12" rx="2" />,
}

export function KindIcon({ kind, size = 28 }: { kind: StepKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ color: KIND_COLOR[kind] }}>
      {P[kind]}
    </svg>
  )
}
