import { describe, expect, it } from 'vitest';
import { cityAt } from '../save/cityEntry';
import { generateMap, reachableSet } from '../world/generateMap';
import { ELEMENTS } from '../battle/damage/elements';
import { MINE_COOLDOWN_MS, MINE_FOOTPRINT, MINE_STAGES, MineBoard, generateMines, mineBlockedSet, mineEnemies, mineEntrance } from './mines';
import { Tile, isBlockedTile } from '../world/tiles';
import { tileAt } from '../world/generateMap';

const map = generateMap();
const mines = generateMines(map);

describe('madenler', () => {
  it('her şehrin dört element madeni vardır', () => {
    const cities = map.locations.filter((l) => l.kind === 'city');
    expect(mines).toHaveLength(cities.length * 4);
    for (const c of cities) expect(mines.filter((m) => m.cityId === c.id).map((m) => m.element).sort()).toEqual([...ELEMENTS].sort());
  });

  it('madenler yürünebilir arazide, surların dışında ve birbirinden ayrıdır; girişe ulaşılabilir', () => {
    const reach = reachableSet(map, map.spawn);
    for (const m of mines) {
      const e = mineEntrance(m);
      expect(reach.has(e.y * map.width + e.x), m.id).toBe(true);
      expect(cityAt(map.locations, m.tileX, m.tileY)).toBeNull();
      for (const f of MINE_FOOTPRINT) {
        const t = tileAt(map, m.tileX + f.dx, m.tileY + f.dy);
        expect(t === Tile.Grass || t === Tile.Sand, `${m.id} tepe karosu`).toBe(true);
      }
    }
    expect(new Set(mines.map((m) => `${m.tileX},${m.tileY}`)).size).toBe(mines.length);
    expect(new Set(mines.map((m) => m.id)).size).toBe(mines.length);
  });

  it('madene yalnızca önündeki karodan girilir: tepe yürünmez, giriş karosu açıktır', () => {
    const blocked = mineBlockedSet(mines);
    for (const m of mines) {
      const e = mineEntrance(m);
      expect(blocked.has(e.y * 100000 + e.x), m.id).toBe(false);
      expect(blocked.has(m.tileY * 100000 + m.tileX)).toBe(true);
      expect(blocked.has(m.tileY * 100000 + m.tileX - 1)).toBe(true); // yan
      expect(blocked.has((m.tileY - 1) * 100000 + m.tileX)).toBe(true); // arka
    }
  });

  it('madenler yolu kapatmaz: tepeler yürünmez sayılsa da girişlere hâlâ ulaşılır', () => {
    const blocked = mineBlockedSet(mines);
    const seen = new Set<number>();
    const q = [map.spawn.y * map.width + map.spawn.x];
    seen.add(q[0]);
    while (q.length) {
      const k = q.pop()!;
      const x = k % map.width;
      const y = Math.floor(k / map.width);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
        const nk = ny * map.width + nx;
        if (seen.has(nk) || isBlockedTile(tileAt(map, nx, ny)) || blocked.has(ny * 100000 + nx)) continue;
        seen.add(nk);
        q.push(nk);
      }
    }
    for (const m of mines) {
      const e = mineEntrance(m);
      expect(seen.has(e.y * map.width + e.x), m.id).toBe(true);
    }
  });

  it('üç düşman vardır; sonuncusu en güçlüdür', () => {
    for (const m of mines) {
      const foes = mineEnemies(map, m);
      expect(foes).toHaveLength(MINE_STAGES);
      expect(foes.every((f) => f.element === m.element)).toBe(true);
      expect(foes[2].tier).toBeGreaterThanOrEqual(foes[0].tier);
    }
  });
});

describe('MineBoard', () => {
  it('10 dakika dinlenir', () => {
    let t = 0;
    const b = new MineBoard(() => t);
    expect(b.isReady('a')).toBe(true);
    b.start('a');
    expect(b.isReady('a')).toBe(false);
    t = MINE_COOLDOWN_MS - 1000;
    expect(b.cooldownLeftMs('a')).toBe(1000);
    expect(b.isReady('b')).toBe(true);
    t = MINE_COOLDOWN_MS;
    expect(b.isReady('a')).toBe(true);
  });
});
