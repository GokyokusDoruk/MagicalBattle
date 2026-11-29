import { ApiClient, ApiError, resolveApiUrl, type ApiUser } from './api/client';
import { LocalApi, isLocalUser } from './api/localApi';
import { Narrator } from './audio/narrator';
import { getSoundEngine } from './audio/sfx/engine';
import { CHAPTER_SCENES } from './data/story/scenes';
import { getItem } from './economy/items';
import { PlayerState } from './economy/player';
import { watchTouchDevice } from './input/device';
import { InputManager } from './input/inputManager';
import { KeyboardSource } from './input/keyboard';
import { QuestEngine, type QuestCompletion } from './quests/engine';
import { normalizeSave, savePointForCity, validatePlayerName, type SaveData } from './save/saveData';
import { SaveManager } from './save/saveManager';
import { Carry } from './inventory/carry';
import { applyDrop, dropCandidates } from './inventory/exitDrop';
import { GroundLoot } from './world/groundLoot';
import { locationAt } from './save/cityEntry';
import { ExitDropUi } from './ui/exitDropUi';
import { GroundPileUi } from './ui/groundPileUi';
import { STARTER_WAND_ID } from './wands/catalog';
import { WandInventory } from './wands/inventory';
import { RegenAccumulator, activePassive, wandBattlePassives } from './wands/passives';
import { WandStock } from './wands/stock';
import { GearStock } from './economy/gearStock';
import { BagUi } from './ui/bagUi';
import { chapterChoiceTrees, linesTree } from './dialogue/moralDialogues';
import { finalLines } from './morality/final';
import { Morality, moralBonusText, needleOf } from './morality/morality';
import { getBoss } from './boss/bosses';
import { moneyLoss, nearestHealer, respawnLines } from './economy/death';
import { CURRENCIES, CURRENCY_NAMES, cityCurrency, currencyAt, type Currency } from './economy/currency';
import { DialogueUi } from './ui/dialogueUi';
import { runBossFight, type HealHooks } from './ui/bossFight';
import { runWorldFight, type BribeOption } from './ui/worldFight';
import { bribeCost } from './enemies/bribe';
import { playEncounterIntro } from './ui/encounterIntro';
import { EnemyBoard, type EnemySpot } from './enemies/spots';
import { DANGER_LOOT_BOOST, WORLD_ENEMIES, dangerZoneAt, isDangerEnemy } from './enemies/dangerZones';
import { EncounterGuard, zoneEncounter } from './enemies/zones';
import { MINE_DROP_BOOST, MINE_SPOTS, MineBoard, mineEnemies } from './enemies/mines';
import { confirmMine } from './ui/mineUi';
import { CHEST_SPOTS, chestGuards, rollChestLoot } from './enemies/chests';
import { confirmChest } from './ui/chestUi';
import { chestLootHint, enemyLootHint, mineLootHint } from './enemies/lootPreview';
import { showLootPanel, type LootView } from './ui/lootPanel';
import { enemyStats } from './enemies/catalog';
import { rollLoot } from './enemies/loot';
import type { Element } from './battle/damage/elements';
import { applyLoot } from './enemies/applyLoot';
import { mulberry32 } from './world/rng';
import { WandUi } from './ui/wandUi';
import { SkillTree } from './skills/tree';
import { Progress } from './story/progress';
import { showAuthScreen } from './ui/authScreen';
import { DPad } from './ui/dpad';
import { MerchantUi } from './ui/merchantUi';
import { Minimap } from './ui/minimap';
import { askPlayerName } from './ui/nameScreen';
import { SkillTreeUi } from './ui/skillTreeUi';
import { StatusBar } from './ui/statusBar';
import { StoryPlayer } from './ui/storyScene';
import { Toast } from './ui/toast';
import { lockTouchScroll } from './ui/touchLock';
import { createUserBadge } from './ui/userBadge';
import { GateRegistry } from './world/gates';
import { generateMap } from './world/generateMap';
import { LOCATIONS, getLocation } from './world/locations';
import { merchantSpots } from './world/merchantSpots';
import { QuestTracker } from './world/questMarkers';
import { QuestLogUi } from './ui/questLogUi';
import { QuestHud } from './ui/questHud';
import { mainEntry, pickTracked, sideEntry, type TrackEntry } from './quests/tracking';
import { SIDE_QUESTS } from './quests/catalog';
import { TILE_SIZE } from './world/tiles';
import { heroGearFrom } from './battle/arena/heroGear';
import { CharacterScreen } from './ui/characterScreen';
import { DIFFICULTY_NAMES, DIFFICULTY_PROFILES, difficulty, isDifficulty, type Difficulty } from './settings/difficulty';
import { chooseDifficulty } from './ui/difficultyUi';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = '<div id="world" class="fixed inset-0"></div>';

lockTouchScroll();

const narrator = new Narrator();
const story = new StoryPlayer(narrator);
const dpad = new DPad();
const toast = new Toast();
document.body.append(dpad.element, toast.element, story.element);
const input = new InputManager([new KeyboardSource(), dpad]);
watchTouchDevice((isTouch) => dpad.setVisible(isTouch));

const map = generateMap();
const gates = new GateRegistry();
const quests = new QuestTracker();
const progress = new Progress(gates, quests);

// --- Hesap ve kayıt -------------------------------------------------------------------------
const remoteApi = new ApiClient(resolveApiUrl(location.hostname, import.meta.env.VITE_API_URL));
/** Sunucuya ulaşılamazsa "Bu cihazda oyna": hesap ve kayıt tarayıcıda */
const localApi = new LocalApi(
  (() => {
    try {
      return window.localStorage;
    } catch {
      // Depo kapalıysa (gizli sekme vb.) bellekte tutulur: bu oturum boyunca oynanır
      const mem = new Map<string, string>();
      return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    }
  })(),
);
type GameApi = Pick<ApiClient, 'me' | 'logout' | 'getSave' | 'putSave'>;
let api: GameApi = remoteApi;

