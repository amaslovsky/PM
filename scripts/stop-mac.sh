#!/bin/bash

# Kanban Studio - Stop script for macOS
# This script stops and removes the Docker container

set -e

CONTAINER_NAME="kanban-studio"

echo "🛑 Stopping Kanban Studio..."

if docker ps --filter "name=$CONTAINER_NAME" --format "{{.Names}}" | grep -w "$CONTAINER_NAME" > /dev/null; then
    echo "🐳 Stopping container..."
    docker stop $CONTAINER_NAME
    sleep 1
fi

if docker ps -a --filter "name=$CONTAINER_NAME" --format "{{.Names}}" | grep -w "$CONTAINER_NAME" > /dev/null; then
    echo "🗑️  Removing container..."
    docker rm $CONTAINER_NAME
fi

echo "✅ Kanban Studio stopped."
