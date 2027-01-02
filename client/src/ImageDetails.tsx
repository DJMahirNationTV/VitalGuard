import { Check, CircleAlert, Image, TriangleAlert } from 'lucide-react'
import type { ImageAudit } from './api'

export default function ImageDetails({ images }: { images: ImageAudit }) {
  return (
    <section className="mt-5 border-t border-slate-200 pt-4 text-sm">
      <h4 className="flex items-center gap-2 font-semibold">
        <Image className="text-emerald-700" size={17} aria-hidden="true" />
        Image SEO
      </h4>
      {images.total === 0 ? (
        <p className="mt-2 text-slate-600">No images found in the page HTML.</p>
      ) : (
        <>
          <p className="mt-2 text-slate-600">
            {images.checked === images.total ? images.total : `${images.checked} of ${images.total}`} images checked
          </p>
          <p className="mt-1 text-slate-600">
            {images.missingAlt} {images.missingAlt === 1 ? 'image' : 'images'} without an alt attribute
          </p>
          {images.issues.length ? (
            <ul className="mt-3 divide-y divide-slate-100">
              {images.issues.map((issue, index) => {
                const Icon = issue.severity === 'error' ? CircleAlert : TriangleAlert
                return (
                  <li className="flex items-start gap-2 py-2" key={index}>
                    <Icon className={`mt-0.5 shrink-0 ${issue.severity === 'error' ? 'text-red-700' : 'text-amber-800'}`}
                      size={16} aria-hidden="true" />
                    <div className="min-w-0 wrap-anywhere">
                      <p>{issue.message}</p>
                      <p className="text-xs text-slate-600">{issue.source}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mt-3 flex items-center gap-2 text-emerald-700">
              <Check size={16} aria-hidden="true" /> No issues found in these checks
            </p>
          )}
          {images.issueCount > images.issues.length && (
            <p className="mt-2 text-slate-600">Showing {images.issues.length} of {images.issueCount} issues.</p>
          )}
        </>
      )}
    </section>
  )
}
