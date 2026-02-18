'use client'

import { FormEvent, KeyboardEvent, useRef, useEffect } from 'react'
import { Send } from '@/components/ui/Icons'

interface ChatInputProps {
  value: string
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void
  onSubmit: (e: FormEvent<HTMLFormElement>) => void
  isLoading?: boolean
  disabled?: boolean
  placeholder?: string
  formProps?: Record<string, unknown>
}

export function ChatInput({
  value,
  onChange,
  onSubmit,
  isLoading,
  disabled,
  placeholder = 'Ask a question...',
  formProps = {},
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Auto-resize textarea
  useEffect(() => {
    const textarea = textareaRef.current
    if (textarea) {
      textarea.style.height = 'auto'
      textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`
    }
  }, [value])

  // Handle Enter key (submit) vs Shift+Enter (new line)
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (value?.trim() && !isLoading && !disabled) {
        const form = e.currentTarget.form
        if (form) {
          form.requestSubmit()
        }
      }
    }
  }

  return (
    <form onSubmit={onSubmit} className="relative" {...formProps}>
      <div className="flex items-end gap-2 rounded-xl border border-orchard bg-white shadow-orchard focus-within:border-orchard-sage focus-within:ring-1 focus-within:ring-orchard-sage">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={onChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled || isLoading}
          rows={1}
          className="flex-1 resize-none bg-transparent px-4 py-3 text-orchard-text placeholder:text-orchard-text-muted focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!value?.trim() || isLoading || disabled}
          className="m-1.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-orchard-forest text-white transition-all hover:bg-orchard-sage disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-orchard-forest"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
    </form>
  )
}





