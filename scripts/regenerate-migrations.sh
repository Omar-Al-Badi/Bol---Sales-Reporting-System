#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <MigrationName>" >&2
  echo "Example: $0 AddShipmentTracking" >&2
  exit 1
fi

MIGRATION_NAME="$1"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
EF="${ROOT}/.tools/dotnet-ef"

if [[ ! -x "$EF" ]]; then
  echo "Installing dotnet-ef into ${ROOT}/.tools ..." >&2
  dotnet tool install dotnet-ef --tool-path "${ROOT}/.tools"
fi

export DOTNET_ROOT="${DOTNET_ROOT:-$(dirname "$(dirname "$(command -v dotnet)")")}"
export DOTNET_ROLL_FORWARD="${DOTNET_ROLL_FORWARD:-LatestMajor}"

cd "$ROOT"

for provider in SqlServer Sqlite MySql Postgres; do
  project="src/Portal.Infrastructure.Migrations.${provider}"
  echo "Adding migration '${MIGRATION_NAME}' for ${provider} ..."
  "$EF" migrations add "$MIGRATION_NAME" \
    --project "$project" \
    --startup-project "$project" \
    --context PortalDbContext
done

echo "Done. Added '${MIGRATION_NAME}' to all four migration projects."