/**
 * Açık oturum varsa onu kullanır, yoksa giriş ekranını (büyücü adı + şifre) gösterir.
 * Sunucu yoksa giriş ekranında "Bu cihazda oyna" çıkar; bu cihazda açılmış oturum varsa doğrudan oyuna girilir.
 */
async function authenticate(): Promise<ApiUser> {
  let serverDown = false;
  try {
    const existing = await remoteApi.me();
    if (existing) return existing;
  } catch (err) {
    serverDown = err instanceof ApiError && err.code === 'NETWORK';
  }
  if (serverDown) {
    const local = await localApi.me();
    if (local) return local;
  }
  return showAuthScreen(remoteApi, localApi, serverDown);
}

const user = await authenticate();
if (isLocalUser(user)) api = localApi;

let save: SaveData | null = null;
let savingEnabled = true;
let loadFailed = false;
try {
  const raw = await api.getSave();
  save = raw ? normalizeSave(raw) : null;
} catch {
  // Kayıt yüklenemediyse üzerine yazmamak için bu oturumda kaydetme kapatılır
  savingEnabled = false;
  loadFailed = true;
}

// Yeni oyunda büyücünün adı giriş adıdır (ayrıca sorulmaz); kayıt kurallarına uymazsa ad ekranı açılır
const playerName = save?.playerName ?? (validatePlayerName(user.username) ? await askPlayerName(user.username) : user.username);
if (save) progress.restore({ completedChapters: save.completedChapters });

// Ekonomi (altın, XP, çanta), yan görevler ve toplanan eşyalar. Yükleme sırası: önce oyuncu, sonra görevler.
const hero = new PlayerState();
const sideQuests = new QuestEngine(hero);
const skillTree = new SkillTree(() => hero.level);
const wands = new WandInventory();
// Envanter ağırlığı: çanta, Taşıyıcı yeteneği ve başlangıç kapasitesi (3 asa, 20 eşya, 2 kuşanılabilir)
wands.setLevelProvider(() => hero.level);
/** Bulunulan konum (şehir, köy, arena) ya da açık dünya (null). Kendi elementinin çantası ve ayakkabısı burada %50 güçlüdür. */
let currentLocationId: string | null = null;
const elementsHere = () => (currentLocationId ? getLocation(currentLocationId).elements : []);
const carry = new Carry(hero, wands, () => skillTree.carryBonus, elementsHere, () => 1 + activePassive(wands).carry);
carry.install();
const morality = new Morality();
// Ahlak etkisi: Düzen Bekçisi görev altınını artırır (tüccar fiyatları merchantUi'a bağlı, aşağıda)
const applyMoralEffects = (): void => {
  // Görev parası: ak büyücü bonusu × oyun seviyesi (Faz 2)
  sideQuests.moneyMultiplier = morality.effects.questGoldMultiplier * difficulty.profile.questMoney;
};
const collected = new Set<string>(save?.collected ?? []);
if (save) {
  hero.restore(save);
  sideQuests.restore(save.quests);
  skillTree.restore(save.skills); // seviye (puan) yüklendikten sonra
  wands.restore(save);
  morality.restore(save.choices);
} else {
  // Yeni oyun: eşyasız başlanır, yalnızca bir asa verilir
  wands.add(STARTER_WAND_ID);
}
// Oyun seviyesi (Faz 2): kayıttan; sunucu alanı henüz tanımıyorsa (eski sunucu) bu tarayıcıda hatırlanan değer; yoksa Normal
const DIFFICULTY_KEY = `mb-seviye-${user.username.toLowerCase()}`;
const rememberedDifficulty = (): Difficulty | null => {
  try {
    const v = localStorage.getItem(DIFFICULTY_KEY);
    return isDifficulty(v) ? v : null;
  } catch {
    return null;
  }
};
difficulty.set(save && (save.difficulty !== 'normal' || !rememberedDifficulty()) ? save.difficulty : (rememberedDifficulty() ?? 'normal'));
applyMoralEffects();

const saves = new SaveManager(savingEnabled ? api : null, progress, playerName, () => ({
  economy: hero.snapshot(),
  quests: sideQuests.snapshot(),
  collected: [...collected],
  skills: skillTree.snapshot(),
  wands: wands.snapshot(),
  choices: morality.snapshot(),
  difficulty: difficulty.current,
}));
// Yeni oyunda ad hemen kaydedilir; kayıt noktasına varmadan çıkılsa bile ad kaybolmaz
if (!save && savingEnabled) void saves.saveAt(null);

document.body.appendChild(
  createUserBadge(
    playerName,
    () => void api.logout().finally(() => location.reload()),
  ),
);
if (loadFailed) toast.show('Kayıt yüklenemedi. Bu oturumda ilerleme kaydedilmeyecek.');
else if (isLocalUser(user)) toast.show(`Hoş geldin, ${playerName}! Bu cihazda oynuyorsun: ilerlemen bu tarayıcıda saklanır.`);
else toast.show(`Hoş geldin, ${playerName}!`);

// --- Oyun -----------------------------------------------------------------------------------
const minimap = new Minimap(map, gates, quests);
document.body.appendChild(minimap.element);

