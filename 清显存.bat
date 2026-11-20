@echo off
chcp 65001 >nul
title 清显存（卸载 ComfyUI 模型）
rem 双击：让 ComfyUI 立刻卸载全部模型、释放显存。想玩游戏前或出图歇一段时点一下。
rem 平时出图迭代不用点——模型常驻显存，下次出图零预热。

echo  正在请求 ComfyUI 卸载模型...
curl -s -m 60 -X POST -H "Content-Type: application/json" -d "{\"unload_models\":true,\"free_memory\":true}" http://127.0.0.1:8188/free >nul

echo  [OK] 已卸载。当前显存占用：
nvidia-smi --query-gpu=memory.used,memory.total --format=csv,noheader
echo.
echo  窗口可以随手关掉。
pause
