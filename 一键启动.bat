@echo off
title FX默示录 · 一键启动
rem 双击运行：拉起游戏服务(8123)，并自动打开游戏页面。
rem ComfyUI 生图服务已拆出去（2026-12-17），平时玩游戏不用它；要画图/换素材时单独双击「启动ComfyUI.bat」。

rem ---- 游戏静态服务 (127.0.0.1:8123) ----
start "斩妖行-游戏服务" /min cmd /c "cd /d %~dp0 && node serve.js"

rem ---- 等一下再开游戏页 ----
timeout /t 3 >nul
start "" http://127.0.0.1:8123/index.html

echo.
echo  [OK] 游戏页已在浏览器打开（http://127.0.0.1:8123）
echo.
echo  本窗口可以随手关掉，游戏服务继续在最小化窗口里运行。
pause
