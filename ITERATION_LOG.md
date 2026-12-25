# LeanPulse 48-Hour Continuous Development & Iteration Log

- **Window Start**: `2026-12-01 04:15` (Local)
- **Window End Target**: `2026-12-03 04:15` (Local)
- **Repository**: https://github.com/clm031102-source/leanpulse
- **Live URL**: https://clm031102-source.github.io/leanpulse/

---

## Iteration 1 — `v0.1.0` Architecture, Core Engines & Full 5-Module MVP (2026-12-01 04:15–04:40)
- Researched top GitHub open-source health/fitness apps (`CodeWithCJ/SparkyFitness` 6.9k★, `simonoppowa/OpenNutriTracker` 3.1k★, `dohsimpson/HabitTrove` 700★, `Cawlumm/lyftr` 379★, `NathanP278/openCalory` 260★, `andreugordillovazquez/health-dashboard`).
- Built strict TypeScript domain models, 4 BMR algorithms with transparent formula steps, time-adjusted EMA weight smoothing, 21-day closed-loop Adaptive TDEE engine, weekly rolling calorie pool, fasting metabolic phases, habit streak + freeze shield engine, and composite Vitality Score.
- Built 5 complete interactive screens (Today Bento Dashboard, Food & Exercise Diary, Visual Analytics & Adaptive Coach, Persistence & 16-Week Heatmap, Scientific Plan & Calorie Cycling) + Global Command Palette (`Ctrl+K`), Quick Weigh Modal, Quick Food Modal, Onboarding Wizard, Undo Toast, Dark/Light themes.
- Added Vitest unit tests + GitHub Actions CI & GitHub Pages automated deployment.

## Iteration 2 — `v0.2.0` Visual QA Audit Bug Fixes & Flagship UI Polish (2026-12-01 04:43–04:55)
- Audited live app across Desktop (`1440×900` Dark & Light Mode) and Mobile (`390×844`) via browser automation.
- Fixed Dashboard mini EMA sparkline flat Y-axis scaling (`domain={['dataMin - 0.35', 'dataMax + 0.35']}`).
- Fixed Adaptive TDEE Weekly Check-In stepped calibration bug so applying check-in yields exact match between toast, proposal, and base calorie target without abrupt `>200 kcal` cliffs (added regression unit test).
- Fixed Calorie Cycling slider `step={10}` parity so all preset offsets match exact slider steps without ±10 kcal drift.
- Fixed Diary quick-add target meal selector (`早餐 / 午餐 / 晚餐 / 加餐`) with explicit `aria-pressed` and clearer touch targets.
- Upgraded 16-week Consistency Heatmap to full-width responsive 16×7 grid with weekday & month axes, expanded demo journey to 84 days (~12 weeks), and added a 7-day habit completion mini-bar ribbon in Weekly Review card.
- Added inline color-dot legend on Body Measurements chart, added scatter Y-axis padding on Sleep × Weight correlation chart, and eliminated vertical wrapping on all badges/buttons (`whitespace-nowrap shrink-0`).
- Added smooth Framer Motion (`motion/react`) tab transition animations and hid native scrollbars on modal category pills.

## Iteration 3 — `v0.3.0` Natural Language Meal Parser, Smart Budget Recommender & PNG Poster Exporter (2026-12-01 04:51–05:05)
- Built deterministic client-side Chinese/English **Natural Language Meal Parser** (`src/lib/smartMealParser.ts`) inside QuickFoodModal ("一句话速记"): type e.g. `"2个水煮蛋 2片全麦吐司 1杯脱脂拿铁"` or `"180g鸡胸肉 半碗糙米饭"` for instant multi-item macro extraction & 1-click batch logging.
- Built **Smart Remaining-Budget Meal Recommender** right on DashboardView: dynamically ranks 3 fat-loss meal combos tailored to today's exact remaining calories & remaining protein gap with 1-click adoption.
- Built client-side High-DPI Canvas **Weekly Share Poster PNG Exporter** (`src/lib/posterExporter.ts`) on HabitsView (960×1200 retina obsidian achievement card with live EMA curve, streak, macros & badges).
- Expanded Chinese food catalog with convenience-store, fast-food & restaurant options (麦当劳去酱板烧鸡腿堡、便利店三角饭团、三文鱼寿司、沙县去皮卤鸡腿饭、杂粮煎饼、清蒸鲈鱼、蒜蓉扇贝、西冷牛排).
- Added retroactive fasting start adjuster (`提前1h`) on Dashboard fasting card + hover tooltip on Dashboard EMA sparkline.
- Fixed Sleep × Next-Day Weight fluctuation correlation timing in demo seed so poor sleep realistically spikes next-morning water weight (`+0.35kg` instead of inverted sign).
- Upgraded Consistency Heatmap to 24-week (half-year) crisp square tiles, refined global `focus-visible` outlines, and resolved final minor text wraps in TrendsView.
- Added unit tests for NLP parser & smart recommender (14/14 tests passing).

## Iteration 4 — `v0.4.0` Interactive Poster Preview Studio, Editable NLP Grams, Weight Ledger & Mobile FAB (2026-12-01 06:25–06:35)
- Built **Weekly Share Poster Preview Studio (`PosterPreviewModal.tsx`)** with live Canvas preview, Dark/Light poster theme toggle (`曜石黑 / 薄荷白`), and Privacy Mode (`隐藏具体体重数字`) before exporting 960×1200 PNG.
- Upgraded `"一句话速记"` NLP parser preview with inline editable gram inputs and per-row remove buttons.
- Added explicit target meal selector (`早餐 / 午餐 / 晚餐 / 加餐`) inside the Dashboard Smart Budget Recommender.
- Added **Weight & Water-Noise History Ledger** table on TrendsView showing Scale vs EMA Trend, Water Noise Delta (`±kg`), Body Fat %, Mood badge, and row deletion.
- Added **Mobile Floating Quick-Add Action Button (`+`)** above the bottom navigation bar + Global Desktop Keyboard Shortcuts (`F`, `W`, `T`, `1–5`, `?` shortcuts cheat sheet modal).
- Polished stale demo banner text (`24 周热力森林`) and eliminated Habits KPI #3 orphan-character wrap.

