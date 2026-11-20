@echo off
chcp 65001 >nul
title Z-Image 配套补全（可反复运行）
rem 双击运行：接着下载 Z-Image 还缺的文件（断点续传，已完成的自动跳过）。
rem 关掉本窗口不影响已下载的部分，再双击一次就接着传。
bash /c/Users/w/AI/tools/dl_zimage_check.sh
pause
