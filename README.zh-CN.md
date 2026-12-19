[English](README.md) · [繁體中文](README.zh-TW.md) · **简体中文**

# HoloCubic 网页播放器（非官方）

在浏览器里立即玩 [clocteck/holocubic-apps](https://github.com/clocteck/holocubic-apps) 的应用，手机和电脑都可以。
**在线地址：https://jokercatz.github.io/holocubic-web/**

这是一个静态页面（GitHub Pages）：用 WebAssembly 运行 Lua 5.4（[wasmoon](https://github.com/ceifa/wasmoon)，MIT），再加上我们依公开 API 文档自行实现的
`lv_*` / `tmr` / `key` / `file` 等接口。应用**完全不经修改**直接运行。

**本仓库不包含 holocubic-apps 的任何代码或素材。** `web/apps.json` 只有元数据（名称、文件路径）。
应用的代码与图片都是运行时才从原仓库加载（本地测试可用 `?src=` 改变来源）。若原作者要求，将立即移除。

## 语言
界面支持 English、繁體中文、简体中文，默认跟随浏览器语言，也可在页面上手动切换（会记住你的选择）。
可用 `?lang=en|zh-Hant|zh-Hans` 强制指定。应用的名称与简介使用各应用自带的翻译。

## 分享链接
`https://jokercatz.github.io/holocubic-web/#/<应用>` 会直接打开该应用（应用名称不区分大小写），例如 `#/2048`、`#/MatrixRain`。
有多种画风的应用可再加一段：`#/CyberAquarium`（ASCII，原作默认）、`#/CyberAquarium/reef`、`#/CyberAquarium/chibi`。
网址会随操作更新，所以手机的返回键可用，地址栏随时都是有效的链接（也有“分享”按钮）。

## 传感器与模拟面板
- **📱 传感器（手机）：** 使用 DeviceOrientation 与 DeviceMotion。按下按钮时的握持姿势是倾斜的零点；加速度计会送入 `imu.raw()`，
  所以鱼缸原作的摇晃／轻敲检测可以工作。iOS 会询问权限，且需要 HTTPS（GitHub Pages 符合）。
- **🎤 麦克风：** 对应设备的 I2S 接收端（8 kHz、32 位），所以原作的拍手喂食代码完全不用改。
- **🎛 模拟面板（不需要任何传感器）：** 倾斜板（前后＝roll、左右＝pitch；“锁定”可保持；拖到最上沿并保持 2.5 秒可切换鱼缸的钓鱼模式）、
  轻敲／摇晃／拍手按钮（快捷键 F／G／C），以及虚拟麦克风（静音加上模拟的拍手声）。
- 页脚会显示当前部署的版本（commit 与时间），方便确认你看到的是哪一版。

## 授权
- 本仓库自己的代码（模拟器、shim、页面）：MIT，见 `LICENSE`。
- `web/vendor/`：[wasmoon](https://github.com/ceifa/wasmoon)（MIT，内含 Lua 5.4，MIT），见 `web/vendor/LICENSE-wasmoon.txt`。
- 应用与其素材**不属于**本仓库，沿用各作者的授权，并显示在每个应用的页面上
  （例如 CyberAquarium 为 GPL-3.0，美术为 mochimochi-man 的 MIT；afterglow 与 winter_scene 为 MIT）。
  作者未标示授权的应用会明确标注。它们只在运行时从原仓库加载，不会复制到这里。

## 范围
忠于原项目：我们不修改原应用，只支持原 API 文档所载明的功能。
需要硬件或原生代码的应用（viper、`.so` 模块、I2S 音频输出、电脑端配套程序）会标示为“尚未支持”，而不是改写。
若要重新实现应用，会是另一个项目。

## 开发
    npm i
    node tools/gen-apps.mjs ../holocubic-apps web/apps.json   # 重新生成元数据（状态与备注在 tools/status.json，其他设置在 tools/overrides.json）
    node tools/serve.mjs ../holocubic-apps 8137               # 同时提供 web/ 与位于 /src/ 的本地 clone
    # 打开 http://localhost:8137/?src=/src/
    node tools/smoke.mjs [ids...]                             # 无头 Chrome 冒烟测试；LONG=12 为长时间测试，VARIANT=reef 指定画风
