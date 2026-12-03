import { equipmentId, parseEquipmentId } from './equipment';
import type { PlayerState } from './player';
import { MAX_RARITY, makeWand, parseWandId, wandIdOf, type Rarity } from '../wands/catalog';
import type { WandInventory } from '../wands/inventory';

/**
 * Birleştirme: aynı eşyadan (aynı yuva, element, nadirlik ve seviye) **3 tane** bir üst nadirlikte tek eşya olur.
 * Eşyalar çok düşer ama yüksek nadirlik pazarda çok pahalıdır; asıl yol savaş kazanıp düşenleri birleştirmektir.
 * Seviye korunur. En yüksek nadirlik (Mistik) birleşmez. Kuşanılı kopya birleştirmeye girmez.
 */
export const MERGE_COUNT = 3;

export type MergeResult = { ok: true; id: string } | { ok: false; reason: string };

/** Bir ekipmanın birleşince olacağı eşya kimliği; birleşemiyorsa null */
export function mergedGearId(id: string): string | null {
  const p = parseEquipmentId(id);
  if (!p || p.rarity >= MAX_RARITY) return null;
  return equipmentId(p.slot, p.element, (p.rarity + 1) as Rarity, p.level);
}

/** Bir asanın birleşince olacağı asa kimliği; birleşemiyorsa null */
export function mergedWandId(id: string): string | null {
  const p = parseWandId(id);
  if (!p || p.rarity >= MAX_RARITY) return null;
  return wandIdOf({ ...p, rarity: (p.rarity + 1) as Rarity });
}

/** Birleştirmeye girebilecek kopya sayısı (kuşanılı kopya sayılmaz) */
export function mergeableGear(player: PlayerState, id: string): number {
  return Math.max(0, player.count(id) - (player.isEquipped(id) ? 1 : 0));
}

export function mergeableWands(wands: WandInventory, id: string): number {
  return Math.max(0, wands.count(id) - (wands.isEquipped(id) ? 1 : 0));
}

export function canMergeGear(player: PlayerState, id: string): boolean {
  return mergedGearId(id) !== null && mergeableGear(player, id) >= MERGE_COUNT;
}

export function canMergeWand(wands: WandInventory, id: string): boolean {
  return mergedWandId(id) !== null && mergeableWands(wands, id) >= MERGE_COUNT;
}

/** 3 ekipmanı bir üst nadirlikte tek ekipmana çevirir. */
export function mergeGear(player: PlayerState, id: string): MergeResult {
  const to = mergedGearId(id);
  if (!to) return { ok: false, reason: 'Bu eşya daha fazla birleşemez.' };
  if (mergeableGear(player, id) < MERGE_COUNT) return { ok: false, reason: `Birleştirmek için ${MERGE_COUNT} tane aynı eşya gerekir.` };
  player.removeItem(id, MERGE_COUNT);
  if (!player.addItem(to, 1)) {
    player.addItem(id, MERGE_COUNT); // geri al
    return { ok: false, reason: 'Çantanda yer yok.' };
  }
  return { ok: true, id: to };
}

/** 3 asayı bir üst nadirlikte tek asaya çevirir. */
export function mergeWands(wands: WandInventory, id: string): MergeResult {
  const to = mergedWandId(id);
  if (!to || !makeWand(parseWandId(to)!)) return { ok: false, reason: 'Bu asa daha fazla birleşemez.' };
  if (mergeableWands(wands, id) < MERGE_COUNT) return { ok: false, reason: `Birleştirmek için ${MERGE_COUNT} tane aynı asa gerekir.` };
  wands.remove(id, MERGE_COUNT);
  if (!wands.add(to, 1)) {
    wands.add(id, MERGE_COUNT);
    return { ok: false, reason: 'Çantanda yer yok.' };
  }
  return { ok: true, id: to };
}
