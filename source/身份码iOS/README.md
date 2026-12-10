# 身份码 · iPhone

此工程使用与安卓端相同的动效 HTML、字形和原版彩色蜡笔图标。两套外观、吊牌拖动和长按换位由原页面处理，iOS 负责保存排列和打开对应的 App。

## 本地构建

在 macOS 上用 Xcode 打开 `IdentityCode.xcodeproj`，选择 `IdentityCode` scheme。工程需要保留相邻目录里的动效 HTML 和安卓端字形文件。

最低系统版本为 iOS 16.4。在仓库根目录运行以下命令可构建模拟器版。

```sh
xcodebuild -project "身份码iOS/IdentityCode.xcodeproj" -scheme IdentityCode \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

## iPhone 验收

1. 在 Xcode 里选择用于测试的签名团队，把 App 安装到 iPhone。
2. 比对桌面图标和两套外观，然后测试拖动、长按换位、重启后恢复及切到后台再返回。
3. 安装并登录菜鸟、淘宝和拼多多，分别确认点击卡片后显示的是身份码页。记录 iOS 和三个 App 的版本。系统能够打开对方 App 与其能够显示指定页面需要分别确认。

向朋友分发需要使用 Apple 签名的构建。公开 TestFlight 邀请或 App Store 上架使用 Apple Developer Program 的分发流程。
