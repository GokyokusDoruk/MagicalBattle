# Madenler (Task 30)

Her şehrin çevresinde **dört element madeni** vardır (ateş, hava, toprak, su; toplam 16). Şehrin köşegen yönlerinde, surların dışında, yaklaşık 11 karo uzaktadır; elementine göre renkli bir kaya girişi ve adı görünür (`enemies/mines.ts`).

- **Giriş:** madene yaklaşınca panel çıkar: element, düşman seviyeleri, canın. **Gir** ya da **Vazgeç**.
- **Üç savaş peş peşe:** her savaş öncesi dünya düşmanındaki gibi Savaş/Kaç paneli çıkar. Can savaşlar arasında yenilenmez (kalıcı can, iksir ve han madenin dışındadır). **Kaç** madenden çıkarır; yenilgi (Pes et) ölümdür.
- **Düşmanlar:** madenin elementinden; kademe yerin başlangıca uzaklığıyla belirlenir, **sonuncusu bir kademe güçlüdür** (en çok 4).
- **Ganimet:** her zaferde dünya düşmanıyla aynı karışık paket, ama düşme şansı **1,5 katı** (karanlık yol çarpanıyla birlikte); bkz. [dunya-dusmanlari.md](dunya-dusmanlari.md). Sığmayan eşya yere düşer.
- **Dinlenme:** ilk savaş başlayınca maden **10 dakika** (oyun süresiyle, oturumda) dinlenir; dinlenirken sönük çizilir ve girişte kalan süre söylenir. Yarıda çıkmak da süreyi başlatır.

Kod: `enemies/mines.ts` (yerleşim, düşmanlar, `MineBoard`), `ui/mineUi.ts` (giriş paneli), `world/WorldScene.ts` (çizim, temas), `game.ts` (`enterMine`, `fightSpot`).

## Güncelleme (Faz 8): tek yönden giriş

Maden bir tepedir: **3 karo geniş, 2 karo yüksek ve yürünmez**. Yalnızca tepenin **hemen önündeki (güneydeki) giriş karosundan**, merdivenin başından girilir; yandan ve arkadan girilemez. Madenler yerleştirilirken tepelerin yolu kapatmadığı doğrulanır (`generateMines`, giriş karolarına spawn'dan hâlâ ulaşılır). Karakter tepenin arkasından geçerken tepenin önünde, girişte ise arkasında görünür.
