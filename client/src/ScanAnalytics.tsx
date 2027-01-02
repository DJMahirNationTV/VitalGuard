import { useEffect, useState } from 'react'
import { Equal, LoaderCircle, TrendingDown, TrendingUp } from 'lucide-react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDate, getScanAnalytics, type AnalyticsResult, type ScoreTrend } from './api'

const directions = {
  improving: { icon: TrendingUp, label: 'Improving', color: 'text-emerald-700' },
  declining: { icon: TrendingDown, label: 'Declining', color: 'text-red-700' },
  stable: { icon: Equal, label: 'Steady', color: 'text-slate-600' },
}

function Trend({ label, trend }: { label: string, trend: ScoreTrend | null }) {
  const direction = trend?.direction ? directions[trend.direction] : null
  const Icon = direction?.icon
  const change = trend?.change

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <dt className="text-sm font-medium">{label}</dt>
      <dd>
        <p className="mt-1 text-lg font-semibold tabular-nums">{trend ? `${trend.latest}/100` : 'No score'}</p>
        {direction && Icon && (
          <p className={`mt-1 flex items-center gap-1 text-sm ${direction.color}`}>
            <Icon size={15} aria-hidden="true" /> {direction.label}
          </p>
        )}
        {change != null && (
          <p className="mt-1 text-xs text-slate-600">
            {change === 0 ? 'Same as the first score shown' : `${Math.abs(change)} points ${change > 0 ? 'up' : 'down'} since the first score shown`}
          </p>
        )}
      </dd>
    </div>
  )
}

export default function ScanAnalytics({ id }: { id: string }) {
  const [analytics, setAnalytics] = useState<AnalyticsResult | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    getScanAnalytics(id, controller.signal).then((data) => {
      if (!controller.signal.aborted) setAnalytics(data)
    }).catch(() => {
      if (!controller.signal.aborted) setError('Could not load scan trends.')
    })
    return () => controller.abort()
  }, [id])

  if (error) return <p className="text-sm text-slate-600" role="status">{error}</p>
  if (!analytics) return (
    <p className="flex items-center gap-2 text-sm text-slate-600" role="status">
      <LoaderCircle className="motion-safe:animate-spin" size={16} aria-hidden="true" /> Loading scan trends
    </p>
  )
  if (!analytics.points.length) return <p className="text-sm text-slate-600">No saved scores for this URL and device.</p>

  return (
    <>
      <p className="mb-3 text-sm text-slate-600">Recent scores from saved scans of this URL on the same device.</p>
      <dl className="grid gap-2 sm:grid-cols-2">
        <Trend label="SEO" trend={analytics.seo} />
        <Trend label="Performance" trend={analytics.performance} />
      </dl>
      {analytics.seo?.direction || analytics.performance?.direction ? (
        <div className="mt-4 h-56 min-w-0 text-xs">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart data={analytics.points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--color-slate-200)" />
              <XAxis dataKey="date" tickFormatter={formatDate} minTickGap={24} />
              <YAxis domain={[0, 100]} width={32} />
              <Tooltip labelFormatter={(date) => new Date(String(date)).toLocaleString()} />
              <Legend />
              {analytics.seo && <Line name="SEO" dataKey="seo" stroke="var(--color-emerald-700)" strokeWidth={2} isAnimationActive={false} />}
              {analytics.performance && <Line className="stroke-sky-700" name="Performance" dataKey="performance" stroke="var(--color-sky-700)" strokeWidth={2} isAnimationActive={false} />}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-600">Run another scan with the same device to see changes.</p>
      )}
    </>
  )
}