## Iteration 5 — `v0.5.0` Plateau & Water-Mask Diagnostic Engine, Mobile NLP Stack & Meal Template Studio (2026-12-01 06:34–06:45)
- Built **14-Day Plateau & Water-Mask Diagnostic Engine** (`src/lib/plateauEngine.ts`): automatically distinguishes **Golden Fat-Loss Pace**, **Water-Retention Mask (假性平台)**, **True Metabolic Plateau**, and **Excessive Deficit Risk (防掉肌)** with 3 concrete science-backed action steps on TrendsView.
- Enabled **1-Click Inline Mood Cycling** right inside the Trends Weight Ledger table (`✨ 轻盈 / 😌 平稳 / 😴 睡偏少 / 💧 微水肿`).
- Added **Saved Meal Templates Quick-Apply & Management Card** directly inside DiaryView.
- Fixed Mobile (`390px`) layout of `"一句话速记"` parsed rows by stacking name + delete on line 1 and editable grams + macros on line 2, plus `.no-spinner` CSS to hide browser number spinners cleanly.
- Added 3 unit tests for `diagnoseFatLossPlateau` (17/17 tests passing).

## Iteration 6 — `v0.6.0` Chinese kJ Nutrition Label Analyzer & What-If Fat-Loss Trajectory Simulator (2026-12-01 09:41–09:55)
- Built **Chinese Packaging kJ-to-kcal Nutrition Label Analyzer** (`src/lib/labelAndSimulator.ts` + QuickFoodModal `"包装kJ换算"` tab): automatically divides Chinese packaging kJ by `4.184`, normalizes custom serving sizes, grades foods with an adherence-neutral Nutrition Traffic Light (`绿灯优选 / 适量享用 / 高密警惕`), warns on high sodium water retention (`>=650mg`), and lets users log or save to custom foods in 1 click.
- Built **Interactive What-If Fat-Loss Trajectory Simulator** (`src/components/trends/WhatIfSimulatorCard.tsx`): live sliders for Extra Daily Steps (+0 to +6,000), Daily Calorie Shift (-250 to +250 kcal), and Monthly Social/Refeed Days (0–4) with live Recharts dual-curve trajectory forecast, exact days saved, projected arrival date, and aggressive-deficit guardrails.
- Added 4 unit tests in `src/lib/__tests__/labelAndSimulator.test.ts` (21/21 tests passing).

## Iteration 7 — `v0.7.0` Offline PWA Service Worker, Crash-Proof ErrorBoundary & Storage Diagnostics (2026-12-01 12:48–13:02)
- Added production **Offline-First PWA Service Worker** (`public/sw.js` + automatic production-only registration in `src/main.tsx` + `beforeinstallprompt` install button in PlanView).
- Added global crash-proof **`ErrorBoundary`** (`src/components/shell/ErrorBoundary.tsx`) with 1-click **"紧急导出本地备份"** directly reading raw `localStorage` so user data is protected even under unexpected runtime errors.
- Added **Local Storage Health & Diagnostics** telemetry card (`KB` footprint + total tracked entries) and **Weight & EMA Trend CSV Export** alongside Food CSV Export (`src/lib/pwaAndStorage.ts`).
- Addressed all 3 v0.6.0 QA visual polish items: sticky mobile bottom CTA bar inside `QuickFoodModal` (`包装kJ换算`), explicit **`高钠预警 · 易储水`** amber badge when sodium exceeds `450mg/serving` or `600mg/100g`, and compact mobile header row on `WhatIfSimulatorCard`.
- Added Vitest tests for `ErrorBoundary`, CSV export escaping, and storage diagnostics (24/24 tests passing).

## Iteration 8 — `v0.8.0` Smart Weekly Grocery Planner & Chinese Dining-Out Survival Guide (2026-12-01 15:54–16:08)
- Built **Smart Weekly Grocery & Meal-Prep Shopping List Generator** (`src/lib/groceryPlanner.ts` + `GroceryPlannerModal.tsx`): aggregates ingredients from selectable Meal Templates across 3/5/7 prep days, groups by supermarket aisle (`肉禽海鲜与蛋白 / 新鲜蔬果与菌菇 / 主食杂粮与薯类 / 蛋奶与豆制品 / 咖啡饮品与加餐`), formats smart purchase amounts (egg counts, kg, liters), supports interactive check-off progress bar, and copies formatted checkbox lists for WeChat/Notes.
- Built **Chinese Dining-Out Survival Guide ("外食避坑红黑榜 & 点单口令")** (`DiningOutGuideModal.tsx`): covers 8 real Chinese dining scenes (火锅、麻辣烫、咖啡奶茶、快餐、烧烤、便利店、川湘菜、广式茶餐厅) with Green Orders, Red Traps, Ordering Scripts, and 1-click meal estimation logging.
- Polished `QuickFoodModal` mobile sticky footer to fully opaque surface with top elevation shadow so underlying preview content never bleeds through.
- Added Vitest tests for `groceryPlanner.ts` (26/26 tests passing).

## Iteration 9 — `v0.9.0` Multi-Unit System (`kg / 斤 / lbs`), Printable PDF Coach Report & Modal Footer Seal (2026-12-01 19:00–19:15)
- Built canonical-metric **Weight Unit Conversion Engine** (`src/lib/units.ts`) supporting **`kg (公斤)` / `jin (斤)` / `lbs (磅)`** live switching from both the sidebar footer and PlanView, updating Dashboard, Trends KPIs, Weight Ledger, QuickWeighModal inputs/steppers, and Printable Report seamlessly.
- Built **30-Day Printable / PDF Health & Fat-Loss Coach Report** (`src/components/trends/PrintableReportModal.tsx` + `@media print` A4 stylesheet) for sharing structured BMR/TDEE math, EMA trend velocity, macro compliance, waist delta, and plateau action plans with a coach or nutritionist.
- Sealed the mobile sticky bottom edge (`sticky -bottom-4`) in `QuickFoodModal` and `GroceryPlannerModal` so zero scrolled text peeks underneath the action bar.
- Added unit tests for `units.ts` (28/28 tests passing).

