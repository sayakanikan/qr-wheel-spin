'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

const INSTAGRAM_URL = 'https://www.instagram.com/rekallindo/';

function getVisitorId(): string {
  const key = 'qrspin_visitor_id';
  let id = window.localStorage.getItem(key);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

function JoinContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') ?? '';

  const [status, setStatus] = useState<
    'checking' | 'invalid' | 'already_submitted' | 'ready'
  >(() => (token ? 'checking' : 'invalid'));
  const [step, setStep] = useState<'follow' | 'name'>('follow');
  const [openedIg, setOpenedIg] = useState(false);
  const [returnedFromIg, setReturnedFromIg] = useState(false);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    const visitorId = getVisitorId();
    const igFlag = window.sessionStorage.getItem(`qrspin_ig_${token}`);

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/guest/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, visitorId }),
        });
        const data = (await res.json()) as {
          valid?: boolean;
          alreadySubmitted?: boolean;
        };
        if (cancelled) return;
        if (igFlag === '1') {
          setOpenedIg(true);
          setReturnedFromIg(true);
        }
        if (!data.valid) {
          setStatus('invalid');
        } else if (data.alreadySubmitted) {
          setStatus('already_submitted');
        } else {
          setStatus('ready');
        }
      } catch {
        if (!cancelled) setStatus('invalid');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!openedIg || returnedFromIg) return;

    const unlock = () => setReturnedFromIg(true);
    const onVisibility = () => {
      if (!document.hidden) unlock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', unlock);
    const fallback = window.setTimeout(unlock, 1800);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', unlock);
      window.clearTimeout(fallback);
    };
  }, [openedIg, returnedFromIg]);

  const handleOpenInstagram = () => {
    if (token) {
      window.sessionStorage.setItem(`qrspin_ig_${token}`, '1');
    }
    setOpenedIg(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedCompany = company.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName || !trimmedCompany || !trimmedPhone) {
      setError('Mohon lengkapi Nama, Nama Perusahaan, dan No. HP.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const visitorId = getVisitorId();
      const res = await fetch('/api/guest/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          visitorId,
          name: trimmedName,
          company: trimmedCompany,
          phone: trimmedPhone,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        alreadySubmitted?: boolean;
        error?: string;
      };
      if (data.ok || data.alreadySubmitted) {
        router.push('/watch');
        return;
      }
      setError(data.error || 'Gagal mendaftarkan data Anda.');
    } catch {
      setError('Gangguan jaringan. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[#DCE6F7] bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between border-b border-[#EDF2FA] pb-4">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/rekallindo-logo.png"
              alt="Logo Rekallindo"
              width={32}
              height={32}
              className="h-8 w-8 rounded-full object-contain"
            />
            <span className="font-display text-lg font-bold tracking-tight text-[#0A1F44]">
              Roda Rekallindo
            </span>
          </div>
          <Link
            href="/watch"
            className="text-xs font-semibold text-[#0033A0] hover:text-[#0D6EFD]"
          >
            Lihat Roda
          </Link>
        </div>

        {status === 'checking' && (
          <div className="py-12 text-center text-sm text-[#64748B]">
            Memeriksa sesi QR...
          </div>
        )}

        {status === 'invalid' && (
          <div className="pt-6 space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#0A1F44]">
              Sesi QR sudah berakhir
            </h1>
            <p className="text-sm leading-relaxed text-[#475569]">
              Pendaftaran sudah ditutup atau kode QR tidak lagi aktif. Anda tetap
              dapat menyaksikan putaran roda secara langsung.
            </p>
            <Link
              href="/watch"
              className="inline-flex w-full items-center justify-center rounded-xl bg-[#0033A0] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#00267A]"
            >
              Lihat Roda Undian
            </Link>
          </div>
        )}

        {status === 'already_submitted' && (
          <div className="pt-6 space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#0A1F44]">
              Data Anda sudah terdaftar di roda
            </h1>
            <p className="text-sm leading-relaxed text-[#475569]">
              Anda sudah melakukan pendaftaran untuk putaran ini. Silakan pantau
              hasil undian secara langsung.
            </p>
            <Link
              href="/watch"
              className="inline-flex w-full items-center justify-center rounded-xl bg-[#F2541B] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#D94412]"
            >
              Buka Roda Undian
            </Link>
          </div>
        )}

        {status === 'ready' && (
          <div className="pt-6">
            <div className="mb-6 flex items-center gap-2 text-xs font-semibold">
              <span
                className={`rounded-full px-3 py-1 ${
                  step === 'follow'
                    ? 'bg-[#EEF4FF] text-[#0033A0] border border-[#CFE0FF]'
                    : 'bg-[#ECFDF5] text-[#0F9D8A] border border-[#B7EBDF]'
                }`}
              >
                1. Follow @rekallindo
              </span>
              <span className="text-[#CBD5E1]">/</span>
              <span
                className={`rounded-full px-3 py-1 ${
                  step === 'name'
                    ? 'bg-[#EEF4FF] text-[#0033A0] border border-[#CFE0FF]'
                    : 'bg-[#F8FAFD] text-[#64748B] border border-[#E2E8F0]'
                }`}
              >
                2. Isi data diri
              </span>
            </div>

            {step === 'follow' ? (
              <div className="space-y-4">
                <h1 className="font-display text-2xl font-bold text-[#0A1F44]">
                  Follow @rekallindo dulu yuk!
                </h1>
                <p className="text-sm leading-relaxed text-[#475569]">
                  Buka profil Instagram kami, tekan Ikuti/Follow, lalu kembali ke
                  halaman ini untuk mengisi data diri Anda.
                </p>

                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleOpenInstagram}
                  className="inline-flex w-full items-center justify-center rounded-xl bg-[#F2541B] px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#D94412]"
                >
                  Follow @rekallindo di Instagram
                </a>

                {openedIg && (
                  <button
                    type="button"
                    disabled={!returnedFromIg}
                    onClick={() => setStep('name')}
                    className="inline-flex w-full items-center justify-center rounded-xl border border-[#0F9D8A] bg-[#ECFDF5] px-4 py-3 text-sm font-semibold text-[#0B7A6B] transition hover:bg-[#DCF9F0] disabled:opacity-50"
                  >
                    {returnedFromIg
                      ? 'Saya sudah follow @rekallindo — Lanjut'
                      : 'Menunggu Anda kembali dari Instagram...'}
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#0A1F44]">
                    Isi data diri Anda
                  </h1>
                  <p className="mt-1 text-sm leading-relaxed text-[#475569]">
                    Lengkapi data berikut untuk masuk ke dalam roda undian.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="guest-name"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Nama
                  </label>
                  <input
                    id="guest-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={60}
                    required
                    autoFocus
                    placeholder="Contoh: Nadia Pratama"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFD] px-3.5 py-2.5 text-sm text-[#0A1F44] placeholder:text-[#94A3B8] focus:border-[#0D6EFD] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="guest-company"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    Nama Perusahaan
                  </label>
                  <input
                    id="guest-company"
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    maxLength={80}
                    required
                    placeholder="Contoh: PT Rekall Indo Teknik"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFD] px-3.5 py-2.5 text-sm text-[#0A1F44] placeholder:text-[#94A3B8] focus:border-[#0D6EFD] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="guest-phone"
                    className="block text-xs font-semibold text-[#334155] mb-1.5"
                  >
                    No. HP
                  </label>
                  <input
                    id="guest-phone"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={20}
                    required
                    placeholder="Contoh: 081234567890"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFD] px-3.5 py-2.5 text-sm text-[#0A1F44] placeholder:text-[#94A3B8] focus:border-[#0D6EFD] focus:bg-white focus:outline-none"
                  />
                </div>

                {error && (
                  <p className="rounded-lg bg-[#FFF1ED] px-3 py-2 text-xs font-semibold text-[#C93B0B]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center rounded-xl bg-[#0033A0] px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#00267A] disabled:opacity-50"
                >
                  {submitting ? 'Mendaftarkan...' : 'Daftarkan ke Roda'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center px-4">
          <div className="text-sm text-[#64748B]">Memuat...</div>
        </main>
      }
    >
      <JoinContent />
    </Suspense>
  );
}
