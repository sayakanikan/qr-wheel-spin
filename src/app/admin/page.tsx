'use client';

import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { useWheelState } from '@/components/useWheelState';
import { WheelCanvas } from '@/components/WheelCanvas';
import { WinnersList } from '@/components/WinnersList';

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatTimeId(ts: number): string {
  return new Date(ts).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function AdminPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [pin, setPin] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const { state, applyState, serverOffset, refresh } = useWheelState(1500);

  const [durationPreset, setDurationPreset] = useState<
    'unlimited' | '1' | '3' | '5' | '10' | 'custom'
  >('unlimited');
  const [customMinutes, setCustomMinutes] = useState('15');
  const [baseUrlOverride, setBaseUrlOverride] = useState('');
  const [showUrlOverride, setShowUrlOverride] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [nowTick, setNowTick] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [tableLimit, setTableLimit] = useState(50);
  const [showAllPills, setShowAllPills] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/auth', { cache: 'no-store' });
        const data = (await res.json()) as { authenticated?: boolean };
        if (!cancelled) {
          setAuthenticated(Boolean(data.authenticated));
          setAuthChecked(true);
        }
      } catch {
        if (!cancelled) setAuthChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!state?.session.active || state.session.mode !== 'timed') return;
    const timer = window.setInterval(() => setNowTick(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [state?.session.active, state?.session.mode]);

  const joinUrl = useMemo(() => {
    if (!state?.session.active || !state.session.token) return '';
    const origin =
      baseUrlOverride.trim().replace(/\/+$/, '') ||
      (typeof window !== 'undefined' ? window.location.origin : '');
    return `${origin}/join?token=${encodeURIComponent(state.session.token)}`;
  }, [state?.session.active, state?.session.token, baseUrlOverride]);

  const allParticipants = useMemo(
    () => state?.allParticipants ?? [],
    [state?.allParticipants],
  );

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allParticipants;
    return allParticipants.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.company.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q),
    );
  }, [allParticipants, searchQuery]);

  const visibleParticipants = filteredParticipants.slice(0, tableLimit);

  useEffect(() => {
    if (!joinUrl) return;
    let cancelled = false;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0A1F44', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [joinUrl]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setAuthError(data.error || 'PIN salah.');
      } else {
        setAuthenticated(true);
        setPin('');
        await refresh();
      }
    } catch {
      setAuthError('Gagal memverifikasi PIN.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/auth', { method: 'DELETE' });
    setAuthenticated(false);
    await refresh();
  };

  const handleStartQr = async () => {
    setBusyAction('qr');
    setActionError(null);
    let durationMinutes: number | null = null;
    if (durationPreset === 'custom') {
      const parsed = Number(customMinutes);
      if (Number.isFinite(parsed) && parsed > 0) durationMinutes = parsed;
    } else if (durationPreset !== 'unlimited') {
      durationMinutes = Number(durationPreset);
    }

    try {
      const res = await fetch('/api/admin/qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ durationMinutes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Gagal memulai sesi QR.');
      } else {
        applyState(data);
      }
    } catch {
      setActionError('Gangguan jaringan saat memulai sesi QR.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStopQr = async () => {
    setBusyAction('stop');
    setActionError(null);
    try {
      const res = await fetch('/api/admin/qr', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Gagal menghentikan sesi QR.');
      } else {
        applyState(data);
      }
    } catch {
      setActionError('Gangguan jaringan saat menghentikan sesi QR.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSpin = async () => {
    setBusyAction('spin');
    setActionError(null);
    try {
      const res = await fetch('/api/admin/spin', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Gagal memutar roda.');
      } else {
        applyState(data);
      }
    } catch {
      setActionError('Gangguan jaringan saat memutar roda.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReset = async () => {
    setBusyAction('reset');
    setActionError(null);
    try {
      const res = await fetch('/api/admin/reset', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'Gagal mereset putaran.');
      } else {
        applyState(data);
        setConfirmReset(false);
      }
    } catch {
      setActionError('Gangguan jaringan saat mereset putaran.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyUrl = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Abaikan izin clipboard
    }
  };

  const handleDownloadQr = async () => {
    if (!joinUrl) return;
    try {
      const qrHighRes = await QRCode.toDataURL(joinUrl, {
        width: 520,
        margin: 2,
        color: { dark: '#0A1F44', light: '#FFFFFF' },
      });

      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 980;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background card
      ctx.fillStyle = '#F4F7FC';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Top royal-blue banner
      ctx.fillStyle = '#0033A0';
      ctx.fillRect(0, 0, canvas.width, 190);

      // Load logo
      const loadImg = (src: string) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });

      try {
        const logoImg = await loadImg('/rekallindo-logo.png');
        ctx.save();
        ctx.beginPath();
        ctx.arc(110, 95, 48, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.clip();
        ctx.drawImage(logoImg, 68, 53, 84, 84);
        ctx.restore();
      } catch {
        // Lanjutkan tanpa logo jika gagal memuat
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 36px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Wheel of Spin', 180, 88);

      ctx.fillStyle = '#FFD166';
      ctx.font = '600 22px Inter, sans-serif';
      ctx.fillText('Scan QR & Follow @rekallindo di Instagram', 180, 128);

      // White QR container
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#DCE6F7';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(100, 235, 600, 600, 28);
      ctx.fill();
      ctx.stroke();

      const qrImg = await loadImg(qrHighRes);
      ctx.drawImage(qrImg, 140, 275, 520, 520);

      // Footer instruction
      ctx.fillStyle = '#0A1F44';
      ctx.font = '700 24px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Isi Nama, Nama Perusahaan & No. HP Anda', 400, 895);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 18px Inter, sans-serif';
      ctx.fillText('@rekallindo', 400, 932);

      const link = document.createElement('a');
      link.download = 'qr-rekallindo.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch {
      setActionError('Gagal mengunduh gambar QR.');
    }
  };

  if (!authChecked) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="text-sm text-[#64748B]">Memuat studio admin...</div>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4 py-10">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-2xl border border-[#DCE6F7] bg-white p-6 sm:p-8 shadow-sm space-y-5"
        >
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/rekallindo-logo.png"
              alt="Logo Rekallindo"
              width={44}
              height={44}
              className="h-11 w-11 rounded-full object-contain"
            />
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0A1F44]">
                Masuk Admin
              </h1>
              <p className="text-xs text-[#64748B]">Wheel of Spin</p>
            </div>
          </div>

          <p className="text-sm text-[#475569]">
            Masukkan PIN admin untuk mengelola sesi QR dan memutar roda undian.
          </p>

          <div>
            <label
              htmlFor="admin-pin"
              className="block text-xs font-semibold text-[#334155] mb-1.5"
            >
              PIN Admin
            </label>
            <input
              id="admin-pin"
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              autoFocus
              required
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFD] px-3.5 py-3 text-sm text-[#0A1F44] focus:border-[#0D6EFD] focus:bg-white focus:outline-none"
            />
          </div>

          {authError && (
            <p className="rounded-lg bg-[#FFF1ED] px-3 py-2 text-xs font-semibold text-[#C93B0B]">
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full rounded-xl bg-[#0033A0] px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#00267A] disabled:opacity-50"
          >
            {loggingIn ? 'Memverifikasi...' : 'Buka Studio Admin'}
          </button>
        </form>
      </main>
    );
  }

  const isSpinning = Boolean(state?.activeSpin);
  const canSpin =
    Boolean(state) && !isSpinning && (state?.participants.length ?? 0) > 0;
  const latestWinner =
    state && state.winners.length > 0
      ? state.winners[state.winners.length - 1]
      : null;

  const remainingMs =
    state?.session.active &&
    state.session.mode === 'timed' &&
    state.session.expiresAt
      ? state.session.expiresAt -
        (nowTick ? nowTick + serverOffset : state.serverNow)
      : null;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[#DCE6F7] bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/rekallindo-logo.png"
              alt="Logo Rekallindo"
              width={36}
              height={36}
              className="h-9 w-9 rounded-full object-contain"
            />
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0A1F44]">
              Wheel of Spin
            </h1>
            <span className="rounded-full border border-[#CFE0FF] bg-[#EEF4FF] px-2.5 py-0.5 text-xs font-semibold text-[#0033A0]">
              Admin
            </span>
            <span className="rounded-full border border-[#DCE6F7] bg-[#F8FAFD] px-2.5 py-0.5 text-xs font-medium text-[#64748B]">
              SQLite Lokal
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="rounded-xl border border-[#DCE6F7] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] transition hover:border-[#0D6EFD] hover:text-[#0033A0]"
              >
                Reset Putaran
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busyAction === 'reset'}
                  onClick={handleReset}
                  className="rounded-xl bg-[#C93B0B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#A62E06]"
                >
                  Konfirmasi Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-xl border border-[#DCE6F7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#475569]"
                >
                  Batal
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-[#DCE6F7] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] transition hover:border-[#0D6EFD] hover:text-[#0033A0]"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 space-y-6">
        {actionError && (
          <div className="rounded-xl border border-[#FFD0C2] bg-[#FFF1ED] px-4 py-3 text-sm font-semibold text-[#C93B0B]">
            {actionError}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
          <section className="rounded-2xl border border-[#DCE6F7] bg-white p-5 sm:p-8 flex flex-col items-center shadow-xs">
            <WheelCanvas
              participants={state?.participants ?? []}
              activeSpin={state?.activeSpin ?? null}
              serverOffset={serverOffset}
              onSpinComplete={() => void refresh()}
            />

            <button
              type="button"
              disabled={!canSpin || busyAction === 'spin'}
              onClick={handleSpin}
              className="mt-6 w-full max-w-xs rounded-xl bg-[#F2541B] px-6 py-3.5 font-display text-base font-bold text-white shadow-sm transition hover:bg-[#D94412] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-[#E2E8F0] disabled:text-[#64748B]"
            >
              {isSpinning
                ? 'Sedang Berputar...'
                : (state?.participants.length ?? 0) === 0
                  ? 'Menunggu Peserta'
                  : 'Putar Roda'}
            </button>

            {!isSpinning && state?.lastSpin && (
              <div className="mt-5 w-full max-w-md rounded-2xl border border-[#FFD080] bg-[#FFF8EB] px-5 py-4 text-center">
                <p className="text-xs font-bold uppercase tracking-wide text-[#D97706]">
                  Terpilih &amp; dihapus dari roda
                </p>
                <p className="font-display mt-1 text-2xl font-bold text-[#0A1F44]">
                  {state.lastSpin.winnerName}
                </p>
                <p className="text-sm font-medium text-[#475569]">
                  {state.lastSpin.winnerCompany}
                </p>
              </div>
            )}

            <div className="mt-6 w-full border-t border-[#EDF2FA] pt-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                <span>Peserta di roda</span>
                <span className="tabular-nums text-[#0033A0]">
                  {state?.participants.length ?? 0}
                </span>
              </div>
              {state && state.participants.length > 0 && (
                <>
                  <div className="mt-2.5 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                    {(showAllPills
                      ? state.participants
                      : state.participants.slice(0, 40)
                    ).map((p) => (
                      <span
                        key={p.id}
                        className="rounded-full border border-[#DCE6F7] bg-[#F4F7FC] px-2.5 py-1 text-xs font-medium text-[#0A1F44]"
                      >
                        {p.name}
                      </span>
                    ))}
                  </div>
                  {state.participants.length > 40 && (
                    <button
                      type="button"
                      onClick={() => setShowAllPills((v) => !v)}
                      className="mt-2 text-xs font-semibold text-[#0033A0] hover:text-[#0D6EFD]"
                    >
                      {showAllPills
                        ? 'Tampilkan lebih sedikit'
                        : `Lihat semua (${state.participants.length})`}
                    </button>
                  )}
                </>
              )}
            </div>
          </section>

          <aside className="space-y-5">
            <WinnersList
              winners={state?.winners ?? []}
              latestWinnerId={latestWinner?.id ?? null}
              showPhone={true}
            />

            <section className="rounded-2xl border border-[#DCE6F7] bg-white p-5 space-y-5 shadow-xs">
              <div className="flex items-center justify-between border-b border-[#EDF2FA] pb-3">
                <h2 className="font-display text-base font-bold text-[#0A1F44]">
                  Sesi QR Pendaftaran
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    state?.session.active
                      ? 'bg-[#ECFDF5] text-[#0B7A6B] border border-[#B7EBDF]'
                      : 'bg-[#F8FAFD] text-[#64748B] border border-[#E2E8F0]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      state?.session.active ? 'bg-[#0F9D8A]' : 'bg-[#94A3B8]'
                    }`}
                  />
                  {state?.session.active ? 'Aktif' : 'Ditutup'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#DCE6F7] bg-[#F4F7FC] p-3.5">
                  <div className="text-xs font-semibold text-[#475569]">
                    Sudah Scan
                  </div>
                  <div className="font-display tabular-nums mt-1 text-2xl font-bold text-[#0033A0]">
                    {state?.stats.scannedCount ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-[#DCE6F7] bg-[#F4F7FC] p-3.5">
                  <div className="text-xs font-semibold text-[#475569]">
                    Sudah Daftar
                  </div>
                  <div className="font-display tabular-nums mt-1 text-2xl font-bold text-[#0033A0]">
                    {state?.stats.submittedCount ?? 0}
                  </div>
                </div>
              </div>

              {!state?.session.active ? (
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-semibold text-[#475569] mb-2">
                      Durasi sesi
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['unlimited', 'Tanpa Batas'],
                          ['1', '1m'],
                          ['3', '3m'],
                          ['5', '5m'],
                          ['10', '10m'],
                          ['custom', 'Kustom'],
                        ] as const
                      ).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setDurationPreset(value)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                            durationPreset === value
                              ? 'bg-[#0033A0] text-white'
                              : 'border border-[#DCE6F7] bg-[#F8FAFD] text-[#475569] hover:text-[#0A1F44]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {durationPreset === 'custom' && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={1440}
                          value={customMinutes}
                          onChange={(e) => setCustomMinutes(e.target.value)}
                          className="w-24 rounded-lg border border-[#CBD5E1] bg-[#F8FAFD] px-3 py-1.5 text-sm text-[#0A1F44] focus:border-[#0D6EFD] focus:bg-white focus:outline-none"
                        />
                        <span className="text-xs font-medium text-[#475569]">
                          menit
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busyAction === 'qr'}
                    onClick={handleStartQr}
                    className="w-full rounded-xl bg-[#0033A0] px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#00267A] disabled:opacity-50"
                  >
                    {busyAction === 'qr' ? 'Memulai...' : 'Mulai Sesi QR'}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-xl border border-[#DCE6F7] bg-[#F4F7FC] px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-[#475569]">
                      {state.session.mode === 'unlimited'
                        ? 'Durasi'
                        : 'Sisa waktu'}
                    </span>
                    <span className="tabular-nums font-bold text-[#0033A0]">
                      {state.session.mode === 'unlimited'
                        ? 'Tanpa batas (hingga dihentikan)'
                        : formatRemaining(remainingMs ?? 0)}
                    </span>
                  </div>

                  {joinUrl && qrDataUrl && (
                    <div className="flex flex-col items-center gap-3 rounded-xl border border-[#DCE6F7] bg-white p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={qrDataUrl}
                        alt="Kode QR pendaftaran peserta"
                        width={200}
                        height={200}
                        className="h-[200px] w-[200px]"
                      />
                      <button
                        type="button"
                        onClick={handleDownloadQr}
                        className="w-full rounded-xl border border-[#CFE0FF] bg-[#EEF4FF] px-3 py-2 text-xs font-semibold text-[#0033A0] transition hover:bg-[#DCE8FF]"
                      >
                        Unduh QR (PNG)
                      </button>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={joinUrl}
                        aria-label="Tautan pendaftaran peserta"
                        className="w-full rounded-lg border border-[#DCE6F7] bg-[#F8FAFD] px-2.5 py-1.5 text-xs text-[#475569]"
                      />
                      <button
                        type="button"
                        onClick={handleCopyUrl}
                        className="shrink-0 rounded-lg border border-[#DCE6F7] bg-white px-3 py-1.5 text-xs font-semibold text-[#0A1F44] hover:bg-[#F4F7FC]"
                      >
                        {copied ? 'Tersalin' : 'Salin Link'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowUrlOverride((v) => !v)}
                      className="text-xs font-medium text-[#64748B] hover:text-[#0A1F44]"
                    >
                      {showUrlOverride
                        ? 'Sembunyikan URL dasar'
                        : 'Ubah URL dasar QR'}
                    </button>

                    {showUrlOverride && (
                      <input
                        type="url"
                        value={baseUrlOverride}
                        onChange={(e) => setBaseUrlOverride(e.target.value)}
                        placeholder="https://domain-anda.com"
                        className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFD] px-2.5 py-1.5 text-xs text-[#0A1F44] focus:border-[#0D6EFD] focus:bg-white focus:outline-none"
                      />
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busyAction === 'stop'}
                    onClick={handleStopQr}
                    className="w-full rounded-xl border border-[#FFD0C2] bg-[#FFF1ED] px-4 py-2.5 text-sm font-semibold text-[#C93B0B] transition hover:bg-[#FFE3DA] disabled:opacity-50"
                  >
                    {busyAction === 'stop' ? 'Menghentikan...' : 'Hentikan Sesi'}
                  </button>
                </div>
              )}
            </section>
          </aside>
        </div>

        <section className="rounded-2xl border border-[#DCE6F7] bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2FA] pb-3.5">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0A1F44]">
                Semua Data Peserta
              </h2>
              <p className="text-xs text-[#64748B]">
                Data lengkap peserta yang tersimpan di SQLite lokal.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setTableLimit(50);
                }}
                placeholder="Cari nama, perusahaan, HP..."
                className="w-48 sm:w-64 rounded-xl border border-[#CBD5E1] bg-[#F8FAFD] px-3 py-1.5 text-xs text-[#0A1F44] placeholder:text-[#94A3B8] focus:border-[#0D6EFD] focus:bg-white focus:outline-none"
              />
              <span className="tabular-nums rounded-full bg-[#EEF4FF] px-3 py-1 text-xs font-semibold text-[#0033A0] border border-[#CFE0FF]">
                {allParticipants.length} peserta
              </span>
            </div>
          </div>

          {filteredParticipants.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#64748B]">
              {allParticipants.length === 0
                ? 'Belum ada peserta yang mendaftar.'
                : 'Tidak ada peserta yang cocok dengan pencarian.'}
            </p>
          ) : (
            <>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#EDF2FA] text-xs font-semibold text-[#475569]">
                      <th className="py-2.5 pr-3">No</th>
                      <th className="py-2.5 pr-4">Nama</th>
                      <th className="py-2.5 pr-4">Nama Perusahaan</th>
                      <th className="py-2.5 pr-4">No. HP</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Waktu Daftar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {visibleParticipants.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-[#F8FAFD]">
                        <td className="tabular-nums py-2.5 pr-3 text-xs font-medium text-[#64748B]">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 pr-4 font-semibold text-[#0A1F44]">
                          {p.name}
                        </td>
                        <td className="py-2.5 pr-4 text-[#334155]">
                          {p.company}
                        </td>
                        <td className="tabular-nums py-2.5 pr-4 text-[#334155]">
                          {p.phone}
                        </td>
                        <td className="py-2.5 pr-4">
                          {p.status === 'selected' ? (
                            <span className="inline-flex items-center rounded-full bg-[#FFF8EB] border border-[#FFD080] px-2.5 py-0.5 text-xs font-semibold text-[#D97706]">
                              Terpilih #{p.selectedOrder}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-[#EEF4FF] border border-[#CFE0FF] px-2.5 py-0.5 text-xs font-semibold text-[#0033A0]">
                              Di Roda
                            </span>
                          )}
                        </td>
                        <td className="tabular-nums py-2.5 text-right text-xs text-[#64748B]">
                          {formatTimeId(p.joinedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {filteredParticipants.length > tableLimit && (
                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setTableLimit((n) => n + 50)}
                    className="rounded-xl border border-[#DCE6F7] bg-[#F4F7FC] px-4 py-2 text-xs font-semibold text-[#0033A0] hover:bg-[#E8F0FE]"
                  >
                    Tampilkan 50 lagi ({filteredParticipants.length - tableLimit}{' '}
                    tersisa)
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
