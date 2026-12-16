'use client'
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

type Row = Record<string, any>

// Persentase bagian amil (kebijakan lembaga, bisa diubah di halaman)
const AMIL_ZAKAT = 12.5
const AMIL_INFAK = 12.5

// Nama kolom dicari dari beberapa kemungkinan supaya cocok dengan tabelmu
const pick = (r: Row, names: string[]) => {
  for (const n of names) if (r[n] !== undefined && r[n] !== null) return r[n]
  return undefined
}
const d10 = (v: any) => (v ? String(v).slice(0, 10) : '')
const jml = (r: Row) => Number(pick(r, ['jumlah', 'nominal', 'total'])) || 0
const tglMasuk = (r: Row) => d10(pick(r, ['tanggal', 'tgl', 'tanggal_terima', 'created_at']))
const jenisMasuk = (r: Row) => String(pick(r, ['jenis', 'jenis_dana']) ?? '').toLowerCase()
const sumberSalur = (r: Row) => String(pick(r, ['sumber_dana', 'sumber', 'jenis', 'jenis_dana']) ?? '').toLowerCase()
const disetujui = (r: Row) => String(r.status ?? '').toLowerCase() === 'disetujui'
const tglSetuju = (r: Row) => d10(pick(r, ['disetujui_pada', 'tanggal_disetujui']))

const rp = (n: number) => 'Rp ' + Math.round(Math.abs(n)).toLocaleString('id-ID')
const P = (n: number) => (n < 0 ? '(' + rp(n) + ')' : rp(n))
const tglID = (d: string) => (d ? d.split('-').reverse().join('/') : '-')

function hariSebelum(d: string) {
  const t = new Date(d + 'T00:00:00Z')
  t.setUTCDate(t.getUTCDate() - 1)
  return t.toISOString().slice(0, 10)
}

