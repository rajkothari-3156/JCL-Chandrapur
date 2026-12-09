'use client'

// Join / log-in card shared by the prediction game and JCL Fantasy.

import { useEffect, useState } from 'react'

export type FanInfo = { name: string; phone: string }

export function useFan() {
  const [fan, setFan] = useState<FanInfo | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    fetch('/api/fans', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setFan(j?.fan || null))
      .catch(() => {})
      .finally(() => setReady(true))
  }, [])
  const logout = async () => {
    await fetch('/api/fans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) })
    setFan(null)
  }
  return { fan, setFan, ready, logout }
}

export function FanGate({ onFan, title = 'Join the game' }: { onFan: (f: FanInfo) => void; title?: string }) {
  const [mode, setMode] = useState<'join' | 'login'>('join')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/fans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: mode, name, phone, pin }),
      })
      const j = await res.json()
      if (!res.ok) {
        setError(j?.error || 'Something went wrong')
        if (res.status === 409 && mode === 'join') setMode('login')
        return
      }
      onFan(j.fan)
    } catch {
      setError('Network error — try again')
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full rounded-lg border border-line bg-surface-2 px-4 py-3 text-lg text-fg placeholder:text-muted focus:border-gold focus:outline-none'
  return (
    <form onSubmit={submit} className="card mx-auto w-full max-w-md space-y-4">
      <div className="font-display text-4xl tracking-display text-fg">{title}</div>
      <div className="grid grid-cols-2 rounded-lg bg-surface-2 p-1 text-sm font-semibold">
        {(['join', 'login'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`rounded-md py-2 ${mode === m ? 'bg-gold text-ink' : 'text-muted hover:text-fg'}`}
          >
            {m === 'join' ? 'New here' : 'I have a PIN'}
          </button>
        ))}
      </div>
      {mode === 'join' && <input className={input} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
      <input className={input} placeholder="Mobile number" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
      <input
        className={`${input} tracking-[0.6em]`}
        placeholder={mode === 'join' ? 'Choose a 4-digit PIN' : '4-digit PIN'}
        inputMode="numeric"
        type="password"
        maxLength={4}
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
      />
      {error && <div className="rounded-md bg-red-500/15 px-3 py-2 text-sm text-red-300">{error}</div>}
      <button disabled={busy} className="w-full rounded-lg bg-gold py-3 text-lg font-bold text-ink hover:bg-gold-soft disabled:opacity-60">
        {busy ? 'Please wait…' : mode === 'join' ? "Let's play" : 'Log in'}
      </button>
      <p className="text-center text-xs text-muted">Your number is only used to identify you for prizes. Remember your PIN — you'll need it for JCL Fantasy too.</p>
    </form>
  )
}
