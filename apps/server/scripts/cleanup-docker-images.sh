#!/usr/bin/env bash

set -Eeuo pipefail

PROTECTED_IMAGES=(
    "naman22a/oj-cpp:latest"
    "naman22a/oj-java:latest"
    "naman22a/oj-python:latest"
    "naman22a/oj-javascript:latest"
)

echo "Starting Docker image cleanup..."

# Collect IDs of protected images
PROTECTED_IDS=()

for image in "${PROTECTED_IMAGES[@]}"; do
    if docker image inspect "$image" >/dev/null 2>&1; then
        image_id=$(docker image inspect --format '{{.Id}}' "$image")
        PROTECTED_IDS+=("$image_id")
        echo "Protected: $image ($image_id)"
    else
        echo "Warning: Protected image not found: $image"
    fi
done

# Remove dangling images (untagged images)
docker image prune -f

# Remove unused images except protected images
while IFS= read -r image_id; do
    [[ -z "$image_id" ]] && continue

    if [[ " ${PROTECTED_IDS[*]} " == *" $image_id "* ]]; then
        continue
    fi

    echo "Removing unused image: $image_id"
    docker image rm "$image_id" || true

done < <(docker images -q --no-trunc | sort -u)

echo "Docker image cleanup completed."
