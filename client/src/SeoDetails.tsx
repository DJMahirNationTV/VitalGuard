import { Check, TriangleAlert } from 'lucide-react'
import type { SeoResult } from './api'

export default function SeoDetails({ seo }: { seo: SeoResult }) {
  const details = [
    ['Page title', seo.title],
    ['Description', seo.description],
    ['Canonical link', seo.canonical],
    ['Robots rules', seo.robots.join('\n') || 'None found'],
  ]

  return (
    <>
      <dl className="divide-y divide-slate-100 border-y border-slate-100 text-sm">
        {details.map(([label, value]) => (
          <div className="grid gap-1 py-2.5 sm:grid-cols-4" key={label}>
            <dt className="font-medium">{label}</dt>
            <dd className="min-w-0 break-all whitespace-pre-line text-slate-600 sm:col-span-3">{value ?? 'Missing'}</dd>
          </div>
        ))}
      </dl>

      {seo.issues.length ? (
        <ul className="mt-4 space-y-2 text-sm text-amber-800">
          {seo.issues.map((issue) => (
            <li className="flex items-start gap-2" key={issue}>
              <TriangleAlert className="mt-0.5 shrink-0" size={16} aria-hidden="true" />
              {issue}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 flex items-center gap-2 text-sm text-emerald-700">
          <Check size={16} aria-hidden="true" /> No issues found in these checks
        </p>
      )}
    </>
  )
}
