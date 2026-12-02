import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// Dipanggil otomatis setiap hari oleh Vercel Cron (lihat vercel.json).
// Tujuannya: menjaga project Supabase tetap aktif supaya tidak di-pause karena tidak dipakai.
export async function GET(req: Request) {
  // Jika CRON_SECRET diisi di Vercel, hanya panggilan dari Vercel Cron yang diterima.
  const rahasia = process.env.CRON_SECRET;
  if (rahasia && req.headers.get('authorization') !== `Bearer ${rahasia}`) {
    return NextResponse.json({ error: 'Tidak diizinkan' }, { status: 401 });
  }

  const { error } = await supabaseAdmin().from('meetings').select('id').limit(1);
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, waktu: new Date().toISOString() });
}
