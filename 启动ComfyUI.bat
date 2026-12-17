@echo off
title ComfyUI 生图服务
rem 双击运行：单独拉起 ComfyUI 生图服务(8188)。已从游戏一键启动里拆出（2026-12-17），玩游戏不用开它，画图/换素材前再点这个。

rem ---- ComfyUI 生图服务 (127.0.0.1:8188) ----
rem --reserve-vram 4：给桌面常驻程序留 4GB 显存，防止 Qwen 大模型被抢显存后 10 倍降速（2026-11-19，2.5不够实测）
start "ComfyUI-生图服务" /min cmd /c "cd /d D:\AI\ComfyUI_windows_portable && python_embeded\python.exe -s ComfyUI\main.py --windows-standalone-build --reserve-vram 4 > D:\AI\tools\comfyui.log 2>&1"

echo.
echo  [..] ComfyUI 正在后台启动，约 30-60 秒后可用（http://127.0.0.1:8188）
echo       日志: D:\AI\tools\comfyui.log
echo.
echo  本窗口可以随手关掉，服务继续在最小化窗口里运行。
pause
