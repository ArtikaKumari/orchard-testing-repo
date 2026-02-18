import { type ReactNode } from 'react'

function renderFormattedInlineText(text: string): ReactNode[] {
  const parts: ReactNode[] = []
  const inlineFormatRegex = /\*\*(.*?)\*\*|\*(.*?)\*/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = inlineFormatRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }

    if (match[1] !== undefined) {
      parts.push(<strong key={`b-${match.index}`}>{match[1]}</strong>)
    } else if (match[2] !== undefined) {
      parts.push(<em key={`i-${match.index}`}>{match[2]}</em>)
    }

    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  return parts
}

export function renderFormattedText(text: string): ReactNode[] {
  const lines = text.split('\n')
  const nodes: ReactNode[] = []

  lines.forEach((line, index) => {
    nodes.push(...renderFormattedInlineText(line))
    if (index < lines.length - 1) {
      nodes.push(<br key={`br-${index}`} />)
    }
  })

  return nodes
}
