'use client';

import { useEffect, useState } from 'react';
import { tampilkanPesan, tampilkanToast } from '@/components/Popup';
import { SUBBAG, LBL, STATUS, hariIni, isLate, type Decision, type Status } from '@/lib/types';
import { fmt, tambahHari, tanggalRapat, dalamPeriode, type Periode } from '@/lib/format';
import Link from 'next/link';
import PilihPengubah from '@/components/PilihPengubah';
import PesanBersama from '@/components/PesanBersama';
import { Pilih, Btn, fieldCls } from '@/components/ui';
import Ikon from '@/components/Ikon';
import { StatusChip, StatusEdit } from '@/components/Status';

type Log = {
  id: number;
  isi: string;
  status_lama: Status | null;
  status_baru: Status;
  oleh: string | null;
  at: string;
};

const WARNA: Record<Status, string> = {
  belum: '#8c8587',
  sedang: '#2f5fa8',
  menunggu: '#c0702a',
  selesai: '#3a7a5a',
};

const kartu = 'rounded-2xl border border-stone-200 bg-white p-5 shadow-sm';

// Selisih hari dari hari ini ke tanggal (YYYY-MM-DD)
const hariLagi = (tgl: string) =>
  Math.round((Date.parse(tgl + 'T00:00:00') - Date.parse(hariIni() + 'T00:00:00')) / 86400000);