## Iteration 10 — `v1.0.0` DeepSeek Vision Screenshot Auto-Fill + iPhone App Experience (2026-12-01 20:29–20:45)
- Verified live that `https://api.deepseek.com/v1/chat/completions` allows direct browser CORS (`STATUS 200`, `Access-Control-Allow-Origin`) and supports native multimodal `image_url` Base64 inputs via `deepseek-flash`.
- Built **DeepSeek Vision AI Screenshot Auto-Fill Engine** (`src/lib/aiScreenshotImport.ts` + `AiScreenshotModal.tsx`):
  - Drop, paste (`Ctrl+V`), or upload directly from iPhone Photo Library / Camera.
  - Compresses images client-side (`<=1280px` JPEG) and extracts **Foods, Weight/Body Fat, Measurements, Steps, Exercises, Water, and Sleep** in one structured JSON pass with accidental kJ→kcal & 斤→kg guardrails.
  - Supports **DeepSeek Official (`deepseek-flash`)**, **智谱 GLM-4V-Flash**, **硅基流动 Qwen2.5-VL**, **阿里云百炼 Qwen-VL**, and custom OpenAI-compatible Vision endpoints; API keys remain 100% local in browser storage.
  - Includes 3 zero-key interactive demo screenshots so users can test full multi-module auto-fill immediately.
- Built **iPhone App Native-Grade Experience**:
  - Generated crisp anti-aliased PNG icons (`public/apple-touch-icon.png` 180×180, `icon-192.png`, `icon-512.png`), iOS `apple-mobile-web-app-capable`, `black-translucent` status bar, Dynamic Island / Home Indicator safe-area insets, mobile dual floating quick dock (`识图` + `+`), and built-in **iPhone Install Guide Modal**.
  - Added Capacitor native iOS config (`capacitor.config.ts`) and step-by-step Xcode/TestFlight packaging guide (`docs/IOS_APP_GUIDE.md`).
- Hardened empty-state cards on Trends charts for fresh 0-day profiles and fixed `BMI` pill wrap in `PrintableReportModal.tsx`.
- Added unit tests for `aiScreenshotImport.ts` (31/31 tests passing).

