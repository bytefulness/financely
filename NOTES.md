# Geliştirme notları

Kaynaklar: devir belgesi (claude.ai/artifact/Y6Fu9K4NdzHkUHfUzNV1wR) ve tasarım tuvali
(claude.ai/artifact/5rWwUZDWxKJLczkyNPwE34, `project/*.dc.html`). Çalışma dalı: `pwa`.

## Komutlar

`pnpm dev` · `pnpm test` · `pnpm typecheck` · `pnpm build` (routeTree.gen.ts'i de üretir)

## Durum

| Adım | Durum |
|---|---|
| 1 İskelet | ✓ |
| 2 Domain + testler | ✓ |
| 3 Veri katmanı (Dexie, repo, seed) | ✓ |
| 4 Harcama akışı | ✓ |
| 5 Varlık akışı | ✓ |
| 6 Kumbaralar | ✓ |
| 7 Ana ekran, ay sonu raporu, Claude özeti | ✓ |
| 8 PWA, JSON yedek | ✓ |

## Kurallar

- `src/domain/` saf: yalnızca `zod` ve göreli import (testle korunuyor). Bütün hesap orada.
- Yazmalar yalnızca `repo` (`src/db/index.ts`) üzerinden; okumalar `src/db/queries.ts` kancalarıyla.
  Varlık ekranları `useLedger()` ile bütün olayları alıp domain fonksiyonlarıyla hesaplar.
- Tutarlar gizlenebilir: ekranda tutar `useMoney()` (`ui/privacy.ts`) ile yazılır.
- Bütün metin Türkçe; ay ekleri `domain/format.ts` (monthFrom/monthIn/percentWithSuffix).
- Grafikler Recharts; her grafiğe `sr-only` tablo ve figcaption.
- Dokunma hedefi ≥ 44 px; sheet'ler `ui/Sheet.tsx` (<dialog>).
- input/select/textarea yazısı ≥ 16 px (iOS daha küçükte odaklanınca sayfayı yakınlaştırır). Sınıfsızlar için `styles.css`'te
  taban kural var; `text-[15px]` gibi küçük boyut verme. Yakınlaştırma viewport'tan kapatılmaz (erişilebilirlik).

## Verilmiş kararlar

1. Bakiye girişi o günün SONUNDAKİ bakiye; dönem (d₀, d₁]. Aynı gün hareketleri girişe dahil sayılır
   → bakiye sheet'inde not: "Bugünkü hareketler bu bakiyeye dahil sayılır."
2. Aylık kâr payı penceresi (önceki ayın son günü, bu ayın son günü]. İlk giriş ay içindeyse `partial`.
3. Aktarım fiyatı o günün gram fiyatı olarak da kaydedilir (net varlık aktarımda değişmez).
4. Gelecek tarihli kayıt reddedilir. Hiç bakiye girişi yoksa hesap 0'dan başlamış sayılır.
5. Kumbara arşivlenince tutarı ayrılmamışa döner. Kartlar `createdAt` sırasıyla dizilir (eski kayıtlarda ad). Kumbara "son 3 ay" cari ayı da kapsar.
6. Bakiye girişi kumbaraların altına inerse reddedilmez: `previewBalance` açığı verir,
   `setBalance({..., potDraws})` kumbaralardan düşer (çekimdeki akışın aynısı, düşüm bugüne yazılır).
   Çekimde `fromPotId` verilirse tutarın tamamı o kumbaradan düşer.
7. Gün sonu kuralının arayüzdeki karşılığı: seçilen günde ya da sonrasında bakiye girişi varsa hareket
   sheet'i "güncel bakiye değişmez, yalnızca getiri hesabı düzelir" notunu gösterir. Sabit kimlikler: `PROFIT_ACCOUNT_ID`, `GOLD_ACCOUNT_ID`, `OTHER_CATEGORY_ID`.

8. Taksitli harcama: her taksit ayrı `Expense` satırı, `installment: { planId, index, count, total }`. İlk taksit
   alışveriş günü, sonrakiler izleyen ayların aynı günü (kısa ayda ayın sonu; karar 26). Artık kuruş ilk taksite.
   Yalnızca ilk taksit "gelecek tarih" kuralına tabi. Plan bütün olarak düzenlenir/silinir (`replaceExpense`, `deleteExpense`).
   Son işlemler bugünden sonraki satırları göstermez.
9. Kart hesap kesim günü c (1–28, `localStorage` `finans:cutoff`, 0 = ay sonu). Dönem bitiş ayıyla adlandırılır:
   "Ocak" = (14 Ara, 14 Oca] → 15 Ara–14 Oca (`domain/cycle.ts`: `periodRange`, `periodOf`). **Karar 28'den beri yalnızca
   kart ekstresi ve taksit ayları için**; harcama, bütçe, haftalar, ay sonu raporu takvim ayıyla. Taksitler için karar 26.
   Varlık, getiri ve net varlık hesapları takvim ayında kalır (bakiye kuralları ay sonuna bağlı).
10. Düzenli ödemeler (`recurring` tablosu, Dexie sürüm 2): saklanan tek durum `lastMonth` (en son eklenen/atlanan ay);
   bekleyenler `domain/recurring.ts` ile hesaplanır, aylar sırayla işlenir (`recurringOrder`). Vade günü kısa ayda ayın son
   günü. Yeni ödemenin bu ayki vadesi geçtiyse gelecek aydan başlar (elle girilmiş ödeme iki kez sayılmasın); bu ayı da
   yazmak için formda anahtar var (karar 22). "Sormadan ekle"
   açıksa açılışta ve uygulamaya dönüşte eklenir, değilse ana ekranda "Bekleyen ödemeler"de onay bekler (tutar o ay için
   değiştirilebilir). Harcamada `recurringId` ve başlık = ödeme adı. Ödeme silinince eklenmiş harcamalar kalır; kategorisi
   silinirse "Diğer"e geçer. Yedekte `recurring` isteğe bağlı (eski yedekler açılır).
11. Harcama arama (`/harcamalar/ara`, `domain/search.ts`): metin başlıkta, notta ve kategori adında, Türkçe harf ve büyük/küçük
   harf duyarsız (`fold`), kelimelerin hepsi geçmeli; kategori (çoklu), tutar aralığı (ters girilirse yer değişir), tarih
   ön ayarı (Tümü / 30 gün / 3 ay / bu yıl). Filtre adreste (`q, k, min, max, d`; tutarlar kuruş). Gelecek taksitler
   sonuçta yok. Sonuçlar aylara bölünür; ilk 200 satır çizilir, sayı ve toplam hepsinden.
12. Geri al (`src/db/undo.ts`, `ui/undoable.ts`): her yazma `undoable(fn, mesaj, ses)` ile çalışır; işlem bütün tabloları
   kilitleyen tek transaction'da yürür, Dexie kancaları değişen satırların önceki/sonraki halini tutar. Bildirimdeki
   "Geri al" (6 sn) satırları önceki haline döndürür; arada satır değiştiyse hiçbir şeye dokunmadan reddeder. Yedekten
   geri yükleme geri alınamaz (onay soruluyor). Yeni bir yazma eklerken `repo.x()`'i doğrudan değil `undoable` ile çağır.
13. Kumbara ekranı: "Para ekle / Para çıkar" (hesapta para hareketi yok, yalnızca ayırma). Ayrılmamış para yoksa
   "Para yatır ve bu kumbaraya ekle / Bakiye gir" yönlendirmesi. Bütün kayıtlar silinebilir: elle kayıt `deleteAllocation`
   (kumbara eksiye düşecekse ya da kumbaralar bakiyeyi aşacaksa red); yatırma/çekime bağlı kayıt onayla hareketle birlikte
   silinir. Arşivdeki kumbara "Geri getir" ile boş döner (`unarchivePot`). Altın alım/satım ve fiyat girişleri Varlık
   detayında "Altın kayıtları"ndan silinir; aktarıma bağlı olan aktarımla birlikte. Ayrılmamış tutar kuruş hassasiyetindeki
   tahminden hesaplanır ve tahminde aşağı yuvarlanır (ekranda görünenin tamamı ayrılabilsin). Açık sheet sayfanın kalanını
   inert yaptığından her sheet kendi Toaster'ını çizer; bildirim en üstteki sheet'te görünür.
14. Düzenli ödemelerin bu ayki durumu (`monthStatus`): bekleyen ay varsa "onay bekliyor"; bu ay `recurringId`'li harcama
   varsa "ödendi" (gerçek tutarıyla), işlenip harcaması yoksa "atlandı", değilse vadeye kalan gün. Liste önce işlem
   isteyenler, sonra sıradakiler. Gelecek aylar (`/harcamalar/gelecek`, `domain/upcoming.ts`): bu dönemden başlayarak
   6 dönem; düzenli ödemelerin işlenmemiş ayları bugünkü tutarla tahmin, ileri tarihli harcamalar (taksitler) kayıttan.
   Vadesi geçmiş bekleyen ödeme bu döneme yazılır; dönemler kesim gününe uyar. Tutar kutuları ortak `MoneyInput` ile
   yazarken binlik ayırır. Sheet içeriği diyalog açıldıktan sonra çizilir; böylece içerideki `autoFocus` çalışır.

15. Serbest bakiye: "ayrılmamış" yerine arayüzde her yerde "Serbest" denir. Kumbara sanal ayırmadır; para hesapta kalır,
   kâr payı işler. Kâr payı kartında büyük rakam toplam bakiye kalır (bankadaki rakamla karşılaştırılır); kumbara varsa altında
   "Serbest / Kumbaralarda" çubuğu, ana ekrandaki Net varlık kartında "Serbest" alanı. Tahmini bakiye tam liraya AŞAĞI
   yuvarlanır; böylece serbest + kumbaralarda = ekrandaki bakiye. Hareket ve kumbara sheet'leri kaydetmeden önce
   `ChangePreview` ile "önce → sonra" gösterir (seçilen günü bir bakiye girişi kapsıyorsa gösterilmez). Hesap kartındaki
   altın aktarımı düğmesi "Altın" (eskiden "Aktar"; kumbaraya "aktarmak"la karışıyordu). Hareketler'de elle yapılan kumbara
   kayıtları gri satır ve "Kumbara" filtresiyle görünür (arşivdeki kumbaranınki silinmez). Tutar renkleri: giriş
   `accent-ink`, çıkış `negative`, hesapta hareket olmayanlar gri.
16. Kumbara silme (`deletePot`): kumbara ve bütün ayırmaları (harekete bağlılar dahil) silinir, tutarı serbest kalır;
   hesap hareketleri silinmez, yalnızca `potId` bağı kalkar. Detayda "Düzenle / Arşivle / Sil", arşiv listesinde çöp
   kutusu; geri alınabilir. Arşivleme geçmişi saklamak isteyenler için kalır.
17. Harcama grafiği (`SpendChart`): Günlük (dönemin günleri, çubuk; etiket her 7 günde), Haftalık (4 hafta, tahminli),
   Aylık (seçilen dönemle biten 6 dönem). `dailyBuckets`/`monthlyBuckets` kesim gününe uyar. Seçim `localStorage`
   `finans:chartView`. Tutar rengi `flowTone`: gerçekleşmiş hareket satırlarında giriş mor, çıkış (harcamalar dahil)
   kırmızı; toplamlar, bütçe ve planlanan/bekleyen ödemeler renksiz.
18. Ana ekran kartları (`features/home/HomeCards.tsx`; ilk açılışta gizli). **Önümüzdeki 7 gün**: onay beklemeyen
   düzenli ödemeler ve taksitler (en fazla 4 satır). **Hatırlatmalar** (`domain/reminders.ts`): geçen ayın sonu bir
   bakiye girişiyle kapsanmıyorsa bakiye; altın varken fiyat 14 günden eskiyse fiyat. Kapatılan bakiye hatırlatması o ay,
   altın 7 gün görünmez (`localStorage` `finans:dismissed`). Günlük harcama payı kartı denendi ve kaldırıldı (kullanıcı
   bütçe tutmuyor, günlük takip istemiyor); enflasyon/reel getiri kartı istenmedi.
19. Harcama başlığı ve notu (Dexie sürüm 3): `title` (≤ 60, isteğe bağlı; boşsa listede kategori adı, `expenseTitle`) ve
   `note` (≤ 500, çok satırlı). Formda ikisi tek kutuda: üstte başlık, altında textarea; Kaydet sheet'in altına yapışık.
   Satırlar ortak `features/expenses/ExpenseRow.tsx`: başlık + tutar (tutar daralmaz), alt satırda tarih · kategori
   (başlık varsa) · taksit, not en fazla 2 satır gri kutuda. Eski kayıtlarda düzenli ödeme adı nottaydı; sürüm 3 ve
   yedekten geri yükleme bunu başlığa taşır (`withRecurringTitle`), elle yazılmış notlar not olarak kalır.
20. Fiş (`features/quick-add/Receipt.tsx`): yeni harcamada bildirim yerine tam ekran fiş (`<dialog showModal>`). Telefonun
   üst kenarı yazıcı ağzı: fiş ekranın en üstünden 5 adımda kesik kesik basılarak iner (her adımda `tick`, sonunda
   `success`/bütçe eşiğinde `warn`), arkada sayfa bulanık ve koyu mor. Fişte tarih (bugünse saat), başlık, kategori, not
   (3 satır), taksit, toplam, bütçe uyarısı ve altta "Geri al" (`undoLog.track` + `undoToken`; `undoable` bildirim
   çıkardığı için burada doğrudan). Geri al'daki çubuk kalan süre (5 sn); fare fişin üstündeyken, sürüklerken ya da
   düğme klavyeyle seçiliyken durur. Dokunmak, 56 px yukarı kaydırmak ya da Esc fişi geldiği yere geri çeker; az
   sürükleme yerine döner. Odak açılışta fişe gider. Hareket azaltmada yalnızca belirir. Düzenleme ve silmede bildirim
   kalır. Ortada yazıcı ağzı olan sürüm denendi, beğenilmedi. three.js kullanılmadı: Web Animations API + CSS mask.
   Fiş sesleri (`ui/feedback.ts`, dosyasız): `print` her adımda kısık, yumuşak bir sinüs "pıt" (520 Hz, perdesi hafif
   düşer); `cut` alçalan iki tok "tık" (440 → 330 Hz); ardından onay sesi %70; `whoosh` yalnızca kullanıcı kapatınca
   (süre dolunca ve geri alınca sessiz), boğuk ve çok kısık hava sesi (1,2 kHz üstü kesik). Kâğıt hışırtısı + step motor
   + "çıt" (gürültü tabanlı) önce denendi, süzgeçle yumuşatılmış hâli de telefonda sert ve rahatsız edici bulundu:
   fiş seslerinde gürültü kullanma. Seviyeler onay sesinden kısık (RMS ≈ 0,008).
   `renderSound` OfflineAudioContext ile dinleme dosyası üretmeye de yarar.
21. Harcama formunda ekrandaki tuş takımı kaldırıldı (`Keypad`, `amountInput` silindi): tutar `MoneyInput` ile telefonun
   sayı klavyesini açar (`inputMode="decimal"`, yeni harcamada otomatik odak; iOS odakta klavyeyi açmazsa kutuya dokunmak
   yeter). Kutu görünmez kopyayla yazı kadar geniştir, ₺ rakamlara yapışık ortada; uzun tutarda yazı küçülür. Enter
   ("bitti") yalnızca klavyeyi kapatır, kaydetmez. Kategoriler tek satır, yana kayan çipler (tam ad + ikon, kenarlar
   silik); çipe basmak odağı almaz, klavye açık kalır; düzenlemede seçili çip ortaya kaydırılır. `Sheet` ekran klavyesi
   açıkken `visualViewport` farkını `--kb` olarak alır ve klavyenin üstüne kalkar (bütün sheet'ler için).
   Başlık/not kutusu kapalı başlar ("+ Başlık, not" çipi; düzenlemede içi doluysa açık): telefonda kutu yapışık Kaydet'in
   arkasında kalıp görünmüyordu. Çipten açılınca başlığa odaklanır, Enter nota geçer; odakta kutu Kaydet'in üstüne
   kaydırılır (`scroll-mb-28`, klavye açıldıktan sonra).
22. Düzenli ödemede bu ay: vadesi geçmiş bir ödeme eklenirken (ya da gelecek aydan başlamış bir ödeme bu ay içinde
   düzenlenirken, `skippedThisMonth`) "Bu ayki ödeme de eklensin" anahtarı çıkar. Açıksa `repo.addRecurring/updateRecurring`
   aynı işlemde bu ayın vade gününe harcamayı yazar ve `startMonth`/`lastMonth`'u bu aya çeker (`includeThisMonth`; geri
   alınınca ikisi birlikte döner). Varsayılan açık; bu ay düzenli ödemeden gelmeyen, tutarı ya da başlığı/notu ödeme adıyla
   aynı bir harcama varsa kapalı ve uyarı gösterilir (elle girilmiş olabilir).
   Ay sonu tahmini: Harcamalar'da bu ay seçiliyken "Ay sonu ≈ ₺Y · +₺X ödenecek"; ana ekrandaki harcama kartında yalnızca
   "Ay sonu ≈ ₺Y" (tam lira; kırılım kartı kalabalıklaştırıyordu, harcama 0 iken iki rakam aynıydı)
   (`periodForecast`): harcanan (bugüne kadar) + `upcomingPeriods`'un ilk dönemi (eklenmemiş/gecikmiş düzenli ödemeler ve
   ileri tarihli taksitler). Ödenecek yoksa satır çıkmaz. Kart oranı sabit olduğu için
   dar kartta (içerik genişliği ≤250px, ≈330px altı ekran) tahmin varken çip satırı gizlenir (`.has-forecast`, container query).
