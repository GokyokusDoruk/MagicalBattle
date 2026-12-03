# Asa seviyesine bağlı savaş pasifleri (Task 63)

**Yanık İzi** (ateş) ve **Sarsıntılı Rüzgâr** (hava) artık yetenek puanıyla alınmaz ya da geliştirilmez. İlgili elementin asasını kuşanınca
(ve asanın seviyesi sana yetiyorsa) kendiliğinden gelir; asanın seviyesi arttıkça 3 kademede güçlenir:

| Asa seviyesi | Kademe | Yanık İzi (ateş asası) | Sarsıntılı Rüzgâr (hava asası) |
|---|---|---|---|
| 1-9 | 1 | 1 yara izi | şiddet 1 |
| 10-19 | 2 | 2 yara izi | şiddet 2 |
| 20+ | 3 | 3 yara izi | şiddet 3 |

- Yetenek ekranında her elementin sekmesinin altında **"Pasifler (puan harcamaz, asayla gelir)"** bölümü vardır: o elementin asa pasifi
  (ateş: eşya düşme şansı +%10, su: saniyede azami canın %0.5'i kadar can yenileme, toprak: taşıma kapasitesi +%25, hava: yürüme hızı +%25)
  ve ateş ile havada savaş pasifi (kademe tablosuyla). Kuşanılı asa o elementten ve kullanılabilirse **AKTİF** rozeti çıkar, geçerli kademe vurgulanır.
- Puan hesabı: ateş 4 yetenek (12 puan), su 4 (12), toprak 4 (12), hava 3 (9); taşıyıcı 6. Seviye 30'da 58 puan olduğundan hepsi alınabilir ve puan artar.
- Eski kayıtlarda bu iki pasife harcanmış puanlar iade olur.
- Düşmanlar pasifleri yine kendi yetenek setiyle kullanır (Task 45b); değişmedi.

Kod: `skills/catalog.ts` (`passiveTierForWandLevel`), `skills/tree.ts`, `wands/passives.ts` (`wandBattlePassives`), `ui/skillTreeUi.ts`, `game.ts`, `boss/simulate.ts` (kit ateş asasından pasif alır).

## Güncelleme: Sis Perdesi ve Çamur Yaması da asa pasifi (Task 64)

**Sis Perdesi** (su) ve **Çamur Yaması** (toprak) da artık yetenek puanıyla alınmaz; su asası kuşanınca Sis Perdesi, toprak asası kuşanınca Çamur Yaması gelir
ve asa seviyesine göre 3 kademede güçlenir (asa Sv 1-9: 1 bulut/yama, 10-19: 2, 20+: 3).

| Asa elementi | Savaş pasifi | Kademe 1 / 2 / 3 |
|---|---|---|
| Ateş | Yanık İzi | 1 / 2 / 3 yara izi |
| Su | Sis Perdesi | 1 / 2 / 3 sis bulutu |
| Toprak | Çamur Yaması | 1 / 2 / 3 çamur yaması |
| Hava | Sarsıntılı Rüzgâr | şiddet 1 / 2 / 3 |

- Sis ve çamur artık **hangi büyüyü seçersen seç**, sen saldırırken rakibin **savunma ekranında** belirir (eskiden yalnızca su/toprak saldırısında).
  Botlarda bulut/yama başına savunma zayıflar (sis %10, çamur %8, toplam en çok %50).
- Puanla alınan yetenekler: ateş 4 (12 puan), su 3 (9), toprak 3 (9), hava 3 (9), taşıyıcı 6; puanla alınanların toplamı 39 (+6 taşıyıcı).
- Düşmanlar ve bosslar da bu pasifleri kendi setiyle kullanır; Ambargo Komutanı gibi bosslar değişmedi.

## Güncelleme: pasifler çizimi engellemez, yalnızca görüşü engeller (Task 66)

Yara izi, çamur, sis ve sarsıntı **insan oyuncunun çizimini asla engellemez**:

- **Çamur Yaması:** eskiden çamurun içine girince çizgi kesiliyordu; artık çizgi her zaman kaydedilir, çamur yalnızca çizimin o kısmını örter.
- **Yanık İzi:** eskiden yara izine dokununca ekran kızarıyor ve 0.2 sn süre kaybediliyordu; artık dokunmanın etkisi yok, izler yalnızca görüntüde kalır.
- **Sis Perdesi:** yalnızca görüş (değişmedi). **Sarsıntılı Rüzgâr:** ekran sarsılır (görüntü), çizgiler yine kaydedilir.
- Yara izi, çamur ve sis çizginin **üstüne** çizilir (altına değil), böylece gerçekten görüşü örter.
- **Botlar** görmedikleri için bu pasiflerden zayıflar: sis ve çamur savunmayı zayıflatır, yara izi ve sarsıntı saldırı çizim süresinden düşer (değişmedi).

## Güncelleme: pasifler botların çizimini bozar (Task 66b)

İnsan oyuncuda pasifler yalnızca görüş engeli; **botlara karşı** ise botların çizimini belli oranda **yanlış** yaptırır (süre kaybı ve savunma deliği kalktı):

- **Yara izi ve sarsıntı** (saldırı çizerken): botun saldırı büyüsü yanlış yere kayar, titrer ve çizgilerinde boşluklar kalır (yara izi başına %5, sarsıntı şiddeti başına %4 bozulma).
- **Sis ve çamur** (savunma çizerken): botun savunma büyüsü yanlış yeri kapatır (bulut başına %5, yama başına %4).
- Şiddet en çok %50'dir. Bozulma: tüm çizim rastgele bir yöne kayar (şiddet×34 birime kadar), her nokta titrer (şiddet×26 birime kadar) ve her çizgiden şiddet×%55 oranında parça silinir.
  Özel şekil denemesi de bozulan çizim üzerinden değerlendirildiği için başarısız olabilir.
- Boss ve düşman pasifleri insan oyuncuya yalnızca görsel etki yapar. Denge: Kaelen 677 → 718, Morga 775 → 730, Morwenna 1100 → 1166 can.

Kod: `battle/flow/degrade.ts`, `battle/flow/controller.ts`.

## Güncelleme (Faz 8): lekeler süre kaybettirir

Yara izi, çamur yaması ve sis bulutları artık yalnızca görüşü engellemez: **kalem bir lekeye değince çizim süresinden düşer** (yara izi 0,5 sn, çamur 0,4 sn, sis 0,3 sn). Ayrıntılar `birlestirme-ve-ekonomi.md` belgesinde.
