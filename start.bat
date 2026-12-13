@echo off
chcp 866 >nul
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js не найден. Установите Node.js 20.19+ с https://nodejs.org/ и повторите запуск.
  pause
  exit /b 1
)

where pnpm >nul 2>nul
if errorlevel 1 (
  echo pnpm не найден. Включите Corepack командой: corepack enable
  pause
  exit /b 1
)

if not exist "node_modules\vite" (
  echo Первый запуск: установка зависимостей...
  call pnpm install
  if errorlevel 1 (
    echo Не удалось установить зависимости.
    pause
    exit /b 1
  )
)

echo.
echo Приложение: http://127.0.0.1:5173/
echo Остановка: Ctrl+C.
echo.

start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 5; Start-Process 'http://127.0.0.1:5173/'"

call pnpm run dev

echo.
echo Сервер остановлен.
pause >nul