const sfx = getSoundEngine();
const skillUi = new SkillTreeUi({
  tree: skillTree,
  wands,
  level: () => hero.level,
  money: {
    canPay: (each) => CURRENCIES.every((c) => hero.balance(c) >= each),
    pay: (each) => {
      if (!CURRENCIES.every((c) => hero.balance(c) >= each)) return false;
      for (const c of CURRENCIES) hero.spendMoney(c, each);
      return true;
    },
  },
  onChanged: () => setDirty(true),
});
document.body.appendChild(skillUi.element);
const wandUi = new WandUi({ wands, level: () => hero.level, onChanged: () => setDirty(true) });
document.body.appendChild(wandUi.element);
/** Şehirde kullanılan bonusun açıklaması (çanta ekranında gösterilir) */
const locationNote = (): string | null => {
  const loc = currentLocationId ? getLocation(currentLocationId) : null;
  if (!loc || loc.elements.length === 0) return null;
  const bag = hero.equipped.bag ? getItem(hero.equipped.bag) : undefined;
  const boots = hero.equipped.boots ? getItem(hero.equipped.boots) : undefined;
  const active = [bag, boots].filter((i) => i?.element && loc.elements.includes(i.element)).map((i) => i!.name);
  return active.length > 0 ? `${loc.name}: ${active.join(' ve ')} burada %50 daha güçlü (şehir bonusu).` : `${loc.name}: kendi elementinin çantası ve ayakkabısı burada %50 daha güçlüdür.`;
};
const bagUi = new BagUi({ player: hero, wands, carry, locationNote, onChanged: () => setDirty(true) });
document.body.appendChild(bagUi.element);
/** Şehirden çıkarken bırakılan ve sığmayan eşyalar yerde 10 dakika kalır */
const ground = new GroundLoot(() => performance.now());
const groundPileUi = new GroundPileUi({ ground, player: hero, wands, onChanged: () => setDirty(true) });
document.body.appendChild(groundPileUi.element);
const exitDropUi = new ExitDropUi();
document.body.appendChild(exitDropUi.element);
/** Başka bir panel (sahne, tüccar, diyalog ya da diğer çekmeceler) açıkken yeni panel açılmaz */
const otherOpen = (except: { isOpen: boolean }): boolean =>
  [story, merchantUi, dialogueUi, skillUi, wandUi, bagUi, groundPileUi, exitDropUi, questLog, characterScreen].some((p) => p !== except && p.isOpen);
const characterScreen = new CharacterScreen({ player: hero, wands, name: () => playerName, onChanged: () => setDirty(true) });
document.body.appendChild(characterScreen.element);
const statusBar = new StatusBar(
  () => {
    if (!otherOpen(skillUi)) skillUi.toggle();
  },
  () => {
    if (!otherOpen(wandUi)) wandUi.toggle();
  },
  () => {
    if (!otherOpen(bagUi)) bagUi.toggle();
  },
  () => {
    if (!otherOpen(questLog)) questLog.toggle();
  },
  () => {
    if (modalOpen()) return;
    void chooseDifficulty(difficulty.current).then((d) => {
      if (d) difficulty.set(d);
    });
  },
);
document.body.appendChild(statusBar.element);
// Faz 7: sol üstte büyücünün portresi; basınca karakter ekranı (kuşanılanlar vücutta, altta çanta)
statusBar.attachPortrait(characterScreen.portrait);

// --- Görev günlüğü ve aktif görev göstergesi (Task 41) ---
/** Oyuncunun son dünya konumu (piksel); yönlendirme oku için */
const heroPos = { x: 0, y: 0 };
const TRACK_KEY = 'mb-takip-gorev';
let trackedId: string | null = null;
try {
  trackedId = localStorage.getItem(TRACK_KEY);
} catch {
  // tarayıcı depolaması kapalıysa takip yalnızca bu oturumda tutulur
}
/** Aktif görevler: önce ana görev(ler), sonra devam eden yan görevler. */
const trackEntries = (): TrackEntry[] => {
  const ctx = { playerPx: heroPos.x, playerPy: heroPos.y, mines: MINE_SPOTS, chests: CHEST_SPOTS, chestOpen: (id: string) => collected.has(id) };
  return [...quests.activeMarkers().map(mainEntry), ...sideQuests.active().map((q) => sideEntry(q, sideQuests.progress(q.id), ctx))];
};
const questLog = new QuestLogUi({
  entries: () => ({
    active: trackEntries(),
    completed: SIDE_QUESTS.filter((q) => sideQuests.view(q.id) === 'completed').map((q) => ({ id: q.id, title: q.title })),
  }),
  tracked: () => pickTracked(trackEntries(), trackedId)?.id ?? null,
  onTrack: (id) => {
    trackedId = id;
    try {
      localStorage.setItem(TRACK_KEY, id);
    } catch {
      // yoksay
    }
    refreshQuestHud();
  },
});
document.body.appendChild(questLog.element);
const questHud = new QuestHud();
document.body.appendChild(questHud.element);
const refreshQuestHud = (): void => {
  questHud.update(pickTracked(trackEntries(), trackedId), heroPos);
  questLog.refresh();
};

/** Son kayıt noktasından sonra değişen bir şey var mı (kayıt yalnızca şehirlerde yapılır). */
let dirty = false;
const updateStatusBar = (): void =>
  statusBar.update({
    level: hero.level,
    hp: hero.hp,
    maxHp: hero.maxHp,
    wallet: hero.wallet,
    xp: hero.xp,
    dirty: dirty && saves.enabled,
    quests: sideQuests.active().map((q) => ({ title: q.title, ...sideQuests.progress(q.id) })),
    skillPoints: skillTree.pointsFree,
    bagSummary: `Asa ${carry.usage().wands}/${carry.capacity().wands} · Eşya ${carry.usage().goods}/${carry.capacity().goods}`,
    bagFull: carry.isOverloaded() || carry.room('wands') === 0 || carry.room('goods') === 0,
    moralityLabel: morality.effects.label,
    moralNeedle: needleOf(morality.score),
    moralBonus: moralBonusText(morality.effects),
    difficultyName: DIFFICULTY_NAMES[difficulty.current],
  });
