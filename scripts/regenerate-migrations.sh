#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <Admin|Bol|Sales> <MigrationName>" >&2
  echo "Example: $0 Bol AddShipmentTracking" >&2
  exit 1
fi

APP="$1"
MIGRATION_NAME="$2"
case "$APP" in
  Admin) CONTEXT=PortalDbContext ;;
  Bol) CONTEXT=BolDbContext ;;
  Sales) CONTEXT=SalesDbContext ;;
  *) echo "App must be Admin, Bol or Sales" >&2; exit 1 ;;
esac
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
EF="${ROOT}/.tools/dotnet-ef"

if [[ ! -x "$EF" ]]; then
  echo "Installing dotnet-ef into ${ROOT}/.tools ..." >&2
  # Match the EF Core packages (8.0.11): a newer tool writes the model snapshot to the wrong folder.
  dotnet tool install dotnet-ef --version 8.0.11 --tool-path "${ROOT}/.tools"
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
    --context "$CONTEXT" \
    --output-dir "Migrations/${APP}" \
    --namespace "Portal.Infrastructure.Migrations.${provider}.Migrations.${APP}"
done

echo "Done. Added '${MIGRATION_NAME}' for ${APP} to all four migration projects."
if [[ "$APP" == "Admin" ]]; then
  echo "Admin's directory tables are copied into BoL and Sales: add the same change for Bol and Sales too." >&2
fi
