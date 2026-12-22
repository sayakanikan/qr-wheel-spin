'use client';

import type { Winner } from '@/lib/store';

export function WinnersList({
  winners,
  latestWinnerId,
  showPhone = false,
}: {
  winners: Winner[];
  latestWinnerId?: string | null;
  showPhone?: boolean;
}) {
  return (
    <section className="rounded-2xl border border-[#DCE6F7] bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between border-b border-[#EDF2FA] pb-3">
        <h2 className="font-display text-base font-bold text-[#0A1F44]">
          Daftar Pemenang Terpilih
        </h2>
        <span className="tabular-nums rounded-full bg-[#EEF4FF] px-2.5 py-0.5 text-xs font-semibold text-[#0033A0] border border-[#CFE0FF]">
          {winners.length}
        </span>
      </div>

      {winners.length === 0 ? (
        <p className="py-8 text-center text-sm text-[#64748B]">
          Nama pemenang akan muncul di sini setelah roda diputar.
        </p>
      ) : (
        <ol className="mt-3 max-h-[340px] space-y-2 overflow-y-auto pr-1">
          {[...winners].reverse().map((winner, idx) => {
            const isLatest = latestWinnerId
              ? winner.id === latestWinnerId
              : idx === 0;
            return (
              <li
                key={winner.id}
                className={`flex items-start justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm transition ${
                  isLatest
                    ? 'border border-[#FFD080] bg-[#FFF8EB] text-[#0A1F44]'
                    : 'border border-[#EDF2FA] bg-[#F8FAFD] text-[#0A1F44]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`tabular-nums mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      isLatest
                        ? 'bg-[#F2541B] text-white'
                        : 'bg-[#DCE6F7] text-[#0033A0]'
                    }`}
                  >
                    {winner.selectedOrder}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{winner.name}</div>
                    <div className="truncate text-xs text-[#64748B]">
                      {winner.company}
                      {showPhone && winner.phone ? ` · ${winner.phone}` : ''}
                    </div>
                  </div>
                </div>
                {isLatest && (
                  <span className="ml-2 shrink-0 rounded-full bg-[#F2541B]/10 px-2 py-0.5 text-[11px] font-semibold text-[#F2541B]">
                    Terpilih
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