23. Cüzdan (nakit; `domain/cash.ts`, Dexie sürüm 4): üçüncü hesap `CASH_ACCOUNT_ID` (`kind: "cash"`, sabit kimlik domain'de;
   sürüm 4 ve eski yedekler ekler). Harcamada `payment` isteğe bağlı: yalnızca nakitte `"cash"` yazılır, yoksa kart (eski
   kayıtlar). Nakit taksitli olamaz (şema + repo). Formda tarih çipinin yanında Kart | Nakit; son seçim `finans:payment`,
   nakitte taksit çipi gizlenir. Çek (kâr payı) varsayılan "Cüzdana": `withdraw` yerine hesap → cüzdan `transfer` (tutar
   yok, gram yok); "Başka yere" eskisi gibi `withdraw`. Cüzdan bakiyesi faizsiz: son sayım + sonraki akışlar (gelen/giden
   aktarım, nakit harcama); sayım bakiye girişi gibi gün sonudur (`repo.countCash`). Eksiye düşebilir: kartta "Saymak
   gerek", sheet'te uyarı; net varlığa `max(0, …)` girer. Ay raporunda cüzdana çekim "çekilen" sayılır (tasarruf oranı
   eskisi gibi). Ana ekranda ikinci kart (Harcama → Cüzdan → Net varlık): çipsiz `card-wallet` (lacivert + altın ışık),
   dokununca Cüzdan sheet'i
   (sayım, bu ay çekilen/harcanan, "Hesaptan cüzdana para çek"). Varlıklar'da altının altında satır, Varlıklarım'da satır
   ve dağılımda "Nakit". Harcamalar kartında nakit varsa "Nakit ₺X · Kart ₺Y" + nakit payı; aramada Nakit/Kart (`o=nakit|kart`).
   Satırlarda alt yazıda "Nakit", fişte "ÖDEME NAKİT/KART".
   Çip yalnızca kredi kartı (ekstre) kartında (karar 28; harcama kartında artık cam kutuda grafik simgesi): Net varlık kartı da çipsiz, `card-gold` (açık altın, koyu kahve yazı),
   çip yerine cam kutuda yükseliş simgesi. Varlık birikimdir, ödeme aracı değil.
   Elden gelen nakit (hediye, nakit maaş): Cüzdan sheet'inde "Nakit ekle" → cüzdan hesabına `deposit` (isteğe bağlı
   `note` ≤ 40, `repo.addCash`); kâr payına dokunmaz, net varlık artar. Yatır'da cüzdanda nakit varken "Nereden?":
   Dışarıdan (varsayılan, eskisi gibi `deposit`) / Cüzdandan (cüzdan → hesap `transfer`; kumbaraya ayırma da olur).
   Cüzdan sheet'i: özet, "Nakit ekle | Cüzdanı say", altta son 6 kayıt (`cashEntries`; nakit harcamalar hariç),
   dokununca silinir (aktarım silinirse hesap tarafı da). "Bu ay giren" = hesaptan çekilen + elden eklenen.
