import { useId, useRef, useState } from 'react'
import { createHeadTags } from '@power-seo/meta'
import { ChevronDown, Code, Copy } from 'lucide-react'
import type { MetaDraft, SeoResult } from './api'

const fields = [
  { key: 'title', label: 'Page title' },
  { key: 'description', label: 'Meta description' },
  { key: 'canonical', label: 'Canonical URL' },
  { key: 'image', label: 'Social image URL' },
] as const

const inputClass = 'mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm'

function webUrl(value: string, base?: string) {
  try {
    const url = new URL(value.trim(), base)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return undefined
    return url.href
  } catch {
    return undefined
  }
}

export default function MetaTags({ seo, url }: { seo: SeoResult, url: string }) {
  const [draft, setDraft] = useState<MetaDraft>(seo.metaDraft ?? {
    title: seo.title ?? '',
    description: seo.description ?? '',
    canonical: webUrl(seo.canonical ?? '', url) ?? url,
    image: '',
  })
  const [message, setMessage] = useState('')
  const output = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const title = draft.title.trim() || undefined
  const description = draft.description.trim() || undefined
  const canonical = webUrl(draft.canonical)
  const image = webUrl(draft.image)
  const invalidUrl = (draft.canonical.trim() && !canonical) || (draft.image.trim() && !image)
  const tags = title || description || canonical || image ? createHeadTags({
    title,
    description,
    canonical,
    openGraph: { type: 'website', images: image ? [{ url: image }] : undefined },
    twitter: { cardType: image ? 'summary_large_image' : 'summary', image },
  }) : ''

  function edit(key: keyof MetaDraft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }))
    setMessage('')
  }

  async function copyTags() {
    try {
      await navigator.clipboard.writeText(tags)
      setMessage('Tags copied.')
    } catch {
      output.current?.focus()
      output.current?.select()
      setMessage('Tags selected. Use your keyboard to copy them.')
    }
  }

  return (
    <details className="group mt-5 border-t border-slate-200 pt-4 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
        <Code className="text-emerald-700" size={17} aria-hidden="true" />
        Suggested meta tags
        <ChevronDown className="ml-auto group-open:rotate-180" size={16} aria-hidden="true" />
      </summary>
      <p className="mt-2 text-slate-600">Edit these values before copying the search and social tags for your page.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {fields.map(({ key, label }) => (
          <label key={key} className={`min-w-0 font-medium ${key === 'title' || key === 'description' ? 'sm:col-span-2' : ''}`}>
            {label}
            {key === 'description' ? (
              <textarea className={inputClass} rows={2} value={draft[key]} onChange={(event) => edit(key, event.target.value)} />
            ) : (
              <input className={inputClass} type={key === 'title' ? 'text' : 'url'} value={draft[key]}
                onChange={(event) => edit(key, event.target.value)} />
            )}
          </label>
        ))}
      </div>
      {invalidUrl && <p className="mt-2 text-red-700">Use full HTTP or HTTPS links for the URLs.</p>}
      <label className="mt-4 block font-medium" htmlFor={id}>Generated tags</label>
      <textarea id={id} ref={output} readOnly rows={6} value={tags}
        className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs" />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" disabled={!tags || Boolean(invalidUrl)} onClick={copyTags}
          className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 font-medium hover:bg-slate-50
                     disabled:opacity-50">
          <Copy size={15} aria-hidden="true" /> Copy tags
        </button>
        {message && <p className="text-slate-600" role="status">{message}</p>}
      </div>
    </details>
  )
}
