#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
EF="${ROOT}/.tools/dotnet-ef"
ZERO_MIGRATION_ID="00000000000000_InitialCreate"

if [[ ! -x "$EF" ]]; then
  echo "Installing dotnet-ef into ${ROOT}/.tools ..." >&2
  dotnet tool install dotnet-ef --tool-path "${ROOT}/.tools"
fi

export DOTNET_ROOT="${DOTNET_ROOT:-$(dirname "$(dirname "$(command -v dotnet)")")}"
export DOTNET_ROLL_FORWARD="${DOTNET_ROLL_FORWARD:-LatestMajor}"

cd "$ROOT"

for provider in SqlServer Sqlite MySql Postgres; do
  migrations_dir="src/Portal.Infrastructure.Migrations.${provider}/Migrations"
  echo "Removing existing migrations for ${provider} ..."
  rm -f "${migrations_dir}/"*.cs
done

for provider in SqlServer Sqlite MySql Postgres; do
  project="src/Portal.Infrastructure.Migrations.${provider}"
  migrations_dir="${project}/Migrations"
  echo "Adding InitialCreate migration for ${provider} ..."
  "$EF" migrations add InitialCreate \
    --project "$project" \
    --startup-project "$project" \
    --context PortalDbContext

  generated_cs="$(find "$migrations_dir" -maxdepth 1 -name '*_InitialCreate.cs' ! -name '*.Designer.cs' | head -n 1)"
  generated_designer="$(find "$migrations_dir" -maxdepth 1 -name '*_InitialCreate.Designer.cs' | head -n 1)"

  if [[ -z "$generated_cs" || -z "$generated_designer" ]]; then
    echo "Failed to locate generated InitialCreate files for ${provider}" >&2
    exit 1
  fi

  if [[ "$(basename "$generated_cs" .cs)" != "$ZERO_MIGRATION_ID" ]]; then
    echo "Renaming $(basename "$generated_cs") to ${ZERO_MIGRATION_ID}.cs ..."
    mv "$generated_cs" "${migrations_dir}/${ZERO_MIGRATION_ID}.cs"
    mv "$generated_designer" "${migrations_dir}/${ZERO_MIGRATION_ID}.Designer.cs"
    if [[ "$(uname)" == "Darwin" ]]; then
      sed -i '' "s/\[Migration(\"[0-9]*_InitialCreate\")\]/[Migration(\"${ZERO_MIGRATION_ID}\")]/" \
        "${migrations_dir}/${ZERO_MIGRATION_ID}.Designer.cs"
    else
      sed -i "s/\[Migration(\"[0-9]*_InitialCreate\")\]/[Migration(\"${ZERO_MIGRATION_ID}\")]/" \
        "${migrations_dir}/${ZERO_MIGRATION_ID}.Designer.cs"
    fi
  fi
done

echo "Done. Each provider now has a single ${ZERO_MIGRATION_ID} migration."
echo "Reset dev databases before running the app (RecreateOnStartup or drop DB)."
