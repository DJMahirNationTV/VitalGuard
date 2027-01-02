export type Strategy = 'mobile' | 'desktop'

export interface Metric {
  value: number | null
  displayValue: string | null
  score: number | null
}

interface PageSpeed {
  scores: {
    performance: number | null
    accessibility: number | null
    bestPractices: number | null
    seo: number | null
  }
  vitals: {
    lcp: Metric
    cls: Metric
    fcp: Metric
    tbt: Metric
    ttfb: Metric
    inpFieldMs: number | null
  }
}

interface Ssl {
  hostname: string
  port: number
  issuer: string | null
  expiresAt: string
  daysRemaining: number
  valid: boolean
  error: string | null
}

interface SecurityHeaders {
  url: string
  status: number
  score: number
  headers: {
    name: string
    value: string | null
    passed: boolean
  }[]
}

export interface SchemaResult {
  blocks: number
  types: string[]
  typeCount: number
  issues: {
    severity: 'error' | 'warning'
    message: string
  }[]
  issueCount: number
}

export interface SitemapResult {
  url: string
  status: 'sitemap' | 'index' | 'missing' | 'invalid' | 'unavailable'
  entries: number
  issues: string[]
  issueCount: number
}

export interface ImageAudit {
  total: number
  checked: number
  missingAlt: number
  issues: {
    source: string
    severity: 'error' | 'warning'
    message: string
  }[]
  issueCount: number
}

export interface MetaDraft {
  title: string
  description: string
  canonical: string
  image: string
}

export interface SeoResult {
  title: string | null
  description: string | null
  canonical: string | null
  robots: string[]
  issues: string[]
  schema?: SchemaResult
  sitemap?: SitemapResult
  images?: ImageAudit
  metaDraft?: MetaDraft
}

export interface Scan {
  id: string
  url: string
  strategy: Strategy
  createdAt: string
  pagespeed: PageSpeed | null
  ssl: Ssl | null
  headers: SecurityHeaders | null
  seo?: SeoResult | null
  errors: Partial<Record<'pagespeed' | 'ssl' | 'headers' | 'seo', string>>
}

export interface ScoreTrend {
  latest: number
  direction: 'improving' | 'declining' | 'stable' | null
  change: number | null
}

export interface AnalyticsResult {
  points: {
    date: string
    seo: number | null
    performance: number | null
  }[]
  seo: ScoreTrend | null
  performance: ScoreTrend | null
}

interface ApiError {
  details?: string[]
  error?: string
  message?: string
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api/scans' + path, options)

  if (!response.ok) {
    const data = await response.json().catch(() => null) as ApiError | null
    throw new Error(data?.details?.[0] || data?.message || data?.error || 'The request failed. Try again.')
  }

  return response.json()
}

export function createScan(url: string, strategy: Strategy) {
  return request<Scan>('', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, strategy }),
  })
}

export function getScans(signal: AbortSignal) {
  return request<{ items: Scan[] }>('', { signal })
}

export function getScan(id: string, signal: AbortSignal) {
  return request<Scan>('/' + encodeURIComponent(id), { signal })
}

export function getScanAnalytics(id: string, signal: AbortSignal) {
  return request<AnalyticsResult>('/' + encodeURIComponent(id) + '/analytics', { signal })
}

export function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}