24. Uygulama kilidi (`ui/lock.ts`, `ui/pin.ts`, `features/lock/LockScreen.tsx`): sunucu yok, kilit bir perde; veriler
   şifrelenmez. PIN 6 (ya da 4) hane; PBKDF2-SHA256 150k tur + tuz, yalnızca özet `finans:lock`'ta. Kilitliyken
   `main.tsx` yönlendiriciyi hiç çizmez (sayfalar DOM'da yok), açılınca kaldığı adresten devam. Yanlış denemede 5.'den
   sonra 30 sn, her 5 yanlışta iki katı (en çok 15 dk; `finans:lockFails`, yenilemek sıfırlamaz). Otomatik kilit:
   arka planda Hemen / 1 / 5 / 15 dk (varsayılan 1 dk); "Hemen" arka plana geçerken kilitler (uygulama değiştiricide
   içerik görünmesin). Face ID: WebAuthn platform doğrulayıcısı, `userVerification: required`; imza doğrulanamaz
   (sunucu yok), UV bayrağı denetlenir. Kilit ekranı açılışta Face ID'yi bir kez kendiliğinden sorar (tarayıcı dokunuş
   isterse düğme sol altta). PIN unutulursa: Face ID varsa onunla doğrulayıp yeni PIN; yoksa (ya da istenirse) "Verileri
   sil": Dexie silinir, `finans:*` anahtarları temizlenir, uygulama boş açılır (yedekten geri yüklenebilir). Ayarlar'da
   kilidi kapatmak ve PIN değiştirmek mevcut PIN'i ister. Tuş takımı ortak `ui/PinPad.tsx` (koyu/açık); telefon klavyesi
   açılmaz, fiziksel klavye çalışır. iPhone'da ad "Face ID", Mac'te "Touch ID", diğerlerinde "Parmak izi".

