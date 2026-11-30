'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../../lib/supabase'

export default function LoginPage() {
  const router = useRouter()
  const [nama, setNama] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [pesan, setPesan] = useState('')
  const [loading, setLoading] = useState(false)

  async function masuk(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setPesan('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (error) {
      setPesan('Gagal masuk: ' + error.message)
      return
    }
    router.push('/dashboard')
  }

  async function daftar() {
    setLoading(true)
    setPesan('')
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { nama } },
    })
    setLoading(false)
    if (error) {
      setPesan('Gagal daftar: ' + error.message)
      return
    }
    if (data.session) router.push('/dashboard')
    else setPesan('Akun dibuat. Cek email untuk konfirmasi, lalu masuk.')
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-b from-[#e3f0c4] to-[#f1f7e4] p-4">
      <form
        onSubmit={masuk}
        className="w-full max-w-sm bg-white rounded-2xl border-t-4 border-[#86bc00] shadow-lg p-6 space-y-4"
      >
        <div className="text-center space-y-2">
          <img src="/logo.png" alt="Logo Salurin IZI" className="h-14 w-auto mx-auto" />
          <h1 className="text-2xl font-bold text-[#5a8a00]">Salurin</h1>
          <p className="text-sm text-gray-600">Masuk untuk mengelola ZIS</p>
        </div>
        <label className="block text-sm text-gray-700">
          Nama (untuk daftar baru)
          <input
            className="mt-1 w-full border border-gray-300 rounded-lg p-2 focus:outline-none focus:border-[#86bc00]"
            value={nama}
            onChange={(e) => setNama(e.target.value)}
          />
        </label>
        <label className="block text-sm text-gray-700">
          Email
          <input
            type="email"
            required
            className="mt-1 w-full border border-gray-300 rounded-lg p-2 focus:outline-none focus:border-[#86bc00]"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block text-sm text-gray-700">
          Password (minimal 6 karakter)
          <input
            type="password"
            required
            minLength={6}
            className="mt-1 w-full border border-gray-300 rounded-lg p-2 focus:outline-none focus:border-[#86bc00]"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {pesan && <p className="text-sm text-red-600">{pesan}</p>}
        <button
          disabled={loading}
          className="w-full bg-[#5a8a00] hover:bg-[#4a7400] text-white rounded-lg p-2 font-semibold"
        >
          {loading ? 'Memproses...' : 'Masuk'}
        </button>
        <button
          type="button"
          onClick={daftar}
          disabled={loading}
          className="w-full border border-[#86bc00] text-[#5a8a00] hover:bg-[#f1f7e4] rounded-lg p-2 font-semibold"
        >
          Daftar akun baru
        </button>
      </form>
    </main>
  )
}