# 身份码源码

「身份码」把菜鸟、淘宝和拼多多的取件身份码入口集中在同一页。

| 目录 | 内容 |
| --- | --- |
| [身份码安卓](身份码安卓/) | Android 工程和 Windows 构建脚本 |
| [身份码iOS](身份码iOS/) | iPhone 版 Xcode 工程，含构建和真机验收说明 |
| [身份码动效](身份码动效/) | 两个平台共用的动效页面及其源码 |
| [设计稿](设计稿/) | 构建用的原版彩色蜡笔图标 |

## 构建 Android 版

在 Windows 上安装 JDK 17、Android SDK Platform 35 和 Build-Tools 35.0.0。设置 JAVA_HOME 和 ANDROID_HOME 后，在本目录用 PowerShell 运行以下命令。

```powershell
.\身份码安卓\build.ps1
```

脚本使用本机生成的签名，输出 身份码安卓/身份码-1.0.0.apk。正式安装包可从 [GitHub Releases](https://github.com/Lu-Ran-perplexit/identity-code/releases) 下载。

## 构建 iPhone 版

在 macOS 上打开 身份码iOS/IdentityCode.xcodeproj，选择 IdentityCode scheme。真机安装需要配置签名，详见 [iPhone 构建说明](身份码iOS/README.md)。

## 修改页面动效

修改 身份码动效/源码 后，运行以下命令重新生成两端共用的 HTML。

```sh
node ./身份码动效/源码/build.mjs
```
