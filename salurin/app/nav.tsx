'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { supabase } from '../lib/supabase'

type Profil = { nama: string; peran: string }

const SEMUA = [
  { href: '/dashboard', label: 'Beranda' },
  { href: '/zis', label: 'ZIS masuk' },
  { href: '/salur', label: 'Penyaluran' },
]
const MENU: Record<string, { href: string; label: string }[]> = {
  admin: SEMUA,
  staf: SEMUA,
  pimpinan: SEMUA,
  muzakki: [{ href: '/dashboard', label: 'Beranda' }],
}
const NAMA_PERAN: Record<string, string> = {
  admin: 'Admin',
  staf: 'Petugas',
  pimpinan: 'Pimpinan',
  muzakki: 'Muzakki',
}

export default function Nav() {
  const pathname = usePathname()
  const router = useRouter()
  const [profil, setProfil] = useState<Profil | null>(null)

  useEffect(() => {
    async function muat() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        setProfil(null)
        return
      }
      const { data } = await supabase
        .from('profiles').select('nama, peran').eq('id', user.id).single()
      setProfil(data as Profil | null)
    }
    muat()
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      setTimeout(muat, 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  async function keluar() {
    await supabase.auth.signOut()
    setProfil(null)
    router.replace('/login')
  }

  if (pathname === '/login' || !profil) return null

  const menu = MENU[profil.peran] ?? MENU.muzakki

  return (
    <header className="border-b bg-white">
      <div className="max-w-5xl mx-auto px-6 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="text-lg font-bold text-emerald-800">Salurin</span>
        <nav className="flex gap-1 flex-1">
          {menu.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                pathname.startsWith(m.href)
                  ? 'bg-emerald-700 text-white'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {m.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-gray-600">
            {profil.nama} · <b>{NAMA_PERAN[profil.peran] ?? profil.peran}</b>
          </span>
          <button onClick={keluar} className="border rounded-lg px-3 py-1">Keluar</button>
        </div>
      </div>
    </header>
  )
}