'use client'

import React, { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Database, Loader2, PlugZap, RefreshCw } from 'lucide-react'
import { useLanguage } from '@/components/providers/LanguageProvider'

interface Status {
  configured: boolean
  url: string | null
  user: string | null
  cfAccess: boolean
  entities: string[]
  mirrored: { entity: string; count: number; lastSync: string | null }[]
  runs: { id: number; entity: string; trigger: string; startedAt: string; finishedAt: string | null; fetched: number; created: number; updated: number; error: string | null }[]
}

const fmt = (d: string | null) => (d ? new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')

/** Settings → General: is 1C reachable, what it publishes, what we have copied, sync now. */
export default function OneCPanel() {
  const { formatDual } = useLanguage()
  const [status, setStatus] = useState<Status | null>(null)
  const [ping, setPing] = useState<any>(null)
  const [busy, setBusy] = useState<'ping' | 'sync' | null>(null)

  const load = () => fetch('/api/integrations/1c/status', { cache: 'no-store' }).then((r) => r.json()).then(setStatus).catch(() => {})
  useEffect(() => { load() }, [])

  const doPing = async () => {
    setBusy('ping')
    try {
      const r = await fetch('/api/integrations/1c/ping', { cache: 'no-store' })
      setPing(await r.json())
    } catch {
      setPing({ ok: false, error: formatDual("Server bilan aloqa yo'q", 'Нет связи с сервером', 'No connection') })
    } finally {
      setBusy(null)
    }
  }
  const doSync = async () => {
    setBusy('sync')
    try {
      const r = await fetch('/api/integrations/1c/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const d = await r.json()
      if (!r.ok) toast.error(d.error || 'Xato')
      else if (d.ok) toast.success(formatDual('1C dan olindi', 'Получено из 1С', 'Synced from 1C'))
      else toast.warning(formatDual("Ba'zi obyektlar olinmadi — pastda sababi", 'Часть объектов не получена — причина ниже', 'Some objects failed — see below'))
    } catch {
      toast.error(formatDual("Server bilan aloqa yo'q", 'Нет связи с сервером', 'No connection'))
    } finally {
      setBusy(null)
      load()
    }
  }

  return (
    <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-3xl p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-dark-750 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900">
            <Database size={20} />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">{formatDual('1C ulanishi (OData)', 'Подключение 1С (OData)', '1C connection (OData)')}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 break-all">
              {status?.url || 'ONEC_ODATA_URL —'} · {status?.user || '—'}
              {status?.cfAccess ? ' · Cloudflare Access ✓' : ''}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={doPing} disabled={!!busy || !status?.configured} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-dark-700 px-3 py-2 text-xs font-bold disabled:opacity-50 hover:bg-slate-50 dark:hover:bg-dark-800">
            {busy === 'ping' ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />}
            {formatDual('Tekshirish', 'Проверить', 'Test')}
          </button>
          <button type="button" onClick={doSync} disabled={!!busy || !status?.configured} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3 py-2 text-xs font-bold disabled:opacity-50 hover:bg-emerald-700">
            {busy === 'sync' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            {formatDual('Hozir olish', 'Получить сейчас', 'Sync now')}
          </button>
        </div>
      </div>

      {status && !status.configured && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3 text-xs text-amber-800 dark:text-amber-200">
          {formatDual(
            "Sozlanmagan: Vercel → Settings → Environment Variables ga ONEC_ODATA_URL, ONEC_ODATA_USER, ONEC_ODATA_PASSWORD qo'ying va qayta deploy qiling.",
            'Не настроено: добавьте ONEC_ODATA_URL, ONEC_ODATA_USER, ONEC_ODATA_PASSWORD в Vercel → Settings → Environment Variables и сделайте redeploy.',
            'Not configured: add ONEC_ODATA_URL, ONEC_ODATA_USER, ONEC_ODATA_PASSWORD in Vercel and redeploy.'
          )}
        </div>
      )}

      {ping && (
        <div className={`rounded-xl border p-3 text-xs ${ping.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-900 dark:text-emerald-200' : 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/30 dark:border-red-900 dark:text-red-200'}`}>
          {ping.ok ? (
            <div className="space-y-1">
              <div className="font-bold">✓ {formatDual('1C javob berdi', '1С ответила', '1C answered')} · {ping.ms} ms · {ping.count} {formatDual('obyekt ochiq', 'объектов открыто', 'objects published')}</div>
              {[['Spravochniklar', ping.catalogs], ['Hujjatlar', ping.documents], ['Registrlar', ping.registers]].map(([label, list]: any) => (
                <div key={label}><span className="font-semibold">{label}:</span> {list?.length ? list.join(', ') : '—'}</div>
              ))}
            </div>
          ) : (
            <div><span className="font-bold">✗</span> {ping.error}</div>
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <div className="text-[11px] font-black uppercase tracking-wide text-slate-400 mb-1.5">{formatDual("Bazamizga olingan", 'Скопировано к нам', 'Copied to our database')}</div>
          <table className="w-full text-xs">
            <tbody>
              {(status?.entities || []).map((e) => {
                const m = status?.mirrored.find((x) => x.entity === e)
                return (
                  <tr key={e} className="border-b border-slate-100 dark:border-dark-800">
                    <td className="py-1.5 font-semibold text-slate-700 dark:text-slate-200">{e}</td>
                    <td className="py-1.5 text-right tabular-nums">{m ? m.count.toLocaleString('ru-RU') : '—'}</td>
                    <td className="py-1.5 text-right text-slate-400">{fmt(m?.lastSync ?? null)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div>
          <div className="text-[11px] font-black uppercase tracking-wide text-slate-400 mb-1.5">{formatDual('Oxirgi olishlar', 'Последние синхронизации', 'Last syncs')}</div>
          {status?.runs.length ? (
            <ul className="space-y-1 text-xs">
              {status.runs.map((r) => (
                <li key={r.id} className="flex flex-wrap gap-x-2">
                  <span className="text-slate-400">{fmt(r.startedAt)}</span>
                  <span className="font-semibold">{r.entity}</span>
                  <span className="text-slate-400">{r.trigger === 'cron' ? 'avto' : "qo'lda"}</span>
                  {r.error ? (
                    <span className="text-red-600 dark:text-red-400">{r.error}</span>
                  ) : r.finishedAt ? (
                    <span className="text-emerald-700 dark:text-emerald-400">+{r.created} / ↻{r.updated}</span>
                  ) : (
                    <span className="text-slate-400">…</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-xs text-slate-400">{formatDual("Hali olinmagan. Har kecha 02:00 da o'zi oladi.", 'Ещё не было. Каждую ночь в 02:00 автоматически.', 'None yet. Runs nightly at 02:00.')}</div>
          )}
        </div>
      </div>
    </div>
  )
}
