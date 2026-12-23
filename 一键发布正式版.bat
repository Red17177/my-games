@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ========================================
echo    准备发布到【正式版】GitHub Pages
echo    正式网址: https://red17177.github.io/my-games/
echo ========================================
echo.

git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 goto :NOT_GIT

set "FOUND_TEST=0"
for /d %%D in ("games\*-test") do set "FOUND_TEST=1"
if "%FOUND_TEST%"=="1" goto :HAS_TEST

echo [检查通过] 未发现任何 *-test 测试目录。
echo.
set "confirm="
set /p "confirm=确认所有改动均已验证无误？输入 Y 回车正式发布（其他键取消）: "
if /i "%confirm%"=="Y" goto :DO_PUBLISH

echo.
echo 已取消正式发布。
pause
exit /b 0

:DO_PUBLISH
echo.
echo 正在提交并推送到正式仓库 origin/main ...
git add -A
if errorlevel 1 goto :FAIL_ADD

git diff --cached --quiet
if errorlevel 1 goto :DO_COMMIT

echo 没有检测到新的改动，将直接同步当前提交...
goto :DO_PUSH

:DO_COMMIT
git commit -m "正式版更新: %date% %time%"
if errorlevel 1 goto :FAIL_COMMIT

:DO_PUSH
git push origin main
if errorlevel 1 goto :FAIL_PUSH

echo.
echo ========================================
echo    正式版推送完成！约 1 分钟后刷新生效
echo    正式网址: https://red17177.github.io/my-games/
echo ========================================
pause
exit /b 0

:HAS_TEST
echo [拦截报错] 检测到 games\ 下存在测试版目录，已阻止发布到正式站：
for /d %%D in ("games\*-test") do echo   - %%D
echo.
echo 请先将上述 *-test 目录移动到 D:\gemination\my-games-test\games\ 或清理后再重试。
pause
exit /b 1

:NOT_GIT
echo [错误] 当前目录不是有效的 Git 仓库。
pause
exit /b 1

:FAIL_ADD
echo.
echo [失败] git add 执行失败，请检查文件权限或仓库状态。
pause
exit /b 1

:FAIL_COMMIT
echo.
echo [失败] git commit 执行失败，请检查上方错误信息。
pause
exit /b 1

:FAIL_PUSH
echo.
echo [失败] 推送到正式仓库失败！请检查网络、权限或远端冲突后重试。
pause
exit /b 1
