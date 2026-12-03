import { describe, expect, it } from 'vitest';
import { PlayerState } from './player';
import { WandInventory } from '../wands/inventory';
import { MERGE_COUNT, canMergeGear, canMergeWand, mergeGear, mergeWands, mergedGearId, mergedWandId } from './merge';
import { getItem } from './items';

describe('birleştirme: 3 eşya bir üst nadirlikte tek eşya', () => {
  it('kimlik: nadirlik bir artar, yuva, element ve seviye aynı kalır; en üst nadirlik birleşmez', () => {
    expect(mergedGearId('eq-robe-fire-2-5')).toBe('eq-robe-fire-3-5');
    expect(mergedGearId('eq-robe-fire-6-5')).toBeNull();
    expect(mergedGearId('kor-baharati')).toBeNull();
    expect(mergedWandId('wand-fire-attack-2-7')).toBe('wand-fire-attack-3-7');
    expect(mergedWandId('wand-fire-attack-6-7')).toBeNull();
  });

  it('3 ekipman tek üst nadirlik ekipman olur; 2 tane yetmez', () => {
    const p = new PlayerState();
    p.addItem('eq-hat-water-1-1', 2);
    expect(canMergeGear(p, 'eq-hat-water-1-1')).toBe(false);
    expect(mergeGear(p, 'eq-hat-water-1-1').ok).toBe(false);
    p.addItem('eq-hat-water-1-1', 1);
    const r = mergeGear(p, 'eq-hat-water-1-1');
    expect(r).toEqual({ ok: true, id: 'eq-hat-water-2-1' });
    expect(p.count('eq-hat-water-1-1')).toBe(0);
    expect(p.count('eq-hat-water-2-1')).toBe(1);
    expect(getItem('eq-hat-water-2-1')?.rarity).toBe(2);
  });

  it('kuşanılı kopya birleştirmeye girmez', () => {
    const p = new PlayerState();
    p.addItem('eq-hat-water-1-1', MERGE_COUNT);
    p.equip('eq-hat-water-1-1');
    expect(p.isEquipped('eq-hat-water-1-1')).toBe(true);
    expect(canMergeGear(p, 'eq-hat-water-1-1')).toBe(false);
    p.addItem('eq-hat-water-1-1', 1);
    expect(canMergeGear(p, 'eq-hat-water-1-1')).toBe(true);
  });

  it('asalar da birleşir', () => {
    const w = new WandInventory();
    w.setLevelProvider(() => 10);
    w.add('wand-fire-attack-2-3', 3);
    expect(canMergeWand(w, 'wand-fire-attack-2-3')).toBe(false); // biri kendiliğinden kuşanıldı
    w.add('wand-fire-attack-2-3', 1);
    expect(canMergeWand(w, 'wand-fire-attack-2-3')).toBe(true);
    expect(mergeWands(w, 'wand-fire-attack-2-3')).toEqual({ ok: true, id: 'wand-fire-attack-3-3' });
    expect(w.count('wand-fire-attack-3-3')).toBe(1);
    expect(w.count('wand-fire-attack-2-3')).toBe(1);
  });
});