const refreshHud = (): void => {
  updateStatusBar();
  refreshQuestHud();
};
const setDirty = (value: boolean): void => {
  dirty = value;
  refreshHud();
};
hero.onChange(refreshHud);
hero.onChange(() => wandUi.isOpen && wandUi.refresh()); // seviye değişince asa seviye şartları güncellenir
sideQuests.onChange(refreshHud);
skillTree.onChange(refreshHud);
wands.onChange(refreshHud);
// Ekipman ya da asa değişince portre yenilenir
let lastGearKey = '';
const refreshPortraitIfChanged = (): void => {
  const k = JSON.stringify(heroGearFrom(hero.equipped, wands.equipped));
  if (k === lastGearKey) return;
  lastGearKey = k;
  void characterScreen.refreshPortrait();
};
hero.onChange(refreshPortraitIfChanged);
wands.onChange(refreshPortraitIfChanged);
morality.onChange(() => {
  applyMoralEffects();
  refreshHud();
});
difficulty.onChange((d) => {
  applyMoralEffects(); // görev parası seviyeye bağlı
  try {
    localStorage.setItem(DIFFICULTY_KEY, d);
  } catch {
    // tarayıcı depolaması kapalı: seviye bir sonraki şehir kaydıyla taşınır
  }
  toast.show(`Oyun seviyesi: ${DIFFICULTY_NAMES[d]}. ${DIFFICULTY_PROFILES[d].summary}`);
  setDirty(true);
});
refreshHud();

// Su asası pasifi: her saniye azami canın %0.5'i kadar yenilenir (savaş, boss, maden ve sandık sırasında işlemez)
const regen = new RegenAccumulator();
let lastRegen = performance.now();
window.setInterval(() => {
  const now = performance.now();
  const dt = Math.min(2, (now - lastRegen) / 1000);
  lastRegen = now;
  if (fightBusy || mineBusy || chestBusy || chapterBusy || !hero.isHurt) {
    regen.reset();
    return;
  }
  const heal = regen.tick(hero.maxHp, activePassive(wands).regenPerSec, dt);
  if (heal > 0) hero.heal(heal);
}, 500);

/** Biten yan görevleri bildirir (ödüller zaten envantere yattı). */
const handleCompletions = (list: QuestCompletion[]): void => {
  for (const c of list) {
    const parts = [`+${c.money} ${CURRENCY_NAMES[c.currency]}`, `+${c.xp} XP`, ...c.items.map((i) => `+${i.count} ${getItem(i.id)?.name ?? i.id}`)];
    if (c.overflowMoney > 0) parts.push(`çanta dolu: sığmayan eşyalar +${c.overflowMoney} ${CURRENCY_NAMES[c.currency]} oldu`);
    toast.show(`Görev tamamlandı: ${c.quest.title} (${parts.join(', ')})`);
    sfx.play('revealAdvantage');
    if (c.levelsGained > 0) {
      window.setTimeout(() => {
        toast.show(`Seviye atladın! Seviye ${hero.level}. Yetenek puanın: ${skillTree.pointsFree} (K)`);
        sfx.play('victory');
      }, 2800);
    }
  }
  if (list.length > 0) setDirty(true);
};

// Çantaya ticari mal girince (ganimet, satın alma) toplama görevleri ilerler
let collectBusy = false;
hero.onChange(() => {
  if (collectBusy) return;
  collectBusy = true;
  try {
    handleCompletions(sideQuests.onEvent({ type: 'collect' }));
  } finally {
    collectBusy = false;
  }
});

// Tüccarların asa stokları: her tüccarın kendi stoğu, 5 dakikada bir yenilenir (oyun süresiyle)
const wandStocks = new Map<string, WandStock>();
const wandStock = (merchantId: string): WandStock => {
  let stock = wandStocks.get(merchantId);
  if (!stock) {
    stock = new WandStock(merchantId, () => performance.now(), () => hero.level);
    wandStocks.set(merchantId, stock);
  }
  return stock;
};

const gearStocks = new Map<string, GearStock>();
const gearStock = (merchantId: string): GearStock => {
  let stock = gearStocks.get(merchantId);
  if (!stock) {
    stock = new GearStock(merchantId, () => performance.now(), () => hero.level);
    gearStocks.set(merchantId, stock);
  }
  return stock;
};

const merchantUi = new MerchantUi({
  player: hero,
  quests: sideQuests,
  wands,
  wandStock,
  gearStock,
  sfx,
  priceMultipliers: () => ({ buy: morality.effects.buyMultiplier, sell: morality.effects.sellMultiplier }),
  onChanged: () => setDirty(true),
  onQuestCompletion: (c) => handleCompletions([c]),
});
document.body.appendChild(merchantUi.element);
const dialogueUi = new DialogueUi(narrator);
document.body.appendChild(dialogueUi.element);
/** Bir bölümün sahnesi, boss savaşı ve seçimleri sürerken true (aralardaki boşlukta da dünya durur) */
let chapterBusy = false;
let fightBusy = false;
let mineBusy = false;
/** Oyuncunun şu an içinde bulunduğu tehlikeli bölge (uyarı için) */
let currentDangerZone: string | null = null;
let lastQuestTile = '';
let chestBusy = false;
const mineBoard = new MineBoard(() => performance.now());
const enemyBoard = new EnemyBoard(() => performance.now());
const encounters = new EncounterGuard(() => performance.now());
const lootRand = mulberry32(Date.now());
const modalOpen = (): boolean =>
  chapterBusy || fightBusy || mineBusy || chestBusy || story.isOpen || merchantUi.isOpen || skillUi.isOpen || wandUi.isOpen || bagUi.isOpen || dialogueUi.isOpen || groundPileUi.isOpen || exitDropUi.isOpen || questLog.isOpen || characterScreen.isOpen;

