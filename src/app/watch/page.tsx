'use client';

import { useState } from 'react';
import { useWheelState } from '@/components/useWheelState';
import { WheelCanvas } from '@/components/WheelCanvas';
import { WinnersList } from '@/components/WinnersList';

export default function WatchPage() {
  const { state, serverOffset, loading, error, refresh } = useWheelState(1500);
  const [showAllPills, setShowAllPills] = useState(false);

  const isSpinning = Boolean(state?.activeSpin);
  const latestWinner =
    state && state.winners.length > 0
      ? state.winners[state.winners.length - 1]
      : null;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[#DCE6F7] bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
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
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CFE0FF] bg-[#EEF4FF] px-2.5 py-0.5 text-xs font-semibold text-[#0033A0]">
              <span
                className={`h-2 w-2 rounded-full ${
                  isSpinning ? 'bg-[#F2541B] animate-pulse' : 'bg-[#0F9D8A]'
                }`}
              />
              {isSpinning ? 'Sedang Berputar' : 'Hanya Lihat'}
            </span>
          </div>

          <div className="tabular-nums text-xs sm:text-sm font-semibold text-[#475569]">
            {state ? `${state.stats.remainingCount} peserta di roda` : 'Memuat...'}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {error && !state ? (
          <div className="rounded-2xl border border-[#FFD0C2] bg-white p-6 text-center text-sm font-medium text-[#C93B0B]">
            {error}
          </div>
        ) : loading && !state ? (
          <div className="py-20 text-center text-sm text-[#64748B]">
            Memuat roda undian...
          </div>
        ) : state ? (
          <div className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
            <section className="rounded-2xl border border-[#DCE6F7] bg-white p-5 sm:p-8 flex flex-col items-center shadow-xs">
              <WheelCanvas
                participants={state.participants}
                activeSpin={state.activeSpin}
                serverOffset={serverOffset}
                onSpinComplete={() => void refresh()}
              />

              {!isSpinning && state.lastSpin && (
                <div className="mt-6 w-full max-w-md rounded-2xl border border-[#FFD080] bg-[#FFF8EB] px-5 py-4 text-center">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#D97706]">
                    Selamat kepada pemenang!
                  </p>
                  <p className="font-display mt-1 text-2xl font-bold text-[#0A1F44]">
                    {state.lastSpin.winnerName}
                  </p>
                  <p className="text-sm font-medium text-[#475569]">
                    {state.lastSpin.winnerCompany}
                  </p>
                </div>
              )}

              {state.session.active && (
                <p className="mt-4 text-xs font-medium text-[#475569]">
                  Pendaftaran QR sedang dibuka — pindai kode QR acara untuk ikut
                  undian.
                </p>
              )}
            </section>

            <aside className="space-y-4">
              <WinnersList
                winners={state.winners}
                latestWinnerId={latestWinner?.id ?? null}
              />

              <section className="rounded-2xl border border-[#DCE6F7] bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-[#0A1F44]">
                    Peserta Tersisa
                  </h2>
                  <span className="tabular-nums text-xs font-semibold text-[#0033A0]">
                    {state.participants.length}
                  </span>
                </div>
                {state.participants.length === 0 ? (
                  <p className="mt-2 text-xs text-[#64748B]">
                    Belum ada peserta di roda.
                  </p>
                ) : (
                  <>
                    <div className="mt-3 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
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
                        className="mt-2.5 text-xs font-semibold text-[#0033A0] hover:text-[#0D6EFD]"
                      >
                        {showAllPills
                          ? 'Tampilkan lebih sedikit'
                          : `Lihat semua (${state.participants.length})`}
                      </button>
                    )}
                  </>
                )}
              </section>
            </aside>
          </div>
        ) : null}
      </main>
    </div>
  );
}
