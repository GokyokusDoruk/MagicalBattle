import { LOGICAL_SIZE } from '../battle/gesture/config';
import { clampPose, partAt, poseLimb, rotatePuppet, silhouetteShape, type PuppetPart, type TargetPose } from '../battle/damage/target';
import { paintSilhouette } from './drawingCanvas';

/** Sıradaki duruş: her basışta farklı, tahmin edilemeyen bir kukla duruşu */
const nextPose = (p: number | undefined): number => 1 + (((p ?? 0) * 7919 + 104729) % 997);

/** Yer seçimi için tanınan süre; dolunca o anki yer kabul edilir (kuklayı kurmak için 7 → 10 sn) */
export const POSITION_PICK_MS = 10000;

/**
 * Faz 3: savunan, saldırıdan önce kendi yerini ve kukla duruşunu seçer. Tuvalde kendi silüetin durur. Kukla gibi oynatılır:
 * - başı, ellerini ya da ayaklarını tutup sürükleyince o uç oraya gider (dirsek ve diz kendiliğinden bükülür, baş boynu döndürür),
 * - gövdeden tutup sürükleyince bütün kukla yer değiştirir, ⟲ ⟳ ile döner, 🎲 rastgele bir duruş verir.
 * Silüetin boyu sabittir ve tuvalin dışına çıkamaz. "Tamam" ya da süre dolunca seçilen duruş döner.
 * `host` içine çizilir; bitince temizlenir.
 */
export function pickPosition(host: HTMLElement, start: TargetPose, limitMs = POSITION_PICK_MS): Promise<TargetPose> {
  host.innerHTML = `<div data-focus-ui class="flex h-full flex-col items-center justify-center gap-3 bg-slate-950/85 p-3 mobile:pb-[calc(var(--sab)+0.75rem)] mobile:landscape:gap-1 mobile:landscape:py-1">
      <h2 class="text-lg font-bold text-sky-200 mobile:landscape:text-base">Yerini seç</h2>
      <p class="text-center text-xs text-slate-300 mobile:landscape:hidden">Kukla gibi oynat: <b class="text-sky-200">başını, ellerini, ayaklarını</b> tutup sürükle; gövdeden tutunca yer değiştirir. Parlak halka başın: rakip onu ayırt edemez.</p>
      <canvas class="mb-draw touch-none rounded-lg border-2 border-sky-200/50 bg-slate-950" style="width:min(88vw,60vh);width:min(88vw,60dvh);aspect-ratio:1;touch-action:none;cursor:grab"></canvas>
      <div class="mb-draw w-[min(88vw,60vh)] w-[min(88vw,60dvh)]">
        <div class="h-2 overflow-hidden rounded bg-white/10"><div data-fill class="h-full w-full bg-sky-300"></div></div>
        <div class="mt-2 flex justify-between gap-2">
          <span class="flex gap-2">
            <button data-rot="-20" type="button" aria-label="Sola döndür" class="rounded bg-white/10 px-3 py-1.5 text-lg leading-none text-sky-100 hover:bg-white/20">⟲</button>
            <button data-rot="20" type="button" aria-label="Sağa döndür" class="rounded bg-white/10 px-3 py-1.5 text-lg leading-none text-sky-100 hover:bg-white/20">⟳</button>
            <button data-turn type="button" aria-label="Rastgele duruş" class="rounded bg-white/10 px-3 py-1.5 text-sky-100 hover:bg-white/20">🎲</button>
          </span>
          <button data-ok type="button" class="rounded bg-sky-300 px-4 py-1.5 font-bold text-slate-900">Tamam</button>
        </div>
      </div></div>`;
  const canvas = host.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const fill = host.querySelector<HTMLElement>('[data-fill]')!;
  let pose = clampPose(start);
  let drag: { id: number; x: number; y: number; cx: number; cy: number; part: PuppetPart | null } | null = null;

  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  const toLogical = (e: PointerEvent): { x: number; y: number } => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * LOGICAL_SIZE, y: ((e.clientY - r.top) / r.height) * LOGICAL_SIZE };
  };
  const render = (): void => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const k = canvas.width / LOGICAL_SIZE;
    paintSilhouette(ctx, pose, k, 'self');
    // Tutulabilen uçlar: el ve ayaklarda kesikli halka (baş zaten parlak halkalı); tutulan uç dolu parlar
    const sh = silhouetteShape(pose);
    const ends: [PuppetPart, { x: number; y: number; r: number }][] = [['armL', sh.ends[0]], ['armR', sh.ends[1]], ['legL', sh.ends[2]], ['legR', sh.ends[3]], ['head', sh.head]];
    ctx.save();
    ctx.lineWidth = 2 * k;
    for (const [part, c] of ends) {
      ctx.beginPath();
      ctx.arc(c.x * k, c.y * k, (c.r + 3) * k, 0, Math.PI * 2);
      if (drag?.part === part) {
        ctx.fillStyle = 'rgba(186,230,253,0.35)';
        ctx.fill();
      }
      if (part !== 'head') {
        ctx.setLineDash([5 * k, 4 * k]);
        ctx.strokeStyle = 'rgba(186,230,253,0.75)';
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  return new Promise((resolve) => {
    const began = performance.now();
    const timer = window.setInterval(() => {
      const left = Math.max(0, 1 - (performance.now() - began) / limitMs);
      fill.style.width = `${left * 100}%`;
      if (left <= 0) done();
    }, 50);
    const done = (): void => {
      window.clearInterval(timer);
      host.innerHTML = '';
      resolve(pose);
    };
    // Silüetin herhangi bir yerinden (ya da tuvalin her yerinden) tutup sürüklenir: göreli hareket
    canvas.addEventListener('pointerdown', (e) => {
      if (drag) return;
      e.preventDefault();
      const p = toLogical(e);
      // Uç (baş, el, ayak) tutulduysa kukla gibi o uç oynar; yoksa bütün kukla taşınır
      drag = { id: e.pointerId, x: p.x, y: p.y, cx: pose.cx, cy: pose.cy, part: partAt(pose, p.x, p.y, 10) };
      render();
      canvas.style.cursor = 'grabbing';
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // yakalama reddedilirse sürükleme yine çalışır
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const p = toLogical(e);
      pose = drag.part ? poseLimb(pose, drag.part, p.x, p.y) : clampPose({ cx: drag.cx + (p.x - drag.x), cy: drag.cy + (p.y - drag.y), pose: pose.pose, angles: pose.angles });
      render();
    });
    const release = (e: PointerEvent): void => {
      if (drag && e.pointerId === drag.id) drag = null;
      canvas.style.cursor = 'grab';
      render();
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    host.querySelector('[data-ok]')!.addEventListener('click', done);
    host.querySelectorAll<HTMLButtonElement>('[data-rot]').forEach((b) =>
      b.addEventListener('click', () => {
        pose = rotatePuppet(pose, Number(b.dataset.rot));
        render();
      }),
    );
    // Rastgele bir kukla duruşu (kollar, bacaklar, baş başka yerde, gövde başka açıda); yer duruşun sınırlarına yeniden çekilir
    host.querySelector('[data-turn]')!.addEventListener('click', () => {
      pose = clampPose({ cx: pose.cx, cy: pose.cy, pose: nextPose(pose.pose) });
      render();
    });
    render();
  });
}
