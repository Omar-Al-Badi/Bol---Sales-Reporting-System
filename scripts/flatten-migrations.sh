#!/usr/bin/env bash
# Replaces every migration with one InitialCreate per app database (Admin, Bol, Sales) and provider.
# Only for databases that can be created again from scratch.
set -euo pipefail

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
  rm -rf "${project}/Migrations"
  for pair in Admin:PortalDbContext Bol:BolDbContext Sales:SalesDbContext; do
    app="${pair%%:*}"
    context="${pair##*:}"
    echo "Adding InitialCreate for ${app} on ${provider} ..."
    "$EF" migrations add InitialCreate \
      --project "$project" \
      --startup-project "$project" \
      --context "$context" \
      --output-dir "Migrations/${app}" \
      --namespace "Portal.Infrastructure.Migrations.${provider}.Migrations.${app}"
  done
  # With no earlier snapshot, EF places the new one in a folder named after its namespace; move it next to its migration.
  nested="${project}/Portal/Infrastructure/Migrations/${provider}/Migrations"
  if [[ -d "$nested" ]]; then
    for app in Admin Bol Sales; do
      mv "${nested}/${app}/"*ModelSnapshot.cs "${project}/Migrations/${app}/" 2>/dev/null || true
    done
    rm -rf "${project}/Portal"
  fi
done

echo "Done."