/** Bir bölümün ahlak seçimlerini (bölümde 2) sırayla oynatır; bölüm 8'de ardından final sahnesi gelir. */
async function playChapterChoices(chapter: number): Promise<void> {
  const ctx = {
    score: () => morality.score,
    flags: new Set<string>(),
    onEffect: (e: import('./dialogue/engine').DialogueEffect): void => {
      if (e.type !== 'moral' || !morality.choose(e.choiceId, e.side)) return;
      setDirty(true);
      const sign = morality.score > 0 ? '+' : '';
      toast.show(`Ahlak puanın: ${sign}${morality.score} (${morality.effects.label})`);
    },
  };
  for (const tree of chapterChoiceTrees(chapter)) {
    if (morality.decided(tree.id)) continue; // daha önce yapılmış seçim tekrarlanmaz
    await dialogueUi.run(tree, ctx);
  }
  if (chapter === 8) await dialogueUi.run(linesTree('final', finalLines(morality.score)), ctx);
}

/** Ganimet şansı çarpanı: ahlak yolu ve ateş asası */
/** Eşya/asa düşme şansı: kara büyücü bonusu × oyun seviyesi × asa pasifi (Faz 2) */
const lootDropRate = (): number => morality.effects.dropRateMultiplier * difficulty.profile.dropRate * (1 + activePassive(wands).dropRate);
/** Savaş ve sandık parası oyun seviyesine göre (Kolay bol, Zor az) */
const scaleLootMoney = <T extends { money: number }>(loot: T): T => ({ ...loot, money: Math.round(loot.money * difficulty.profile.battleMoney) });

/** Oyuncunun şu an bulunduğu bölgenin para birimi (en yakın şehrin birimi). */
const regionCurrency = (): Currency => currencyAt(map.locations, Math.floor(debug.player.x / TILE_SIZE), Math.floor(debug.player.y / TILE_SIZE));

/**
 * Ölüm (boss savaşında yenilip pes etmek): bulunduğun bölgenin parasının seviyeye göre bir kısmı kaybolur, en yakın köyün şifacısının
 * yanında ayılırsın. XP, seviye, eşya, asa ve ekipman korunur. (Task 20, docs/olum-ve-ekonomi.md)
 */
async function handleDeath(): Promise<void> {
  const spot = nearestHealer(debug.player.x / TILE_SIZE, debug.player.y / TILE_SIZE);
  // Ceza, bulunduğun bölgenin para biriminden düşer
  const currency = regionCurrency();
  const lost = moneyLoss(hero.level, hero.balance(currency));
  if (lost > 0) hero.spendMoney(currency, lost);
  hero.fullHeal(); // şifacı seni iyileştirir
  setDirty(true);
  sfx.play('lose');
  if (!spot) return;
  pendingTeleport = { x: spot.tileX * TILE_SIZE + TILE_SIZE / 2, y: spot.tileY * TILE_SIZE + TILE_SIZE / 2 };
  const ctx = { score: () => morality.score, flags: new Set<string>(), onEffect: (): void => {} };
  await dialogueUi.run(linesTree('respawn', respawnLines(spot, lost, hero.level, currency)), ctx);
}

/** Boss öncesi panelde can ve iksir kullanımı */
const healHooks: HealHooks = {
  hp: () => hero.hp,
  maxHp: () => hero.maxHp,
  potions: () =>
    hero
      .inventory()
      .filter(({ id }) => getItem(id)?.heal)
      .map(({ id, count }) => ({ id, name: getItem(id)!.name, heal: getItem(id)!.heal!, count })),
  use: (id) => {
    const r = hero.usePotion(id);
    if (r.ok) {
      sfx.play('shieldUp');
      setDirty(true);
      return `+${r.healed} can`;
    }
    return r.reason;
  },
};

/**
 * Dünya düşmanıyla savaş (Task 28): panelde savaş ya da kaç. Zaferde altın, XP ve karışık ganimet; kalan can kalıcıdır.
 * Yenilince (pes) boss yenilgisiyle aynı ölüm akışı. Çantaya sığmayan ganimet savaşın yapıldığı karoda yerde kalır.
 */
async function fightEnemy(id: string): Promise<void> {
  const spot = WORLD_ENEMIES.find((s) => s.id === id);
  if (!spot || !enemyBoard.isActive(id)) return;
  // Tehlikeli bölgedeki düşmanlar daha zengin ganimet verir
  await fightSpot(spot, isDangerEnemy(id) ? DANGER_LOOT_BOOST : 1);
}

/** Verilen düşmanla savaşır (sabit düşman ya da bölge karşılaşması). Savaş bitince 5 saniye karşılaşma olmaz. */
/** Düşmana rüşvet seçeneği: bedel, bulunduğun bölgenin biriminden ödenir. */
function bribeOption(spot: EnemySpot): BribeOption {
  const currency = regionCurrency();
  const cost = bribeCost(spot.element, spot.tier);
  return {
    cost,
    currencyName: CURRENCY_NAMES[currency],
    balance: () => hero.balance(currency),
    pay: () => hero.spendMoney(currency, cost),
  };
}

type FightResult = 'won' | 'lost' | 'retreat' | 'bribed' | 'skipped';

/** Ganimet sonucundan panel görünümü (adlar ve adetler) */
function lootView(subtitle: string, got: ReturnType<typeof applyLoot>): LootView {
  return {
    subtitle,
    money: got.money,
    moneyName: CURRENCY_NAMES[got.currency],
    xp: got.xp,
    levelUp: got.levelsGained > 0 ? { level: hero.level, skillPoints: skillTree.pointsFree } : undefined,
    items: Object.entries(got.items).map(([id, count]) => ({ id, count })),
    wands: Object.entries(got.wands).map(([id, count]) => ({ id, count })),
    dropped: got.dropped,
  };
}

