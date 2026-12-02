@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

echo ============================================================
echo   LIMPIEZA OPTIMIZADA DEL PROYECTO - ProgramacionWeb
echo   Directorio: %ROOT%
echo ============================================================
echo.

rem 1. Eliminar carpetas de dependencias y caches (sin tocar .git)
for %%D in (
    "node_modules"
    "servidor\node_modules"
    "cliente\node_modules"
    "cliente\dist"
    "cliente\build"
    "cliente\.vite"
    "servidor\dist"
    ".cache"
    "cliente\.cache"
    "servidor\.cache"
    "coverage"
) do (
    if exist "%ROOT%\%%~D" (
        echo [DEL DIR ] %%~D
        rmdir /s /q "%ROOT%\%%~D"
    )
)

rem 2. Eliminar archivos de logs y temporales (sin tocar .git)
for %%F in (
    "servidor\src\logs\*.log"
    "*.log"
    "servidor\*.log"
    "cliente\*.log"
    "*.tmp"
    "Thumbs.db"
    ".DS_Store"
    "npm-debug.log*"
) do (
    if exist "%ROOT%\%%~F" (
        echo [DEL FILE] %%~F
        del /f /q "%ROOT%\%%~F" >nul 2>&1
    )
)

rem 3. Eliminar carpetas vacias de logs si quedaron vacias
if exist "%ROOT%\servidor\src\logs" (
    rmdir "%ROOT%\servidor\src\logs" >nul 2>&1
)

echo.
echo Limpieza completada. Calculando tamano actual...
powershell -NoProfile -Command ^
  "$root = '%ROOT%';" ^
  "$all = (Get-ChildItem $root -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum;" ^
  "$noGit = (Get-ChildItem $root -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '\\\.git(\\|$)' } | Measure-Object Length -Sum).Sum;" ^
  "Write-Host ('  Tamano sin .git (codigo entregable): {0:N2} KB' -f ($noGit / 1KB));" ^
  "Write-Host ('  Tamano total (incluyendo .git)     : {0:N2} MB' -f ($all / 1MB));"

rem 4. Opcional: empaquetar ZIP listo para envio si se pasa --zip
if /i "%~1"=="--zip" (
    set "ZIP_PATH=%ROOT%\..\ProgramacionWeb_entrega.zip"
    echo.
    echo [ZIP] Generando paquete ligero sin .git en:
    echo       !ZIP_PATH!
    powershell -NoProfile -Command ^
      "$src = '%ROOT%'; $dst = '!ZIP_PATH!';" ^
      "if (Test-Path $dst) { Remove-Item $dst -Force };" ^
      "$tmp = Join-Path $env:TEMP ('pw_pkg_' + [guid]::NewGuid().ToString('N'));" ^
      "New-Item -ItemType Directory -Path $tmp | Out-Null;" ^
      "Get-ChildItem -Path $src -Force | Where-Object { $_.Name -notin @('.git','.vscode','node_modules','ProgramacionWeb.code-workspace','limpiar_proyecto.bat') } | ForEach-Object { Copy-Item -Path $_.FullName -Destination $tmp -Recurse -Force };" ^
      "Compress-Archive -Path (Join-Path $tmp '*') -DestinationPath $dst -CompressionLevel Optimal;" ^
      "Remove-Item $tmp -Recurse -Force;" ^
      "$z = (Get-Item $dst).Length;" ^
      "Write-Host ('  ZIP creado exitosamente: {0:N2} KB' -f ($z / 1KB));"
)

echo.
echo Listo. Para generar tambien el ZIP de entrega ejecuta:
echo   limpiar_proyecto.bat --zip
echo ============================================================

endlocal
