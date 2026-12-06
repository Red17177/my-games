@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================
echo    正在同步游戏到 GitHub Pages...
echo ========================================

git add .
git commit -m "更新游戏: %date% %time%"
git push origin main

echo.
echo ========================================
echo    ✅ 推送完成！等 1 分钟刷新网页即可生效
echo    网址: https://red17177.github.io/my-games/
echo ========================================
pause