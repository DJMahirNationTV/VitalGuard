import { lazy, Suspense, useEffect, useState, type FormEvent, type MouseEvent } from 'react'
import { ArrowRight, ArrowUp, CalendarDays, ChevronRight, Clock3, Globe2, LoaderCircle, Monitor, Smartphone } from 'lucide-react'
import { createScan, formatDate, getScan, getScans, type Scan, type Strategy } from './api'
import AuditGuide from './AuditGuide'

const Report = lazy(() => import('./Report'))

const devices = [
  { value: 'mobile', label: 'Mobile', icon: Smartphone },
  { value: 'desktop', label: 'Desktop', icon: Monitor },
] as const

function scanIdFromPath() {
  return window.location.pathname.match(/^\/scans\/([^/]+)\/?$/)?.[1] ?? null
}

type ScanView = {
  id: string
  scan?: Scan
  error?: string
}

function Loading({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-slate-600" role="status">
      <LoaderCircle className="shrink-0 motion-safe:animate-spin" size={16} aria-hidden="true" />
      {children}
    </p>
  )
}

function App() {
  const [url, setUrl] = useState('')
  const [strategy, setStrategy] = useState<Strategy>('mobile')
  const [scanning, setScanning] = useState(false)
  const [scanError, setScanError] = useState('')
  const [scanId, setScanId] = useState(scanIdFromPath)
  const [view, setView] = useState<ScanView | null>(null)
  const [scans, setScans] = useState<Scan[] | null>(null)
  const [historyError, setHistoryError] = useState('')

  useEffect(() => {
    const updatePath = () => setScanId(scanIdFromPath())
    window.addEventListener('popstate', updatePath)
    return () => window.removeEventListener('popstate', updatePath)
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    getScans(controller.signal).then(({ items }) => {
      if (controller.signal.aborted) return

      setScans((current) => {
        const ids = new Set(current?.map((scan) => scan.id))
        return [...(current ?? []), ...items.filter((scan) => !ids.has(scan.id))].slice(0, 20)
      })
    }).catch(() => {
      if (!controller.signal.aborted) setHistoryError('Could not load scan history.')
    })

    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!scanId || view?.id === scanId) return

    const controller = new AbortController()
    getScan(scanId, controller.signal).then((scan) => {
      if (!controller.signal.aborted) setView({ id: scanId, scan })
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setView({ id: scanId, error: error.message })
    })

    return () => controller.abort()
  }, [scanId, view?.id])

  function showScan(id: string) {
    if (scanId !== id) window.history.pushState(null, '', '/scans/' + id)
    setScanId(id)
    const report = document.getElementById('report')
    report?.focus({ preventScroll: true })
    report?.scrollIntoView()
  }

  function openScan(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    showScan(id)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (scanning) return

    const target = url.trim()
    if (!target) {
      setScanError('Enter a website URL.')
      return
    }

    setScanError('')
    setScanning(true)
    try {
      const scan = await createScan(target, strategy)
      setScans((current) => [scan, ...(current ?? [])].slice(0, 20))
      setView({ id: scan.id, scan })
      showScan(scan.id)
    } catch (error) {
      setScanError(error instanceof Error ? error.message : 'Could not run the scan.')
    } finally {
      setScanning(false)
    }
  }

  const report = view?.id === scanId ? view : null

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a className="flex items-center gap-2 text-lg font-semibold" href="/">
            <img className="size-9 rounded-md bg-emerald-50" src="/favicon/android-chrome-192x192.png"
              width="36" height="36" alt="" />
            VitalGuard
          </a>
          <a className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
            href="#history">
            <Clock3 size={16} aria-hidden="true" />
            Scan history
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <section className="grid items-center gap-6 rounded-xl bg-slate-900 p-5 text-white sm:p-8 lg:grid-cols-2"
          aria-labelledby="audit-title">
          <div>
            <h1 id="audit-title" className="text-3xl font-semibold sm:text-4xl">Audit a website</h1>
            <p className="mt-2 text-sm text-slate-300 sm:text-base">Check performance, TLS certificates, and security headers in one scan.</p>

            <form className="mt-5" onSubmit={submit}>
              <label className="block text-sm font-medium" htmlFor="url">Website URL</label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <div className="flex min-w-0 flex-1 items-center gap-2 rounded-md bg-white px-3 text-slate-500
                                focus-within:ring-2 focus-within:ring-emerald-400">
                  <Globe2 className="shrink-0" size={18} aria-hidden="true" />
                  <input id="url" type="text" inputMode="url" autoComplete="url" spellCheck={false}
                    required placeholder="example.com" value={url}
                    className="min-h-11 w-full min-w-0 text-slate-900 outline-none placeholder:text-slate-500"
                    onChange={(event) => setUrl(event.target.value)} />
                </div>
                <button className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-300 px-4
                                   font-semibold text-slate-900 hover:bg-emerald-200 disabled:opacity-70"
                  disabled={scanning}>
                  {scanning ? 'Scanning' : 'Run scan'}
                  {scanning
                    ? <LoaderCircle className="motion-safe:animate-spin" size={18} aria-hidden="true" />
                    : <ArrowRight size={18} aria-hidden="true" />}
                </button>
              </div>

              <fieldset className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-300">
                <legend className="sr-only">PageSpeed device</legend>
                <span aria-hidden="true">PageSpeed device</span>
                <div className="flex rounded-md border border-slate-600 p-0.5">
                  {devices.map(({ value, label, icon: Icon }) => (
                    <label className="cursor-pointer" key={value}>
                      <input className="peer sr-only" type="radio" name="strategy" value={value}
                        checked={strategy === value} onChange={() => setStrategy(value)} />
                      <span className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs peer-checked:bg-slate-700
                                       peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-300">
                        <Icon size={15} aria-hidden="true" /> {label}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {scanning && <p className="mt-2 text-sm text-slate-300" role="status">PageSpeed can take up to 45 seconds.</p>}
              {scanError && <p className="mt-2 text-sm text-red-300" role="alert">{scanError}</p>}
            </form>
          </div>

          <img className="hidden h-64 w-full object-contain lg:block" src="/images/speed_vector.png"
            width="1344" height="756" alt="" />
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div id="report" tabIndex={-1} aria-label={scanId ? 'Audit report' : 'About website audits'}
            className="min-w-0 scroll-mt-4 focus:outline-none lg:col-span-2">
            {!scanId ? <AuditGuide /> : report?.scan ? (
              <Suspense fallback={<Loading>Loading report</Loading>}>
                <Report scan={report.scan} />
              </Suspense>
            ) : (
              <>
                <h2 className="mb-3 text-xl font-semibold">Audit report</h2>
                <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
                  {report?.error ? <p role="alert">{report.error}</p> : <Loading>Loading report</Loading>}
                </div>
              </>
            )}
          </div>

          <aside id="history" className="min-w-0 scroll-mt-4" aria-labelledby="history-title">
            <h2 id="history-title" className="mb-3 flex items-center gap-2 text-xl font-semibold">
              <Clock3 className="text-emerald-700" size={19} aria-hidden="true" /> Scan history
            </h2>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              {historyError && <p className="p-4 text-sm text-slate-600" role="status">{historyError}</p>}
              {scans?.length ? (
                <ul className="divide-y divide-slate-100">
                  {scans.map((scan) => (
                    <li key={scan.id}>
                      <a className="flex items-center gap-3 px-3 py-3 text-sm hover:bg-slate-50
                                    focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-inset
                                    aria-[current=page]:bg-emerald-50"
                        href={'/scans/' + scan.id}
                        aria-current={scanId === scan.id ? 'page' : undefined}
                        onClick={(event) => openScan(event, scan.id)}>
                        <span className="rounded-md bg-emerald-50 p-2 text-emerald-700">
                          {scan.strategy === 'desktop' ? <Monitor size={16} aria-hidden="true" /> : <Smartphone size={16} aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium" title={scan.url}>{scan.url.replace(/^https?:\/\//, '')}</span>
                          <span className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                            <span className="capitalize">{scan.strategy}</span>
                            <time className="inline-flex items-center gap-1" dateTime={scan.createdAt}>
                              <CalendarDays size={12} aria-hidden="true" />
                              {formatDate(scan.createdAt)}
                            </time>
                          </span>
                        </span>
                        <ChevronRight className="shrink-0 text-slate-600" size={16} aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : !historyError && (
                <div className="p-4 text-sm text-slate-600">
                  {scans ? <p>No saved scans yet.</p> : <Loading>Loading history</Loading>}
                </div>
              )}
            </div>

            {!scanId && (
              <section className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 p-4" aria-labelledby="device-title">
                <h2 id="device-title" className="flex items-center gap-2 font-semibold">
                  <Smartphone className="text-emerald-700" size={17} aria-hidden="true" />
                  Mobile or desktop?
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-700">
                  Mobile tests the page like a phone. Desktop tests it like a computer. Use the same setting to compare scans.
                </p>
              </section>
            )}
          </aside>
        </div>
      </main>

      {report?.scan && (
        <footer className="mx-auto max-w-6xl px-4 pb-6 sm:px-6">
          <a href="#audit-title" className="flex items-center justify-end gap-1 border-t border-slate-200 pt-4
                                           text-sm text-slate-600 hover:text-emerald-700">
            <ArrowUp size={14} aria-hidden="true" /> Back to top
          </a>
        </footer>
      )}
    </>
  )
}

export default App
