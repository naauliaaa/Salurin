'use client'
/* eslint-disable @typescript-eslint/no-explicit-any */
import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { AKUN, bangun, namaAkun } from '../../lib/akuntansi'
import type { Jurnal, Masuk, Salur, Beban } from '../../lib/akuntansi'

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
const teks = (v: any) => (typeof v === 'string' && v.length < 40 && !/^[0-9a-f-]{30,}$/i.test(v) ? v : '')

const fmt = (n: number) => (n ? Math.round(n).toLocaleString('id-ID') : '')
const rp = (n: number) => 'Rp ' + Math.round(Math.abs(n)).toLocaleString('id-ID')
const P = (n: number) => (n < 0 ? '(' + rp(n) + ')' : rp(n))
const tglID = (d: string) => (d ? d.split('-').reverse().join('/') : '-')

const TABS: [string, string][] = [
  ['ju', 'Jurnal Umum'],
  ['bb', 'Buku Besar'],
  ['pd', 'Laporan Perubahan Dana'],
  ['lp', 'Laporan Posisi Keuangan'],
  ['ak', 'Laporan Arus Kas'],
  ['at', 'Laporan Aktivitas'],
  ['jp', 'Jurnal Penutup'],
  ['ns', 'Neraca Saldo Setelah Penutupan'],
  ['pb', 'Jurnal Pembalik'],
  ['kk', 'Kertas Kerja'],
]

const th = 'px-3 py-2 text-left text-xs font-semibold text-gray-500 border-b whitespace-nowrap'
const thr = th + ' text-right'
const td = 'px-3 py-2 border-b'
const nm = 'px-3 py-2 border-b text-right tabular-nums whitespace-nowrap'
const sec = 'px-3 py-2 font-bold bg-emerald-50 text-emerald-800'
const card = 'bg-white border rounded-xl p-5 mb-4 overflow-x-auto'

function TabelJurnal({ data, kosong }: { data: Jurnal[]; kosong: string }) {
  if (!data.length) return <p className="text-gray-600">{kosong}</p>
  let tD = 0
  let tK = 0
  data.forEach((j) => j.baris.forEach((b) => { tD += b.d; tK += b.k }))
  return (
    <table className="w-full">
      <thead>
        <tr><th className={th}>Tanggal</th><th className={th}>Akun dan keterangan</th><th className={th}>Ref</th><th className={thr}>Debit</th><th className={thr}>Kredit</th></tr>
      </thead>
      <tbody>
        {data.map((j, i) => (
          <Fragment key={i}>
            {j.baris.map((b, x) => (
              <tr key={x}>
                <td className={td}>{x === 0 ? tglID(j.tgl) : ''}</td>
                <td className={td} style={{ paddingLeft: b.k > 0 ? '2rem' : undefined }}>{namaAkun(b.akun)}</td>
                <td className={td}>{b.akun}</td>
                <td className={nm}>{fmt(b.d)}</td>
                <td className={nm}>{fmt(b.k)}</td>
              </tr>
            ))}
            <tr><td className={td}></td><td colSpan={4} className={td + ' italic text-gray-500'}>({j.ket})</td></tr>
          </Fragment>
        ))}
        <tr className="font-bold"><td className={td} colSpan={3}>Jumlah</td><td className={nm}>{fmt(tD)}</td><td className={nm}>{fmt(tK)}</td></tr>
      </tbody>
    </table>
  )
}

function Judul(p: { t: string; s: string }) {
  return (
    <>
      <h2 className="font-bold">{p.t}</h2>
      <p className="mb-2 text-gray-600">{p.s}</p>
    </>
  )
}