async function fightSpot(spot: EnemySpot, dropBoost = 1, fromMine = false, intro = false): Promise<FightResult> {
  const id = spot.id;
  if (fightBusy || (modalOpen() && !fromMine)) return 'skipped';
  fightBusy = true;
  try {
    let wonLoot: ReturnType<typeof applyLoot> | null = null;
    const introHandle = intro ? await playEncounterIntro(enemyStats(spot.element, spot.tier).name) : null;
    // Savaş ekranı açılınca (kısa süre sonra) karartma yumuşakça kalkar ve dünya eski hâline döner
    if (introHandle) window.setTimeout(() => introHandle.release(), 200);
    const { outcome, hp: hpLeft } = await runWorldFight(
      spot,
      { name: playerName, level: hero.level, hp: hero.hp, armor: hero.armor, gear: hero.gearResolver, spells: skillTree.resolver, passives: wandBattlePassives(wands), wands: wands.resolver, look: heroGearFrom(hero.equipped, wands.equipped) },
      hero.maxHp,
      {
        // Savaş öncesi panel yok (Task 55): sabit düşmanda savaşın içinde Kaç ve Rüşvet düğmeleri çıkar; çalılık, maden ve sandıkta çıkış yok
        escape: fromMine || intro ? undefined : { bribe: bribeOption(spot) },
        lootHint: fromMine ? undefined : enemyLootHint(spot.element, spot.tier, hero.level, lootDropRate(), CURRENCY_NAMES[regionCurrency()]),
        // Zaferden sonra, dünyaya dönmeden savaş ekranının üstünde ganimetler gösterilir
        onWon: async (root, hp) => {
          hero.setHp(hp);
          enemyBoard.defeat(id);
          const loot = scaleLootMoney(rollLoot(spot.element, spot.tier, hero.level, lootDropRate() * dropBoost, lootRand, { goodsBonus: dropBoost > 1 }));
          wonLoot = applyLoot(loot, hero, wands, ground, Math.floor(debug.player.x / TILE_SIZE), Math.floor(debug.player.y / TILE_SIZE), regionCurrency());
          sfx.play('victory');
          setDirty(true);
          await showLootPanel(root, lootView(`${enemyStats(spot.element, spot.tier).name} yenildi`, wonLoot));
        },
      },
    );
    if (outcome === 'bribed') {
      // Sabit düşman haritadan kaybolur (yenilmiş gibi bir süre sonra geri gelir); çalılık karşılaşması hiç olmamış sayılır
      enemyBoard.defeat(id);
      sfx.play('pick');
      toast.show(`Rüşvet verdin: ${enemyStats(spot.element, spot.tier).name} çekildi.`);
      setDirty(true);
      return 'bribed';
    }
    if (outcome === 'retreat') return 'retreat';
    if (outcome === 'lost') {
      toast.show(`${enemyStats(spot.element, spot.tier).name} seni yendi.`);
      await handleDeath();
      return 'lost';
    }
    // Ganimet zaten savaş ekranının üstünde gösterildi (onWon)
    if (!wonLoot && hpLeft !== null) hero.setHp(hpLeft);
    setDirty(true);
    handleCompletions(sideQuests.onEvent({ type: 'battleWon' }));
    return 'won';
  } finally {
    fightBusy = false;
    encounters.startGrace();
  }
}

/**
 * Maden (Task 30): 3 düşmanla peş peşe savaş; can savaşlar arasında taşınır, ganimet her zaferde düşer (şansı artırılmış).
 * İlk savaş başlayınca maden 10 dakika dinlenir. Yenilgi ölümdür; "Kaç" madenden çıkarır.
 */
async function enterMine(id: string): Promise<void> {
  const mine = MINE_SPOTS.find((m) => m.id === id);
  if (!mine || mineBusy || fightBusy || modalOpen()) return;
  const left = mineBoard.cooldownLeftMs(id);
  if (left > 0) {
    toast.show(`${mine.name} dinleniyor: ${Math.ceil(left / 60000)} dk sonra gel.`);
    return;
  }
  mineBusy = true;
  try {
    const foes = mineEnemies(map, mine);
    if (!(await confirmMine(mine, foes, hero.hp, hero.maxHp, mineLootHint(foes, hero.level, lootDropRate(), CURRENCY_NAMES[regionCurrency()])))) return;
    mineBoard.start(id);
    for (let i = 0; i < foes.length; i++) {
      toast.show(`${mine.name}: savaş ${i + 1}/${foes.length}`);
      const r = await fightSpot(foes[i], MINE_DROP_BOOST, true);
      if (r !== 'won') return;
    }
    // 10 dakikalık dinlenme, maden temizlendiği andan itibaren yeniden sayılır (Faz 1)
    mineBoard.start(id);
    toast.show(`${mine.name} temizlendi! 10 dakika dinlenecek.`);
    handleCompletions(sideQuests.onEvent({ type: 'mineCleared' }));
  } finally {
    mineBusy = false;
  }
}

/**
 * Korumalı sandık (Task 31): 2 muhafızla peş peşe savaş (can taşınır); ikisi de yenilirse sandık açılır ve kayda
 * "açıldı" yazılır. Yarıda bırakırsan muhafızlar yenilenir.
 */
async function openChest(id: string): Promise<void> {
  const chest = CHEST_SPOTS.find((c) => c.id === id);
  if (!chest || collected.has(id) || chestBusy || mineBusy || fightBusy || modalOpen()) return;
  chestBusy = true;
  try {
    if (!(await confirmChest(chest, hero.hp, hero.maxHp, chestLootHint(chest, lootDropRate(), CURRENCY_NAMES[regionCurrency()])))) return;
    for (const guard of chestGuards(chest)) {
      const r = await fightSpot(guard, 1, true);
      if (r !== 'won') return;
    }
    collected.add(id);
    const loot = scaleLootMoney(rollChestLoot(chest, hero.level, lootDropRate(), lootRand));
    const got = applyLoot(loot, hero, wands, ground, Math.floor(debug.player.x / TILE_SIZE), Math.floor(debug.player.y / TILE_SIZE), regionCurrency());
    sfx.play('victory');
    await showLootPanel(document.body, lootView('Sandık açıldı', got));
    setDirty(true);
    handleCompletions(sideQuests.onEvent({ type: 'chestOpened' }));
  } finally {
    chestBusy = false;
  }
}

/** Sahne bu oturumda izlendi mi (yenilgiden sonra tekrar denerken sahne baştan oynamasın) */
const scenesSeen = new Set<number>();

