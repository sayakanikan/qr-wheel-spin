'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveSpin, WheelParticipant } from '@/lib/store';

const SLICE_PALETTE = [
  { bg: '#0047B3', fg: '#FFFFFF' },
  { bg: '#FFA800', fg: '#0A1F44' },
  { bg: '#F2541B', fg: '#FFFFFF' },
  { bg: '#0D74E7', fg: '#FFFFFF' },
  { bg: '#0F9D8A', fg: '#FFFFFF' },
  { bg: '#FFD166', fg: '#0A1F44' },
  { bg: '#E63956', fg: '#FFFFFF' },
  { bg: '#3B5BDB', fg: '#FFFFFF' },
];

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  life: number;
}

interface SpinAnimState {
  id: string;
  startRotation: number;
  targetRotation: number;
  localStartMs: number;
  durationMs: number;
  snapshot: WheelParticipant[];
  completed: boolean;
}

function hashSeed(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return ((h >>> 0) % 1000) / 1000;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

function normalizeAngle(rad: number): number {
  const twoPi = Math.PI * 2;
  return ((rad % twoPi) + twoPi) % twoPi;
}

const MAX_VISUAL_SLICES = 32;

function getVisualWheel(
  list: WheelParticipant[],
  winnerIndex?: number,
  seedId?: string,
): { items: WheelParticipant[]; visualWinnerIndex: number } {
  if (list.length <= MAX_VISUAL_SLICES) {
    return { items: list, visualWinnerIndex: winnerIndex ?? -1 };
  }

  if (winnerIndex === undefined || winnerIndex < 0 || winnerIndex >= list.length) {
    return { items: list.slice(0, MAX_VISUAL_SLICES), visualWinnerIndex: -1 };
  }

  const startOffset = seedId
    ? Math.floor(hashSeed(seedId) * list.length)
    : 0;
  const picked: WheelParticipant[] = [];
  const step = Math.max(1, Math.floor(list.length / MAX_VISUAL_SLICES));
  const idx = startOffset;
  let winnerPos = -1;

  for (let i = 0; i < MAX_VISUAL_SLICES; i++) {
    const candidateIdx = (idx + i * step) % list.length;
    if (candidateIdx === winnerIndex) winnerPos = picked.length;
    picked.push(list[candidateIdx]);
  }

  if (winnerPos === -1) {
    winnerPos = seedId
      ? Math.floor(hashSeed(`${seedId}:pos`) * MAX_VISUAL_SLICES)
      : 0;
    picked[winnerPos] = list[winnerIndex];
  }

  return { items: picked, visualWinnerIndex: winnerPos };
}

function truncateLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

export function WheelCanvas({
  participants,
  activeSpin,
  serverOffset,
  onSpinComplete,
}: {
  participants: WheelParticipant[];
  activeSpin: ActiveSpin | null;
  serverOffset: number;
  onSpinComplete?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);

  const rotationRef = useRef(0);
  const lastSliceRef = useRef(-1);
  const confettiRef = useRef<ConfettiPiece[]>([]);
  const spinAnimRef = useRef<SpinAnimState | null>(null);
  const participantsRef = useRef(participants);
  const serverOffsetRef = useRef(serverOffset);
  const onSpinCompleteRef = useRef(onSpinComplete);
  const rafIdRef = useRef<number>(0);
  const drawFrameRef = useRef<() => void>(() => {});

  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  useEffect(() => {
    serverOffsetRef.current = serverOffset;
  }, [serverOffset]);

  useEffect(() => {
    onSpinCompleteRef.current = onSpinComplete;
  }, [onSpinComplete]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const playTick = useCallback(() => {
    if (!soundEnabledRef.current) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(740, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(260, ctx.currentTime + 0.028);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.03);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.032);
    } catch {
      // Abaikan error autoplay audio
    }
  }, []);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const size = Math.max(280, Math.min(container.clientWidth || 480, 520));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2 + 8;
    const outerRadius = size / 2 - 22;
    const wheelRadius = outerRadius - 14;

    const anim = spinAnimRef.current;
    const rawList =
      anim && !anim.completed && anim.snapshot.length > 0
        ? anim.snapshot
        : participantsRef.current;
    const list =
      anim && !anim.completed && anim.snapshot.length > 0
        ? anim.snapshot
        : getVisualWheel(rawList).items;

    let pointerTilt = 0;
    let isActivelySpinning = false;

    if (anim && !anim.completed && anim.snapshot.length > 0) {
      const elapsed = performance.now() - anim.localStartMs;
      const rawT = Math.min(Math.max(elapsed / anim.durationMs, 0), 1);
      const eased = easeOutQuart(rawT);
      rotationRef.current =
        anim.startRotation + (anim.targetRotation - anim.startRotation) * eased;

      const sliceAngle = (Math.PI * 2) / anim.snapshot.length;
      const pointerLocal = normalizeAngle(-Math.PI / 2 - rotationRef.current);
      const currentSlice = Math.floor(pointerLocal / sliceAngle);
      if (
        lastSliceRef.current !== -1 &&
        currentSlice !== lastSliceRef.current &&
        rawT < 1
      ) {
        playTick();
      }
      lastSliceRef.current = currentSlice;

      if (rawT < 1) {
        isActivelySpinning = true;
        const slicePhase = (pointerLocal % sliceAngle) / sliceAngle;
        if (slicePhase < 0.18) {
          pointerTilt = (1 - slicePhase / 0.18) * 0.32;
        }
      } else {
        anim.completed = true;
        const reducedMotion = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        ).matches;
        if (!reducedMotion) {
          const pieces: ConfettiPiece[] = [];
          for (let i = 0; i < 48; i++) {
            const angle = (Math.PI * 2 * i) / 48 + (Math.random() - 0.5) * 0.2;
            const speed = 2.8 + Math.random() * 5;
            pieces.push({
              x: cx + Math.cos(angle) * (wheelRadius * 0.18),
              y: cy + Math.sin(angle) * (wheelRadius * 0.18),
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 1.8,
              size: 5 + Math.random() * 6,
              color: SLICE_PALETTE[i % SLICE_PALETTE.length].bg,
              rotation: Math.random() * Math.PI * 2,
              vRot: (Math.random() - 0.5) * 0.25,
              life: 1,
            });
          }
          confettiRef.current = pieces;
        }
        window.setTimeout(() => {
          onSpinCompleteRef.current?.();
        }, 180);
      }
    } else {
      lastSliceRef.current = -1;
    }

    // Outer royal-blue carnival bezel
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#002D85';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0047B3';
    ctx.stroke();
    ctx.restore();

    if (list.length === 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#F4F7FC';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#D5E0F2';
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = '600 15px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Menunggu peserta bergabung', cx, cy + 48);
      ctx.restore();
    } else {
      const count = list.length;
      const sliceAngle = (Math.PI * 2) / count;
      const fontSize =
        count <= 8 ? 16 : count <= 16 ? 14 : count <= 28 ? 12 : 10;

      for (let i = 0; i < count; i++) {
        const a0 = rotationRef.current + i * sliceAngle;
        const a1 = a0 + sliceAngle;
        const palette = SLICE_PALETTE[i % SLICE_PALETTE.length];

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, wheelRadius, a0, a1);
        ctx.closePath();
        ctx.fillStyle = palette.bg;
        ctx.fill();
        ctx.lineWidth = count > 24 ? 1 : 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        // Name label
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a0 + sliceAngle / 2);
        ctx.fillStyle = palette.fg;
        ctx.font = `700 ${fontSize}px Inter, sans-serif`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const textMaxWidth = wheelRadius * 0.62;
        const label = truncateLabel(ctx, list[i].name, textMaxWidth);
        ctx.fillText(label, wheelRadius - 18, 0);
        ctx.restore();
      }

      // Chasing bezel bulbs at slice boundaries (16 to 32 bulbs)
      const bulbCount = Math.min(Math.max(count, 16), 32);
      const bulbStep = (Math.PI * 2) / bulbCount;
      const chasePhase = isActivelySpinning
        ? Math.floor(performance.now() / 110) % 2
        : 0;
      for (let i = 0; i < bulbCount; i++) {
        const angle =
          (count >= 16 ? rotationRef.current : 0) + i * bulbStep;
        const px = cx + Math.cos(angle) * (wheelRadius + 7);
        const py = cy + Math.sin(angle) * (wheelRadius + 7);
        const lit = (i + chasePhase) % 2 === 0;
        ctx.beginPath();
        ctx.arc(px, py, bulbCount > 28 ? 2.4 : 3.6, 0, Math.PI * 2);
        ctx.fillStyle = lit ? '#FFC300' : '#FFFFFF';
        ctx.fill();
      }
    }

    // Center white medallion with Rekallindo logo
    const hubRadius = 32;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, hubRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0033A0';
    ctx.stroke();

    const logo = logoImgRef.current;
    if (logo && logo.complete && logo.naturalWidth > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, hubRadius - 5, 0, Math.PI * 2);
      ctx.clip();
      const imgSize = (hubRadius - 5) * 2;
      ctx.drawImage(logo, cx - imgSize / 2, cy - imgSize / 2, imgSize, imgSize);
    }
    ctx.restore();

    // Top pointer needle (12 o'clock)
    ctx.save();
    ctx.translate(cx, cy - wheelRadius - 6);
    ctx.rotate(-pointerTilt);
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.lineTo(-14, -10);
    ctx.lineTo(14, -10);
    ctx.closePath();
    ctx.fillStyle = '#F2541B';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.restore();

    // Confetti overlay
    if (confettiRef.current.length > 0) {
      const nextPieces: ConfettiPiece[] = [];
      for (const p of confettiRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.15;
        p.rotation += p.vRot;
        p.life -= 0.015;
        if (p.life > 0) {
          ctx.save();
          ctx.globalAlpha = Math.max(p.life, 0);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
          ctx.restore();
          nextPieces.push(p);
        }
      }
      confettiRef.current = nextPieces;
    }

    if (isActivelySpinning || confettiRef.current.length > 0) {
      rafIdRef.current = window.requestAnimationFrame(() =>
        drawFrameRef.current(),
      );
    } else {
      rafIdRef.current = 0;
    }
  }, [playTick]);

  useEffect(() => {
    drawFrameRef.current = drawFrame;
  }, [drawFrame]);

  // Load Rekallindo logo once
  useEffect(() => {
    const img = new Image();
    img.src = '/rekallindo-logo.png';
    img.onload = () => {
      logoImgRef.current = img;
      drawFrame();
    };
  }, [drawFrame]);

  // Redraw when participants list changes (only when not actively spinning)
  useEffect(() => {
    if (!spinAnimRef.current || spinAnimRef.current.completed) {
      drawFrame();
    }
  }, [participants, drawFrame]);

  // Start animation ONLY when a new activeSpin.id arrives
  useEffect(() => {
    if (!activeSpin || activeSpin.participantsSnapshot.length === 0) {
      return;
    }
    if (spinAnimRef.current?.id === activeSpin.id) {
      return;
    }

    const { items: visualSnapshot, visualWinnerIndex } = getVisualWheel(
      activeSpin.participantsSnapshot,
      activeSpin.winnerIndex,
      activeSpin.id,
    );

    const count = visualSnapshot.length;
    const sliceAngle = (Math.PI * 2) / count;
    const jitter = (hashSeed(activeSpin.id) - 0.5) * 0.5 * sliceAngle;
    const desiredMod = normalizeAngle(
      -Math.PI / 2 - (visualWinnerIndex + 0.5) * sliceAngle + jitter,
    );
    const startRotation = normalizeAngle(rotationRef.current);
    const delta = normalizeAngle(desiredMod - startRotation);
    const targetRotation = startRotation + 7 * Math.PI * 2 + delta;

    const elapsedAlready = Math.max(
      0,
      Date.now() + serverOffsetRef.current - activeSpin.startedAt,
    );

    spinAnimRef.current = {
      id: activeSpin.id,
      startRotation,
      targetRotation,
      localStartMs: performance.now() - elapsedAlready,
      durationMs: activeSpin.durationMs,
      snapshot: visualSnapshot,
      completed: false,
    };

    if (rafIdRef.current) {
      window.cancelAnimationFrame(rafIdRef.current);
    }
    rafIdRef.current = window.requestAnimationFrame(drawFrame);
  }, [activeSpin, drawFrame]);

  // Resize observer
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => drawFrame());
    observer.observe(container);
    return () => {
      observer.disconnect();
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, [drawFrame]);

  return (
    <div className="relative flex flex-col items-center">
      <div
        ref={containerRef}
        className="w-full max-w-[520px] flex items-center justify-center"
      >
        <canvas
          ref={canvasRef}
          aria-label="Wheel of Spin"
          className="block select-none"
        />
      </div>
      <button
        type="button"
        onClick={() => setSoundEnabled((prev) => !prev)}
        className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#D5E0F2] bg-[#F4F7FC] px-3.5 py-1 text-xs font-medium text-[#334155] transition hover:border-[#0D6EFD] hover:text-[#0033A0]"
        aria-label={soundEnabled ? 'Matikan suara roda' : 'Aktifkan suara roda'}
      >
        <span>{soundEnabled ? 'Suara Aktif' : 'Suara Mati'}</span>
      </button>
      {participants.length > MAX_VISUAL_SLICES && (
        <p className="mt-2 text-xs text-[#64748B]">
          Menampilkan {MAX_VISUAL_SLICES} dari {participants.length} peserta di
          roda (semua peserta tetap diundi).
        </p>
      )}
    </div>
  );
}
