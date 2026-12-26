# Fotpu — mobil uygulama

Genel amaçlı fotoğraf/video sosyal uygulaması (sadece moda değil). Kullanıcılar gönderi paylaşır, gönderiler 1–10 arası puanlanır, günlük/haftalık/aylık sıralama ve haftalık temalar (kazanana rozet) vardır. Kombin sadece bir hashtag; kategori yok, her şey hashtag.

- Backend: `../backend` (Combince, .NET 10) — bkz. `../backend/CLAUDE.md`
- Dil: kullanıcıyla **Türkçe** konuş. Kod, commit mesajı ve tanımlayıcılar İngilizce.

## Teknoloji

React Native 0.74 (bare, Expo yok), TypeScript, react-navigation (native-stack + bottom-tabs), zustand, axios, FlashList, FastImage, react-native-video, react-native-svg, nativewind, MMKV, react-native-config (`.env`).

## Yapı (`src/`)

- `screens/` — ekranlar (`home`, `discover`, `leaderboard`, `upload`, `profile`, `post`, `auth`)
- `components/` — `common/Icons.tsx` (tüm SVG ikonlar), `outfit/OutfitCard`, `rating/`, `theme/ThemeCard`, `media/`
- `navigation/` — `RootNavigator`, `AppTabsNavigator`, `linking.ts`; rota tipleri `types/navigation.ts`
- `services/api/` — backend istemcileri (`client.ts` axios + token, `postService`, `ratingService`…)
- `store/` — zustand store'ları; gönderi akışı `outfitStore` (`mapPostDto` dışa açık)
- `localization/` — `t(key)`; metinler `locales/tr.ts` + `en.ts`, tipler `types.ts`
- `types/` — backend DTO'larının TS karşılıkları
- `utils/` — `countdown`, `themes`, `rating` vb.
- Import alias: `@/*` → `src/*`

## Kurallar

- **Emoji yok**: ikon gerekiyorsa `components/common/Icons.tsx`'e SVG ekle ve onu kullan.
- Kullanıcıya görünen her metin `t()` ile; yeni anahtarı **tr, en ve types.ts**'e birlikte ekle (eksik anahtar ekranda anahtar yolunu gösterir).
- Yeni ekran: `types/navigation.ts` + `RootNavigator` + gerekirse `linking.ts`.
- Backend DTO değişirse `types/` ve ilgili servisi güncelle.
- Satır sonları CRLF; düzenlemelerde koru.

## Çalıştırma (Windows, Android emülatör)

```powershell
npx react-native start                      # Metro
adb -s emulator-5554 reverse tcp:8081 tcp:8081
adb -s emulator-5554 reverse tcp:5041 tcp:5041   # backend
npm run android
```

- Emülatör AVD: `Trivia_Pixel8` (= `emulator-5554`). Fiziksel telefon da bağlı olabilir: adb komutlarında cihazı hep `-s <seri>` ile seç; telefona sadece istenirse kur.
- Git Bash'te `/sdcard/...` yolları için `MSYS_NO_PATHCONV=1`.
- Backend `http://localhost:5041` üzerinde çalışmalı; uygulama ona `localhost:5041` ile ulaşır, bu yüzden her cihazda (emülatör ya da USB telefon) `adb reverse tcp:5041 tcp:5041` gerekir. Backend'i `Media__PublicBaseUrl=http://localhost:5041` ile başlat.

## Doğrulama

```powershell
npm run typecheck
npm run lint
npm test
```

Değişikliği bitirmeden önce en az `npm run typecheck` temiz olmalı; arayüz değişikliğini emülatörde ekran görüntüsüyle kontrol et.

## Git

- Varsayılan branch `main`. Her iş yeni bir feature branch'te; commit serbest, **push ve merge sadece açık onayla**.
- `.env` dosyalarını commit'leme.
