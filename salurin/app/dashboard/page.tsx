'use client'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '../../lib/supabase'

type Profil = { id: string; nama: string; peran: string }
type Masuk = {
  id: number
  tanggal: string
  jenis: string
  jumlah: number
  muzakki: { nama: string } | null
  program: { nama: string } | null
}
type Salur = {
  id: number
  tanggal: string
  sumber_dana: string
  penerima: string
  jumlah_orang: number
  jumlah: number
  keterangan: string | null
  status: string
  diajukan_oleh: string | null
  program: { nama: string } | null
}
type Akun = { id: string; nama: string; peran: string }

const JENIS = ['Zakat', 'Infak', 'Sedekah']
const WARNA: Record<string, string> = {
  Zakat: 'bg-emerald-600',
  Infak: 'bg-blue-600',
  Sedekah: 'bg-amber-600',
}
const NAMA_PERAN: Record<string, string> = {
  admin: 'Admin',
  staf: 'Petugas',
  pimpinan: 'Pimpinan',
  muzakki: 'Muzakki',
}
const rupiah = (n: number) => 'Rp ' + new Intl.NumberFormat('id-ID').format(n)
const jumlahDari = (a: { jumlah: number }[]) => a.reduce((t, x) => t + Number(x.jumlah), 0)

function Kotak({ judul, nilai, catatan }: { judul: string; nilai: string; catatan: string }) {
  return (
    <div className="border rounded-xl p-4 bg-white flex-1 min-w-[170px]">
      <p className="text-xs uppercase tracking-wide text-gray-500">{judul}</p>
      <p className="text-xl font-bold mt-1">{nilai}</p>
      <p className="text-xs text-gray-500 mt-1">{catatan}</p>
    </div>
  )
}