/**
 * Bir bölümün akışı: sahne → boss savaşı → ahlak seçimleri → bölüm tamamlanır.
 * Bölüm 8'de seçimler ve final sahnesi bosstan ÖNCE gelir (final yolu seçimlere göre belirlenir).
 * Boss yenilirse ya da geri çekilirsen bölüm tamamlanmaz; işaretçiye tekrar girip yeniden denersin.
 */
async function playChapter(chapter: number): Promise<void> {
  const scene = CHAPTER_SCENES[chapter];
  if (!scene) return;
  chapterBusy = true;
  try {
    if (!scenesSeen.has(chapter)) {
      await story.play(scene);
      scenesSeen.add(chapter);
    }
    const boss = getBoss(chapter);
    if (chapter === 8) await playChapterChoices(8);
    if (boss) {
      const ctx = { score: () => morality.score, flags: new Set<string>(), onEffect: (): void => {} };
      await dialogueUi.run(linesTree(`boss-${chapter}`, boss.intro), ctx);
      const { outcome, hp: hpLeft } = await runBossFight(
        chapter,
        { name: playerName, level: hero.level, hp: hero.hp, armor: hero.armor, gear: hero.gearResolver, spells: skillTree.resolver, passives: wandBattlePassives(wands), wands: wands.resolver, look: heroGearFrom(hero.equipped, wands.equipped) },
        morality.finalPath,
        healHooks,
      );
      if (outcome === 'won' && hpLeft !== null) hero.setHp(hpLeft); // can kalıcıdır
      if (outcome !== 'won') {
        if (outcome === 'lost') {
          toast.show(`${boss.title} seni yendi.`);
          await handleDeath();
        } else {
          toast.show('Geri çekildin. Hazır olunca tekrar gel.');
        }
        return;
      }
      // Boss ödülü, bölümün şehrinin/köyünün para biriminde
      const bossLoc = LOCATIONS.find((l) => l.chapter === chapter);
      const bossCurrency = bossLoc ? cityCurrency(bossLoc.id) : 'kor';
      // Her galibiyette ganimet: para + XP (boss ödülü) + ticari mal + şansla ekipman ve asa (boss'un elementinden, en yüksek kademe)
      const bossEls = boss.foes[0]?.elements ?? {};
      const bossEl = (Object.entries(bossEls).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0] as Element | undefined) ?? 'fire';
      const bossDrop = rollLoot(bossEl, 4, hero.level, lootDropRate(), lootRand);
      const bossLoot = applyLoot({ ...bossDrop, money: boss.reward.money, xp: boss.reward.xp }, hero, wands, ground, Math.floor(debug.player.x / TILE_SIZE), Math.floor(debug.player.y / TILE_SIZE), bossCurrency);
      const levels = bossLoot.levelsGained;
      sfx.play('victory');
      await showLootPanel(document.body, lootView(`${boss.title} yenildi`, bossLoot));
      if (levels > 0) window.setTimeout(() => toast.show(`Seviye atladın! Seviye ${hero.level}. Yetenek puanın: ${skillTree.pointsFree} (K)`), 2800);
      setDirty(true);
      handleCompletions(sideQuests.onEvent({ type: 'battleWon' }));
    }
    if (chapter !== 8) await playChapterChoices(chapter);
    progress.completeChapter(chapter);
  } finally {
    chapterBusy = false;
  }
}
// K: yetenek ağacı, Q: asalar (W yukarı yürümek içindir) (sahne ya da tüccar açıkken açılmaz)
window.addEventListener('keydown', (e) => {
  if (e.repeat || story.isOpen || merchantUi.isOpen || dialogueUi.isOpen || exitDropUi.isOpen) return;
  if (e.code === 'KeyK' && !otherOpen(skillUi)) skillUi.toggle();
  if (e.code === 'KeyQ' && !otherOpen(wandUi)) wandUi.toggle();
  if (e.code === 'KeyB' && !otherOpen(bagUi)) bagUi.toggle();
  if (e.code === 'KeyJ' && !otherOpen(questLog)) questLog.toggle();
});

gates.onChange((cityId, unlocked) => {
  const city = LOCATIONS.find((l) => l.id === cityId);
  if (unlocked && city) toast.show(`${city.name} kapısı açıldı!`);
});

let pendingTeleport: { x: number; y: number } | null = null;
const debug = {
  questLog,
  trackEntries,
  gates,
  quests,
  progress,
  story,
  api,
  saves,
  hero,
  sideQuests,
  merchantUi,
  skillTree,
  skillUi,
  wands,
  wandUi,
  carry,
  bagUi,
  ground,
  groundPileUi,
  exitDropUi,
  handleLocationChange,
  morality,
  dialogueUi,
  playChapterChoices,
  playChapter,
  handleDeath,
  fightEnemy,
  openChest,
  enterMine,
  mineBoard,
  enemyBoard,
  encounters,
  collected,
  player: { x: 0, y: 0 },
  /** Oyuncuyu karo koordinatına ışınlar */
  teleportToTile: (tx: number, ty: number) => {
    pendingTeleport = { x: tx * TILE_SIZE + TILE_SIZE / 2, y: ty * TILE_SIZE + TILE_SIZE / 2 };
  },
};
// Geliştirme sunucusunda konsoldan denemek için (üretim derlemesine girmez).
if (import.meta.env.DEV) Object.assign(window, { __mb: debug });

const STILL = { x: 0, y: 0 };
const startPoint = save?.savePoint ? { x: save.savePoint.tileX, y: save.savePoint.tileY } : undefined;
{
  const t = startPoint ?? map.spawn;
  currentLocationId = locationAt(map.locations, t.x, t.y);
}

let exitBusy = false;

