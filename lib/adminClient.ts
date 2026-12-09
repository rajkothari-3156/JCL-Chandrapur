// Browser helpers for the auction admin login (the check itself happens on the server).

export async function adminStatus(): Promise<boolean> {
  try {
    const j = await (await fetch('/api/auction/login', { cache: 'no-store' })).json()
    return !!j?.admin
  } catch {
    return false
  }
}

export async function adminLogin(user: string, pass: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/auction/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user, pass }) })
    const j = await res.json().catch(() => ({}))
    return res.ok ? { ok: true } : { ok: false, error: j?.error || 'Login failed' }
  } catch {
    return { ok: false, error: 'Network error' }
  }
}

export async function adminLogout() {
  await fetch('/api/auction/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) }).catch(() => {})
}
