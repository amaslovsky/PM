@echo off
REM Kanban Studio - Start script for Windows
REM This script builds and runs the Docker container

setlocal enabledelayedexpansion

set CONTAINER_NAME=kanban-studio
set IMAGE_NAME=kanban-studio:latest
set PORT=8000
set DATA_DIR=%cd%\data

echo 🚀 Starting Kanban Studio (Windows)...

REM Check if Docker is installed
docker --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Docker is not installed. Please install Docker Desktop.
    exit /b 1
)

REM Check if container is already running
docker ps --filter "name=%CONTAINER_NAME%" --format "{{.Names}}" | findstr /x "%CONTAINER_NAME%" >nul
if not errorlevel 1 (
    echo ⚠️  Container already running. Stopping it first...
    docker stop %CONTAINER_NAME%
    timeout /t 1 /nobreak >nul
)

REM Remove old container if it exists
docker ps -a --filter "name=%CONTAINER_NAME%" --format "{{.Names}}" | findstr /x "%CONTAINER_NAME%" >nul
if not errorlevel 1 (
    docker rm %CONTAINER_NAME%
)

REM Build the Docker image
echo 📦 Building Docker image...
docker build -t %IMAGE_NAME% .
if errorlevel 1 (
    echo ❌ Docker build failed.
    exit /b 1
)

REM Run the container
echo 🐳 Running container...
if not exist "%DATA_DIR%" mkdir "%DATA_DIR%"
docker run -d ^
    --name %CONTAINER_NAME% ^
    -p %PORT%:8000 ^
    -v "%DATA_DIR%:/app/data" ^
    --env-file .env ^
    %IMAGE_NAME%

if errorlevel 1 (
    echo ❌ Failed to start container.
    exit /b 1
)

REM Wait for container to be ready
echo ⏳ Waiting for container to be ready...
timeout /t 3 /nobreak >nul

REM Check if the service is responding
curl -s http://localhost:%PORT%/api/health >nul
if errorlevel 1 (
    echo ❌ Failed to connect to service. Checking logs...
    docker logs %CONTAINER_NAME%
    exit /b 1
) else (
    echo.
    echo ✅ Kanban Studio is running!
    echo 🌐 Open your browser: http://localhost:%PORT%
    echo 🏥 Health check: http://localhost:%PORT%/api/health
    echo.
    echo To view logs: docker logs -f %CONTAINER_NAME%
    echo To stop: scripts\stop-windows.bat
)
