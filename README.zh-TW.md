[English](README.md) · **繁體中文** · [简体中文](README.zh-CN.md)

# HoloCubic 網頁播放器（非官方）

在瀏覽器裡立即玩 [clocteck/holocubic-apps](https://github.com/clocteck/holocubic-apps) 的應用，手機和電腦都可以。
**線上網址：https://jokercatz.github.io/holocubic-web/**

這是一個靜態頁面（GitHub Pages）：用 WebAssembly 執行 Lua 5.4（[wasmoon](https://github.com/ceifa/wasmoon)，MIT），再加上我們依公開 API 文件自行實作的
`lv_*` / `tmr` / `key` / `file` 等介面。應用**完全不經修改**直接執行。

**本 repo 不包含 holocubic-apps 的任何程式碼或素材。** `web/apps.json` 只有中繼資料（名稱、檔案路徑）。
應用的程式碼與圖片都是執行時才從原 repo 載入（本機測試可用 `?src=` 改變來源）。若原作者要求，將立即移除。

## 語言
介面支援 English、繁體中文、简体中文，預設依瀏覽器語言，也可在頁面上手動切換（會記住你的選擇）。
可用 `?lang=en|zh-Hant|zh-Hans` 強制指定。應用的名稱與簡介使用各應用自帶的翻譯。

## 分享連結
`https://jokercatz.github.io/holocubic-web/#/<應用>` 會直接開啟該應用（應用名稱不分大小寫），例如 `#/2048`、`#/MatrixRain`。
有多種畫風的應用可再加一段：`#/CyberAquarium`（ASCII，原作預設）、`#/CyberAquarium/reef`、`#/CyberAquarium/chibi`。
網址會隨操作更新，所以手機的返回鍵可用，網址列隨時都是有效的連結（也有「分享」按鈕）。

## 感測器與模擬面板
- **📱 感測器（手機）：** 使用 DeviceOrientation 與 DeviceMotion。按下按鈕當下的握持姿勢是傾斜的零點；加速度計會送進 `imu.raw()`，
  所以魚缸原作的搖晃／輕敲偵測可以運作。iOS 會詢問權限，且需要 HTTPS（GitHub Pages 符合）。
- **🎤 麥克風：** 對應裝置的 I2S 接收端（8 kHz、32 位元），所以原作的拍手餵食程式碼完全不用改。
- **🎛 模擬面板（不需要任何感測器）：** 傾斜板（前後＝roll、左右＝pitch；「鎖定」可維持；拖到最上緣並維持 2.5 秒可切換魚缸的釣魚模式）、
  輕敲／搖晃／拍手按鈕（快捷鍵 F／G／C），以及虛擬麥克風（靜音加上模擬的拍手聲）。
- 頁尾會顯示目前部署的版本（commit 與時間），方便確認你看到的是哪一版。

## 授權
- 本 repo 自己的程式碼（模擬器、shim、頁面）：MIT，見 `LICENSE`。
- `web/vendor/`：[wasmoon](https://github.com/ceifa/wasmoon)（MIT，內含 Lua 5.4，MIT），見 `web/vendor/LICENSE-wasmoon.txt`。
- 應用與其素材**不屬於**本 repo，沿用各作者的授權，並顯示在每個應用的頁面上
  （例如 CyberAquarium 為 GPL-3.0，美術為 mochimochi-man 的 MIT；afterglow 與 winter_scene 為 MIT）。
  作者未標示授權的應用會明確標註。它們只在執行時從原 repo 載入，不會複製到這裡。

## 範圍
忠於原專案：我們不修改原應用，只支援原 API 文件所載明的功能。
需要硬體或原生程式碼的應用（viper、`.so` 模組、I2S 音訊輸出、電腦端配套程式）會標示為「尚未支援」，而不是改寫。
若要重新實作應用，會是另一個專案。

## 開發
    npm i
    node tools/gen-apps.mjs ../holocubic-apps web/apps.json   # 重新產生中繼資料（狀態與備註在 tools/status.json，其他設定在 tools/overrides.json）
    node tools/serve.mjs ../holocubic-apps 8137               # 同時提供 web/ 與位於 /src/ 的本機 clone
    # 開啟 http://localhost:8137/?src=/src/
    node tools/smoke.mjs [ids...]                             # 無頭 Chrome 煙霧測試；LONG=12 為長時間測試，VARIANT=reef 指定畫風
