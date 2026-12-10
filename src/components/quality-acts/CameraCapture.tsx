'use client'

/**
 * A camera button: on a phone it opens the camera app (the photo comes straight back), on a computer
 * a window with the webcam's live picture and a shutter. When no camera can be used, a file is chosen.
 */
import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Loader2, RotateCcw, Check, X } from 'lucide-react'
import { useLanguage } from '@/components/providers/LanguageProvider'

export default function CameraCapture({
  onCapture,
  busy = false,
  disabled = false,
  compact = false,
}: {
  onCapture: (file: File) => Promise<void> | void
  busy?: boolean
  disabled?: boolean
  compact?: boolean
}) {
  const { formatDual } = useLanguage()
  const input = useRef<HTMLInputElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [shot, setShot] = useState<{ file: File; url: string } | null>(null)

  const stop = () => {
    stream?.getTracks().forEach((t) => t.stop())
    setStream(null)
    if (shot) URL.revokeObjectURL(shot.url)
    setShot(null)
  }
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream])
  useEffect(() => {
    if (video.current && stream) video.current.srcObject = stream
  }, [stream, shot])

  const open = async (e: React.MouseEvent) => {
    e.stopPropagation()
    const phone = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
    if (phone || !navigator.mediaDevices?.getUserMedia) return input.current?.click()
    try {
      setStream(await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false }))
    } catch {
      input.current?.click() // no camera or no permission: choose a file
    }
  }

  const snap = () => {
    const v = video.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    c.toBlob(
      (b) => {
        if (!b) return
        const file = new File([b], `akt-${Date.now()}.jpg`, { type: 'image/jpeg' })
        setShot({ file, url: URL.createObjectURL(b) })
      },
      'image/jpeg',
      0.9
    )
  }

  const save = async () => {
    if (!shot) return
    await onCapture(shot.file)
    stop()
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onClick={(e) => e.stopPropagation()}
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) await onCapture(f)
        }}
      />
      <button
        type="button"
        disabled={disabled || busy}
        onClick={open}
        title={formatDual('Rasmga olish', 'Сфотографировать', 'Take a photo')}
        className={
          compact
            ? 'inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-emerald-400 hover:text-emerald-600 disabled:opacity-40 dark:border-dark-700'
            : 'inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-40 dark:bg-white dark:text-slate-900'
        }
      >
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
        {!compact && formatDual('Rasmga olish', 'Сфотографировать', 'Take a photo')}
      </button>

      {stream &&
        createPortal(
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-4" onClick={(e) => e.stopPropagation()}>
            <div className="w-full max-w-3xl overflow-hidden rounded-2xl bg-black">
              {shot ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shot.url} alt="" className="max-h-[70vh] w-full object-contain" />
              ) : (
                <video ref={video} autoPlay playsInline muted className="max-h-[70vh] w-full object-contain" />
              )}
              <div className="flex items-center justify-center gap-3 bg-slate-900 p-3">
                <button type="button" onClick={stop} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20">
                  <X size={16} /> {formatDual('Bekor', 'Отмена', 'Cancel')}
                </button>
                {shot ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(shot.url)
                        setShot(null)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20"
                    >
                      <RotateCcw size={16} /> {formatDual('Qayta olish', 'Переснять', 'Retake')}
                    </button>
                    <button type="button" disabled={busy} onClick={save} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-400 disabled:opacity-60">
                      {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {formatDual('Saqlash', 'Сохранить', 'Save')}
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={snap} className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-white/20 hover:bg-white/40" title={formatDual('Suratga olish', 'Снять', 'Shoot')}>
                    <Camera size={22} className="text-white" />
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
