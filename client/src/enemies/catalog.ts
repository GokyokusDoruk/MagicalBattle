import type { Element } from '../battle/damage/elements';
import type { FighterInit } from '../battle/flow/engine';
import { playerMaxHp } from '../economy/health';
import type { PlayerStats } from '../boss/bosses';
import { enemySkills } from './skills';

/**
 * Dünya düşmanları (Task 28): haritada dolaşan yaratıklar. Dokunursan savaş başlar; yenince ganimet (loot.ts) düşer.
 * Her düşmanın bir elementi ve bir kademesi (1-4) vardır; kademe haritanın başlangıçtan uzaklığına göre artar.
 */

export type Tier = 1 | 2 | 3 | 4;
export const TIERS: readonly Tier[] = [1, 2, 3, 4];

export interface EnemyKind {
  element: Element;
  name: string;
  /** Yenince düşebilen ticari mal (düşmanın elementinin malı) */
  material: string;
}

export const ENEMY_KINDS: Readonly<Record<Element, EnemyKind>> = {
  fire: { element: 'fire', name: 'Ateş Büyücüsü', material: 'kor-baharati' },
  water: { element: 'water', name: 'Su Büyücüsü', material: 'derin-inci' },
  earth: { element: 'earth', name: 'Toprak Büyücüsü', material: 'tas-cevheri' },
  air: { element: 'air', name: 'Hava Büyücüsü', material: 'bulut-ipegi' },
};

/** Kademeye göre düşmanın seviyesi (can, güç ve ödül buradan gelir) */
export const TIER_LEVEL: Readonly<Record<Tier, number>> = { 1: 2, 2: 5, 3: 9, 4: 14 };

export interface EnemyStats {
  name: string;
  level: number;
  hp: number;
  basePower: number;
  armor: number;
  skill: number;
  money: number;
  xp: number;
}

/**
 * Denge turu (Task 46, Faz 8 ile yeniden): yetenekli vekil oyuncuya (tipik kit, beceri 0.6, seviyenin beklenen ekipman nadirliği) karşı
 * hedefler: kademe 1-2 ~%100 galibiyet ve kısa savaş (4-5 tur), kademe 3 ~%90, kademe 4 ~%55 (nadirlik 2 basamak düşükse ~%30).
 * Çarpanlar can ve güce uygulanır.
 */
export const ENEMY_TUNING: Readonly<Record<Tier, { hp: number; power: number }>> = {
  1: { hp: 1.275, power: 1.3 }, // 1.5 × 0.85: erken savaşlar kısa
  2: { hp: 1.36, power: 1.35 }, // 1.6 × 0.85
  3: { hp: 1.925, power: 1.55 }, // 1.75 × 1.1, güç × 1.05
  4: { hp: 2.57, power: 1.86 }, // 1.9 × 1.35, güç × 1.2 (son kademe: nadir ekipman şart)
};

/** Düşmanın görünen adı: "5. seviye Ateş Büyücüsü"; en güçlü kademe "14. seviye Kadim Ateş Büyücüsü". */
export function enemyTitle(element: Element, tier: Tier): string {
  const kind = ENEMY_KINDS[element].name;
  return `${TIER_LEVEL[tier]}. seviye ${tier === 4 ? 'Kadim ' : ''}${kind}`;
}

/** Bir düşmanın sayıları. Boss'lardan belirgin zayıftır (Vael: 310 can, 115 güç). */
export function enemyStats(element: Element, tier: Tier): EnemyStats {
  const level = TIER_LEVEL[tier];
  return {
    name: enemyTitle(element, tier),
    level,
    hp: Math.round((90 + level * 12) * ENEMY_TUNING[tier].hp),
    basePower: Math.round((60 + level * 2) * ENEMY_TUNING[tier].power),
    armor: Math.min(0.2, 0.01 * level),
    skill: Math.min(0.55, 0.2 + level * 0.02),
    money: 6 + level * 4,
    xp: 12 + level * 6,
  };
}

/** Savaşın dövüşçüleri: takım 0 = oyuncu (mevcut canıyla), takım 1 = düşman. */
export function enemyFighters(element: Element, tier: Tier, player: PlayerStats): FighterInit[] {
  const s = enemyStats(element, tier);
  const skills = enemySkills(element, tier);
  return [
    {
      name: player.name,
      team: 0,
      control: 'human',
      maxHp: playerMaxHp(player.level),
      hp: player.hp,
      armor: player.armor,
      gear: player.gear,
      dealtMultiplier: player.dealtMultiplier,
      takenMultiplier: player.takenMultiplier,
      spells: player.spells,
      passives: player.passives,
      wands: player.wands,
    },
    {
      name: s.name,
      team: 1,
      control: 'bot',
      maxHp: s.hp,
      basePower: s.basePower,
      armor: s.armor,
      spells: skills.spells,
      passives: skills.passives,
      ai: { skill: s.skill, elements: { [element]: 3 } },
    },
  ];
}