export default function Dashboard() {
  const [rows, setRows] = useState<Decision[] | null>(null);
  const [periode, setPeriode] = useState<Periode>('semua');
  const [bulanPilih, setBulanPilih] = useState(hariIni().slice(0, 7));
  const [dasar, setDasar] = useState<'rapat' | 'dibuat'>('rapat');
  const [picFilter, setPicFilter] = useState('');
  const [pengubahList, setPengubahList] = useState<string[]>([]);
  const [baca, setBaca] = useState<Record<string, { nama: string; at: string }[]>>({});
  const [notif, setNotif] = useState('default');
  const [rincian, setRincian] = useState(false);
  const [bukaFilter, setBukaFilter] = useState(false);
  const [onboard, setOnboard] = useState(false);
  const [oleh, setOleh] = useState('');
  const [msg, setMsg] = useState('');
  const sukses = (t: string) => {
    setMsg(t);
    tampilkanToast(t);
  };
  const [err, setErr] = useState('');

  async function muat() {
    try {
      const a = await fetch('/api/decisions', { cache: 'no-store' }).then((r) => r.json());
      if (!Array.isArray(a)) throw new Error(a.error ?? 'Gagal memuat keputusan');
      setRows(a);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Kesalahan tidak diketahui');
    }
  }

  useEffect(() => {
    setOnboard(!localStorage.getItem('onboard-selesai'));
  }, []);

  useEffect(() => {
    muat();
    fetch('/api/pengubah', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setPengubahList(Array.isArray(j) ? j : []));
  }, []);

  // Status "sudah dibaca" untuk Perhatian Bersama
  useEffect(() => {
    if (!rows) return;
    const ids = rows
      .filter((d) => d.subbag === 'Semua Subbag' && d.tenggat >= hariIni())
      .map((d) => d.id);
    if (!ids.length) return;
    fetch('/api/baca?ids=' + ids.join(','), { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setBaca(j && !j.error ? j : {}));
  }, [rows]);

  // Pengingat: notifikasi browser sekali sehari untuk keputusan yang jatuh tempo dalam 3 hari
  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotif('unsupported');
      return;
    }
    setNotif(Notification.permission);
    if (!rows || Notification.permission !== 'granted') return;
    const kunci = 'pengingat-' + hariIni();
    if (localStorage.getItem(kunci)) return;
    const n = rows.filter((d) => d.status !== 'selesai' && hariLagi(d.tenggat) >= 0 && hariLagi(d.tenggat) <= 3).length;
    if (n > 0) {
      new Notification('Decision Tracker', { body: `${n} keputusan jatuh tempo dalam 3 hari.` });
      localStorage.setItem(kunci, '1');
    }
  }, [rows]);

  async function ubahProgres(id: string, status: Status) {
    if (!oleh.trim()) return tampilkanPesan('Pilih nama pengubah terlebih dahulu di bagian atas halaman.');
    const lama = rows?.find((x) => x.id === id)?.status;
    const r = await fetch('/api/decisions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status, oleh }),
    });
    const j = await r.json();
    if (!r.ok) return tampilkanPesan(j.error);
    await muat();
    if (lama && lama !== status) {
      tampilkanToast(`Progres diubah ke ${LBL[status]}.`, {
        label: 'Batalkan',
        onClick: async () => {
          await fetch('/api/decisions', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, status: lama, oleh }),
          });
          muat();
        },
      });
    }
  }

  async function tandaiBaca(id: string) {
    if (!oleh.trim()) return tampilkanPesan('Pilih nama pengubah terlebih dahulu di bagian atas halaman.');
    const r = await fetch('/api/baca', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision_id: id, nama: oleh }),
    });
    const j = await r.json();
    if (!r.ok) return tampilkanPesan(j.error);
    const b = await fetch('/api/baca?ids=' + id, { cache: 'no-store' }).then((x) => x.json());
    setBaca((cur) => ({ ...cur, [id]: b[id] ?? cur[id] ?? [] }));
  }

  if (err) return <p className="rounded-2xl bg-red-50 p-4 text-red-700">Gagal memuat data: {err}</p>;
  if (!rows)
    return (
      <div className="space-y-4">
        {[0, 1, 2].map((k) => (
          <div key={k} className="h-28 animate-pulse rounded-2xl bg-white ring-1 ring-stone-200" />
        ))}
      </div>
    );

  const tglDasar = (d: Decision) => (dasar === 'rapat' ? tanggalRapat(d) : d.created_at.slice(0, 10));
  const dipilih = rows.filter(
    (d) => dalamPeriode(tglDasar(d), periode, bulanPilih) && (!picFilter || d.pic === picFilter),
  );
  const daftarPic = Array.from(new Set(rows.map((d) => d.pic).filter((x): x is string => !!x))).sort();
  const total = dipilih.length;
  const cnt = (s: Status) => dipilih.filter((d) => d.status === s).length;
  const nLate = dipilih.filter(isLate).length;
  const selesai = cnt('selesai');
  const pct = total ? Math.round((selesai / total) * 100) : 0;

  const kpi = [
    { label: 'Total keputusan', nilai: total, warna: 'text-stone-900', ikon: 'daftar' },
    { label: 'Belum dikerjakan', nilai: cnt('belum'), warna: 'text-stone-600', ikon: 'jam' },
    { label: 'Sedang dikerjakan', nilai: cnt('sedang'), warna: 'text-[#2f5fa8]', ikon: 'pensil' },
    { label: 'Selesai', nilai: selesai, warna: 'text-[#3a7a5a]', ikon: 'cek' },
    { label: 'Terlambat', nilai: nLate, warna: 'text-[#b3261e]', ikon: 'peringatan' },
    { label: 'Penyelesaian', nilai: `${pct}%`, warna: 'text-[#7a1f2b]', ikon: 'riwayat' },
  ];

  const grup = new Map<string, { judul: string; tanggal: string | null; items: Decision[] }>();
  dipilih.forEach((d) => {
    const k = d.meeting_id ?? 'tanpa';
    if (!grup.has(k)) grup.set(k, { judul: d.meetings?.judul ?? 'Tanpa notula', tanggal: d.meetings?.tanggal ?? null, items: [] });
    grup.get(k)!.items.push(d);
  });
  const perNotula = Array.from(grup.values())
    .sort((a, b) => (b.tanggal ?? '').localeCompare(a.tanggal ?? ''))
    .slice(0, 6);

  const hariIniStr = hariIni();
  const batas7 = tambahHari(7);
  const tenggat7 = dipilih
    .filter((d) => d.status !== 'selesai' && d.tenggat >= hariIniStr && d.tenggat <= batas7)
    .sort((a, b) => a.tenggat.localeCompare(b.tenggat));
  const terlambatList = dipilih.filter(isLate).sort((a, b) => a.tenggat.localeCompare(b.tenggat)).slice(0, 5);
  const terbaru = [...dipilih].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);

  // Perhatian Bersama: tanpa status. Tenggat dipakai sebagai tanggal sampai kapan pesan ditampilkan.
  const bersama = rows
    .filter((d) => d.subbag === 'Semua Subbag' && d.tenggat >= hariIni())
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const perSubbag = SUBBAG.filter((s) => s !== 'Semua Subbag').map((s) => {
    const items = dipilih.filter((d) => d.subbag === s);
    return { s, n: items.length, seg: STATUS.map((st) => ({ st, n: items.filter((d) => d.status === st).length })) };
  }).filter((x) => x.n > 0);

  const TAUTAN: Record<string, string> = {
    'Total keputusan': '/daftar',
    'Belum dikerjakan': '/daftar?f=belum',
    'Sedang dikerjakan': '/daftar?f=sedang',
    Selesai: '/daftar?f=selesai',
    Terlambat: '/daftar?f=terlambat',
    Penyelesaian: '/daftar',
  };
  const hariIniN = hariIni();
  const terlambatHariIni = rows.filter(isLate).length;
  const jatuhTempoDekat = rows.filter(
    (d) => d.status !== 'selesai' && hariLagi(d.tenggat) >= 0 && hariLagi(d.tenggat) <= 3,
  ).length;
  const bersamaBelumSaya = oleh
    ? rows.filter(
        (d) =>
          d.subbag === 'Semua Subbag' &&
          d.tenggat >= hariIniN &&
          !(baca[d.id] ?? []).some((x) => x.nama === oleh),
      ).length
    : null;

  const jumlahFilter = (dasar !== 'rapat' ? 1 : 0) + (picFilter ? 1 : 0);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-gradient-to-br from-[#7a1f2b] to-[#4a1219] p-5 text-white shadow-md">
        <h2 className="text-xs font-bold uppercase tracking-widest text-white/80">Hari ini</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link href="/daftar?f=terlambat" className="rounded-xl bg-white/10 p-4 transition hover:bg-white/20">
            <div className="text-3xl font-extrabold">{terlambatHariIni}</div>
            <div className="mt-1 text-sm font-semibold">Keputusan terlambat</div>
          </Link>
          <Link href="/daftar" className="rounded-xl bg-white/10 p-4 transition hover:bg-white/20">
            <div className="text-3xl font-extrabold">{jatuhTempoDekat}</div>
            <div className="mt-1 text-sm font-semibold">Jatuh tempo dalam 3 hari</div>
          </Link>
          {bersamaBelumSaya !== null ? (
            <a href="#perhatian-bersama" className="rounded-xl bg-white/10 p-4 transition hover:bg-white/20">
              <div className="text-3xl font-extrabold">{bersamaBelumSaya}</div>
              <div className="mt-1 text-sm font-semibold">Pesan bersama belum saya baca</div>
            </a>
          ) : (
            <div className="rounded-xl bg-white/5 p-4 text-sm text-white/80">
              Pilih nama Anda di bagian bawah untuk melihat pesan yang belum Anda baca.
            </div>
          )}
        </div>
      </section>

      {onboard && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-extrabold">Mulai dari sini</h2>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm">
                <li>Pilih <b>nama Anda</b> di bagian bawah panel ini. Ini wajib sebelum mengubah progres.</li>
                <li>Buka <b>Daftar Keputusan</b> untuk melihat dan mengubah progres lewat ikon pensil.</li>
                <li>Tambah keputusan baru lewat tombol <b>+</b> atau menu <b>Tambah Keputusan</b>.</li>
                <li>Panduan lengkap ada di menu <b>Panduan</b>.</li>
              </ol>
            </div>
            <button
              type="button"
              onClick={() => {
                localStorage.setItem('onboard-selesai', '1');
                setOnboard(false);
              }}
              className="flex-none rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              Mengerti
            </button>
          </div>
        </section>
      )}
      <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Pilih
            value={periode}
            onChange={(e) => setPeriode(e.target.value as Periode)}
            className="flex-1 md:w-48 md:flex-none"
          >
            <option value="semua">Semua waktu</option>
            <option value="bulan">Bulan ini</option>
            <option value="triwulan">Triwulan ini</option>
            <option value="bulanTertentu">Bulan tertentu</option>
          </Pilih>
          <button
            type="button"
            onClick={() => setBukaFilter(!bukaFilter)}
            aria-expanded={bukaFilter}
            aria-label="Buka atau tutup filter"
            className={`inline-flex flex-none items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold shadow-sm md:hidden ${
              bukaFilter || jumlahFilter > 0
                ? 'border-[#7a1f2b] bg-[#7a1f2b]/5 text-[#7a1f2b]'
                : 'border-stone-200 bg-white text-stone-700'
            }`}
          >
            <Ikon nama="daftar" className="h-4 w-4" />
            Filter
            {jumlahFilter > 0 && (
              <span className="rounded-full bg-[#7a1f2b] px-1.5 text-[11px] text-white">{jumlahFilter}</span>
            )}
          </button>
        </div>

        {periode === 'bulanTertentu' && (
          <input
            type="month"
            className={`${fieldCls} mt-3`}
            value={bulanPilih}
            onChange={(e) => setBulanPilih(e.target.value)}
          />
        )}

        <div className={`mt-3 gap-3 md:grid md:grid-cols-3 ${bukaFilter ? 'grid' : 'hidden md:grid'}`}>
          <Pilih value={dasar} onChange={(e) => setDasar(e.target.value as 'rapat' | 'dibuat')}>
            <option value="rapat">Dihitung dari tanggal rapat</option>
            <option value="dibuat">Dihitung dari tanggal dibuat</option>
          </Pilih>
          <Pilih value={picFilter} onChange={(e) => setPicFilter(e.target.value)}>
            <option value="">Semua penanggung jawab</option>
            {daftarPic.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Pilih>
          {notif !== 'granted' && notif !== 'unsupported' ? (
            <Btn variant="garis" onClick={async () => setNotif(await Notification.requestPermission())}>
              <Ikon nama="peringatan" className="h-4 w-4" /> Aktifkan pengingat
            </Btn>
          ) : (
            <div />
          )}
        </div>

        <div className="mt-3">
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-600">
            <Ikon nama="orang" className="h-3.5 w-3.5" /> Nama pengubah (wajib untuk mengubah progres)
          </label>
          <PilihPengubah value={oleh} onChange={setOleh} />
        </div>
      </div>
      {msg && <p className="text-sm text-stone-600">{msg}</p>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {kpi.map((k) => (
          <Link
            key={k.label}
            href={TAUTAN[k.label] ?? '/daftar'}
            className="block rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="flex items-center justify-between text-stone-600">
              <p className="text-sm">{k.label}</p>
              <Ikon nama={k.ikon} className="h-4 w-4" />
            </div>
            <p className={`mt-1 text-3xl font-extrabold ${k.warna}`}>{k.nilai}</p>
          </Link>
        ))}
      </div>

      <section className={kartu}>
        <h2 className="font-bold">Progres tindak lanjut</h2>
        <div className="mt-3 flex h-3.5 overflow-hidden rounded-full bg-stone-200">
          {STATUS.map((s) => (
            <div key={s} style={{ width: `${total ? (cnt(s) / total) * 100 : 0}%`, background: WARNA[s] }} />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-stone-600">
          {STATUS.map((s) => (
            <span key={s} className="flex items-center gap-2">
              <i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: WARNA[s] }} />
              {LBL[s]} {cnt(s)}
            </span>
          ))}
        </div>
      </section>

      <button
        type="button"
        onClick={() => setRincian(!rincian)}
        className="w-full rounded-xl border border-stone-200 bg-white py-3 text-sm font-semibold text-[#7a1f2b] shadow-sm md:hidden"
      >
        {rincian ? 'Sembunyikan rincian' : 'Lihat rincian (per subbag, notula, perhatian, tenggat)'}
      </button>
      <div className={`${rincian ? 'block' : 'hidden'} md:block`}>
      <section className={kartu}>
        <h2 className="font-bold">Per subbag</h2>
        <div className="mt-3 space-y-3">
          {perSubbag.map((x) => (
            <div key={x.s}>
              <div className="flex justify-between text-sm">
                <span className="font-medium">{x.s}</span>
                <span className="text-stone-600">
                  {x.seg.find((g) => g.st === 'selesai')?.n ?? 0} dari {x.n} selesai ·{' '}
                  <b className="text-stone-900">
                    {Math.round(((x.seg.find((g) => g.st === 'selesai')?.n ?? 0) / x.n) * 100)}%
                  </b>
                </span>
              </div>
              <div className="mt-1 flex h-3 overflow-hidden rounded-full bg-stone-200">
                {x.seg.map((g) =>
                  g.n ? <div key={g.st} style={{ width: `${(g.n / x.n) * 100}%`, background: WARNA[g.st] }} title={`${LBL[g.st]}: ${g.n}`} /> : null,
                )}
              </div>
            </div>
          ))}
          {perSubbag.length === 0 && <p className="text-sm text-stone-600">Belum ada data pada periode ini.</p>}
        </div>
      </section>
      </div>

      {bersama.length > 0 && (
        <section id="perhatian-bersama" className="overflow-hidden rounded-3xl border-2 border-red-600 bg-white shadow-xl ring-4 ring-red-600/10">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-red-700 to-red-600 px-6 py-5 text-white">
            <div className="flex items-center gap-4">
              <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/15">
                <Ikon nama="peringatan" className="h-8 w-8" />
              </div>
              <div>
                <h2 className="text-2xl font-black uppercase tracking-wider">Perhatian Bersama</h2>
                <p className="text-sm font-semibold text-white/90">Wajib dibaca oleh seluruh pegawai</p>
              </div>
            </div>
            <span className="rounded-full bg-white px-4 py-1.5 text-sm font-bold text-red-700">{bersama.length} pesan</span>
          </div>

          <div className="space-y-5 p-6">
            {bersama.map((d, idx) => (
              <PesanBersama
                key={d.id}
                d={d}
                nomor={idx + 1}
                sudah={baca[d.id] ?? []}
                pengubah={pengubahList}
                oleh={oleh}
                onBaca={tandaiBaca}
              />
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={`${rincian ? 'block' : 'hidden'} md:block`}>
<section className={kartu}>
          <h2 className="font-bold">Ringkasan per notula</h2>
          <div className="mt-3 space-y-4">
            {perNotula.map((g, i) => {
              const sel = g.items.filter((d) => d.status === 'selesai').length;
              const p = Math.round((sel / g.items.length) * 100);
              return (
                <div key={i} className="rounded-xl border border-stone-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-stone-900">{g.judul}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-600">
                        <Ikon nama="kalender" className="h-3.5 w-3.5" />
                        {g.tanggal ? fmt(g.tanggal) : 'Tanpa tanggal'}
                      </div>
                    </div>
                    <div className="flex-none text-right">
                      <div className="text-2xl font-extrabold leading-none text-[#7a1f2b]">{p}%</div>
                      <div className="mt-1 text-xs text-stone-600">
                        {sel} dari {g.items.length} selesai
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-stone-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#7a1f2b] to-[#b13a48]"
                      style={{ width: `${p}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {perNotula.length === 0 && <p className="text-sm text-stone-600">Belum ada notula pada periode ini.</p>}
          </div>
        </section>
</div>

        <section className={kartu}>
          <h2 className="font-bold">Perlu perhatian</h2>
          <div className="mt-3 space-y-4 text-sm">
            {terlambatList.map((d) => (
              <div key={d.id} className="rounded-xl border-l-4 border-red-600 bg-red-50 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
                  <Ikon nama="peringatan" className="h-3.5 w-3.5" /> Terlambat · {fmt(d.tenggat)}
                </div>
                <div className="mt-1 font-medium">{d.isi}</div>
                <div className="mt-2">
                  <StatusEdit value={d.status} onChange={(s) => ubahProgres(d.id, s)} />
                </div>
              </div>
            ))}
            {terlambatList.length === 0 && <p className="text-stone-600">Tidak ada keputusan yang terlambat.</p>}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={kartu}>
          <h2 className="font-bold">Tenggat 7 hari ke depan</h2>
          <div className="mt-3 space-y-4 text-sm">
            {tenggat7.map((d) => (
              <div key={d.id} className="border-b pb-3 last:border-0">
                <div className="font-medium">{d.isi}</div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-stone-600">
                  <span className="flex items-center gap-1"><Ikon nama="gedung" className="h-3.5 w-3.5" />{d.subbag}</span>
                  {d.pic && <span className="flex items-center gap-1"><Ikon nama="orang" className="h-3.5 w-3.5" />{d.pic}</span>}
                  <span className="flex items-center gap-1"><Ikon nama="kalender" className="h-3.5 w-3.5" />{fmt(d.tenggat)}</span>
                  {hariLagi(d.tenggat) <= 3 && (
                    <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {hariLagi(d.tenggat) === 0 ? 'HARI INI' : `H-${hariLagi(d.tenggat)}`}
                    </span>
                  )}
                </div>
                <div className="mt-2">
                  <StatusEdit value={d.status} onChange={(s) => ubahProgres(d.id, s)} />
                </div>
              </div>
            ))}
            {tenggat7.length === 0 && <p className="text-stone-600">Tidak ada tenggat dalam 7 hari ke depan.</p>}
          </div>
        </section>
        <div className={`${rincian ? 'block' : 'hidden'} md:block`}>
<section className={kartu}>
          <h2 className="font-bold">Keputusan terbaru</h2>
          <div className="mt-2 divide-y">
            {terbaru.map((d) => (
              <div key={d.id} className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:gap-4">
                <div className="min-w-0 flex-1 text-sm font-medium">{d.isi}</div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone-600 md:flex-none">
                  <span>{d.subbag}</span>
                  <span>{fmt(d.tenggat)}</span>
                  {isLate(d) ? (
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">Terlambat</span>
                  ) : (
                    <StatusChip status={d.status} />
                  )}
                </div>
              </div>
            ))}
            {terbaru.length === 0 && <p className="py-2 text-stone-600">Belum ada keputusan pada periode ini.</p>}
          </div>
        </section>
</div>

      </div>

    </div>
  );
}
