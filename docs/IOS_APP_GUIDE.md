# LeanPulse 轻律 · 苹果 iPhone 手机使用与原生 iOS App 打包指南

LeanPulse（轻律）同时支持 **免编译 30 秒直装 iPhone 桌面 App（iOS Standalone PWA）** 以及 **真·原生 iOS App（Capacitor + Xcode）** 两种方式。

---

## 方式一：30 秒免编译安装到自己 iPhone（推荐，无需 Mac / 永久不掉签）

LeanPulse 已针对 iOS Safari 深度定制：
- 180×180 高清 `apple-touch-icon.png` 桌面图标
- `apple-mobile-web-app-capable="yes"` 全屏无浏览器地址栏沉浸体验
- 灵动岛 / 刘海屏与底部 Home Indicator 安全区适配 (`env(safe-area-inset-*)`)
- Service Worker 本地离线缓存
- 原生相册 / 最近截屏 / 相机直传 + **DeepSeek 官方多模态 API 直连识图自动填表**

### 安装步骤
1. 在 iPhone 上用 **Safari 浏览器** 打开：
   `https://clm031102-source.github.io/leanpulse/`
2. 点击 Safari 底部中间的 **「分享」** 图标（方框带向上箭头）。
3. 下滑点击 **「添加到主屏幕」** → 右上角点击 **「添加」**。
4. 回到 iPhone 桌面即可看到 **LeanPulse 轻律** 图标，点击即全屏运行！

### 日常 5 秒截图自动记账工作流（配合 DeepSeek API）
1. 在美团/饿了么/体脂秤/Apple Health/食品包装上随手 **截图或拍照**。
2. 打开桌面上的 **LeanPulse 轻律**，点击右下角 **「✨ 识图」** 按钮（首次使用填入你的 DeepSeek API Key，仅存于本机）。
3. 选刚拍的截图 → 点击 **「开始 AI 识图解析」** → 核对后点击 **「一键自动填入系统」**，饮食/体重/体脂/步数/运动/睡眠自动入账！

---

## 方式二：打包真·原生 iOS App（Capacitor + Xcode / TestFlight）

仓库根目录已预置 [`capacitor.config.ts`](../capacitor.config.ts)。在 macOS（装有 Xcode 15+）环境下执行：

```bash
# 1. 安装依赖与 Capacitor iOS 运行时
npm install
npm install @capacitor/core @capacitor/cli @capacitor/ios

# 2. 构建前端产物并生成原生 iOS Xcode 工程
npm run build
npx cap add ios
npx cap sync ios

# 3. 打开 Xcode，选择自己的 Apple ID 签名并连接 iPhone 点击 Run
npx cap open ios
```

> 说明：个人免费 Apple ID 可直接通过 Xcode 真机安装使用（每 7 天续签一次）；加入 Apple Developer Program 后可发布至 TestFlight 或 App Store 永久使用。如果不需要接入 Apple HealthKit 原生底层 API，**方式一（Safari 添加到主屏幕）体验几乎完全一致且永不掉签、自动获取每次更新**。