function Baris3(p: { l: string; a: number; b: number; c: number; bold?: boolean }) {
  return (
    <tr className={p.bold ? 'font-bold' : ''}>
      <td className={td}>{p.l}</td>
      <td className={nm}>{P(p.a)}</td>
      <td className={nm}>{P(p.b)}</td>
      <td className={nm}>{P(p.c)}</td>
      <td className={nm}>{P(p.a + p.b + p.c)}</td>
    </tr>
  )
}
function Kas(p: { l: string; v: number; bold?: boolean }) {
  return (
    <tr className={p.bold ? 'font-bold' : ''}>
      <td className={td}>{p.l}</td>
      <td className={nm}>{P(p.v)}</td>
    </tr>
  )
}
function Kepala3() {
  return (
    <thead>
      <tr><th className={th}></th><th className={thr}>Dana zakat</th><th className={thr}>Dana infak/sedekah</th><th className={thr}>Dana amil</th><th className={thr}>Jumlah</th></tr>
    </thead>
  )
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
  const [akrual, setAkrual] = useState(0)
  const [tab, setTab] = useState('ju')
  const [fTgl, setFTgl] = useState('')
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
    setFTgl(new Date().toISOString().slice(0, 10))
    muat()
  }, 0)
}, [])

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

  // ---- siapkan data untuk mesin akuntansi ----
  const mN: Masuk[] = masuk.map((r) => {
    const z = jenisMasuk(r) === 'zakat'
    const who = teks(pick(r, ['muzakki', 'nama_muzakki', 'nama']))
    return { tgl: tglMasuk(r), zakat: z, jumlah: jml(r), ket: 'Penerimaan ' + (z ? 'zakat' : String(pick(r, ['jenis', 'jenis_dana']) ?? 'infak').toLowerCase()) + (who ? ' dari ' + who : '') }
  })
  const sN: Salur[] = salur.filter(disetujui).map((r) => {
    const z = sumberSalur(r) === 'zakat'
    const prog = teks(pick(r, ['program', 'nama_program']))
    return { tgl: tglSetuju(r), zakat: z, jumlah: jml(r), ket: 'Penyaluran dana ' + (z ? 'zakat' : 'infak/sedekah') + (prog ? ' untuk program ' + prog : '') }
  })
  const bN: Beban[] = beban.map((r) => ({ tgl: d10(pick(r, ['tanggal', 'tgl'])), jumlah: jml(r), ket: String(pick(r, ['keterangan', 'ket']) ?? 'Beban operasional amil') }))
  const hariIni = new Date().toISOString().slice(0, 10)
  const h = bangun({ masuk: mN, salur: sN, beban: bN, dari, sampai, pz, pi, akrual, hariIni })
  const L = h.lap
  const awal = h.awal
  const ad = h.akhirDana
  const amilMasuk = L.t403 + L.t404
  const periode = (dari ? tglID(dari) : 'awal') + ' s.d. ' + tglID(h.akhir)
  const bolehBeban = peran === 'staf' || peran === 'admin'
  const sb = (v: number) => ({ d: v > 0 ? v : 0, k: v < 0 ? -v : 0 })

  let isi: React.ReactNode = null
  if (tab === 'ju') {
    isi = (
      <div className={card}>
        <Judul t="Jurnal Umum" s={'Periode ' + periode + ' · dibuat otomatis dari ZIS masuk, penyaluran yang disetujui, dan beban amil'} />
        <TabelJurnal data={h.umum} kosong="Belum ada transaksi pada periode ini." />
        {h.penyesuaian.length > 0 && (
          <>
            <h3 className="mb-2 mt-5 font-bold">Jurnal Penyesuaian</h3>
            <TabelJurnal data={h.penyesuaian} kosong="" />
          </>
        )}
      </div>
    )
  } else if (tab === 'bb') {
    isi = (
      <>
        {AKUN.map((a) => {
          const rows = h.buku(a.kode)
          if (!rows.length) return null
          return (
            <div className={card} key={a.kode}>
              <Judul t={a.kode + ' · ' + a.nama} s={'Saldo normal: ' + (a.normal === 'D' ? 'debit' : 'kredit')} />
              <table className="w-full">
                <thead><tr><th className={th}>Tanggal</th><th className={th}>Keterangan</th><th className={thr}>Debit</th><th className={thr}>Kredit</th><th className={thr}>Saldo</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}><td className={td}>{tglID(r.tgl)}</td><td className={td}>{r.ket}</td><td className={nm}>{fmt(r.d)}</td><td className={nm}>{fmt(r.k)}</td><td className={nm}>{P(r.saldo)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        })}
      </>
    )
  } else if (tab === 'pd') {
    isi = (
      <div className={card}>
        <Judul t="Laporan Perubahan Dana" s={'Periode ' + periode + ' · dalam rupiah'} />
        <table className="w-full">
          <Kepala3 />
          <tbody>
            <Baris3 l="Saldo dana awal periode" a={awal.dz} b={awal.di} c={awal.da} bold />
            <tr><td colSpan={5} className={sec}>Penambahan dana</td></tr>
            <Baris3 l="Penerimaan dari muzakki" a={L.t401} b={L.t402} c={0} />
            <Baris3 l="Bagian amil dari penerimaan" a={-L.t503} b={-L.t504} c={amilMasuk} />
            <Baris3 l="Jumlah penambahan" a={L.t401 - L.t503} b={L.t402 - L.t504} c={amilMasuk} bold />
            <tr><td colSpan={5} className={sec}>Pengurangan dana</td></tr>
            <Baris3 l="Penyaluran dana" a={-L.t501} b={-L.t502} c={0} />
            <Baris3 l="Beban operasional amil" a={0} b={0} c={-L.t505} />
            <Baris3 l="Jumlah pengurangan" a={-L.t501} b={-L.t502} c={-L.t505} bold />
            <Baris3 l="Kenaikan (penurunan) dana" a={ad.dz - awal.dz} b={ad.di - awal.di} c={ad.da - awal.da} bold />
            <Baris3 l="Saldo dana akhir periode" a={ad.dz} b={ad.di} c={ad.da} bold />
          </tbody>
        </table>
      </div>
    )
  } else if (tab === 'lp') {
    isi = (
      <div className={card}>
        <Judul t="Laporan Posisi Keuangan" s={'Per ' + tglID(h.akhir) + ' · dalam rupiah'} />
        <table className="w-full">
          <tbody>
            <tr><td colSpan={2} className={sec}>ASET</td></tr>
            <Kas l="Kas dan setara kas" v={ad.kas} />
            <Kas l="Total aset" v={ad.kas} bold />
            <tr><td colSpan={2} className={sec}>LIABILITAS</td></tr>
            <Kas l="Utang beban amil" v={h.utang} />
            <Kas l="Total liabilitas" v={h.utang} bold />
            <tr><td colSpan={2} className={sec}>SALDO DANA</td></tr>
            <Kas l="Dana zakat" v={ad.dz} />
            <Kas l="Dana infak/sedekah" v={ad.di} />
            <Kas l="Dana amil" v={ad.da} />
            <Kas l="Total saldo dana" v={ad.dz + ad.di + ad.da} bold />
            <Kas l="Total liabilitas dan saldo dana" v={h.utang + ad.dz + ad.di + ad.da} bold />
          </tbody>
        </table>
      </div>
    )
  } else if (tab === 'ak') {
    const A = h.arus
    isi = (
      <div className={card}>
        <Judul t="Laporan Arus Kas" s={'Periode ' + periode + ' · metode langsung · dalam rupiah'} />
        <table className="w-full">
          <tbody>
            <tr><td colSpan={2} className={sec}>Arus kas dari aktivitas operasi</td></tr>
            <Kas l="Penerimaan zakat" v={A.mz} />
            <Kas l="Penerimaan infak dan sedekah" v={A.mi} />
            <Kas l="Penyaluran dana zakat" v={-A.sz} />
            <Kas l="Penyaluran dana infak dan sedekah" v={-A.si} />
            <Kas l="Pembayaran beban operasional amil" v={-A.bb} />
            <Kas l="Kenaikan (penurunan) kas bersih" v={A.mz + A.mi - A.sz - A.si - A.bb} bold />
            <Kas l="Kas dan setara kas awal periode" v={A.awal} />
            <Kas l="Kas dan setara kas akhir periode" v={A.akhir} bold />
          </tbody>
        </table>
      </div>
    )
  } else if (tab === 'at') {
    const surZ = L.t401 - L.t501 - L.t503
    const surI = L.t402 - L.t502 - L.t504
    const surA = amilMasuk - L.t505
    isi = (
      <div className={card}>
        <Judul t="Laporan Aktivitas" s={'Periode ' + periode + ' · dalam rupiah'} />
        <table className="w-full">
          <Kepala3 />
          <tbody>
            <tr><td colSpan={5} className={sec}>Penghasilan</td></tr>
            <Baris3 l="Penerimaan dari muzakki" a={L.t401} b={L.t402} c={0} />
            <Baris3 l="Bagian amil dari penerimaan" a={0} b={0} c={amilMasuk} />
            <Baris3 l="Jumlah penghasilan" a={L.t401} b={L.t402} c={amilMasuk} bold />
            <tr><td colSpan={5} className={sec}>Penyaluran dan beban</td></tr>
            <Baris3 l="Penyaluran dana" a={-L.t501} b={-L.t502} c={0} />
            <Baris3 l="Bagian amil atas dana" a={-L.t503} b={-L.t504} c={0} />
            <Baris3 l="Beban operasional amil" a={0} b={0} c={-L.t505} />
            <Baris3 l="Jumlah penyaluran dan beban" a={-(L.t501 + L.t503)} b={-(L.t502 + L.t504)} c={-L.t505} bold />
            <Baris3 l="Surplus (defisit) periode berjalan" a={surZ} b={surI} c={surA} bold />
            <Baris3 l="Saldo dana awal periode" a={awal.dz} b={awal.di} c={awal.da} />
            <Baris3 l="Saldo dana akhir periode" a={ad.dz} b={ad.di} c={ad.da} bold />
          </tbody>
        </table>
      </div>
    )
  } else if (tab === 'jp') {
    isi = (
      <div className={card}>
        <Judul t="Jurnal Penutup" s={'Per ' + tglID(h.akhir) + ' · menutup akun penerimaan dan penyaluran ke saldo dana'} />
        <TabelJurnal data={h.penutup} kosong="Belum ada akun yang perlu ditutup." />
      </div>
    )
  } else if (tab === 'ns') {
    const rows = AKUN.map((a) => ({ a, ...sb(h.bTutup[a.kode].d - h.bTutup[a.kode].k) })).filter((r) => r.d || r.k)
    const tD = rows.reduce((t, r) => t + r.d, 0)
    const tK = rows.reduce((t, r) => t + r.k, 0)
    isi = (
      <div className={card}>
        <Judul t="Neraca Saldo Setelah Penutupan" s={'Per ' + tglID(h.akhir) + ' · hanya akun riil yang bersaldo'} />
        <table className="w-full">
          <thead><tr><th className={th}>Kode</th><th className={th}>Nama akun</th><th className={thr}>Debit</th><th className={thr}>Kredit</th></tr></thead>
          <tbody>
            {rows.map((r) => (<tr key={r.a.kode}><td className={td}>{r.a.kode}</td><td className={td}>{r.a.nama}</td><td className={nm}>{fmt(r.d)}</td><td className={nm}>{fmt(r.k)}</td></tr>))}
            <tr className="font-bold"><td className={td} colSpan={2}>Jumlah</td><td className={nm}>{fmt(tD)}</td><td className={nm}>{fmt(tK)}</td></tr>
          </tbody>
        </table>
      </div>
    )
  } else if (tab === 'pb') {
    isi = (
      <div className={card}>
        <Judul t="Jurnal Pembalik" s="Dicatat di awal periode berikutnya untuk membalik jurnal penyesuaian akrual" />
        <TabelJurnal data={h.pembalik} kosong="Tidak ada jurnal pembalik, karena tidak ada beban yang masih harus dibayar. Isi kolom Beban yang masih harus dibayar di atas untuk mencobanya." />
      </div>
    )
  } else if (tab === 'kk') {
    const sur = h.surplus
    const jum = (f: (r: (typeof h.kertas)[number]) => { d: number; k: number }) => ({ d: h.kertas.reduce((t, r) => t + f(r).d, 0), k: h.kertas.reduce((t, r) => t + f(r).k, 0) })
    const tN = jum((r) => r.ns), tP = jum((r) => r.peny), tA = jum((r) => r.adj), tL = jum((r) => r.akt), tS = jum((r) => r.pos)
    const surL = { d: sur > 0 ? sur : 0, k: sur < 0 ? -sur : 0 }
    const surS = { d: sur < 0 ? -sur : 0, k: sur > 0 ? sur : 0 }
    const c = (v: number) => <td className={nm}>{fmt(v)}</td>
    isi = (
      <div className={card}>
        <Judul t="Kertas Kerja" s={'Periode ' + periode + ' · dalam rupiah'} />
        <table className="w-full text-xs">
          <thead>
            <tr>
              <th className={th} rowSpan={2}>Kode</th><th className={th} rowSpan={2}>Nama akun</th>
              <th className={th + ' text-center'} colSpan={2}>Neraca saldo</th>
              <th className={th + ' text-center'} colSpan={2}>Penyesuaian</th>
              <th className={th + ' text-center'} colSpan={2}>Neraca saldo disesuaikan</th>
              <th className={th + ' text-center'} colSpan={2}>Laporan aktivitas</th>
              <th className={th + ' text-center'} colSpan={2}>Laporan posisi keuangan</th>
            </tr>
            <tr>{[0, 1, 2, 3, 4].map((i) => (<Fragment key={i}><th className={thr}>D</th><th className={thr}>K</th></Fragment>))}</tr>
          </thead>
          <tbody>
            {h.kertas.map((r) => (
              <tr key={r.kode}><td className={td}>{r.kode}</td><td className={td}>{r.nama}</td>{c(r.ns.d)}{c(r.ns.k)}{c(r.peny.d)}{c(r.peny.k)}{c(r.adj.d)}{c(r.adj.k)}{c(r.akt.d)}{c(r.akt.k)}{c(r.pos.d)}{c(r.pos.k)}</tr>
            ))}
            <tr className="font-bold"><td className={td} colSpan={2}>Jumlah</td>{c(tN.d)}{c(tN.k)}{c(tP.d)}{c(tP.k)}{c(tA.d)}{c(tA.k)}{c(tL.d)}{c(tL.k)}{c(tS.d)}{c(tS.k)}</tr>
            <tr><td className={td} colSpan={2}>Surplus (defisit)</td><td className={td} colSpan={6}></td>{c(surL.d)}{c(surL.k)}{c(surS.d)}{c(surS.k)}</tr>
            <tr className="font-bold"><td className={td} colSpan={2}>Jumlah seimbang</td><td className={td} colSpan={6}></td>{c(tL.d + surL.d)}{c(tL.k + surL.k)}{c(tS.d + surS.d)}{c(tS.k + surS.k)}</tr>
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <main className="mx-auto max-w-6xl p-6 text-sm">
      <h1 className="text-xl font-bold">Laporan Keuangan</h1>
      <p className="mb-4 text-gray-600">Siklus akuntansi dibuat otomatis dari data ZIS masuk, penyaluran, dan beban amil, mengacu pada PSAK 109.</p>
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
          <h2 className="mb-1 font-bold">Pengaturan laporan</h2>
          <p className="mb-3 text-gray-600">Persentase bagian amil adalah kebijakan lembaga. Perubahan di sini berlaku untuk tampilan ini saja.</p>
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col text-xs font-semibold text-gray-500">Amil dari zakat (%)
              <input type="number" min={0} max={100} step={0.5} value={pz} onChange={(e) => setPz(Number(e.target.value))} className="w-28 rounded border px-2 py-1 text-sm font-normal text-black" />
            </label>
            <label className="flex flex-col text-xs font-semibold text-gray-500">Amil dari infak/sedekah (%)
              <input type="number" min={0} max={100} step={0.5} value={pi} onChange={(e) => setPi(Number(e.target.value))} className="w-28 rounded border px-2 py-1 text-sm font-normal text-black" />
            </label>
            <label className="flex flex-col text-xs font-semibold text-gray-500">Beban yang masih harus dibayar (Rp)
              <input type="number" min={0} value={akrual} onChange={(e) => setAkrual(Math.max(0, Number(e.target.value)))} className="w-44 rounded border px-2 py-1 text-sm font-normal text-black" />
            </label>
          </div>
          <p className="mt-2 text-xs text-gray-500">Kolom ketiga dipakai untuk mencoba jurnal penyesuaian dan jurnal pembalik. Biarkan 0 bila tidak ada.</p>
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
                  <td className={nm}>{rp(jml(x))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        {TABS.map(([k, n]) => (
          <button key={k} onClick={() => setTab(k)} className={'rounded-full border px-3 py-1.5 font-semibold ' + (tab === k ? 'border-emerald-700 bg-emerald-700 text-white' : 'bg-white text-gray-700')}>{n}</button>
        ))}
      </div>

      {isi}
    </main>
  )
}