// Mesin akuntansi Salurin (disederhanakan, mengacu PSAK 109)
// Semua laporan dihitung dari satu sumber: jurnal yang dibuat otomatis dari data ZIS masuk, penyaluran, dan beban.

export type Akun = {
  kode: string
  nama: string
  tipe: 'aset' | 'liab' | 'dana' | 'terima' | 'beban'
  normal: 'D' | 'K'
}

export const AKUN: Akun[] = [
  { kode: '101', nama: 'Kas dan setara kas', tipe: 'aset', normal: 'D' },
  { kode: '201', nama: 'Utang beban amil', tipe: 'liab', normal: 'K' },
  { kode: '301', nama: 'Saldo dana zakat', tipe: 'dana', normal: 'K' },
  { kode: '302', nama: 'Saldo dana infak/sedekah', tipe: 'dana', normal: 'K' },
  { kode: '303', nama: 'Saldo dana amil', tipe: 'dana', normal: 'K' },
  { kode: '401', nama: 'Penerimaan dana zakat', tipe: 'terima', normal: 'K' },
  { kode: '402', nama: 'Penerimaan dana infak/sedekah', tipe: 'terima', normal: 'K' },
  { kode: '403', nama: 'Bagian amil dari dana zakat', tipe: 'terima', normal: 'K' },
  { kode: '404', nama: 'Bagian amil dari dana infak/sedekah', tipe: 'terima', normal: 'K' },
  { kode: '501', nama: 'Penyaluran dana zakat', tipe: 'beban', normal: 'D' },
  { kode: '502', nama: 'Penyaluran dana infak/sedekah', tipe: 'beban', normal: 'D' },
  { kode: '503', nama: 'Bagian amil atas dana zakat', tipe: 'beban', normal: 'D' },
  { kode: '504', nama: 'Bagian amil atas dana infak/sedekah', tipe: 'beban', normal: 'D' },
  { kode: '505', nama: 'Beban operasional amil', tipe: 'beban', normal: 'D' },
]
export const namaAkun = (kode: string) => AKUN.find((a) => a.kode === kode)?.nama ?? kode

export type Masuk = { tgl: string; zakat: boolean; jumlah: number; ket: string }
export type Salur = { tgl: string; zakat: boolean; jumlah: number; ket: string }
export type Beban = { tgl: string; jumlah: number; ket: string }
export type Input = {
  masuk: Masuk[]
  salur: Salur[] // hanya yang sudah disetujui, tgl = tanggal persetujuan
  beban: Beban[]
  dari: string
  sampai: string
  pz: number
  pi: number
  akrual: number
  hariIni: string
}
export type Baris = { akun: string; d: number; k: number }
export type Jurnal = { tgl: string; ket: string; baris: Baris[] }
export type Bal = Record<string, { d: number; k: number }>
export type BarisBuku = { tgl: string; ket: string; d: number; k: number; saldo: number }

function geser(d: string, n: number) {
  const t = new Date(d + 'T00:00:00Z')
  t.setUTCDate(t.getUTCDate() + n)
  return t.toISOString().slice(0, 10)
}
export const hariSebelum = (d: string) => geser(d, -1)
export const hariSesudah = (d: string) => geser(d, 1)

const bersih = (b: Baris[]) => b.filter((x) => x.d !== 0 || x.k !== 0)
const urut = (a: Jurnal[]) => a.slice().sort((x, y) => (x.tgl < y.tgl ? -1 : x.tgl > y.tgl ? 1 : 0))

function transaksi(inp: Input, from: string, to: string): Jurnal[] {
  const inr = (d: string) => !!d && (!from || d >= from) && (!to || d <= to)
  const out: Jurnal[] = []
  inp.masuk.filter((x) => inr(x.tgl)).forEach((x) => {
    const a = Math.round((x.jumlah * (x.zakat ? inp.pz : inp.pi)) / 100)
    out.push({
      tgl: x.tgl,
      ket: x.ket,
      baris: bersih([
        { akun: '101', d: x.jumlah, k: 0 },
        { akun: x.zakat ? '401' : '402', d: 0, k: x.jumlah },
        { akun: x.zakat ? '503' : '504', d: a, k: 0 },
        { akun: x.zakat ? '403' : '404', d: 0, k: a },
      ]),
    })
  })
  inp.salur.filter((x) => inr(x.tgl)).forEach((x) => {
    out.push({
      tgl: x.tgl,
      ket: x.ket,
      baris: [
        { akun: x.zakat ? '501' : '502', d: x.jumlah, k: 0 },
        { akun: '101', d: 0, k: x.jumlah },
      ],
    })
  })
  inp.beban.filter((x) => inr(x.tgl)).forEach((x) => {
    out.push({
      tgl: x.tgl,
      ket: x.ket,
      baris: [
        { akun: '505', d: x.jumlah, k: 0 },
        { akun: '101', d: 0, k: x.jumlah },
      ],
    })
  })
  return urut(out)
}

