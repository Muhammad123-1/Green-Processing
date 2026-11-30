'use client'

import React, { useState, useEffect } from 'react'
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  Filter,
  RefreshCw,
  Search,
  ShieldAlert,
  ArrowRight,
  FileText,
  HelpCircle,
  Database,
  Layers,
  ChevronRight,
  Info
} from 'lucide-react'
import { ReconciliationIssue, ReconciliationStatus } from '@/lib/ledger/types'

export default function ReconciliationCenter() {
  const [issues, setIssues] = useState<ReconciliationIssue[]>([])
  const [loading, setLoading] = useState(true)
  const [filterType, setFilterType] = useState<string>('ALL')
  const [filterStatus, setFilterStatus] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedIssue, setSelectedIssue] = useState<ReconciliationIssue | null>(null)
  const [resolutionNote, setResolutionNote] = useState('')
  const [updating, setUpdating] = useState(false)

  const fetchIssues = async () => {
    try {
      setLoading(true)
      const res = await fetch('/api/admin/reconciliation')
      if (res.ok) {
        const data = await res.json()
        setIssues(data.issues || [])
      }
    } catch (err) {
      console.error('Failed to load reconciliation issues:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchIssues()
  }, [])

  const handleUpdateStatus = async (issueId: string, newStatus: ReconciliationStatus) => {
    try {
      setUpdating(true)
      const res = await fetch('/api/admin/reconciliation', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issueId,
          status: newStatus,
          resolutionNotes: resolutionNote || undefined,
          resolvedBy: 'Admin (Auditor)'
        })
      })
      if (res.ok) {
        await fetchIssues()
        setSelectedIssue(null)
        setResolutionNote('')
      }
    } catch (err) {
      console.error('Failed to update issue status:', err)
    } finally {
      setUpdating(false)
    }
  }

  const filteredIssues = issues.filter(item => {
    if (filterType !== 'ALL' && item.issueType !== filterType) return false
    if (filterStatus !== 'ALL' && item.status !== filterStatus) return false
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      return (
        item.productName.toLowerCase().includes(q) ||
        item.sourceDocId.toLowerCase().includes(q) ||
        (item.actNumber && item.actNumber.toLowerCase().includes(q)) ||
        item.evidence.toLowerCase().includes(q)
      )
    }
    return true
  })

  const cabbageTotal = issues
    .filter(i => i.canonicalProductId === 'cabbage' && i.discrepancy !== null)
    .reduce((sum, i) => sum + (i.discrepancy || 0), 0)

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-4 sm:p-6 animate-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 p-6 rounded-3xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-500 mb-1">
            <ShieldAlert size={16} />
            <span>ERP Inventory · Data Governance Center</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            Ma'lumotlar Tafovutlari va Reconciliation Markazi
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-3xl">
            Tarixiy yozuvlardagi izohlanmagan tafovutlar, takroriy kirimlar va noaniq mahsulot bog'lanishlarini ko'rib chiqish moduli.
            Bu yerda sun'iy tuzatma qilinmaydi — har bir tafovut audit dalili sifatida saqlanadi.
          </p>
        </div>

        <button
          onClick={fetchIssues}
          className="flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-750 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-dark-700 transition"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>Yangilash</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-dark-900 border border-rose-200 dark:border-rose-900/40 p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-rose-600 dark:text-rose-400 mb-2">
            <span>Oq Karam Tafovuti</span>
            <AlertOctagon size={16} />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {cabbageTotal.toFixed(1)} <span className="text-xs font-semibold text-slate-500">kg</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">12 ta ShopExpense kunlik hisobotida</p>
        </div>

        <div className="bg-white dark:bg-dark-900 border border-amber-200 dark:border-amber-900/40 p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-amber-600 dark:text-amber-400 mb-2">
            <span>Ochiq Muammolar (OPEN)</span>
            <Clock size={16} />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {issues.filter(i => i.status === 'OPEN').length} <span className="text-xs font-semibold text-slate-500">ta</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Biznes tasdig'i kutilmoqda</p>
        </div>

        <div className="bg-white dark:bg-dark-900 border border-blue-200 dark:border-blue-900/40 p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-blue-600 dark:text-blue-400 mb-2">
            <span>Ko'rib Chiqilmoqda</span>
            <HelpCircle size={16} />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {issues.filter(i => i.status === 'UNDER_REVIEW').length} <span className="text-xs font-semibold text-slate-500">ta</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Auditor tahlil jarayonida</p>
        </div>

        <div className="bg-white dark:bg-dark-900 border border-emerald-200 dark:border-emerald-900/40 p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-600 dark:text-emerald-400 mb-2">
            <span>Tasdiqlangan / Hal Qilingan</span>
            <CheckCircle2 size={16} />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {issues.filter(i => i.status === 'VERIFIED' || i.status === 'RESOLVED').length} <span className="text-xs font-semibold text-slate-500">ta</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Hujjat bilan asoslangan</p>
        </div>
      </div>

      {/* Governance Banner */}
      <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 flex items-start gap-3">
        <Info size={18} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          <b>Qat'iy Qoida:</b> Tizimda qoldiqni majburan tenglashtiruvchi avtomatik «adjustment» yoki sun'iy chiqim yaratilishi man etilgan.
          Har bir tafovut mas'ul ombor mudiri, texnolog yoki bosh hisobchi tomonidan asoslantiruvchi akt ilova qilingandagina hal etiladi.
        </div>
      </div>

      {/* Filters and Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 p-4 rounded-2xl">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setFilterType('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${filterType === 'ALL' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 dark:bg-dark-800 text-slate-600 dark:text-slate-400'}`}
          >
            Barchasi ({issues.length})
          </button>
          <button
            onClick={() => setFilterType('UNEXPLAINED_GAP')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${filterType === 'UNEXPLAINED_GAP' ? 'bg-rose-600 text-white' : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'}`}
          >
            Oq Karam Tafovutlari (12)
          </button>
          <button
            onClick={() => setFilterType('DUPLICATE_CANDIDATE')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${filterType === 'DUPLICATE_CANDIDATE' ? 'bg-amber-600 text-white' : 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'}`}
          >
            Takroriy Kirimlar
          </button>
          <button
            onClick={() => setFilterType('MISSING_OPENING')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${filterType === 'MISSING_OPENING' ? 'bg-blue-600 text-white' : 'bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'}`}
          >
            Boshlang'ich Qoldiqlar
          </button>
          <button
            onClick={() => setFilterType('AMBIGUOUS_PRODUCT')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${filterType === 'AMBIGUOUS_PRODUCT' ? 'bg-purple-600 text-white' : 'bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300'}`}
          >
            Mahsulot Noaniqliklari
          </button>
        </div>

        <div className="relative min-w-[240px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="ID, mahsulot yoki dalil bo'yicha qidirish..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 dark:bg-dark-800 border border-slate-200 dark:border-dark-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Issues Table */}
      <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-750 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-dark-800/60 border-b border-slate-200 dark:border-dark-750 text-slate-500 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Turi & ID</th>
                <th className="py-3 px-4">Sana</th>
                <th className="py-3 px-4">Mahsulot</th>
                <th className="py-3 px-4 text-right">Tafovut</th>
                <th className="py-3 px-4">Dalil & Manba Hujjati</th>
                <th className="py-3 px-4">Mas'ul</th>
                <th className="py-3 px-4 text-center">Holat</th>
                <th className="py-3 px-4 text-right">Amal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-dark-800 font-medium">
              {filteredIssues.map(item => (
                <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-dark-800/40 transition">
                  <td className="py-3 px-4">
                    <span className="font-mono font-bold text-slate-900 dark:text-white block">
                      {item.id}
                    </span>
                    <span className="text-[10px] text-slate-400 uppercase">
                      {item.sourceDocType}:{item.sourceDocId}
                    </span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                    {item.date}
                  </td>
                  <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                    {item.productName}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-black text-rose-600 dark:text-rose-400 whitespace-nowrap">
                    {item.discrepancy !== null ? `+${item.discrepancy} kg` : '—'}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate" title={item.evidence}>
                    {item.evidence}
                  </td>
                  <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                    {item.responsiblePerson || '—'}
                  </td>
                  <td className="py-3 px-4 text-center whitespace-nowrap">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      item.status === 'OPEN'
                        ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                        : item.status === 'UNDER_REVIEW'
                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    }`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      onClick={() => {
                        setSelectedIssue(item)
                        setResolutionNote(item.resolutionNotes || '')
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-dark-800 dark:hover:bg-dark-750 text-slate-700 dark:text-slate-300 font-bold transition"
                    >
                      Batafsil
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Resolution Drawer / Modal */}
      {selectedIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-dark-900 border border-slate-200 dark:border-dark-700 rounded-3xl p-6 max-w-xl w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-dark-800 pb-3">
              <div>
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">{selectedIssue.id}</span>
                <h3 className="font-black text-slate-900 dark:text-white text-base mt-0.5">
                  {selectedIssue.productName} — Tafovut Tahlili
                </h3>
              </div>
              <span className="text-xs font-mono font-bold px-2 py-1 rounded-lg bg-slate-100 dark:bg-dark-800">
                {selectedIssue.date}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-dark-800 space-y-1">
                <div className="flex justify-between text-slate-500">
                  <span>Hujjat turi:</span>
                  <b className="text-slate-800 dark:text-slate-200">{selectedIssue.sourceDocType} #{selectedIssue.sourceDocId}</b>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Yozilgan qiymat:</span>
                  <b className="text-slate-800 dark:text-slate-200">{selectedIssue.recordedValue || '—'}</b>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Kutilgan formula:</span>
                  <b className="text-slate-800 dark:text-slate-200">{selectedIssue.expectedValue || '—'}</b>
                </div>
                {selectedIssue.discrepancy !== null && (
                  <div className="flex justify-between text-rose-600 dark:text-rose-400 font-bold">
                    <span>Hisoblanmagan farq:</span>
                    <span>+{selectedIssue.discrepancy} kg</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Audit Dalili va Izoh:</label>
                <p className="p-3 rounded-xl bg-slate-50 dark:bg-dark-800 text-slate-700 dark:text-slate-300 text-xs">
                  {selectedIssue.evidence}
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Reconciliation Xulosasi & Tasdiqlovchi Hujjat Raqami:
                </label>
                <textarea
                  value={resolutionNote}
                  onChange={e => setResolutionNote(e.target.value)}
                  placeholder="Masalan: 2026-07-22 sanasida sex sarfidan ortib qolgan xomashyo dalolatnomasi №41 bilan tasdiqlandi..."
                  className="w-full h-20 p-3 rounded-xl border border-slate-200 dark:border-dark-700 bg-white dark:bg-dark-800 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-dark-800">
              <button
                onClick={() => setSelectedIssue(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-100 dark:bg-dark-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition"
              >
                Yopish
              </button>

              <div className="flex items-center gap-2">
                <button
                  disabled={updating}
                  onClick={() => handleUpdateStatus(selectedIssue.id, 'UNDER_REVIEW')}
                  className="px-3 py-2 text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-600 text-white transition disabled:opacity-50"
                >
                  Ko'rib chiqilmoqda
                </button>
                <button
                  disabled={updating}
                  onClick={() => handleUpdateStatus(selectedIssue.id, 'VERIFIED')}
                  className="px-3 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition disabled:opacity-50"
                >
                  Tasdiqlash
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
