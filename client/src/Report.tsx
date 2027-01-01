import type { ReactNode } from 'react'
import { Activity, CircleAlert, Gauge, LockKeyhole, ShieldCheck } from 'lucide-react'
import { Pie, PieChart } from 'recharts'
import { formatDate, type Scan } from './api'

const scores = [
  ['performance', 'Performance'],
  ['accessibility', 'Accessibility'],
  ['bestPractices', 'Best practices'],
  ['seo', 'SEO'],
] as const

const vitals = [
  ['lcp', 'Largest Contentful Paint', 'LCP'],
  ['cls', 'Cumulative Layout Shift', 'CLS'],
  ['fcp', 'First Contentful Paint', 'FCP'],
  ['tbt', 'Total Blocking Time', 'TBT'],
  ['ttfb', 'Time to First Byte', 'TTFB'],
] as const

const ratings = {
  good: { label: 'Good', color: 'var(--color-emerald-700)', badge: 'bg-emerald-50 text-emerald-700' },
  fair: { label: 'Needs work', color: 'var(--color-amber-800)', badge: 'bg-amber-50 text-amber-800' },
  poor: { label: 'Poor', color: 'var(--color-red-700)', badge: 'bg-red-50 text-red-700' },
  unknown: { label: 'Unavailable', color: 'var(--color-slate-600)', badge: 'bg-slate-100 text-slate-600' },
}

type Tone = keyof typeof ratings

function scoreTone(score: number | null): Tone {
  if (score === null) return 'unknown'
  if (score >= 90) return 'good'
  return score >= 50 ? 'fair' : 'poor'
}

