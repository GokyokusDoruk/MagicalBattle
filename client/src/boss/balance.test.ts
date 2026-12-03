import { describe, expect, it } from 'vitest';
import { ELEMENTS } from '../battle/damage/elements';
import { TIERS, TIER_LEVEL } from '../enemies/catalog';
import { BOSSES } from './bosses';
import { expectedRarity, simulateBoss, simulateEnemy, typicalKit } from './simulate';

/**
 * Denge turu (Task 46): yetenekli tipik oyuncu (beceri 0.6 vekili, seviyeye göre kit ve yetenek dağılımı) karşısında hedefler.
 * Aralıklar bilerek geniştir (tohumlu ama 30 koşuluk örnek); amaç dengenin kayıp gitmesini yakalamaktır.
 */
const SKILL = 0.6;

describe('denge turu: dünya düşmanları (yetenekli oyuncu, kademe seviyesinde)', () => {
  const RUNS = 25;
  // [en az kazanma, en çok kazanma, en az kayıp can, en çok kayıp can]
  const TARGET: Record<number, [number, number, number, number]> = {
    // Faz 8: oyun başı ve ortası kolay ve kısa, son kademe zor (nadir ekipman şart)
    1: [0.92, 1, 0, 0.4],
    2: [0.92, 1, 0.05, 0.55],
    3: [0.78, 1, 0.2, 0.85],
    4: [0.4, 0.8, 0.4, 1],
  };

  for (const tier of TIERS) {
    it(`kademe ${tier}: kazanma ve can kaybı hedef aralıkta`, async () => {
      let wins = 0;
      let loss = 0;
      let n = 0;
      for (const el of ELEMENTS) {
        for (let i = 0; i < RUNS; i++) {
          const r = await simulateEnemy(el, tier, typicalKit(TIER_LEVEL[tier], { skills: true }), { playerSkill: SKILL, seed: 2000 + i * 11 });
          if (r.won) wins++;
          loss += (r.maxHp - r.hpLeft) / r.maxHp;
          n++;
        }
      }
      const [wMin, wMax, lMin, lMax] = TARGET[tier];
      expect(wins / n).toBeGreaterThanOrEqual(wMin);
      expect(wins / n).toBeLessThanOrEqual(wMax);
      expect(loss / n).toBeGreaterThanOrEqual(lMin);
      expect(loss / n).toBeLessThanOrEqual(lMax);
    }, 120000);
  }

  it('kademe yükseldikçe daha çok can kaybedilir', async () => {
    const losses: number[] = [];
    for (const tier of TIERS) {
      let loss = 0;
      for (let i = 0; i < 20; i++) {
        const r = await simulateEnemy('fire', tier, typicalKit(TIER_LEVEL[tier], { skills: true }), { playerSkill: SKILL, seed: 3000 + i * 13 });
        loss += (r.maxHp - r.hpLeft) / r.maxHp;
      }
      losses.push(loss / 20);
    }
    for (let i = 1; i < losses.length; i++) expect(losses[i]).toBeGreaterThan(losses[i - 1]);
  }, 120000);
});

describe('denge turu: bosslar (yetenekli oyuncu, hedef seviyede)', () => {
  const RUNS = 40;
  const TARGET: Record<number, [number, number]> = {
    // Faz 8 ekonomi eğrisi: 1-4 kolay, 5-6 orta, 7 zor, 8 çok zor (ekipman nadirliği seviyeye göre beklenen)
    1: [0.85, 1],
    2: [0.75, 1],
    3: [0.7, 1],
    4: [0.75, 1],
    5: [0.45, 0.85],
    6: [0.4, 0.85],
    7: [0.25, 0.7],
    8: [0.12, 0.55],
  };

  for (const boss of BOSSES) {
    it(`bölüm ${boss.chapter}: hedef seviyede yenilebilir ama kolay değil`, async () => {
      let wins = 0;
      for (let i = 0; i < RUNS; i++) {
        if ((await simulateBoss(boss.chapter, typicalKit(boss.targetLevel, { skills: true }), { playerSkill: SKILL, seed: 1000 + i * 7 })).won) wins++;
      }
      const [min, max] = TARGET[boss.chapter];
      expect(wins / RUNS).toBeGreaterThanOrEqual(min);
      expect(wins / RUNS).toBeLessThanOrEqual(max);
    }, 120000);
  }

  it('son bölümlerde nadir ekipman şarttır: nadirliği 2 basamak düşük oyuncu 6-8. bosslarda belirgin az kazanır', async () => {
    for (const ch of [6, 7, 8]) {
      const boss = BOSSES.find((b) => b.chapter === ch)!;
      const r = expectedRarity(boss.targetLevel);
      let ready = 0;
      let weak = 0;
      const N = 30;
      for (let i = 0; i < N; i++) {
        const seed = 1000 + i * 7;
        if ((await simulateBoss(ch, typicalKit(boss.targetLevel, { skills: true, rarity: r }), { playerSkill: SKILL, seed })).won) ready++;
        if ((await simulateBoss(ch, typicalKit(boss.targetLevel, { skills: true, rarity: r - 2 }), { playerSkill: SKILL, seed })).won) weak++;
      }
      expect(weak / N, `bölüm ${ch}`).toBeLessThanOrEqual(0.3);
      expect(weak, `bölüm ${ch}`).toBeLessThan(ready);
    }
  }, 240000);

  it('yetenekler gerçekten güç katar: yeteneksiz oyuncu hedef seviyede yetenekli olandan az kazanır (5-8. bölüm)', async () => {
    for (const ch of [5, 7, 8]) {
      const boss = BOSSES.find((b) => b.chapter === ch)!;
      let plain = 0;
      let skilled = 0;
      for (let i = 0; i < 30; i++) {
        const seed = 1000 + i * 7;
        if ((await simulateBoss(ch, typicalKit(boss.targetLevel), { playerSkill: SKILL, seed })).won) plain++;
        if ((await simulateBoss(ch, typicalKit(boss.targetLevel, { skills: true }), { playerSkill: SKILL, seed })).won) skilled++;
      }
      expect(skilled, `bölüm ${ch}`).toBeGreaterThan(plain);
    }
  }, 240000);
});
