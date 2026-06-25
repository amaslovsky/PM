@echo off
REM Kanban Studio - Stop script for Windows
REM This script stops and removes the Docker container

setlocal enabledelayedexpansion

set CONTAINER_NAME=kanban-studio

echo 🛑 Stopping Kanban Studio...

docker ps --filter "name=%CONTAINER_NAME%" --format "{{.Names}}" | findstr /x "%CONTAINER_NAME%" >nul
if not errorlevel 1 (
    echo 🐳 Stopping container...
    docker stop %CONTAINER_NAME%
    timeout /t 1 /nobreak >nul
)

docker ps -a --filter "name=%CONTAINER_NAME%" --format "{{.Names}}" | findstr /x "%CONTAINER_NAME%" >nul
if not errorlevel 1 (
    echo 🗑️  Removing container...
    docker rm %CONTAINER_NAME%
)

echo ✅ Kanban Studio stopped.
