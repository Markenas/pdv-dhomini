@echo off
title Pausa Cafe - MODO TESTE
cd /d "%~dp0"

echo ================================================
echo  MODO TESTE: usa dados separados, nao mexe no real
echo ================================================

set VITE_DATA_PREFIX=teste-
echo VITE_DATA_PREFIX=teste-> .env.local

if exist node_modules\.vite (
  rmdir /s /q node_modules\.vite
)

if not exist node_modules\xlsx (
  echo Instalando o que falta, aguarde...
  call npm install
)

echo.
echo Abrindo o sistema no navegador. Para fechar, feche esta janela.
call npm run dev -- --open --force

if exist .env.local (
  del .env.local
)
pause