
#!/usr/bin/env bash

set -Eeuo pipefail

PROTECTED_IMAGES=(
    "naman22a/oj-cpp:latest"
    "naman22a/oj-java:latest"
    "naman22a/oj-python:latest"
    "naman22a/oj-javascript:latest"
)

declare -A KEEP_IMAGES=()

echo "Starting Docker image cleanup..."

# 1. Protect explicitly listed images
for image in "${PROTECTED_IMAGES[@]}"; do
    if image_id=$(docker image inspect --format '{{.Id}}' "$image" 2>/dev/null); then
        KEEP_IMAGES["$image_id"]=1
        echo "Protected image: $image"
    else
        echo "Warning: Image not found: $image"
    fi
done

# 2. Protect images referenced by ALL containers
while IFS= read -r container_id; do
    [[ -z "$container_id" ]] && continue

    image_id=$(docker container inspect \
        --format '{{.Image}}' "$container_id")

    KEEP_IMAGES["$image_id"]=1

done < <(docker ps -aq)

echo "Collected images referenced by containers."

# 3. Remove only images not referenced by any container
while IFS= read -r image_id; do
    [[ -z "$image_id" ]] && continue

    if [[ -n "${KEEP_IMAGES[$image_id]:-}" ]]; then
        continue
    fi

    echo "Removing unused image: $image_id"

    docker image rm "$image_id" || {
        echo "Warning: Could not remove $image_id"
    }

done < <(docker image ls -q --no-trunc | sort -u)

echo "Docker image cleanup completed."