export default function BerandaPage() {
  const router = useRouter()
  const [profil, setProfil] = useState<Profil | null>(null)
  const [masuk, setMasuk] = useState<Masuk[]>([])
  const [salur, setSalur] = useState<Salur[]>([])
  const [akun, setAkun] = useState<Akun[]>([])
  const [memuat, setMemuat] = useState(true)
  const [pesan, setPesan] = useState('')

  const muat = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.replace('/login')
      return
    }
    const { data: p } = await supabase
      .from('profiles').select('id, nama, peran').eq('id', user.id).single()
    const pf = p as Profil
    setProfil(pf)
    const { data: m } = await supabase
      .from('penerimaan')
      .select('id, tanggal, jenis, jumlah, muzakki(nama), program(nama)')
      .order('tanggal', { ascending: false })
      .order('id', { ascending: false })
    setMasuk((m ?? []) as unknown as Masuk[])
    const { data: s } = await supabase
      .from('penyaluran')
      .select('id, tanggal, sumber_dana, penerima, jumlah_orang, jumlah, keterangan, status, diajukan_oleh, program(nama)')
      .order('tanggal', { ascending: false })
      .order('id', { ascending: false })
    setSalur((s ?? []) as unknown as Salur[])
    if (pf?.peran === 'admin') {
      const { data: a } = await supabase.from('profiles').select('id, nama, peran').order('peran')
      setAkun((a ?? []) as Akun[])
    }
    setMemuat(false)
  }, [router])

  useEffect(() => {
    muat()
  }, [muat])

  async function setujui(id: number) {
    if (!profil) return
    const { error } = await supabase
      .from('penyaluran')
      .update({
        status: 'Disetujui',
        disetujui_oleh: profil.id,
        disetujui_pada: new Date().toISOString(),
      })
      .eq('id', id)
    setPesan(error ? 'Gagal menyetujui: ' + error.message : 'Penyaluran disetujui.')
    await muat()
  }

  if (memuat || !profil) return <main className="p-6">Memuat...</main>

  const disetujui = salur.filter((x) => x.status === 'Disetujui')
  const menunggu = salur.filter((x) => x.status !== 'Disetujui')
  const totalMasuk = jumlahDari(masuk)
  const totalMenunggu = jumlahDari(menunggu)
  const totalSalur = jumlahDari(disetujui)
  const sisa = totalMasuk - totalMenunggu - totalSalur
  const hariIni = new Date().toISOString().slice(0, 10)
  const peran = profil.peran

  // ---------- Tampilan muzakki ----------
  if (peran === 'muzakki') {
    const perProgram: Record<string, number> = {}
    masuk.forEach((x) => {
      const k = x.program?.nama ?? 'Umum'
      perProgram[k] = (perProgram[k] ?? 0) + Number(x.jumlah)
    })
    return (
      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Halo, {profil.nama}</h1>
          <p className="text-gray-600">Terima kasih atas ZIS Anda. Ini perjalanan dana Anda.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Kotak judul="Total ZIS Anda" nilai={rupiah(totalMasuk)} catatan={`${masuk.length} donasi`} />
          <Kotak judul="Program yang didukung" nilai={String(Object.keys(perProgram).length)} catatan="program tujuan" />
        </div>
        <section className="border rounded-xl p-4 bg-white">
          <h2 className="font-semibold mb-3">Donasi Anda per program</h2>
          {Object.keys(perProgram).length === 0 && <p className="text-gray-500 text-sm">Belum ada donasi.</p>}
          <ul className="space-y-1 text-sm">
            {Object.entries(perProgram).map(([k, v]) => (
              <li key={k} className="flex justify-between"><span>{k}</span><b>{rupiah(v)}</b></li>
            ))}
          </ul>
        </section>
        <section className="border rounded-xl p-4 bg-white">
          <h2 className="font-semibold mb-3">Penyaluran yang sudah disetujui</h2>
          {disetujui.length === 0 && <p className="text-gray-500 text-sm">Belum ada penyaluran.</p>}
          <ul className="divide-y text-sm">
            {disetujui.map((x) => (
              <li key={x.id} className="py-2">
                <div className="flex justify-between">
                  <span><b>{x.program?.nama}</b> · {x.penerima} ({x.jumlah_orang} orang)</span>
                  <b>{rupiah(Number(x.jumlah))}</b>
                </div>
                <p className="text-xs text-gray-500">{x.tanggal} · {x.keterangan ?? '-'}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    )
  }

  // ---------- Tampilan admin, staf, pimpinan ----------
  const saya = menunggu.filter((x) => x.diajukan_oleh === profil.id)
  const hariIniList = masuk.filter((x) => x.tanggal === hariIni)

  return (
    <main className="max-w-5xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Halo, {profil.nama}</h1>
        <p className="text-gray-600">Beranda {NAMA_PERAN[peran] ?? peran}</p>
      </div>

      <section>
        <h2 className="font-semibold mb-2">Perjalanan dana</h2>
        <div className="flex flex-wrap items-stretch gap-2">
          <Kotak judul="Masuk" nilai={rupiah(totalMasuk)} catatan={`${masuk.length} donasi ZIS`} />
          <span className="self-center text-gray-400">→</span>
          <Kotak judul="Menunggu persetujuan" nilai={rupiah(totalMenunggu)} catatan={`${menunggu.length} pengajuan`} />
          <span className="self-center text-gray-400">→</span>
          <Kotak judul="Tersalurkan" nilai={rupiah(totalSalur)} catatan={`${jumlahDari([]) + disetujui.reduce((t, x) => t + x.jumlah_orang, 0)} orang menerima`} />
        </div>
        <p className="text-sm text-gray-600 mt-2">Sisa dana yang belum dialokasikan: <b>{rupiah(sisa)}</b></p>
      </section>

      <section className="border rounded-xl p-4 bg-white">
        <h2 className="font-semibold mb-3">Saldo per jenis dana</h2>
        <div className="space-y-3">
          {JENIS.map((j) => {
            const m = jumlahDari(masuk.filter((x) => x.jenis === j))
            const s = jumlahDari(disetujui.filter((x) => x.sumber_dana === j))
            const pct = m ? Math.round((s / m) * 100) : 0
            return (
              <div key={j}>
                <div className="flex justify-between text-sm">
                  <b>{j}</b>
                  <span className="text-gray-600">masuk {rupiah(m)} · tersalurkan {rupiah(s)} ({pct}%)</span>
                </div>
                <div className="h-2 bg-gray-100 rounded-full mt-1 overflow-hidden">
                  <div className={`h-full ${WARNA[j]}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {peran === 'staf' && (
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="border rounded-xl p-4 bg-white">
            <h2 className="font-semibold mb-2">Hari ini</h2>
            <p className="text-sm">{hariIniList.length} donasi tercatat, total <b>{rupiah(jumlahDari(hariIniList))}</b></p>
            <Link href="/zis" className="inline-block mt-3 bg-emerald-700 text-white rounded-lg px-3 py-1.5 text-sm">Catat ZIS masuk</Link>
          </div>
          <div className="border rounded-xl p-4 bg-white">
            <h2 className="font-semibold mb-2">Pengajuan saya yang menunggu</h2>
            {saya.length === 0 && <p className="text-sm text-gray-500">Tidak ada.</p>}
            <ul className="text-sm space-y-1">
              {saya.map((x) => (
                <li key={x.id}>{x.program?.nama} · {x.penerima} · <b>{rupiah(Number(x.jumlah))}</b></li>
              ))}
            </ul>
            <Link href="/salur" className="inline-block mt-3 border rounded-lg px-3 py-1.5 text-sm">Ajukan penyaluran</Link>
          </div>
        </section>
      )}

      {peran === 'pimpinan' && (
        <section className="border rounded-xl p-4 bg-white">
          <h2 className="font-semibold mb-3">Antrean persetujuan</h2>
          {pesan && <p className="text-sm text-emerald-800 mb-2">{pesan}</p>}
          {menunggu.length === 0 && <p className="text-sm text-gray-500">Tidak ada pengajuan yang menunggu.</p>}
          <ul className="divide-y text-sm">
            {menunggu.map((x) => (
              <li key={x.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p><b>{x.program?.nama}</b> · {x.penerima} ({x.jumlah_orang} orang)</p>
                  <p className="text-xs text-gray-500">{x.tanggal} · sumber {x.sumber_dana} · {x.keterangan ?? '-'}</p>
                </div>
                <div className="flex items-center gap-3">
                  <b>{rupiah(Number(x.jumlah))}</b>
                  <button onClick={() => setujui(x.id)}
                    className="bg-emerald-700 text-white rounded-lg px-3 py-1 text-xs font-semibold">
                    Setujui
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {peran === 'admin' && (
        <section className="border rounded-xl p-4 bg-white">
          <h2 className="font-semibold mb-3">Akun dan peran</h2>
          <ul className="divide-y text-sm">
            {akun.map((a) => (
              <li key={a.id} className="py-2 flex justify-between">
                <span>{a.nama || '(tanpa nama)'}</span>
                <b>{NAMA_PERAN[a.peran] ?? a.peran}</b>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}