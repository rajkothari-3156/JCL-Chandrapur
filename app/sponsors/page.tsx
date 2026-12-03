import { redirect } from 'next/navigation'

// Sponsors are hidden until the new sponsor list is ready.
// Previous sponsor page is in git history (commit 0e19907 and earlier).
export default function SponsorsPage() {
  redirect('/')
}