function post(js: Jurnal[], base?: Bal): Bal {
  const b: Bal = {}
  AKUN.forEach((a) => (b[a.kode] = { d: base?.[a.kode]?.d ?? 0, k: base?.[a.kode]?.k ?? 0 }))
  js.forEach((j) => j.baris.forEach((x) => { b[x.akun].d += x.d; b[x.akun].k += x.k }))
  return b
}
// saldo bertanda positif di sisi normal akun
export function saldo(b: Bal, kode: string) {
  const a = AKUN.find((z) => z.kode === kode)
  const v = b[kode] ?? { d: 0, k: 0 }
  return a && a.normal === 'D' ? v.d - v.k : v.k - v.d
}
function setSaldo(b: Bal, kode: string, v: number) {
  const a = AKUN.find((z) => z.kode === kode)
  const normalD = !!a && a.normal === 'D'
  if (v >= 0) { if (normalD) b[kode].d += v; else b[kode].k += v }
  else { if (normalD) b[kode].k += -v; else b[kode].d += -v }
}
function ringkas(b: Bal) {
  const s = (k: string) => saldo(b, k)
  return {
    kas: s('101'),
    dz: s('401') - s('501') - s('503'),
    di: s('402') - s('502') - s('504'),
    da: s('403') + s('404') - s('505'),
  }
}