25. Harcamanın kayıt anı (`createdAt`, ms, isteğe bağlı; dizin yok, Dexie sürümü değişmedi): `repo.addExpense` ve düzenli
   ödeme eklemeleri yazar (taksitlerin hepsi aynı anı taşır), `replaceExpense` korur (eski kayıtta yoksa yine yok).
   Listeler `newestFirst` ile sıralanır: gün, sonra kayıt anı; anı olmayan eski satırlar günün sonunda. Son işlemler
   sorgusu sınırdaki günün hepsini alıp sıralar (dizin aynı günü kimlik sırasıyla verir). Satırda saat yalnızca harcama
   girildiği güne yazılmışsa ve düzenli ödemeden gelmiyorsa görünür (`expenseClock`). `useToday` gece yarısı zamanlayıcısına
   ek olarak odak/pageshow/görünürlükte ve dakikada bir yenilenir; Harcamalar rotası dönemi bununla hesaplar (uygulama
   açıkken kesim günü geçince eski dönemde kalıyordu).

26. Taksit tarihleri (`installmentDates`): sonraki taksitler alışverişin ayın günü (17 Ara → 17 Oca → 17 Şub; kısa ayda
   ayın sonu). Eskiden dönem başına (c+1) yazılıyordu: kesim 28'de 17 Ara'daki alışverişin 2. taksiti 29 Ara'ya düşüp
   "Bugün" yapılmış harcama gibi görünüyor, takvimde Aralık'a iki taksit yazıyor ve yeni dönemin bütçesini ilk gün
   dolduruyordu. i. taksit her zaman ilk taksitin döneminden i sonraki döneme düşer; aynı gün o dönemin dışında kalırsa
   (ay sonu alışverişi) dönemin sınırına çekilir. Böylece süren dönemde ileri tarihli taksit olabilir: düzenli ödeme gibi
   günü gelene kadar harcama sayılmaz. Harcamalar (toplam, kategori, grafik, liste), ay sonu raporu ve bütçe eşiği süren
   dönemi bugüne kadar okur; kalanı "ödenecek", Önümüzdeki 7 gün ve Gelecek aylar'da. Eski planlar kendiliğinden
   taşınmaz; düzenleyip kaydetmek tarihleri yeni kurala göre yeniden yazar.

