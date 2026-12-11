set -eu
export SERIES_ID=${SERIES_ID:-$(date -u +%Y%m%dT%H%M%SZ)-$$}
export GIT_COMMIT=$(git rev-parse HEAD)
export COMPOSE_PROJECT_NAME=virentia-pr4-$$
out="results/$SERIES_ID"
mkdir -p results
mkdir "$out"
trap 'docker compose down --remove-orphans >&2' EXIT
docker compose build
docker compose up -d --wait sut
docker compose create runner
for svc in sut runner; do
  docker inspect --format '{{.Image}}' "$(docker compose ps -aq "$svc")" > "$out/$svc.image"
done
docker info --format '{{json .}}' | python3 -c 'import json,sys; d=json.load(sys.stdin);print(json.dumps({k:d[k] for k in ("Architecture","NCPU","MemTotal","KernelVersion","OperatingSystem","ServerVersion")}))' > "$out/host.json"
docker compose config --format json > "$out/resolved.tmp"
# Keep only reproducibility metadata in the published file.
python3 - "$out" <<'PY'
import json,pathlib,sys
p=pathlib.Path(sys.argv[1]); services=json.loads((p/'resolved.tmp').read_text())['services']
(p/'limits.json').write_text(json.dumps({k:{a:v.get(a) for a in ('cpus','mem_limit','shm_size')} for k,v in services.items()}))
(p/'resolved.tmp').unlink()
PY
docker compose run --rm -T --no-deps runner