export default function LaporanPage() {
  const [peran, setPeran] = useState('')
  const [masuk, setMasuk] = useState<Row[]>([])
  const [salur, setSalur] = useState<Row[]>([])
  const [beban, setBeban] = useState<Row[]>([])
  const [info, setInfo] = useState('')
  const [bebanAda, setBebanAda] = useState(true)
  const [loading, setLoading] = useState(true)
  const [dari, setDari] = useState('')
  const [sampai, setSampai] = useState('')
  const [pz, setPz] = useState(AMIL_ZAKAT)
  const [pi, setPi] = useState(AMIL_INFAK)
  const [fTgl, setFTgl] = useState('') // DIPERBAIKI: awalnya kosong, diisi tanggal hari ini setelah halaman termuat
  const [fKet, setFKet] = useState('')
  const [fJml, setFJml] = useState('')

  async function muat() {
    const { data: u } = await supabase.auth.getUser()
    const user = u.user
    if (!user) {
      setInfo('Silakan login dulu.')
      setLoading(false)
      return
    }
    const prof = await supabase.from('profiles').select('peran').eq('id', user.id).single()
    setPeran(prof.data?.peran ?? '')
    const [a, b, c] = await Promise.all([
      supabase.from('penerimaan').select('*'),
      supabase.from('penyaluran').select('*'),
      supabase.from('beban_amil').select('*'),
    ])
    const pesan: string[] = []
    if (a.error) pesan.push('Gagal membaca penerimaan: ' + a.error.message)
    if (b.error) pesan.push('Gagal membaca penyaluran: ' + b.error.message)
    const m = (a.data ?? []) as Row[]
    const s = (b.data ?? []) as Row[]
    if (m.length > 0 && pick(m[0], ['jumlah', 'nominal', 'total']) === undefined)
      pesan.push('Kolom jumlah tidak ditemukan. Kolom penerimaan yang ada: ' + Object.keys(m[0]).join(', '))
    if (s.length > 0 && pick(s[0], ['jumlah', 'nominal', 'total']) === undefined)
      pesan.push('Kolom jumlah tidak ditemukan. Kolom penyaluran yang ada: ' + Object.keys(s[0]).join(', '))
    setMasuk(m)
    setSalur(s)
    setBebanAda(!c.error)
    setBeban(c.error ? [] : ((c.data ?? []) as Row[]))
    setInfo(pesan.join(' | '))
    setLoading(false)
  }
  useEffect(() => {
    setTimeout(() => {
      setFTgl(new Date().toLocaleDateString('sv-SE')) // DIPERBAIKI: tanggal hari ini (jam lokal) diisi di sini
      muat()
    }, 0)
  }, [])

  function hitung(from: string, to: string) {
    const inr = (d: string) => !!d && (!from || d >= from) && (!to || d <= to)
    let mz = 0, mi = 0, sz = 0, si = 0, bb = 0
    masuk.filter((x) => inr(tglMasuk(x))).forEach((x) => {
      if (jenisMasuk(x) === 'zakat') mz += jml(x)
      else mi += jml(x)
    })
    salur.filter((x) => disetujui(x) && inr(tglSetuju(x))).forEach((x) => {
      if (sumberSalur(x) === 'zakat') sz += jml(x)
      else si += jml(x)
    })
    beban.filter((x) => inr(d10(pick(x, ['tanggal', 'tgl'])))).forEach((x) => (bb += jml(x)))
    const az = (mz * pz) / 100
    const ai = (mi * pi) / 100
    const dz = mz - az - sz
    const di = mi - ai - si
    const da = az + ai - bb
    return { mz, mi, az, ai, sz, si, bb, dz, di, da, net: dz + di + da }
  }

  async function tambahBeban(e: React.FormEvent) {
    e.preventDefault()
    const j = Number(fJml)
    if (!fKet.trim() || !(j > 0)) return
    const { error } = await supabase.from('beban_amil').insert({ tanggal: fTgl, keterangan: fKet.trim(), jumlah: j })
    if (error) {
      setInfo('Gagal mencatat beban: ' + error.message)
      return
    }
    setFKet('')
    setFJml('')
    muat()
  }

  if (loading) return <main className="p-6">Memuat laporan...</main>
  if (!['admin', 'staf', 'pimpinan'].includes(peran))
    return <main className="p-6">{info || 'Halaman Laporan hanya untuk admin, staf, dan pimpinan.'}</main>

  const h = hitung(dari, sampai)
  const awal = dari ? hitung('', hariSebelum(dari)) : { dz: 0, di: 0, da: 0, net: 0 }
  const cum = hitung('', sampai)
  const periode = (dari ? tglID(dari) : 'awal') + ' s.d. ' + (sampai ? tglID(sampai) : 'sekarang')
  const menunggu = salur.filter((x) => !disetujui(x)).reduce((t, x) => t + jml(x), 0)
  const bolehBeban = peran === 'staf' || peran === 'admin'

  const th = 'px-3 py-2 text-left text-xs font-semibold text-gray-500 border-b'
  const td = 'px-3 py-2 border-b'
  const n = 'px-3 py-2 border-b text-right tabular-nums whitespace-nowrap'
  const card = 'bg-white border rounded-xl p-5 mb-4 overflow-x-auto'
  const sec = 'px-3 py-2 font-bold bg-emerald-50 text-emerald-800'

  const Baris = (p: { l: string; a: number; b: number; c: number; bold?: boolean }) => (
    <tr className={p.bold ? 'font-bold' : ''}>
      <td className={td}>{p.l}</td>
      <td className={n}>{P(p.a)}</td>
      <td className={n}>{P(p.b)}</td>
      <td className={n}>{P(p.c)}</td>
      <td className={n}>{P(p.a + p.b + p.c)}</td>
    </tr>
  )
  const Kas = (p: { l: string; v: number; bold?: boolean }) => (
    <tr className={p.bold ? 'font-bold' : ''}>
      <td className={td}>{p.l}</td>
      <td className={n}>{P(p.v)}</td>
    </tr>
  )

  return (
    <main className="mx-auto max-w-5xl p-6 text-sm">
      <h1 className="text-xl font-bold">Laporan Keuangan</h1>
      <p className="mb-4 text-gray-600">Disusun otomatis dari data ZIS masuk dan penyaluran, mengacu pada PSAK 109.</p>
      {info && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-amber-800">{info}</p>}

      <div className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
        <label className="flex flex-col text-xs font-semibold text-gray-500">Dari tanggal
          <input type="date" value={dari} onChange={(e) => setDari(e.target.value)} className="rounded border px-2 py-1 text-sm font-normal text-black" />
        </label>
        <label className="flex flex-col text-xs font-semibold text-gray-500">Sampai tanggal
          <input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} className="rounded border px-2 py-1 text-sm font-normal text-black" />
        </label>
        <button onClick={() => { setDari(''); setSampai('') }} className="rounded border px-3 py-1.5">Semua periode</button>
        <button onClick={() => window.print()} className="rounded bg-emerald-700 px-3 py-1.5 font-semibold text-white">Cetak / simpan PDF</button>
      </div>

      <div className="mb-4 grid gap-4 md:grid-cols-2 print:hidden">
        <div className="rounded-xl border bg-white p-5">
          <h2 className="mb-1 font-bold">Bagian amil</h2>
          <p className="mb-3 text-gray-600">Persentase penerimaan yang menjadi hak amil (kebijakan lembaga). Perubahan di sini berlaku untuk tampilan ini saja.</p>
          <div className="flex gap-3">
            <label className="flex flex-col text-xs font-semibold text-gray-500">Dari zakat (%)
              <input type="number" min={0} max={100} step={0.5} value={pz} onChange={(e) => setPz(Number(e.target.value))} className="rounded border px-2 py-1 text-sm font-normal text-black" />
            </label>
            <label className="flex flex-col text-xs font-semibold text-gray-500">Dari infak dan sedekah (%)
              <input type="number" min={0} max={100} step={0.5} value={pi} onChange={(e) => setPi(Number(e.target.value))} className="rounded border px-2 py-1 text-sm font-normal text-black" />
            </label>
          </div>
        </div>
        <div className="rounded-xl border bg-white p-5">
          <h2 className="mb-1 font-bold">Beban operasional amil</h2>
          {!bebanAda && <p className="mb-2 text-amber-800">Tabel beban_amil belum dibuat di Supabase, jadi beban dihitung Rp 0.</p>}
          {bebanAda && bolehBeban && (
            <form onSubmit={tambahBeban} className="mb-2 flex flex-wrap items-end gap-2">
              <input type="date" value={fTgl} onChange={(e) => setFTgl(e.target.value)} className="rounded border px-2 py-1" required />
              <input placeholder="Keterangan" value={fKet} onChange={(e) => setFKet(e.target.value)} className="rounded border px-2 py-1" required />
              <input type="number" min={1} placeholder="Jumlah (Rp)" value={fJml} onChange={(e) => setFJml(e.target.value)} className="w-36 rounded border px-2 py-1" required />
              <button className="rounded bg-emerald-700 px-3 py-1.5 font-semibold text-white">Catat</button>
            </form>
          )}
          <table className="w-full">
            <tbody>
              {beban.map((x, i) => (
                <tr key={i}>
                  <td className={td}>{tglID(d10(pick(x, ['tanggal', 'tgl'])))}</td>
                  <td className={td}>{String(pick(x, ['keterangan', 'ket']) ?? '')}</td>
                  <td className={n}>{rp(jml(x))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className={card}>
        <h2 className="font-bold">1. Laporan Posisi Keuangan</h2>
        <p className="mb-2 text-gray-600">{sampai ? 'Per ' + tglID(sampai) : 'Per hari ini'} · dalam rupiah</p>
        <table className="w-full">
          <tbody>
            <tr><td colSpan={2} className={sec}>ASET</td></tr>
            <Kas l="Kas dan setara kas" v={cum.net} />
            <Kas l="Total aset" v={cum.net} bold />
            <tr><td colSpan={2} className={sec}>LIABILITAS</td></tr>
            <Kas l="Liabilitas" v={0} />
            <tr><td colSpan={2} className={sec}>SALDO DANA</td></tr>
            <Kas l="Dana zakat" v={cum.dz} />
            <Kas l="Dana infak/sedekah" v={cum.di} />
            <Kas l="Dana amil" v={cum.da} />
            <Kas l="Total liabilitas dan saldo dana" v={cum.dz + cum.di + cum.da} bold />
          </tbody>
        </table>
      </div>

      <div className={card}>
        <h2 className="font-bold">2. Laporan Aktivitas</h2>
        <p className="mb-2 text-gray-600">Periode {periode} · dalam rupiah</p>
        <table className="w-full">
          <thead>
            <tr>
              <th className={th}></th>
              <th className={th + ' text-right'}>Dana zakat</th>
              <th className={th + ' text-right'}>Dana infak/sedekah</th>
              <th className={th + ' text-right'}>Dana amil</th>
              <th className={th + ' text-right'}>Jumlah</th>
            </tr>
          </thead>
          <tbody>
            <tr><td colSpan={5} className={sec}>Penerimaan</td></tr>
            <Baris l="Penerimaan dari muzakki" a={h.mz} b={h.mi} c={0} />
            <Baris l="Bagian amil atas penerimaan" a={-h.az} b={-h.ai} c={h.az + h.ai} />
            <tr><td colSpan={5} className={sec}>Penyaluran dan beban</td></tr>
            <Baris l="Penyaluran dana (sudah disetujui)" a={-h.sz} b={-h.si} c={0} />
            <Baris l="Beban operasional amil" a={0} b={0} c={-h.bb} />
            <Baris l="Surplus (defisit) periode berjalan" a={h.dz} b={h.di} c={h.da} bold />
            <Baris l="Saldo dana awal periode" a={awal.dz} b={awal.di} c={awal.da} />
            <Baris l="Saldo dana akhir periode" a={awal.dz + h.dz} b={awal.di + h.di} c={awal.da + h.da} bold />
          </tbody>
        </table>
      </div>

      <div className={card}>
        <h2 className="font-bold">3. Laporan Arus Kas</h2>
        <p className="mb-2 text-gray-600">Periode {periode} · metode langsung · dalam rupiah</p>
        <table className="w-full">
          <tbody>
            <tr><td colSpan={2} className={sec}>Arus kas dari aktivitas operasi</td></tr>
            <Kas l="Penerimaan zakat" v={h.mz} />
            <Kas l="Penerimaan infak dan sedekah" v={h.mi} />
            <Kas l="Penyaluran dana zakat" v={-h.sz} />
            <Kas l="Penyaluran dana infak dan sedekah" v={-h.si} />
            <Kas l="Pembayaran beban operasional amil" v={-h.bb} />
            <Kas l="Kenaikan (penurunan) kas bersih" v={h.net} bold />
            <Kas l="Kas dan setara kas awal periode" v={awal.net} />
            <Kas l="Kas dan setara kas akhir periode" v={awal.net + h.net} bold />
          </tbody>
        </table>
      </div>

      <div className={card}>
        <h2 className="mb-2 font-bold">4. Catatan atas Laporan Keuangan</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li><b>Umum.</b> Salurin adalah sistem informasi penyaluran zakat, infak, dan sedekah dengan lembaga contoh Inisiatif Zakat Indonesia (IZI). Data pada laporan ini dipakai untuk keperluan R&amp;D.</li>
          <li><b>Dasar penyusunan.</b> Laporan mengacu pada PSAK 109 (revisi 2022) yang memuat laporan posisi keuangan, laporan aktivitas, laporan arus kas, dan catatan atas laporan keuangan. Penyajiannya disederhanakan dan bukan laporan yang diaudit.</li>
          <li><b>Dana yang dikelola.</b> Dana dibagi menjadi dana zakat, dana infak/sedekah, dan dana amil.</li>
          <li><b>Bagian amil.</b> Dana amil berasal dari {pz}% penerimaan zakat dan {pi}% penerimaan infak dan sedekah. Persentase ini kebijakan lembaga.</li>
          <li><b>Pengakuan.</b> Penerimaan diakui saat dicatat staf. Penyaluran diakui saat disetujui pimpinan. Pengajuan yang menunggu persetujuan sebesar {rp(menunggu)} belum diakui sebagai penyaluran.</li>
          <li><b>Pembatasan.</b> Belum mencatat aset tetap, penerimaan nonhalal, dan dana infak/sedekah dengan pembatasan.</li>
        </ol>
      </div>
    </main>
  )
}