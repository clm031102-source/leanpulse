# 在 iPhone 上用轻律

三种装法。只想用起来，选第一种就行。

## 一、添加到主屏幕（推荐）

1. 用 Safari 打开 https://clm031102-source.github.io/leanpulse/
2. 点底部的分享图标（方框加向上的箭头）。
3. 选“添加到主屏幕”，再点“添加”。

以后从桌面打开就是全屏的，有新版本会自己更新，打开过一次之后没有网络也能用。

记录存在这台手机上。删掉图标，或者清除 Safari 的网站数据，记录可能会跟着没了，动手前先在“方案和数据”里导出备份，或者打开多设备同步。

## 二、下载 .ipa 自己签名

[最新的 Release](https://github.com/clm031102-source/leanpulse/releases/latest) 里有 `LeanPulse-iOS-Unsigned.ipa`，用 Sideloadly 或 AltStore 签上自己的 Apple ID 就能装。免费的 Apple ID 每 7 天要续签一次。

## 三、用 Xcode 打包

需要一台装了 Xcode 的 Mac。仓库里已经有 [`capacitor.config.ts`](../capacitor.config.ts)，照着做：

```bash
npm install
VITE_BASE_PATH=/ npm run build
npm install --no-save @capacitor/core@7 @capacitor/cli@7 @capacitor/ios@7 @capacitor/filesystem@7 @capacitor/share@7
npx cap add ios
npx cap sync ios
npx cap open ios
```

最后两个插件（filesystem 和 share）是导出备份用的，少了它们，应用里导出的文件存不下来。

在 Xcode 里选自己的 Apple ID 签名，连上手机点 Run。识图要用到相机和相册，记得在 `Info.plist` 里加上 `NSCameraUsageDescription` 和 `NSPhotoLibraryUsageDescription`，写法可以照抄[自动打包的流程](../.github/workflows/build-ios-ipa.yml)。

## 用截图记一天

1. 外卖订单、体脂秤、食品包装，截图或者拍下来。
2. 打开轻律，点右上角的相机。第一次要填自己的 AI Key，只存在这台手机。
3. 选好图，识别完先核对，再存。
