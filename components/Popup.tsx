'use client';

import { useEffect, useState } from 'react';
import Ikon from './Ikon';

export function tampilkanPesan(teks: string) {
  window.dispatchEvent(new CustomEvent('popup-pesan', { detail: teks }));
}

export function PopupHost() {
  const [teks, setTeks] = useState<string | null>(null);

  useEffect(() => {
    const h = (e: Event) => setTeks((e as CustomEvent<string>).detail);
    window.addEventListener('popup-pesan', h);
    return () => window.removeEventListener('popup-pesan', h);
  }, []);

  useEffect(() => {
    if (!teks) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') setTeks(null);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [teks]);

  if (!teks) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setTeks(null)}>
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 flex-none place-items-center rounded-full bg-amber-100 text-amber-700">
            <Ikon nama="peringatan" className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold text-stone-900">Perhatian</h3>
            <p className="mt-1 text-sm text-stone-800">{teks}</p>
          </div>
        </div>
        <div className="mt-5 flex justify-end">
          <button
            autoFocus
            className="rounded-xl bg-[#7a1f2b] px-4 py-2.5 text-sm font-bold text-white"
            onClick={() => setTeks(null)}
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}

type Aksi = { label: string; onClick: () => void | Promise<void> };
type ToastDetail = { teks: string; aksi?: Aksi };

// Notifikasi singkat. Jika ada aksi (misalnya Batalkan), tampil lebih lama.
export function tampilkanToast(teks: string, aksi?: Aksi) {
  window.dispatchEvent(new CustomEvent<ToastDetail>('toast-pesan', { detail: { teks, aksi } }));
}

export default PopupHost;

export function ToastHost() {
  const [data, setData] = useState<ToastDetail | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const h = (e: Event) => {
      const d = (e as CustomEvent<ToastDetail>).detail;
      setData(d);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setData(null), d.aksi ? 6000 : 3000);
    };
    window.addEventListener('toast-pesan', h);
    return () => {
      window.removeEventListener('toast-pesan', h);
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (!data) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white shadow-2xl md:bottom-6"
    >
      <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-white/20">
        <Ikon nama="cek" className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">{data.teks}</span>
      {data.aksi && (
        <button
          type="button"
          onClick={async () => {
            setData(null);
            await data.aksi!.onClick();
          }}
          className="flex-none rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-emerald-800"
        >
          {data.aksi.label}
        </button>
      )}
    </div>
  );
}