27. Taksit planının ayları (`installmentSpan`, `installmentSpanLabel`, `planProgress`): yeni taksit seçilince ipucu
   "3 taksit × ₺X · Aralık → Şubat" (ilk ve son taksitin ekstre dönemi; "her ayın 17. günü" yerine). Düzenlemede kayıtlı
   plan olduğu gibi duruyorsa "1/3 ödendi · kalan ₺Y · Şubat'ta biter" (günü gelen taksit ödendi sayılır; hepsi geçtiyse
   "bitti"); tutar, sayı ya da tarih değişince yeni planın ayları. Bir yıldan uzak dönem yılıyla yazılır ("Kasım 2028",
   "son taksit Mart 2028"; yıl + ek uyumu kurulmadı). Fişte "SON TAKSİT ŞUBAT 2027" (her zaman yıllı). Liste satırları
   "Taksit 2/3" olarak kalır.

28. Harcama takvim ayı, kart ekstresi ayrı (`domain/statement.ts`, `features/card/`). Kesim günü bütün harcamalara
   uygulanınca nakit harcama da "gelecek ay" sayılıyordu. Şimdi harcama, bütçe, kategori, grafik, rapor, Gelecek aylar ve
   Önümüzdeki 7 gün takvim ayıyla; kesim günü yalnızca ekstre ve taksit tarihleri/aylarında (karar 26, 27). Ekstreye giren
   (`isCardCharge`): elle girilen kart harcaması; düzenli ödemeden gelen yalnızca `payment: "card"` ise. Düzenli ödemede
   "Kartla ödeniyor" anahtarı (`Recurring.card`, isteğe bağlı, Dexie sürümü değişmedi; eklenen harcamaya `payment: "card"`
   yazılır, değiştirmek yalnızca sonraki eklemeleri etkiler). Son ödeme günü `finans:dueDay` (0 = belirtilmedi, 1–31):
   kesimden sonraki ilk o gün, kısa ayda ay sonu (`statementDueDate`). Ana ekranda ikinci kart (Harcama → Kart → Cüzdan →
   Net varlık), `card-violet` + çip: süren ekstre tutarı, "Kesim 27 Oca · ≈ ₺Y" (kesime kadar gelecek taksit ve kartlı
   düzenli ödemelerle), altta kesilen ekstre ve son ödeme; son ödemeye ≤ 10 gün kalınca hap. Ekstre ekranı
   `/harcamalar/ekstre?d=`: dönem seçici, süren ekstrede "Kesime kadar gelecek", işlemler. Ay içinde kesimden sonra yapılan
   kart harcamasının satırında "Ocak ekstresi" etiketi (ekstre ekranında yok). Harcamalar'da "Kart ekstresi" satırı.

