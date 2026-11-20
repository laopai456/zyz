@echo off
chcp 65001 >nul
title 斩妖行 · 一键启动
rem 双击运行：同时拉起游戏服务(8123)和 ComfyUI 生图服务(8188)，并自动打开游戏页面。
rem 两个服务跑在独立窗口里，关掉本窗口不影响；要停服务直接关对应的最小化窗口。

rem ---- 游戏静态服务 (127.0.0.1:8123) ----
start "斩妖行-游戏服务" /min cmd /c "cd /d %~dp0 && node serve.js"

rem ---- ComfyUI 生图服务 (127.0.0.1:8188) ----
rem --reserve-vram 4：给桌面常驻程序留 4GB 显存，防止 Qwen 大模型被抢显存后 10 倍降速（2026-11-19，2.5不够实测）
start "ComfyUI-生图服务" /min cmd /c "cd /d D:\AI\ComfyUI_windows_portable && python_embeded\python.exe -s ComfyUI\main.py --windows-standalone-build --reserve-vram 4 > D:\AI\tools\comfyui.log 2>&1"

rem ---- 等一下再开游戏页 ----
timeout /t 3 >nul
start "" http://127.0.0.1:8123/index.html

echo.
echo  [OK] 游戏页已在浏览器打开（http://127.0.0.1:8123）
echo  [..] ComfyUI 正在后台启动，约 30-60 秒后可用（http://127.0.0.1:8188）
echo       日志: D:\AI\tools\comfyui.log
echo.
echo  本窗口可以随手关掉，两个服务继续在各自的最小化窗口里运行。
pause
