# Birleştirme, ekonomi ve zorluk eğrisi (Faz 8)

## Birleştirme
- **3 tane aynı eşya** (aynı yuva, element, nadirlik ve seviye) **bir üst nadirlikte tek eşya** olur. Seviye korunur. Mistik (6) birleşmez.
- **Asalar** da aynı kuralla birleşir.
- **Kuşanılı kopya** birleştirmeye girmez; yani kuşanılı parçanın 3 yedeği olmalı.
- **Arayüz:** Çanta ve Asalar penceresindeki her satırda **"Birleştir 2/3"** düğmesi vardır; 3 olunca açılır (`economy/merge.ts`).
- **Yol:** Eşyalar çok düşer, ama yüksek nadirlik pazarda çok pahalıdır; asıl yol savaşları kazanıp düşenleri birleştirmektir.

## Fiyatlar
| | Eski | Yeni |
|---|---|---|
| Nadirlik başına fiyat çarpanı (ekipman ve asa) | ×2,2 | ×3 |
| Ekipman taban fiyatları | 40-100 | 60-150 |
| Asa taban fiyatı | 40 | 60 |
| Satış oranı (ekipman, asa, mal) | %50 | %40 |
| Pazardaki "nadir" teklif primi | ×1,5 | ×2 |

Pazar en çok 3. nadirliğe kadar satar; 4 ve üstü yalnızca savaş ganimetiyle, birleştirmeyle ya da sandıktan gelir.

## Ganimet
- **Ekipman düşme şansı** %14 → **%24** (iki kez +%5). Bir savaştan en çok 3 ekipman ve 1 asa; nadirlik oranları aynı.
- Para, XP ve ticari mal her galibiyette kesin.

## Zorluk eğrisi
Hedef kazanma oranları (yetenekli vekil oyuncu, seviyesinin beklenen nadirliğiyle):

| Bölüm | Eski | Yeni |
|---|---|---|
| 1-4. boss | %40-90 | %75-95 (kolay) |
| 5-6. boss | %50-90 | %55-70 (orta) |
| 7. boss | %70 | ≈%45 (zor) |
| 8. boss (Malakor) | %67 | ≈%30 (çok zor) |
| 1-2. kademe düşman | %100, 4-5 tur | %100, 3-4 tur (daha kısa) |
| 3. kademe | %96 | ≈%90 |
| 4. kademe | %77 | ≈%55 |

- **Nadirlik şartı:** 6-8. bosslarda, nadirliği seviyesinin 2 basamak altında olan oyuncu en çok %30 kazanır (7 ve 8. bosslarda ≈%10 ve altı). Test kiti (`typicalKit`) artık hem seviyeden hem ekipman nadirliğinden güç alır (`expectedRarity`: her 6 seviyede bir basamak).

## Lekeler
Yara izi, çamur ve sis artık yalnızca görüşü kapatmaz: kalem bir lekeye değince çizim süresi düşer (yara izi −0,5 sn, çamur −0,4 sn, sis −0,3 sn; aynı lekeye art arda değme 0,45 sn beklemeli). Ekranda "−0,5 sn" yazısı çıkar.