## Tasarımdan çıkarılanlar (kalan ekranlar)

**Varlıklar** (`/varliklar`): başlık + "Hareketler ›" hapı → `/varliklar/hesap`. Mor kart: "Kâr payı hesabı ›",
bakiye 30/800, "bu ay ≈ +₺X kâr payı", sağ üstte "yıllık %38,2" hapı, beyaz bakiye çizgisi (son 6 ay, alan dolgulu),
4 cam düğme 52px yükseklik: Yatır (ArrowUp), Çek (ArrowDown), Aktar (Transfer), Bakiye gir (Pencil).
"Kumbaralar" + "+ Yeni" hapı; yatay kayan kartlar 300×189, radius 22, padding 18; altında
"Kumbaralara ayrılmamış bakiye ₺X". Altın satırı: ikon kutusu, "Altın · 22,5 g", "Gram ₺1.188 · 1 Ara",
değer ve "Fiyat gir" hapı.

Kumbara kart arka planları:
- dark: `radial-gradient(85% 85% at 60% 125%, rgba(240,170,255,1), rgba(170,100,255,.75) 35%, rgba(60,20,140,0) 72%), radial-gradient(55% 65% at 108% -5%, rgba(120,150,255,.55), transparent 70%), linear-gradient(160deg,#0E0826,#1A0F45 55%,#2A1670)`; gölge `0 16px 30px rgba(26,15,69,.35)`
- violet: `radial-gradient(60% 55% at 20% 0%, rgba(205,160,255,.95), transparent 70%), radial-gradient(70% 70% at 105% 100%, rgba(40,12,140,.95), transparent 70%), linear-gradient(160deg,#8445F7,#5A28DC)`; gölge `rgba(90,40,220,.32)`
- indigo: `card-indigo`; gölge `rgba(44,36,150,.3)`; hepsine `inset 0 1px 0 rgba(255,255,255,.22)`
Kart içeriği: ad 15/700, alt yazı ("Kumbara" / "Alınacak") 12 opacity .8, sağ üstte 38px cam ikon kutusu;
altta "₺93.000 / ₺150.000", beyaz ilerleme çubuğu 5px, "Tahmini Eyl 2027" ve "%62".
Kumbara ikonları: kalkan `M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z`, TV `M3 5h18v11H3zM8 20h8M12 16v4`,
dağ `M2 20h20M5 20l7-14 7 14M12 6V3`.

