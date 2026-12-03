import { describe, expect, it } from 'vitest';
import { DrawingSession } from './session';

describe('leke cezası: lekeye çarpınca çizim süresi azalır', () => {
  it('ceza kalan süreyi düşürür ve tur erken biter; çizim başlamadan etkisizdir', () => {
    const s = new DrawingSession({ drawTimeMs: 3000 });
    s.start(0);
    s.penalize(500);
    expect(s.penaltyMs).toBe(0); // henüz çizilmiyor
    s.pointerDown(10, 10, 100);
    expect(s.remainingMs(100)).toBe(3000);
    s.penalize(500);
    expect(s.penaltyMs).toBe(500);
    expect(s.remainingMs(1100)).toBe(1500); // 1000 geçti + 500 ceza
    s.pointerMove(20, 20, 2600); // 2500 + 500 >= 3000: süre doldu
    expect(s.currentPhase).toBe('finished');
  });

  it('ceza çizim süresini aşamaz', () => {
    const s = new DrawingSession({ drawTimeMs: 1000 });
    s.start(0);
    s.pointerDown(0, 0, 0);
    s.penalize(5000);
    expect(s.penaltyMs).toBe(1000);
    expect(s.remainingMs(0)).toBe(0);
  });
});
