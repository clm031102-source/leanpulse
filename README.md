# LeanPulse 轻律 · 科学减脂与健康坚持可视化系统 (`v1.7.0`)

> **Windows `.exe` · 固定签名 Android `.apk` · iPhone 桌面 App / `.ipa` · DeepSeek 多图 AI 助手 · 100% 本机防丢加密库 · 端内检查更新 · 中英双语**

- **在线即开即用 / iPhone 扫码安装**：https://clm031102-source.github.io/leanpulse/
- **最新版本多端安装包（GitHub Releases）**：https://github.com/clm031102-source/leanpulse/releases/latest

LeanPulse（轻律）是一款面向真实减脂与长期坚持场景打造的全平台开源健康管理系统，吸收了 GitHub 高星项目（`SparkyFitness`、`openCalory`、`HabitTrove`、`health-dashboard`）与 MacroFactor / Apple Health 的设计精髓，兼具 **极低录入摩擦（DeepSeek 多图自动填表）**、**严谨代谢科学** 与 **零云端隐私安全**。

---

## 全平台下载与端内自动检查更新

每次发布新版本时，GitHub Actions 四条官方流水线同步编译并挂载安装包；所有客户端均内置 **端内版本检查中心**（自动检测最新 Release 并匹配当前平台给出直链覆盖升级）：

| 平台 | 安装方式 | 特点 |
| :--- | :--- | :--- |
| **Windows 电脑** | 下载 `LeanPulse-Windows-Portable.exe` | 免安装便携版，沙箱隔离（`contextIsolation + sandbox`），固定本机回环源确保数据持久，支持 `Ctrl+V` 直接粘贴截图给 AI |
| **Android 安卓手机** | 下载 `LeanPulse-Android.apk` | Capacitor 7 原生打包，采用**持久化固定发布密钥（V1/V2/V3）+ 单调递增 `versionCode`**，后续版本直接覆盖安装且完整保留历史数据 |
| **iPhone 苹果手机** | 方式一：Safari 打开在线版 → 分享 → 添加到主屏幕（推荐，永久不掉签）<br>方式二：下载云端 Xcode 编译的 `LeanPulse-iOS-Unsigned.ipa` | 完整适配灵动岛与底部安全区、180×180 高清桌面图标、相册多选与离线缓存 |
| **Web / 离线 PWA** | 任意现代浏览器直接访问 | Service Worker 离线可用，零安装零门槛 |

---

## 核心功能矩阵 (`v1.7.0`)

### 1. DeepSeek 多图 AI 减脂助手（1–9 张连发自动配对填表 + 私人问答）
- **实测直连 DeepSeek 官方接口**（`https://api.deepseek.com/v1` · `deepseek-flash`，桌面端 / 安卓 / iPhone / 网页均已实测原生 CORS 直连，**无需中转服务器**），同时内置智谱 GLM-4V-Flash、硅基流动、阿里云百炼及自定义 OpenAI 兼容预设，并提供 `GET /models` 一键自动探测可用模型。
- **1–9 张多图跨图联动**：支持一次性从相册多选包装正面、营养成分表、电子秤读数照片（自动编号 `【图1】~【图9】`），自动按国标 `kJ ÷ 4.184` 换算千卡、读取电子秤克重并乘以份数，输出可微调克重与餐次的嵌入式确认卡，核对后一键入账并顺手沉淀到个人食物库。

### 2. 100% 纯本机双层防丢存储与零 API 泄露防护
- **无云端服务器**：全部健康记录与 DeepSeek Key 100% 存储在你自己的设备本地。
- **LocalStorage + IndexedDB 双层自动镜像**：启动时自动向系统申请持久化防清理保护；若浏览器缓存意外被清，下次打开自动从 IndexedDB 灾备库无感恢复。
- **API Key 安全隔离**：支持 **「仅本次运行记忆（关闭即焚）」** 与一键 **「销毁本机 Key」**；所有 JSON 与加密备份在导出时强制剔除任何 API Key 字段（由自动化安全单测严格守护）。
- **AES-256-GCM 加密跨设备迁移（`.enc.json`）**：设口令导出密文文件，在 Windows `.exe` ↔ 安卓 `.apk` ↔ iPhone 间安全同步记录。

### 3. 反焦虑科学减脂与高密度数据可视化
- **今日总览 Bento 仪表盘**：同心双环（热量预算 + 保肌蛋白）、**本周弹性热量池**、透明 BMR/TDEE 数学拆解、每日减脂节律分（0–100）、水波饮水卡、16:8 轻断食代谢阶段计时、今日余量智能配餐推荐、新用户首日 2 分钟快速上手清单。
- **极速饮食与个人食物库**：中文**「一句话速记」**、国内包装 `kJ÷4.184` 与高钠红绿灯、**我的自定义食物库 CRUD 管理器**、**轻断食节律统计与昨夜忘点补录**、智能周采买备餐单、8 大中餐外食生存指南。
- **深度代谢与趋势分析**：实测体重 vs **时间加权 EMA 平滑曲线**、**21 天闭环自适应 TDEE 教练**、**14 日平台期与水分伪装诊断**、**近 14 天三餐热量节奏 & ≥25g 保肌蛋白脉冲分布图**、**30 日累计热缺口 & 瘦体重/脂肪成分双面积图**、**What-If 减脂进度推演模拟器**、围度曲线、**睡眠×次日水肿散点图**、**30 日打印 / PDF 教练报告**。
- **游戏化坚持与国际化**：**24 周方形热力森林**、**近 8 周习惯执行率走势 & 单项稳固榜**、弹性豁免盾、8 枚里程碑勋章、**960×1200 高清打卡海报 PNG 工坊**；支持 **中文 / English 实时切换（快捷键 `L`）**、**`kg / 斤 / lbs` 三单位实时联动**、**曜石黑 / 浅瓷白双主题** 与完整快捷键体系（`?`）。

---

## 本地开发与验证

```bash
npm install
npm run dev        # 启动开发服务器
npm run typecheck  # TypeScript 严格类型检查
npm run lint       # ESLint 代码规范检查（0 warnings）
npm run test       # 运行 55+ 项 Vitest 自动化单测
npm run build      # 按路由分包生产构建
```

## 持续迭代记录

完整 48 小时迭代日志详见 [ITERATION_LOG.md](./ITERATION_LOG.md)。