**Hareket sheet'i** (Yatır/Çek/Aktar): başlık "Kâr payı hesabı", Segmented, "Tutar" kutusu (64px, 1.5px mor kenar,
₺ + 30/800 input). Yatır: "Bir kumbaraya ayır (isteğe bağlı)" çipleri (Ayırma / kumbaralar). Çek: "Nereden düşülsün?"
radyo listesi (Ayrılmamış bakiye ₺X / Bir kumbaradan ›) + "Çekilen para harcama sayılmaz, getiri hesabından da düşülür."
Aktar: "Nereye?" Altın satırı "2 g × ₺1.188" + "Net varlık değişmez; para hesaptan çıkar, altın olarak girer."
Tarih çipi, kaydet düğmesi ("Yatırmayı/Çekimi/Aktarımı kaydet").

**Hesap hareketleri** (`/varliklar/hesap`): koyu kart "≈ Bugünkü bakiye", yıllık hapı, 3 kutu (Yatırılan, Çekilen,
Kâr payı; bu ay), "Aralık · çekim getiriden ayrı tutulur". Filtre: Tümü / Yatırma / Çıkış (çekim+aktarım) / Bakiye.
Ay başlıklı zaman akışı; satır: ikon kutusu (bakiye satırı gri), başlık, alt yazı ("1 Ara · Kasım getirisi ₺6.850",
"15 Kas · Acil durum fonuna", "28 Kas · 2 g × ₺1.200"), tutar (yatırma mor, bakiye gri). Satıra dokununca silme.

**Varlık detayı** (`/varliklar/ozet`, başlık "Varlıklarım", geri → `/`): mor kart net varlık, dağılım çubuğu
(beyaz kâr payı / `gold` altın, 3px boşluk, %35 hedef çizgisi lacivert), lejant. Liste: Kâr payı hesabı
("Günlük kâr payı · 1 Ara girildi"), Altın ("22,5 g × ₺1.188"). "Kur ve oranlar": iki kart (Gram altın + mini çizgi
+ "+%4,8 bu ay" + Gir; Kâr payı oranı + dönem noktaları + "Eyl'de %41,0" + Gir). Altta açıklama paragrafı.

**Ana ekran**: avatar (baş harf) + tarih hapı; "{selamlama}," mor + isim (isim yok → yalnızca selamlama);
mor net varlık kartı (göz düğmesi, tutar 40/800, "+₺6.120 bu ay · ≈ bugün", "Tüm varlıklarım ›" şeridi
`linear-gradient(180deg, rgba(140,104,248,.7), rgba(170,140,250,.85))`); koyu "Bu ay harcama" kartı → /harcamalar
(sağ üstte "Kasım'dan +%8,5" hapı, bütçe çubuğu); "Son işlemler" + "Tümü", son 2 harcama.

