@echo off
chcp 65001 >nul
rem ============================================================
rem  Обновление локальной копии сайта «Сфера»
rem
rem  Забирает с GitHub всё, что изменилось, и складывает в эту же
rem  папку. Запускать можно сколько угодно раз: если нового нет,
rem  ничего не произойдёт.
rem
rem  Кладётся В ПАПКУ С РЕПОЗИТОРИЕМ (рядом с папкой .git).
rem  Чтобы обновлялось само — ярлык на этот файл в автозагрузку,
rem  порядок описан в docs/sinhronizaciya-windows.md
rem ============================================================

cd /d "%~dp0"

if not exist ".git" (
  echo.
  echo  Этот файл лежит не в папке репозитория.
  echo  Положите его туда, где есть скрытая папка .git, и запустите снова.
  echo.
  pause
  exit /b 1
)

where git >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Git не установлен. Проще всего поставить GitHub Desktop —
  echo  он принесёт git с собой: desktop.github.com
  echo.
  pause
  exit /b 1
)

echo.
echo  Смотрю, что нового на GitHub...
git fetch --quiet origin
if errorlevel 1 (
  echo  Не получилось связаться с GitHub. Проверьте интернет.
  pause
  exit /b 1
)

rem Текущая ветка: обновляем именно её, а не угаданную.
for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set BRANCH=%%b

rem Сколько коммитов мы отстали. Ноль — значит всё уже на месте.
for /f "delims=" %%n in ('git rev-list --count HEAD..origin/%BRANCH% 2^>nul') do set BEHIND=%%n
if "%BEHIND%"=="" set BEHIND=0

if "%BEHIND%"=="0" (
  echo  Всё и так свежее. Ветка: %BRANCH%
  goto finish
)

rem Если в папке есть свои несохранённые правки, git pull их затрёт
rem или откажется работать. Предупреждаем, а не ломаем молча.
git diff --quiet
if errorlevel 1 (
  echo.
  echo  В папке есть изменённые файлы, которых нет на GitHub.
  echo  Обновление остановлено, чтобы их не потерять.
  echo  Сохраните или отмените правки и запустите снова.
  echo.
  pause
  exit /b 1
)

echo  Новых изменений: %BEHIND%. Забираю...
git pull --ff-only --quiet origin %BRANCH%
if errorlevel 1 (
  echo.
  echo  Обновиться не удалось: история разошлась.
  echo  Так бывает, если в папке делали свои коммиты.
  echo  Покажите это сообщение — разберёмся.
  echo.
  pause
  exit /b 1
)

echo  Готово. Обновлено файлов:
git diff --stat HEAD@{1} HEAD 2>nul | find /c /v ""

:finish
echo.
rem Окно закроется само через 5 секунд: при запуске по расписанию
rem оно иначе копилось бы на экране.
timeout /t 5 >nul
exit /b 0
