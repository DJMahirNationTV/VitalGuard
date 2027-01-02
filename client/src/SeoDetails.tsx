import { Braces, Check, CircleAlert, ListTree, TriangleAlert } from 'lucide-react'
import type { SchemaResult, SeoResult, SitemapResult } from './api'
import ImageDetails from './ImageDetails'
import MetaTags from './MetaTags'

function SitemapDetails({ sitemap }: { sitemap: SitemapResult }) {
  return (
    <section className="mt-5 border-t border-slate-200 pt-4 text-sm">
      <h4 className="flex items-center gap-2 font-semibold">
        <ListTree className="text-emerald-700" size={17} aria-hidden="true" />
        Sitemap
      </h4>
      <p className="mt-2 wrap-anywhere text-slate-600">{sitemap.url}</p>
      {sitemap.status === 'sitemap' && <p className="mt-1 text-slate-600">{sitemap.entries} URLs found</p>}
      {sitemap.status === 'index' && <p className="mt-1 text-slate-600">{sitemap.entries} sitemaps listed in this index</p>}
      {sitemap.issues.length ? (
        <ul className="mt-3 space-y-2 text-amber-800">
          {sitemap.issues.map((message, index) => (
            <li className="flex items-start gap-2" key={index}>
              <TriangleAlert className="mt-0.5 shrink-0" size={16} aria-hidden="true" />
              <span className="wrap-anywhere">{message}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 flex items-center gap-2 text-emerald-700">
          <Check size={16} aria-hidden="true" /> No issues found in this file
        </p>
      )}
      {sitemap.issueCount > sitemap.issues.length && (
        <p className="mt-2 text-slate-600">Showing {sitemap.issues.length} of {sitemap.issueCount} issues.</p>
      )}
    </section>
  )
}

function SchemaDetails({ schema }: { schema: SchemaResult }) {
  return (
    <section className="mt-5 border-t border-slate-200 pt-4 text-sm">
      <h4 className="flex items-center gap-2 font-semibold">
        <Braces className="text-emerald-700" size={17} aria-hidden="true" />
        Structured data
      </h4>
      {schema.blocks === 0 ? (
        <p className="mt-2 text-slate-600">No JSON-LD found.</p>
      ) : (
        <>
          <p className="mt-2 text-slate-600">
            {schema.blocks} JSON-LD {schema.blocks === 1 ? 'block' : 'blocks'} found
          </p>
          <p className="mt-1 wrap-anywhere text-slate-600">
            {schema.types.length ? schema.types.join(', ') : 'No schema types found.'}
            {schema.typeCount > schema.types.length && (
              <span className="ml-1">and {schema.typeCount - schema.types.length} more</span>
            )}
          </p>
          {schema.issues.length ? (
            <ul className="mt-3 space-y-2">
              {schema.issues.map(({ severity, message }, index) => {
                const Icon = severity === 'error' ? CircleAlert : TriangleAlert
                return (
                  <li className={`flex items-start gap-2 ${severity === 'error' ? 'text-red-700' : 'text-amber-800'}`} key={index}>
                    <Icon className="mt-0.5 shrink-0" size={16} aria-hidden="true" />
                    <span className="wrap-anywhere">{message}</span>
                  </li>
                )
              })}
            </ul>
          ) : schema.types.length > 0 && (
            <p className="mt-3 flex items-center gap-2 text-emerald-700">
              <Check size={16} aria-hidden="true" /> No issues found in these checks
            </p>
          )}
          {schema.issueCount > schema.issues.length && (
            <p className="mt-2 text-slate-600">Showing {schema.issues.length} of {schema.issueCount} issues.</p>
          )}
        </>
      )}
    </section>
  )
}

export default function SeoDetails({ seo, url }: { seo: SeoResult, url: string }) {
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
      {seo.schema && <SchemaDetails schema={seo.schema} />}
      {seo.sitemap && <SitemapDetails sitemap={seo.sitemap} />}
      {seo.images && <ImageDetails images={seo.images} />}
      <MetaTags seo={seo} url={url} />
    </>
  )
}