**Ay sonu raporu**: başlık "{Ay} özeti"; mor kart toplam 36/800, "Ekim'den ₺1.850 az", 2 cam kutu
(Tasarruf oranı, Varlık değişimi); "Son 6 ay" çubuklar (son ay gradyan `#8B6BFF→#5532EE`, diğerleri `#EEEAFB`,
"ort. ₺X"); "Öne çıkanlar" 3 satır (en çok artan/azalan kategori, yeni kategori); "Claude için özeti kopyala".
Tasarruf oranı = ay içi net yatırım ÷ (net yatırım + harcama); net yatırım = yatırılan − çekilen, ≤ 0 ise %0.
Varlık değişimi = ay sonu − ay başı net varlık. O güne kadar gram fiyatı yoksa altın maliyetinden sayılır.
Tahmini bakiye tam liraya yuvarlanır. Ana ekrandaki "Kasım'dan ±%" önceki ayın aynı günleriyle kıyastır
(`monthToDate`). İsim `/ayarlar`'da, yalnızca localStorage'da (`finans:name`). Claude özetinde kumbaralar
numarayla anılır, not ve gün tarihi yoktur (testli).

## PWA ve yedek

- `vite-plugin-pwa` (generateSW, autoUpdate): bütün derleme çıktısı önbelleğe alınır, rotalar `index.html`'e düşer.
  İkonlar `public/` altında; kaynak `favicon.svg` (PNG'ler bundan üretildi, maskable olanda işaret %72 ölçekte).
- Yedek `src/db/backup.ts`: `{ app: "finans", version: 1, exportedAt, data: {10 tablo} }` (`recurring` isteğe bağlı). İçe aktarma: Zod şeması →
  tekil kimlik → bağlar (kategori, hesap, kumbara, hareket) → temel kayıtlar → altın fazla satış → kumbara/bakiye
  tutarlılığı. Geçerliyse tek işlemde bütün tablolar değiştirilir. Şema değişirse `version` artırılıp eski sürüm
  burada dönüştürülmeli. Son yedek tarihi `finans:lastBackup` (localStorage).
- Elle denendi: çevrimdışı açılış ve kayıt, 360/430 px'te taşma yok.
- Rotalar parçalara bölünmez (`autoCodeSplitting: false`): açık kalan eski sürüm yeni yayından sonra sunucudan kalkmış
  bir parçayı isteyip "modül yüklenemedi" hatası veriyordu. Yine de olursa (`vite:preloadError` ya da rota hatası)
  sayfa 15 sn'de en fazla bir kez yenilenir (`ui/staleBuild.ts`); hata ekranı Türkçe (`ui/RouteError.tsx`). Vercel'de
  `/assets/*` SPA'ya yönlenmez: olmayan dosya HTML değil 404 döner.
- Ana ekran kısayolları (`src/ui/shortcuts.ts`, manifest `shortcuts`): ikona uzun basınca Harcama ekle / Bakiye gir /
  Bu ayın harcamaları. Adres `/?kisayol=<eylem>`; açılışta eylem uygulanır ve parametre `replace` ile silinir. Android
  ve masaüstü Chrome/Edge'de çalışır; iOS manifest kısayollarını desteklemiyor. İkonlar `public/shortcut-*.png` (192 px).

## Yayın (Vercel)

- `vercel.json`: Vite, `pnpm install --frozen-lockfile`, `pnpm build`, çıktı `dist`. Var olan dosya önce sunulur,
  gerisi `index.html`'e yönlenir (derin bağlantılar). Node `engines: 22.x`.
- Önbellek: `/assets/*` bir yıl `immutable` (adları hash'li); `sw.js`, `registerSW.js`, `manifest.webmanifest` her
  seferinde yeniden doğrulanır, yoksa yeni sürüm telefona geç ulaşır.
- CSP: yalnızca `'self'`; stiller için `'unsafe-inline'` (Recharts/React satır içi stil), fontlar için `data:` (Vite
  küçük font alt kümelerini gömüyor). Zod `jitless` modunda (`schemas.ts` başı), böylece `eval` gerekmiyor.
  Yeni bir dış kaynak (CDN, API) eklenirse CSP'ye yazılmalı.
- Denendi: temiz kopyada kurulum ve build; `vercel.json` başlıklarını uygulayan yerel sunucuda CSP ihlali yok,
  service worker, çevrimdışı açılış, yedek indirme çalışıyor. Gerçek Vercel ortamında henüz denenmedi.

## Sonra bakılabilir

- Ana paket ~950 kB (Recharts + zod ana parçada); gerekirse grafikler tembel yüklenebilir.
- Ekstre içe aktarma (`Expense.source = "statement"` hazır), hisse dağılımı (`TARGET_ALLOCATION.equity`).
