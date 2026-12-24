#!/usr/bin/env bash
# docker compose for production with the right files, e.g.
#   scripts/compose.sh ps
#   scripts/compose.sh logs -f backend-1
# Running `docker compose` by hand misses the pinned images and would replace
# the running version.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
compose "$@"