function Status({ tone, children }: { tone: Tone; children?: ReactNode }) {
  const rating = ratings[tone]
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium ${rating.badge}`}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {children ?? rating.label}
    </span>
  )
}

function Score({ label, score }: { label: string; score: number | null }) {
  const tone = scoreTone(score)
  const data = [
    { value: score ?? 0, fill: ratings[tone].color },
    { value: 100 - (score ?? 0), fill: 'var(--color-slate-200)' },
  ]

  return (
    <div className="grid justify-items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2 text-center">
      <div className="relative">
        <div aria-hidden="true">
          <PieChart width={76} height={76} accessibilityLayer={false}>
            <Pie data={data} dataKey="value" innerRadius={30} outerRadius={36}
              startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false} />
          </PieChart>
        </div>
        <p className="absolute inset-0 grid place-items-center text-xl font-semibold tabular-nums">{score ?? '—'}</p>
      </div>
      <p className="text-sm font-medium">{label}</p>
      <Status tone={tone} />
    </div>
  )
}

function Section({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 className="mb-4 flex items-center gap-2 font-semibold">
        <span className="text-emerald-700">{icon}</span>{title}
      </h3>
      {children}
    </section>
  )
}

function CheckError({ error }: { error?: string }) {
  return (
    <p className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
      <CircleAlert className="mt-0.5 shrink-0" size={16} aria-hidden="true" />
      {error || 'No result was available for this check.'}
    </p>
  )
}

export default function Report({ scan }: { scan: Scan }) {
  const { pagespeed, ssl, headers, errors } = scan
  const inp = pagespeed?.vitals.inpFieldMs
  const inpTone = inp == null ? 'unknown' : inp <= 200 ? 'good' : inp <= 500 ? 'fair' : 'poor'

  return (
    <div className="grid gap-4">
      <div>
        <h2 className="text-xl font-semibold">Audit report</h2>
        <p className="my-1 break-all font-medium">{scan.url}</p>
        <p className="text-sm text-slate-600">
          <span className="capitalize">{scan.strategy}</span> · <time dateTime={scan.createdAt}>{formatDate(scan.createdAt)}</time>
        </p>
      </div>

      <Section title="PageSpeed scores" icon={<Gauge size={19} aria-hidden="true" />}>
        {pagespeed ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {scores.map(([key, label]) => <Score key={key} label={label} score={pagespeed.scores[key]} />)}
          </div>
        ) : <CheckError error={errors.pagespeed} />}
      </Section>

      {pagespeed && (
        <Section title="Web vitals" icon={<Activity size={19} aria-hidden="true" />}>
          <dl className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
            {vitals.map(([key, name, label]) => {
              const metric = pagespeed.vitals[key]
              const unit = key === 'cls' ? '' : ' ms'
              const value = metric.displayValue ?? (metric.value === null ? null : `${metric.value}${unit}`)
              return (
                <div className="flex items-start justify-between gap-2 py-2.5" key={key}>
                  <dt><strong className="inline-block w-11">{label}</strong> <span className="block text-slate-600 sm:inline">{name}</span></dt>
                  <dd className="flex shrink-0 flex-col items-end gap-1 tabular-nums sm:flex-row sm:items-center">
                    <span>{value ?? '—'}</span>
                    <Status tone={scoreTone(metric.score === null ? null : metric.score * 100)}>
                      {metric.score === null && value !== null ? 'Unrated' : undefined}
                    </Status>
                  </dd>
                </div>
              )
            })}
            <div className="flex items-start justify-between gap-2 py-2.5">
              <dt><strong className="inline-block w-11">INP</strong> <span className="block text-slate-600 sm:inline">Interaction to Next Paint · CrUX</span></dt>
              <dd className="flex shrink-0 flex-col items-end gap-1 tabular-nums sm:flex-row sm:items-center">
                <span>{inp == null ? '—' : `${inp} ms`}</span><Status tone={inpTone} />
              </dd>
            </div>
          </dl>
        </Section>
      )}

      <Section title="SSL/TLS certificate" icon={<LockKeyhole size={19} aria-hidden="true" />}>
        {ssl ? (
          <>
            <div className="flex items-start justify-between gap-2 text-sm">
              <span className="break-all text-slate-600">{ssl.hostname}:{ssl.port}</span>
              <Status tone={!ssl.valid ? 'poor' : ssl.daysRemaining < 30 ? 'fair' : 'good'}>
                {!ssl.valid ? 'Certificate error' : ssl.daysRemaining < 30 ? 'Expiring soon' : 'Valid'}
              </Status>
            </div>
            <dl className="my-4 grid grid-cols-3 gap-3 text-sm">
              <div><dt className="text-slate-600">Issuer</dt><dd className="mt-1 break-all font-medium">{ssl.issuer ?? 'Unavailable'}</dd></div>
              <div><dt className="text-slate-600">Expires</dt><dd className="mt-1 font-medium"><time dateTime={ssl.expiresAt}>{formatDate(ssl.expiresAt)}</time></dd></div>
              <div><dt className="text-slate-600">Days remaining</dt><dd className="mt-1 font-medium">{Math.max(0, ssl.daysRemaining)}</dd></div>
            </dl>
            {ssl.error && <CheckError error={ssl.error} />}
          </>
        ) : <CheckError error={errors.ssl} />}
      </Section>

      <Section title="HTTP security headers" icon={<ShieldCheck size={19} aria-hidden="true" />}>
        {headers ? (
          <>
            <div className="flex items-start justify-between gap-2 text-sm">
              <span className="break-all text-slate-600">HTTP {headers.status} · {headers.url}</span>
              <Status tone={scoreTone(headers.score)}>{headers.score}/100</Status>
            </div>
            <p className="my-3 text-sm text-slate-600">Score based on header presence.</p>
            <ul className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
              {headers.headers.map(({ name, value, passed }) => (
                <li className="flex items-start justify-between gap-2 py-2.5" key={name}>
                  <div className="min-w-0">
                    <p className="break-all font-medium">{name}</p>
                    {value && <p className="mt-1 break-all text-xs text-slate-600">{value}</p>}
                  </div>
                  <Status tone={passed ? 'good' : 'poor'}>
                    {passed ? 'Present' : value ? 'HTTPS required' : 'Missing'}
                  </Status>
                </li>
              ))}
            </ul>
          </>
        ) : <CheckError error={errors.headers} />}
      </Section>
    </div>
  )
}
