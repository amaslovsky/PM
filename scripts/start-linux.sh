#!/bin/bash

# Kanban Studio - Start script for Linux
# This script builds and runs the Docker container

set -e

CONTAINER_NAME="kanban-studio"
IMAGE_NAME="kanban-studio:latest"
PORT="8000"
DATA_DIR="$(pwd)/data"

echo "🚀 Starting Kanban Studio (Linux)..."

# Check if Docker is running
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker."
    exit 1
fi

# Check if Docker daemon is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker daemon is not running. Please start Docker."
    exit 1
fi

# Check if container is already running
if docker ps --filter "name=$CONTAINER_NAME" --format "{{.Names}}" | grep -w "$CONTAINER_NAME" > /dev/null; then
    echo "⚠️  Container already running. Stopping it first..."
    docker stop $CONTAINER_NAME
    sleep 1
fi

# Remove old container if it exists
if docker ps -a --filter "name=$CONTAINER_NAME" --format "{{.Names}}" | grep -w "$CONTAINER_NAME" > /dev/null; then
    docker rm $CONTAINER_NAME
fi

# Build the Docker image
echo "📦 Building Docker image..."
docker build -t $IMAGE_NAME .

# Run the container
echo "🐳 Running container..."
mkdir -p "$DATA_DIR"
docker run -d \
    --name $CONTAINER_NAME \
    -p $PORT:8000 \
    -v "$DATA_DIR:/app/data" \
    --env-file .env \
    $IMAGE_NAME

# Wait for container to be ready
echo "⏳ Waiting for container to be ready..."
sleep 3

# Check if the service is responding
if curl -s http://localhost:$PORT/api/health > /dev/null; then
    echo ""
    echo "✅ Kanban Studio is running!"
    echo "🌐 Open your browser: http://localhost:$PORT"
    echo "🏥 Health check: http://localhost:$PORT/api/health"
    echo ""
    echo "To view logs: docker logs -f $CONTAINER_NAME"
    echo "To stop: bash scripts/stop-linux.sh"
else
    echo "❌ Failed to connect to service. Checking logs..."
    docker logs $CONTAINER_NAME
    exit 1
fi