export function bangun(inp: Input) {
  const akhir = inp.sampai || inp.hariIni
  // saldo awal periode
  const awal = inp.dari ? ringkas(post(transaksi(inp, '', hariSebelum(inp.dari)))) : { kas: 0, dz: 0, di: 0, da: 0 }
  const opening: Bal = post([])
  setSaldo(opening, '101', awal.kas)
  setSaldo(opening, '301', awal.dz)
  setSaldo(opening, '302', awal.di)
  setSaldo(opening, '303', awal.da)

  const umum = transaksi(inp, inp.dari, inp.sampai)
  const penyesuaian: Jurnal[] = inp.akrual > 0
    ? [{ tgl: akhir, ket: 'Beban operasional amil yang masih harus dibayar', baris: [{ akun: '505', d: inp.akrual, k: 0 }, { akun: '201', d: 0, k: inp.akrual }] }]
    : []
  const bNs = post(umum, opening) // neraca saldo
  const bAdj = post(penyesuaian, bNs) // neraca saldo disesuaikan
  const s = (k: string) => saldo(bAdj, k)

  const penutup: Jurnal[] = []
  const tambah = (ket: string, baris: Baris[]) => { const b = bersih(baris); if (b.length) penutup.push({ tgl: akhir, ket, baris: b }) }
  tambah('Menutup penerimaan dana zakat ke saldo dana zakat', [{ akun: '401', d: s('401'), k: 0 }, { akun: '301', d: 0, k: s('401') }])
  tambah('Menutup penyaluran dan bagian amil dana zakat', [{ akun: '301', d: s('501') + s('503'), k: 0 }, { akun: '501', d: 0, k: s('501') }, { akun: '503', d: 0, k: s('503') }])
  tambah('Menutup penerimaan dana infak/sedekah ke saldo dana infak/sedekah', [{ akun: '402', d: s('402'), k: 0 }, { akun: '302', d: 0, k: s('402') }])
  tambah('Menutup penyaluran dan bagian amil dana infak/sedekah', [{ akun: '302', d: s('502') + s('504'), k: 0 }, { akun: '502', d: 0, k: s('502') }, { akun: '504', d: 0, k: s('504') }])
  tambah('Menutup bagian amil ke saldo dana amil', [{ akun: '403', d: s('403'), k: 0 }, { akun: '404', d: s('404'), k: 0 }, { akun: '303', d: 0, k: s('403') + s('404') }])
  tambah('Menutup beban operasional amil', [{ akun: '303', d: s('505'), k: 0 }, { akun: '505', d: 0, k: s('505') }])
  const bTutup = post(penutup, bAdj) // neraca saldo setelah penutupan

  const pembalik: Jurnal[] = inp.akrual > 0
    ? [{ tgl: hariSesudah(akhir), ket: 'Pembalik: beban operasional amil yang masih harus dibayar', baris: [{ akun: '201', d: inp.akrual, k: 0 }, { akun: '505', d: 0, k: inp.akrual }] }]
    : []

  const semua = [...umum, ...penyesuaian, ...penutup]
  const buku = (kode: string): BarisBuku[] => {
    const rows: BarisBuku[] = []
    let run = 0
    const a = AKUN.find((z) => z.kode === kode)!
    const ob = opening[kode]
    if (ob.d !== 0 || ob.k !== 0) {
      run = saldo(opening, kode)
      rows.push({ tgl: '', ket: 'Saldo awal', d: ob.d, k: ob.k, saldo: run })
    }
    semua.forEach((j) => j.baris.filter((x) => x.akun === kode).forEach((x) => {
      run += a.normal === 'D' ? x.d - x.k : x.k - x.d
      rows.push({ tgl: j.tgl, ket: j.ket, d: x.d, k: x.k, saldo: run })
    }))
    return rows
  }

  // arus kas langsung (tunai saja, tanpa akrual)
  const inr = (d: string) => !!d && (!inp.dari || d >= inp.dari) && (!inp.sampai || d <= inp.sampai)
  const sum = (a: { jumlah: number }[]) => a.reduce((t, x) => t + x.jumlah, 0)
  const arus = {
    mz: sum(inp.masuk.filter((x) => inr(x.tgl) && x.zakat)),
    mi: sum(inp.masuk.filter((x) => inr(x.tgl) && !x.zakat)),
    sz: sum(inp.salur.filter((x) => inr(x.tgl) && x.zakat)),
    si: sum(inp.salur.filter((x) => inr(x.tgl) && !x.zakat)),
    bb: sum(inp.beban.filter((x) => inr(x.tgl))),
    awal: awal.kas,
    akhir: s('101'),
  }

  // kertas kerja
  const kol = (b: Bal, kode: string) => { const a = AKUN.find((z) => z.kode === kode)!; const v = b[kode].d - b[kode].k; return { d: v > 0 ? v : 0, k: v < 0 ? -v : 0, a } }
  const kertas = AKUN.map((a) => {
    const ns = kol(bNs, a.kode), adj = kol(bAdj, a.kode)
    const penyD = adj.d - ns.d, penyK = adj.k - ns.k
    const nominal = a.tipe === 'terima' || a.tipe === 'beban'
    return {
      kode: a.kode, nama: a.nama,
      ns: { d: ns.d, k: ns.k },
      peny: { d: Math.max(penyD, 0) + Math.max(-penyK, 0), k: Math.max(penyK, 0) + Math.max(-penyD, 0) },
      adj: { d: adj.d, k: adj.k },
      akt: nominal ? { d: adj.d, k: adj.k } : { d: 0, k: 0 },
      pos: nominal ? { d: 0, k: 0 } : { d: adj.d, k: adj.k },
    }
  })
  const tot = (f: (r: (typeof kertas)[number]) => { d: number; k: number }) => ({ d: kertas.reduce((t, r) => t + f(r).d, 0), k: kertas.reduce((t, r) => t + f(r).k, 0) })
  const tAkt = tot((r) => r.akt)
  const surplus = tAkt.k - tAkt.d

  const lap = {
    t401: s('401'), t402: s('402'), t403: s('403'), t404: s('404'),
    t501: s('501'), t502: s('502'), t503: s('503'), t504: s('504'), t505: s('505'),
  }
  const akhirDana = { kas: saldo(bTutup, '101'), dz: saldo(bTutup, '301'), di: saldo(bTutup, '302'), da: saldo(bTutup, '303') }
  return { akhir, awal, umum, penyesuaian, penutup, pembalik, bNs, bAdj, bTutup, buku, arus, kertas, tAkt, surplus, lap, akhirDana, utang: s('201') }
}``