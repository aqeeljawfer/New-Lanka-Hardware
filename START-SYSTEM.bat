@echo off
cd /d "%~dp0"
title New Lanka Hardware - Billing & Inventory
where py >nul 2>nul
if %errorlevel% equ 0 (
    py -3 run.py
) else (
    python run.py
)
pause
