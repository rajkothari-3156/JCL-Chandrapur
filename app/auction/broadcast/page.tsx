import { redirect } from 'next/navigation'

// The broadcast scene now lives at /auction/obs.
export default function BroadcastRedirect() {
  redirect('/auction/obs')
}