## Iteration 11 — `v1.1.0` Dedicated Multi-Photo AI Health Coach Chat Workspace (2026-12-01 20:45–21:00)
- Built a first-class **AI 减脂智能助手 (`AiAssistantView.tsx` + `src/lib/aiCoachChat.ts`)** promoted to top-level navigation across Desktop Sidebar and 6-tab Mobile Bottom Nav (removing the mobile floating button overlap).
- Supports attaching **1–9 photos in a single message** via Album multi-select (`multiple`), direct iPhone Camera (`capture="environment"`), Drag & Drop, or `Ctrl+V` paste — each photo is automatically labeled **`图1`..`图9`** and interleaved with `【图1】`..`【图N】` markers in the DeepSeek Vision API payload so complex cross-photo instructions (e.g. `"图1、2是早餐吃两个，午饭是图3、4面饼、图5、6面饼、图7一袋鸡胸肉丸"`) pair front/back labels + kitchen scales with zero ambiguity!
- Supports full **multi-turn Q&A with live health context** (today's remaining calories/protein, EMA weight, 7d trend, steps, water) + 1-click **API connectivity test (`测试连通性`)**!
- Embedded **Interactive Editable Action Confirm Cards** right inside AI chat bubbles: edit meal slot, edit grams with live proportional kcal/macro recalculation, toggle **"同时存入我的食物库"** so photographed packaged foods are permanently remembered, and 1-click batch commit into LeanPulse.
- Added built-in entries for real Chinese fat-loss staples (`全麦中式恰巴塔面包`, `冷卡 0脂荞麦面饼`, `啵啵动力 无淀粉香辣鸡胸肉丸`) + 7-photo interactive demo turn + 3 new Vitest unit tests (34/34 tests passing).

## Iteration 12 — `v1.2.0` Real iPhone App Landing: Scannable QR Install, Cloud Xcode `.ipa` Builder, Live DeepSeek Model Discovery & Rich Chat Rendering (2026-12-01 21:14–21:28)
- Built offline scannable **iPhone QR Code Installer** right inside `IphoneAppGuideModal.tsx` (`qrcode`) so desktop users scan their screen with iPhone Camera to install LeanPulse onto their iPhone Home Screen in 15 seconds.
- Added automated **Cloud macOS Xcode iOS `.ipa` Build Workflow** (`.github/workflows/build-ios-ipa.yml`): runs on GitHub `macos-15` runner, wraps `dist/` via Capacitor 7, injects iOS Camera & Photo Library `Info.plist` descriptions, converts `icon-512.png` to 1024×1024 `AppIcon`, builds with `xcodebuild -sdk iphoneos`, and uploads downloadable `LeanPulse-iOS-Unsigned.ipa` (installable via Sideloadly / AltStore / 爱思助手 from Windows with zero Mac required).
- Upgraded `testAiConnection` in `src/lib/aiCoachChat.ts` to auto-discover the user's live models via `GET /models` and display clickable model chips inside the DeepSeek API setup panel.
- Added safe zero-dependency **`RichChatText.tsx`** Markdown renderer for AI chat bubbles (bold, inline code formulas, italics, crisp bullets), fixed mobile AI header Bot icon `shrink-0`, widened gram input padding, and added iOS Safari `@media (max-width: 640px)` `16px` input font-size rule to eliminate tap auto-zoom jank.
- Added unit test for `RichChatText` (35/35 tests passing).

## Iteration 13 (`v1.3.0`) — Local Vault Security, Windows `.exe`, Signed Android `.apk` & In-App Update Checker
- **Dual-Layer Local Vault & Anti-Leak Security (`src/lib/durableStorage.ts`, `src/main.tsx`, `src/components/plan/PlanView.tsx`, `src/components/ai/AiAssistantView.tsx`)**:
  - Added automatic `IndexedDB` mirror (`LeanPulseVaultDB`) + `navigator.storage.persist()` + boot-time recovery if `localStorage` is ever purged.
  - Added standard Web Crypto **AES-256-GCM + PBKDF2-SHA256** encrypted backup export/import (`.enc.json`) for safe cross-device sync across Windows / Android / iPhone, strictly stripping API keys on export.
  - Added **Session-Only Burn-on-Close (`仅本次运行记忆，关闭即焚`)** mode, masked API Key badge, and one-click **「销毁本机 Key」** wipe button.
- **In-App Cross-Platform Update Checker (`src/lib/appUpdater.ts`, `src/components/modals/IphoneAppGuideModal.tsx`, `src/components/shell/AppShell.tsx`)**:
  - Injected `__APP_VERSION__` at build time, built strict SemVer comparator & live GitHub Releases checker with platform detection (`windows-exe`, `android-apk`, `ios-ipa`, `ios-pwa`, `web`), background update notification dot in Sidebar + Mobile Topbar, and 1-click platform-matched update actions + scannable Android APK & iPhone QR codes.
- **Native Windows `.exe` & Persistent-Key Signed Android `.apk` Pipelines**:
  - Added hardened Electron wrapper (`electron/main.cjs`, `electron/preload.cjs`, `electron-builder.json`) serving bundled `dist/` over stable `http://127.0.0.1:47921` loopback for persistent `localStorage`/`IndexedDB`, WebCrypto AES-256, and DeepSeek CORS compatibility + `scripts/generate-platform-icons.mjs` (Windows multi-size `.ico` & Android mipmaps).
  - Added `.github/workflows/build-windows-exe.yml` (`windows-latest` -> `LeanPulse-Windows-Portable.exe`) and `.github/workflows/build-android-apk.yml` (`ubuntu-latest` + Capacitor 7 + Gradle + `zipalign` + persistent PKCS#12 `apksigner` V1/V2/V3 -> `LeanPulse-Android.apk`), auto-attaching `.exe`, `.apk`, and `.ipa` to every GitHub Release.

## Iteration 14 (`v1.4.0`) — Meal Energy & Protein Pulse Rhythm Chart, Day-1 Quick-Start Checklist & Empty-State Polish
- **Meal Rhythm & MPS Protein Pulse Engine (`src/lib/mealRhythm.ts`, `src/lib/__tests__/mealRhythm.test.ts`, `src/components/trends/MealRhythmCard.tsx`)**:
  - Analyzes trailing 14-day Breakfast / Lunch / Dinner / Snack energy distribution, average protein per meal, ≥25g muscle-protein-synthesis (MPS) pulse meal count, and late-night calorie share with proportional ribbon, Recharts dual-axis ComposedChart (average kcal bars + average protein line with 25g reference line), 4 slot cards, and adaptive Chinese coaching verdict.
- **Day-1 New-User Quick-Start Checklist (`src/components/dashboard/QuickStartChecklistCard.tsx`, `src/components/dashboard/DashboardView.tsx`)**:
  - Automatically greets fresh personal profiles (`!showDemoBanner`) with 4 live-tracked Day-1 milestones (DeepSeek AI Key setup, 1st meal log, baseline morning weigh-in, 1st glass of water), one-click action buttons, progress bar, and persistent hide control.
- **Fresh-Profile Empty-State Polish (`src/components/trends/TrendsView.tsx`)**:
  - Added helpful empty-state placeholders for the Macro Donut card and Weight Ledger table when starting a fresh personal profile with zero logs, ensuring zero blank chart voids or NaN metrics across all 6 tabs.

## Iteration 15 (`v1.5.0`) — 30-Day Cumulative Deficit & Lean/Fat Body Composition Dual-Area Chart + 8-Week Habit Adherence Analytics
- **Cumulative Energy Deficit & Body Composition Engine (`src/lib/bodyComposition.ts`, `src/lib/__tests__/bodyComposition.test.ts`, `src/components/trends/BodyCompositionCard.tsx`)**:
  - Calculates trailing 30-day cumulative calorie deficit (`kcal → 7700 kcal/kg` theoretical pure fat burn) vs actual EMA weight trend, plus dual-area Lean Mass vs Fat Mass chart respecting `kg / 斤 / lbs` units, Fat-Loss Purity %, and muscle-retention coaching alerts.
- **8-Week Habit Adherence & Anchor-Habit Leaderboard (`src/lib/habitAnalytics.ts`, `src/lib/__tests__/habitAnalytics.test.ts`, `src/components/habits/HabitAdherenceCard.tsx`)**:
  - Adds an 8-week Recharts adherence bar chart (with 80% gold target line & 2-week momentum delta) paired with a 30-day per-habit leaderboard and habit-stacking friction advice on `HabitsView`.
- **iOS Cloud Runner Resilience**: Switched `build-ios-ipa.yml` to `macos-latest` with explicit `timeout-minutes: 30` after `macos-15` hit a 15-minute capacity queue cancellation on `v1.4.0`.

## Iteration 16 (`v1.6.0`) — Personal Custom Food Library Manager, Retroactive Fasting Logger & Live Production URL QA
- **Personal Custom Food Vault (`src/components/diary/CustomFoodLibraryCard.tsx`, `src/store/useHealthStore.ts`)**:
  - Added full CRUD manager in `DiaryView` for AI-saved and manually added foods: instant search, kJ ÷ 4.184 auto-converting manual entry form, inline macro/serving editor (`updateCustomFood`), 1-click meal logging, and deletion with Undo toast (`deleteCustomFood`).
- **Fasting Window Analytics & Retroactive Overnight Fast Logger (`src/lib/fastingAnalytics.ts`, `src/components/diary/FastingHistoryCard.tsx`)**:
  - Added 14-day fasting completion count, average duration, target hit-rate KPIs, 1-click retroactive overnight fast presets (`14h / 16h / 18h` + custom hours via `logCompletedFast` with Undo toast), and recent session history list.
- **Live Production URL & Dual-Theme Verification**:
  - Verified both local `v1.6.0` and live production `https://clm031102-source.github.io/leanpulse/` across Obsidian Dark & Porcelain Light themes, desktop & 390px mobile viewports, with 0 console errors.

## Iteration 17 (`v1.7.0`) — Live Bilingual ZH/EN Switcher, Keyboard Shortcuts Polish, Workflow Self-Upload & Full README Refresh
- **Live Bilingual ZH/EN UI (`src/lib/i18n.ts`, `src/lib/__tests__/i18n.test.ts`, `src/components/shell/AppShell.tsx`, `src/components/dashboard/DashboardView.tsx`, `src/components/modals/ShortcutsHandler.tsx`)**:
  - Added instant `中 / EN` toggle in both desktop sidebar & mobile topbar (and keyboard shortcut `L`), syncing `document.documentElement.lang`, localized topbar dates, 6-tab navigation, streak pill, quick actions, hero calorie/macro bento, demo banner, and bilingual `?` shortcuts guide (plus `U` hotkey for Updates & Downloads).
- **CI Workflow Resilience & Public README Refresh**:
  - Upgraded `build-windows-exe.yml`, `build-android-apk.yml`, and `build-ios-ipa.yml` with optional `workflow_dispatch.inputs.release_tag` self-upload support.
  - Updated `README.md` to comprehensively document the full `v1.7.0` 4-platform suite (`.exe`, `.apk`, `.ipa`, Web/PWA), DeepSeek multi-photo AI coach, local-first IndexedDB + AES-256 vault, and 55 automated unit tests.

## Iteration 18 (`v1.8.0`) — Lazy Modal Bundle Optimization, AI Coach Contextual Prompt Chips & Expanded Bilingual UI
- **Cold-Boot Bundle Slimming (`src/App.tsx`, `src/components/modals/ShortcutsHandler.tsx`)**:
  - Moved `Ctrl+K` global trigger into lightweight `ShortcutsHandler` and converted all 6 heavy modals (`QuickWeighModal`, `QuickFoodModal`, `OnboardingModal`, `AiScreenshotModal`, `IphoneAppGuideModal`, `CommandPalette`) to on-demand `React.lazy`, cutting the initial cold-boot JS bundle cleanly under 500 kB with zero Vite chunk warnings.
- **AI Coach Conversation Ergonomics (`src/components/ai/AiAssistantView.tsx`)**:
  - Added 1-tap contextual coaching chips above the chat dock powered by live remaining calories & protein (`点评今日饮食` / `推荐高蛋白晚餐` / `涨秤水肿排查`), plus assistant message timestamps and 1-tap **复制回复** button.
- **Expanded Bilingual ZH/EN View Headers (`DiaryView`, `TrendsView`, `HabitsView`, `PlanView`)**:
  - Extended `tr(locale, ...)` headings and primary controls across all core views for cohesive ZH/EN switching.

## Iteration 19 (`v1.9.0`) — 1-Tap High-Sodium Sleep Logger, 61 Boundary Unit Tests & 320px/768px Stress-Test Layout Fixes
- **Sleep & High-Sodium Water-Retention Toggle (`src/components/dashboard/DashboardView.tsx`)**:
  - Upgraded the Dashboard Sleep & Recovery card with a 1-tap `标记昨夜高钠 / 重口聚餐` water-retention badge toggle directly feeding the `Sleep × Weight` scatter plot and `14d Plateau & Water-Mask` diagnostic engine.
- **6 Real Responsive Bugs Found & Fixed from 320px (iPhone SE) & 768px (iPad) Full-App Stress Audit**:
  1. `TrendsView.tsx` (`320px`): Added `flex-wrap` + responsive `text-xl sm:text-2xl` on KPI #4 (`BMI + 超重 badge`) to eliminate right-edge card overflow.
  2. `AiAssistantView.tsx` (`320px` & `768px`): Added `min-w-0 max-w-full overflow-hidden` on chat bubbles & Action Confirm Card and shifted food-row horizontal breakpoint to `xl:flex-row` so food names never collapse at 768px tablet or clip at 320px mobile.
  3. `HabitsView.tsx` (`320px`): Added `flex-wrap` + `whitespace-nowrap` on KPI #3 (`弹性豁免盾`) so `3 枚` and `守护昨日` never split awkwardly.
  4. `PlanView.tsx` (`320px`): Added `flex-wrap` + `whitespace-nowrap` on `体重单位:` pill strip to eliminate vertical character-by-character wrapping.
  5. `DashboardView.tsx` (`768px`): Promoted the 3-card row (`饮水 / 轻断食 / 步数`) and Smart Meal Recommender grid from `md:grid-cols-3` to `lg:grid-cols-3` so cards have generous breathing room next to the 256px desktop sidebar at 768px.
- **Expanded Boundary Unit Tests (`61 / 61` passing across 19 files)**: Added extreme calorie safety floor, maintenance/bulk target, empty/single-entry EMA, 0g scaling, and new packaged-food NLP parser tests.

## Iteration 20 (`v1.9.5`) — Stepping-Stone Fat-Loss Milestones & Enriched 30-Day Clinical PDF Coach Report
- **Stepping-Stone Fat-Loss Milestones (`src/lib/milestones.ts`, `src/lib/__tests__/milestones.test.ts`, `src/components/dashboard/MilestoneStepperCard.tsx`)**:
  - Automatically breaks long fat-loss journeys into winnable mini-milestones (every 1–5 kg dynamically scaled to <=6 visual nodes) with live completion checkmarks, countdown to the next mini-checkpoint, estimated days ETA, `kg / 斤 / lbs` multi-unit sync, and bilingual ZH/EN copy right on `DashboardView`.
- **Enriched 30-Day Clinical PDF Coach Report (`src/components/trends/PrintableReportModal.tsx`, `src/components/trends/TrendsView.tsx`)**:
  - Added two clinical summary cards inside the `@media print` A4 PDF sheet: **30 日热缺口与保肌体成分** (cumulative kcal deficit, theoretical fat burn, lean/fat mass deltas, quality badge) and **近 14 日三餐节奏与蛋白脉冲** (meal calorie share breakdown, daily ≥25g protein pulse meals, late-night share).
- **Automated Test Suite (`65 / 65` passing across 20 test files)**.

## Iteration 21 (`v1.9.6`) — Customizable `Ctrl+K` Command Palette (Full Add / Edit / Delete / Reorder & Restore Defaults)
- **Command Shortcuts Engine & Persistent Store CRUD (`src/lib/commandShortcuts.ts`, `src/store/useHealthStore.ts`, `src/types/health.ts`)**:
  - Added full local-first persistence (`commandPaletteConfig`) mirrored to `IndexedDB` and included in JSON / AES-256-GCM backups, preserved cleanly across demo/fresh resets.
  - Added 5 practical custom 1-tap command action types: **快捷记饮食** (with optional 1-click fill from personal Custom Food Library), **快捷补水 (ml)**, **快捷加步数**, **快捷记运动**, and **页面/弹窗跳转**, plus searchable custom aliases/tags.
  - Added full **Edit / Delete / Undo / Reorder** support for both custom commands and built-in commands (including customizable water cup size on the built-in quick-water shortcut + 1-click **恢复默认指令**).
- **Upgraded `Ctrl+K` Modal UX (`src/components/shell/CommandPalette.tsx`, `src/components/shell/UndoToast.tsx`)**:
  - Added topbar **`+ 新增`** & **`管理 / 完成`** controls, per-row inline **编辑 (`Pencil`)** and **删除 (`Trash2`)** buttons, full `↑ / ↓ / Enter / ESC` keyboard navigation, fixed duplicate `Ctrl+K` listener conflict, modernized the multi-platform installer command label, and raised `UndoToast` to `z-[70]` so Undo stays clickable above open modals.
- **Automated Test Suite (`69 / 69` passing across 21 test files)**: Added `src/lib/__tests__/commandShortcuts.test.ts` and store CRUD + Undo + backup roundtrip coverage in `useHealthStore.test.ts`.

## Iteration 22 (`v2.0.0`) — End-to-End Encrypted Multi-Device Cloud Sync (Cloudflare Workers + APAC D1)
- **Zero-Knowledge E2EE Cloud Sync Backend (`cloud-sync-worker/`)**:
  - Deployed Cloudflare Worker (`leanpulse-sync`) + Hong Kong APAC D1 database (`leanpulse-cloud-vault`) on custom domain `https://leanpulse.equilibrium1208.com`.
  - Stores strictly client-encrypted **AES-256-GCM + PBKDF2-SHA256 (150k iterations)** envelopes (`containsApiKey: false`), constant-time SHA-256 auth proof verification (`timingSafeEqual`), ACID optimistic concurrency (`409 Conflict` auto-merge retry), and per-IP failed-attempt rate limiting.
- **Client Automatic Bidirectional Sync (`src/lib/cloudSync.ts`, `src/components/shell/CloudSyncManager.tsx`, `src/components/plan/CloudSyncCard.tsx`, `src/components/shell/AppShell.tsx`)**:
  - Enter one shared sync passphrase on Windows `.exe`, Android `.apk`, iPhone, Web, or CLI (`scripts/sync-cli.mjs`) to sync across all devices automatically on startup, tab focus, online restore, 45s lightweight `?sinceRev=` polling, and 1.8s debounced writes.
  - Built-in Demo-Data Guard prevents fresh devices (`showDemoBanner: true`) from overwriting or polluting real cloud vaults; deletion tombstones (`deletedIds`) propagate deletions cleanly across devices without zombie reappearance.
- **Automated Test Suite (`73 / 73` passing across 22 test files)**: Added `src/lib/__tests__/cloudSync.test.ts` covering key derivation, demo-data guard, union merge + tombstones, API-key stripping, and `409 Conflict` auto-merge retry.

## Iteration 23 (`v2.0.5`) — Interactive 7-Day Adherence Quick-Jump Ribbon & Security Hardening Audit
- **Interactive 7-Day Adherence & Quick-Jump Calendar Ribbon (`src/lib/weekRibbon.ts`, `src/components/shell/WeekAdherenceRibbon.tsx`)**:
  - Added a compact 7-day rolling calendar ribbon to both `DashboardView` and `DiaryView`, rendering color-coded adherence dots for **Calories (Emerald/Amber)**, **Protein (Cyan/Amber)**, and **Hydration (Sky)** per day, live `X/7` compliance & perfect-day summary pills, 1-click historical day switching, and a 1-tap `回今日 / Today` jump button.
  - Dynamically shifts its 7-day window whenever browsing historical dates older than 6 days so the active date always stays highlighted and centered.
- **Security, Privacy & Dependency Hardening Audit (`electron/main.cjs`)**:
  - Verified zero leaked secrets/API keys/keystores in git history & `0` production dependency vulnerabilities via `npm audit --omit=dev`.
  - Hardened Electron's local loopback asset server (`electron/main.cjs`) with `try/catch` URI decoding (`400` on malformed paths), strict `DIST_DIR + path.sep` path-traversal containment, `X-Content-Type-Options: nosniff` / `X-Frame-Options: DENY` / `Referrer-Policy: no-referrer` headers, and a `will-navigate` origin guard.
- **Automated Test Suite (`76 / 76` passing across 23 test files)**: Added `src/lib/__tests__/weekRibbon.test.ts` covering rolling window dot calculations, historical window shifting, and water-only day edge cases.
- **320px Mobile Topbar Responsive Polish (`src/components/shell/AppShell.tsx`)**: Added `flex-wrap` and tighter small-screen padding on mobile topbar date navigator & 6-button action strip so nothing clips even at `320×568` when viewing past dates.

## Iteration 24 (`v2.1.0`) — 48-Hour Grand Finale Release, Day-Step Hotkeys (`[` / `]` / `H`), 80 Unit Tests & Live Production Audit
- **Keyboard Day Navigation Polish (`src/components/modals/ShortcutsHandler.tsx`)**:
  - Added `[` (previous day), `]` (next day), and `H` (jump straight back to Today) desktop hotkeys paired cleanly with the 7-Day Adherence Quick-Jump Ribbon, and documented them inside the `?` bilingual Keyboard Shortcuts Guide.
- **Expanded Automated Test Suite (`80 / 80` passing across 23 test files)**:
  - Added boundary & integration tests across `weekRibbon.test.ts` (exercise calorie bonus & future-date anchor), `commandShortcuts.test.ts` (extreme duration/burn bounds & null config handling), and `useHealthStore.test.ts` (date shifting, weight unit/theme/locale toggles, high-sodium sleep flags, and streak freeze activation).
- **Flagship Documentation & 4-Platform Production Verification**:
  - Refreshed `README.md` to `v2.1.0` covering all 24 iterations, all 4 build pipelines (`Web/PWA`, `Windows Portable .exe`, `Signed Android .apk`, `Native iOS .ipa`), E2EE Multi-Device Cloud Sync, customizable `Ctrl+K` Command Palette CRUD, 7-Day Adherence Ribbon, DeepSeek multi-photo AI coach, and 80 unit tests.
  - Verified live GitHub Pages production deployment (`https://clm031102-source.github.io/leanpulse/`) across Dark/Light themes, ZH/EN locales, and `1440px / 390px / 320px` viewports with `0` console errors and `0` failed requests.

## 3.0.0 「律盘」

**New face**
- A day is one 24-hour dial with a fried egg in the middle: yolk is energy, the ring is protein, each meal is a ray at the hour it was eaten. The same mark, shrunk, is the week strip, the day wall, the poster and the app icon.
- Aubergine (dark) and scallion (light) themes. Macro colours were checked for colour-vision deficiency. Body weight is set in a type weight that gets lighter as you do.
- Every screen and dialog rebuilt, in plain wording. Charts are drawn in-house; `recharts` and `motion` are gone, which cuts first-load JavaScript from 318 KB to 160 KB gzipped.

**New**
- Log a whole sentence at once (food, water, exercise, weight, steps, sleep, measurements), offline, with one undo.
- Meals have a real time. Drag a ray to change it. Overnight fasting is read from meal times.
- Next-step card, meal ideas from your own history, weekly budget you can reshape by dragging, about 50 everyday Chinese foods, one-sheet printable report, three poster themes.

**Logic fixed**
- Weight trend: the old moving average lagged behind and always read heavy while losing. Replaced with a local-trend Kalman filter and smoother. On 300 simulated journeys the average error fell from 0.56 kg to 0.22 kg and the bias from +0.55 kg to +0.07 kg.
- Weekly budget counted days without records, and food not eaten yet today, as calories saved.
- "Today" stayed on yesterday when the app was left open past midnight.
- Records removed by undo could come back through sync, and most edits did not mark the data as changed.
- Closing the sample-data notice turned the sample into real data that could sync.
- The 21-day burn estimate and the 30-day deficit included a half-eaten today.
- "7 days" meant the last seven readings, whatever their dates.
- A running fast kept counting after a meal was logged.
- Each weigh-in silently saved the profile's old body-fat figure as a new reading.
- Number fields jumped while typing, clearing data had no confirmation, and several deletes had no undo.
- A damaged backup could break the app. It is now checked first and refused as a whole.

**Compatibility**
- Same storage key and format. `eatenAt` on food records is the only new field, and it is optional. Data from 2.1.0 opens unchanged.

**Tests**: 116. The week-ribbon tests left with that component; a few others changed because wording or the trend method changed.

## 3.1.0

**Records are safe**
- Two windows on the same data join their records. The last one to save used to win.
- A full `localStorage` moves the records to IndexedDB; if that fails too, the app says so instead of losing them quietly.
- One copy a day, and one before a restore, a clear or a lossy sync, each a tap away.
- Sync remembers unsent edits across a restart, compares records by the time they were edited, and compresses a vault the server would refuse (from about 200 days of records).
- A restore is no longer undone by the next sync.
- Phone apps: a download link does nothing in their web view, yet the app said "backup saved". Files now go through the system share sheet, and the app says saved only when they are.
- One visit is enough to work offline, and an update no longer breaks windows that were left open.

**Say it your way**
- The sentence reader is rewritten: piece weights, oz / lb / cup / pint, run-on lists, shared dishes, figures of their own ("火锅 1500 大卡"), dates such as 12/20, several days in one sentence, sports by name, naps and deep sleep kept apart from the night, and things that did not happen.
- 498 foods (115 before) with nicknames and piece weights. The single foods were checked against public tables.
- The log teaches the app: a corrected food, its energy, the usual amount and dishes of their own are remembered.
- On 95 sentences kept aside and never tuned against, 93 are read right and 2 wrong. 3.0 read 20 right and logged 10 wrong.
- The time box shows, and keeps, the time a meal is saved at.

**One story on every page**
- Days within target, the change over 30 days, the goal date and the habit ticks are the same wherever they are shown.
- The verdict and the proposed target speak about the same number. It used to say "no need to change what you eat" beside a button to change it. A change under 100 kcal is noise and is no longer proposed.
- A burn no higher than lying still means food was not logged. The app says so, instead of asking for less and less.
- People who hold their weight, or gain on purpose, are no longer told that it has stalled.
- On the third day habits are measured from the first day, not against 30. After a break there is a welcome back and the date of the last weigh-in, not last month's news.
- Dinners that were not logged are not calories saved.
- Small charts side by side share a scale, so a small dip is not drawn as a cliff.

**The day a goal is reached**
- The today page offers to hold the weight, with the daily amount worked out from what the body really burns. One tap, with undo, or pick another goal. The plan used to go on losing without a word. The trend page says the same.
- People who gain on purpose get the same stops on the way, and a number that is set heavier as they go. Badges go the way they want, never past their own goal, and stay once reached.
- Losing while underweight for one's height (BMI under 18.5) is met with a request to stop, before anything else. The goal field says where underweight begins, in setup and later on.

**Any hour, any week, any year**
- An evening with nothing logged: breakfast and lunch count as eaten, not as 1,500 kcal for dinner, and can be added with one tap. People who never have them are left alone.
- After midnight it says good night instead of what is left to eat.
- Tomorrow can be planned and is not called a day that was forgotten. A day that is over is spoken of as that day, with no advice on what is left to eat. Trends never run into the future.
- Water is only mentioned to people who log it, and a weigh-in is asked for as often as the app says is enough.
- Streaks go on past 365 days. The longest run, badges and rest passes no longer expire after 120 days, and a broken streak is not called day one.
- Coming back to the sample on another day finds it full. As soon as anything in it is theirs, it stays word for word.
- The headline over the weight chart follows the range that is picked, and charts over more than ten months show the year.
- A browser that lets pages save nothing is told apart from a device that is full.
- Posters carry no zeros.

**New**
- Strength sets by sentence or by form, one session a day, and a card that tells whether strength holds while the weight comes down.
- Any past entry can be edited as a whole, with undo.
- Protein, water, steps, sleep and full logging days tick themselves from the records.
- Home-screen shortcuts, a share target, and `?log=` / `?weigh` links. They fill in a sentence and never save it on their own.
- The whole app in English. A test opens every page and dialog and fails on any Chinese left over.
- Days follow Beijing time as before; outside it, they can follow the device.
- After the update, one line says what changed. A new person never sees it.

**Counted differently from 3.0**
- A bowl of rice is 200 g (150 g before). A latte has whole milk, yogurt is sweetened, hot pot includes the sauce. Records made before stay as they were.

**Compatibility**
- Same storage key and format, only optional new fields. 2.1 and 3.0 data open unchanged, and 3.0 can still read what 3.1 wrote.
- Update synced devices together: a device still on 3.0 can undo edits when it syncs.
- A 3.0 page that is open while 3.1 goes live may need one refresh.
- Opens on iPhones before iOS 16.4 as well: no regular-expression lookbehind in the source, and a test keeps it that way.

**Tests**: 1,070, up from 258. All of them pass in Beijing, UTC and Pacific time.

## 3.2.0

3.1 was finished on a branch and never released, so whoever updates from 3.0 gets both.

**The first page is the whole day**
- Weight, steps, exercise, sleep, water and food are logged around the egg, in place. No window opens on the first page any more.
- Usual foods wait under the egg. One tap logs one, and it drops into the yolk. Someone new sees what many people have at that hour until the app knows better.
- A sentence shows what would be left while it is being typed.
- A question typed here is answered here, and brings up no boxes for a dish. “Ask AI” next to a dish that is not in the list fills in its row, and the egg rises with it. Both use the person's own AI key.
- Photos are read here too, with the person's own AI key: picked, dropped or pasted, held up to a lamp like an egg while the model looks, checked, and dropped into the yolk. The talk with the assistant keeps them. Reading goes on when the page is left. Without a key they wait in the assistant, nothing is sent, and they go on by themselves once there is one.
- The key form is a provider, a key and one button that saves and tries it. Model, endpoint and the rest are folded away.
- Every number that is set by hand uses the same measuring tape: slide it, flick it, type it or use the arrow keys.
- The first screen holds the egg, the sentence and the line to write in at any height, from a 640 px phone to a desktop.
- Further down: the day as one line for each thing, the weight as a road that can be dragged from the first day to the goal, and the wall of days.

**An egg that lives**
- The dial is a sundial. Light, shadow and colour come from where the sun is, which is now. The yolk is a liquid with a surface, the white gives way when it is touched.
- The day plays back when the app is opened, after half an hour away, or when “Today” is tapped. Drag the sun to go back through it. Swipe the egg to turn the day, in the diary too.
- Drawn by a small WebGL2 shader. Without one, or after a phone has taken the graphics context away, a plain picture stands in until it can be drawn again.
- Nothing runs while nothing happens: no frame is drawn once the page has come to rest.
- People who ask their device for less motion get none, and lose nothing else.

**The first minute**
- Five questions on the egg itself instead of a form three screens long. The yolk fills with each answer, and what stands in it at the end is what they can eat a day.
- Goals above today's weight are welcome now, with a pace for gaining. The gentle pace is the usual one for people with little to lose.
- The first day has a road to look at: the yolk runs ahead to the goal and comes back.

**Less to go through elsewhere**
- Every page says its name. The camera is only where there is no line to write in.
- The assistant fits the screen: the talk scrolls, the line to write in stays.
- Habits in fewer sections, in two columns on a wide screen. Rest passes sit under the wall they protect.
- In the diary the tools of a meal are behind its name.
- The back button of a phone closes what is open, then goes to the first page, and only then leaves. Escape does the same for what is open.

**One set of springs**
- Sheets, switches, pages, toasts, charts and the theme move on three springs. A sheet can be pushed back down. The theme opens as a circle from the button that was pressed.
- Small moments: the days in a row when today starts to count, a gleam when the protein ring closes, a tick in the hand on phones that can.

**Put right on the way**
- A new wall showed four huge columns, or blanks behind the first day. It is eight weeks wide and shows the days to come.
- A weight that is being held no longer looks like a mountain range.
- Someone light enough for their height is not shown a road further down.
- The week's balance said its number twice.
- Corners and tokens are named by what they show, for people who use the app by voice.
- Enter on a question logged the food it named. It asks the question now.
- A provider that never answered blocked every later question. It is given up on after two minutes.

**Compatibility**
- Same storage key and format as 3.0 and 3.1. Data from 2.1, 3.0 and 3.1 opens unchanged, and 3.0 can read what 3.2 wrote.
- Two small things are remembered on the device only: whether the sun has been dragged, and which news has been seen.

**Tests**: 1,232.