/**
 * Konum değişti. Şehirden (köyden) çıkınca çantanın şehir bonusu gider; taşıdıkların yeni kapasiteye sığmıyorsa oyuncuya
 * hangilerini bırakmak istediği sorulur (bırakılanlar çıkış noktasında yerde 10 dakika kalır) ya da şehre geri döner.
 */
async function handleLocationChange(from: string | null, to: string | null): Promise<void> {
  currentLocationId = to;
  refreshHud();
  if (!from || exitBusy || !carry.isOverloaded()) return;
  exitBusy = true;
  try {
    const overflow = carry.overflow();
    const result = await exitDropUi.prompt({
      locationName: getLocation(from).name,
      overflow,
      candidates: dropCandidates(hero, wands),
      capacity: carry.capacity(),
      usage: carry.usage(),
    });
    if (result.action === 'drop') {
      const tx = Math.floor(debug.player.x / TILE_SIZE);
      const ty = Math.floor(debug.player.y / TILE_SIZE);
      const pile = applyDrop(hero, wands, overflow, result.selection, ground, tx, ty);
      if (pile) {
        const n = Object.values(pile.items).reduce((a, b) => a + b, 0) + Object.values(pile.wands).reduce((a, b) => a + b, 0);
        toast.show(`${n} eşya yere bırakıldı. 10 dakika içinde geri alabilirsin.`);
        setDirty(true);
      }
    } else {
      // Şehre geri dön: merkeze ışınlan, satıp boşalt
      const loc = getLocation(from);
      pendingTeleport = { x: loc.x * TILE_SIZE + TILE_SIZE / 2, y: loc.y * TILE_SIZE + TILE_SIZE / 2 };
      toast.show('Şehre geri döndün. Eşyalarını sat ya da at, sonra çık.');
    }
  } finally {
    exitBusy = false;
  }
}

void import('./world/bootWorld').then((m) =>
  m.bootWorld(document.querySelector('#world')!, {
    map,
    startTile: startPoint,
    // Sahne ya da tüccar ekranı açıkken karakter durur
    getAxis: () => (modalOpen() ? STILL : input.getAxis()),
    // Ayakkabı yürüme hızını artırır; kendi elementinin şehrinde (köyde iki elementten biri) %50 daha çok
    getSpeedMultiplier: () => 1 + hero.speedBonusIn(elementsHere()) + activePassive(wands).speed,
    // Faz 7: haritadaki karakter kuşandıklarıyla görünür
    heroGear: () => heroGearFrom(hero.equipped, wands.equipped),
    gates,
    quests,
    notify: (message) => toast.show(message),
    onMarkerEnter: (marker) => {
      const scene = CHAPTER_SCENES[marker.chapter];
      if (modalOpen() || !scene) return;
      // Sahne, boss savaşı ve seçimler bitince bölüm tamamlanır: kapı açılır, sonraki görev belirir.
      void playChapter(marker.chapter);
    },
    // 4 surlu şehre her girişte otomatik kayıt: ilerleme sunucuya yazılır
    onCityEnter: (cityId) => {
      const city = LOCATIONS.find((l) => l.id === cityId);
      if (!city) return;
      void saves.saveAt(savePointForCity(city)).then((result) => {
        if (result === 'saved') {
          setDirty(false);
          toast.show(`💾 Otomatik kayıt: ${city.name}. İlerlemen kaydedildi.`);
        }
        else if (result === 'failed') toast.show('Kayıt yapılamadı (bağlantı?). Bir sonraki şehirde tekrar denenecek.');
        else toast.show(`${city.name}: kayıt yüklenemediği için bu oturumda kaydedilmiyor. Sayfayı yenileyip tekrar gir.`);
      });
    },
    merchants: merchantSpots(map),
    onMerchantEnter: (id) => {
      if (!modalOpen()) merchantUi.open(id);
    },
    chests: CHEST_SPOTS,
    isChestOpen: (id) => collected.has(id),
    onChestEnter: (id) => void openChest(id),
    mines: MINE_SPOTS,
    isMineReady: (id) => mineBoard.isReady(id),
    onMineEnter: (id) => void enterMine(id),
    enemies: WORLD_ENEMIES,
    isEnemyActive: (id) => enemyBoard.isActive(id),
    onEnemyEnter: (id) => void fightEnemy(id),
    // Bölge savaşı: açık zeminde her yeni karoda %10 şans (savaştan sonra 5 sn koruma)
    onTileEnter: (tx, ty) => {
      // Tehlikeli bölgeye girince/çıkınca uyarı
      const zone = dangerZoneAt(tx, ty);
      if (zone?.id !== currentDangerZone) {
        currentDangerZone = zone?.id ?? null;
        if (zone) toast.show(`⚠ Tehlikeli bölge: ${zone.name}. Çok sayıda güçlü düşman burada; hazırlıksız girme!`);
        else toast.show('Tehlikeli bölgeden çıktın.');
      }
      if (fightBusy || modalOpen() || !encounters.roll(lootRand)) return;
      const spot = zoneEncounter(map, tx, ty);
      if (!spot) return;
      void fightSpot(spot, 1, false, true);
    },
    onLocationEnter: (locationId) => handleCompletions(sideQuests.onEvent({ type: 'visit', locationId })),
    onLocationChange: (from, to) => void handleLocationChange(from, to),
    groundPiles: () => ground.piles(),
    onPileEnter: (id) => {
      if (!modalOpen()) groundPileUi.open(id);
    },
    takeTeleport: () => {
      const t = pendingTeleport;
      pendingTeleport = null;
      return t;
    },
    onFrame: (player) => {
      debug.player = player;
      minimap.update(player);
      // Yönlendirme okunu karo değişince güncelle
      heroPos.x = player.x;
      heroPos.y = player.y;
      const tileKey = `${Math.floor(player.x / TILE_SIZE)},${Math.floor(player.y / TILE_SIZE)}`;
      if (tileKey !== lastQuestTile) {
        lastQuestTile = tileKey;
        refreshQuestHud();
      }
    },
  }),
);
