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
