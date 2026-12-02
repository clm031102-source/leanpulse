# LeanPulse 轻律 · 科学减脂与健康坚持可视化系统 (`v1.0.0`)

> **DeepSeek 截图全自动填表 · iPhone 原生级桌面 App · 反焦虑好坚持 · 高密度数据可视化 · Local-First 隐私优先**

**在线体验 / iPhone Safari 安装入口**：https://clm031102-source.github.io/leanpulse/

LeanPulse（轻律）是一款面向真实减脂与长期健康管理场景设计的现代化 Web / PWA / iOS 应用，融合了 GitHub 热门开源健康项目（`SparkyFitness`、`openCalory`、`HabitTrove`、`health-dashboard`）与 MacroFactor / Apple Health / Oura 的设计精髓。

---

## 核心亮点 (`v1.0.0`)

### 1. DeepSeek AI 截图全自动填表（零手工录入）
- **实测直连 DeepSeek 官方多模态 API**（`https://api.deepseek.com/v1` · `deepseek-flash`，支持浏览器/iPhone 跨域直连，无需自建服务器！）。
- 同时支持 **智谱清言 GLM-4V-Flash（免费识图额度）**、**硅基流动 Qwen2.5-VL**、**阿里云百炼 Qwen-VL** 与任意 OpenAI 兼容接口；API Key 仅保存在本机浏览器本地。
- 拖入图片、**`Ctrl+V` 粘贴截图**、或在 iPhone 上直接调起相册/最近截屏/拍照：
  - 🍱 **美团/饿了么外卖订单 & 餐食照片** → 自动拆解餐次、克重、热量与蛋白/碳水/脂肪
  - 📦 **国内食品包装营养成分表** → 自动把千焦 `kJ ÷ 4.184` 换算为大卡 `kcal`
  - ⚖️ **体脂秤 / Apple Health / 华为小米截图** → 自动识别体重（`斤`自动换算`kg`）、体脂率、步数、运动与睡眠，**核对后一键全部填入系统**！

### 2. 苹果 iPhone 手机原生级 App 体验（双方案）
- **方式一（推荐 · 30 秒免费装好，无需 Mac、永久不掉签）**：iPhone Safari 打开在线链接 → 点击底部「分享」→「添加到主屏幕」，即可享受 180×180 高清桌面图标、灵动岛/底部安全区适配、全屏无地址栏、离线缓存与右下角「识图」快捷浮窗！
- **方式二（真·原生 iOS `.ipa` / Xcode 工程）**：仓库已预置 [`capacitor.config.ts`](./capacitor.config.ts) 与完整教程 [`docs/IOS_APP_GUIDE.md`](./docs/IOS_APP_GUIDE.md)，在 Mac/Xcode 下 3 条命令即可真机编译安装或发 TestFlight。

### 3. 反焦虑科学减脂与高密度可视化
- **今日总览 Bento 仪表盘**：同心双环（热量预算 + 保肌蛋白）、**本周弹性热量池**、透明 BMR/TDEE 数学拆解、每日减脂节律分（0–100）、水波饮水卡、16:8 轻断食代谢计时（含`提前1h`补记）、今日余量智能配餐推荐器。
- **极速饮食与外食备餐**：中文自然语言**「一句话速记」**（支持行内微调克重）、国内包装 **kJ÷4.184 换算与高钠预警红绿灯**、**智能周采买备餐单**、**8 大中餐外食避坑红黑榜与点单口令**、一键复刻昨日同餐。
- **自适应代谢与深度趋势分析**：体重实测 vs **EMA 平滑曲线**、**21 天闭环自适应 TDEE 教练**、**14 日平台期与假性水肿诊断引擎**、**What-If 减脂进度推演模拟器**、近 14 天碳循环控卡图、围度趋势、**睡眠×次日水肿散点图**、称重台账行内体感切换、**30 日临床级打印/PDF 教练报告**。
- **游戏化坚持体系**：**24 周方形热力森林**、弹性豁免盾、8 枚动态里程碑勋章、支持**曜石黑/薄荷白 + 隐藏具体体重**的 **960×1200 高清打卡海报 PNG 预览工坊**。
- **数据主权与多单位**：100% 本地离线存储、全局 `ErrorBoundary` 崩溃紧急备份防护、JSON 备份/恢复、饮食/体重双 CSV 导出、**`kg 公斤 / 斤 / lbs`** 三单位实时切换、深浅双主题。

---

## 本地运行与测试

```bash
npm install
npm run dev        # 启动开发服务器
npm run typecheck  # TypeScript 严格类型检查
npm run lint       # ESLint 代码规范检查（0 warnings）
npm run test       # 运行 31 项 Vitest 单元测试
npm run build      # 按路由分包生产构建
```

---

## 48 小时持续迭代日志

详见 [ITERATION_LOG.md](./ITERATION_LOG.md)。
