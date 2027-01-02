import { ArrowUpRight, Gauge, LockKeyhole, ShieldCheck } from 'lucide-react'

const checks = [
  {
    title: 'Page performance',
    text: 'See how fast the main content loads and how much the layout moves.',
    icon: Gauge,
  },
  {
    title: 'TLS certificate',
    text: 'Check who issued the HTTPS certificate, when it expires, and whether it is trusted.',
    icon: LockKeyhole,
  },
  {
    title: 'Security headers',
    text: 'Check for six security headers, including Content Security Policy and HSTS.',
    icon: ShieldCheck,
  },
]

export default function AuditGuide() {
  return (
    <div className="space-y-6">
      <section aria-labelledby="checks-title">
        <h2 id="checks-title" className="text-xl font-semibold">What does an audit do?</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          VitalGuard checks the page you enter and saves the report in scan history.
        </p>

        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {checks.map(({ title, text, icon: Icon }) => (
            <li className="rounded-xl border border-slate-200 bg-white p-4" key={title}>
              <span className="inline-flex rounded-lg bg-emerald-50 p-2 text-emerald-700">
                <Icon size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5" aria-labelledby="results-title">
        <h2 id="results-title" className="text-xl font-semibold">How to read the report</h2>
        <div className="mt-3 grid gap-5 sm:grid-cols-2">
          <div>
            <h3 className="font-semibold">What is PageSpeed Insights?</h3>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              PageSpeed Insights is a Google tool that tests a page with Lighthouse. It scores performance,
              accessibility, best practices, and SEO out of 100.
            </p>
            <a className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-emerald-700 underline underline-offset-2"
              href="https://developers.google.com/speed/docs/insights/v5/about">
              PageSpeed guide <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
          <div>
            <h3 className="font-semibold">What is SEO?</h3>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              SEO stands for search engine optimization. It helps people find your pages in search results.
              The audit checks for a page title and whether the page lets search engines index it.
            </p>
            <a className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-emerald-700 underline underline-offset-2"
              href="https://developers.google.com/search/docs/fundamentals/seo-starter-guide">
              Google SEO guide <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
    </div>
  )
}
