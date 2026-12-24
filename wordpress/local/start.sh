#!/bin/sh
# Starts the local CMS. The first time it is installed and filled with the 100
# artworks of the content import (folder CMS-Aktarim next to the repository).
set -e
cd "$(dirname "$0")"
MANIFEST="../../../CMS-Aktarim/manifest.json"

docker info >/dev/null 2>&1 || { echo "Docker çalışmıyor. Docker Desktop'ı açıp tekrar deneyin."; exit 1; }
echo "İlk açılışta WordPress indirilir; bu birkaç dakika sürebilir."
docker compose up -d --quiet-pull 2>&1 | grep -iE "error" || true
printf "WordPress başlıyor"
until docker compose exec -T wp php -r 'exit(@mysqli_connect("db","wp","local-only","wp") && is_file("/var/www/html/wp-load.php") ? 0 : 1);' 2>/dev/null; do printf "."; sleep 2; done
echo

if ! docker compose exec -T wp test -f /var/www/html/.ready; then
  docker compose exec -T wp sh -c 'mkdir -p wp-content/uploads wp-content/languages && chown -R www-data wp-content/uploads wp-content/languages && chown www-data wp-content'
  PASSWORD=$(docker compose exec -T -u www-data wp php /opt/setup.php)
  if [ -f "$MANIFEST" ]; then
    TMP=$(mktemp -d)
    trap 'rm -rf "$TMP"' EXIT
    cp "$MANIFEST" "$TMP/manifest.json" # own state file; the one of the live import stays untouched
    echo "Eserler yerel kopyaya aktarılıyor (yaklaşık 1 dakika)..."
    WP_USER=yonetici WP_APP_PASSWORD="$PASSWORD" node ../../scripts/cms-import/import.mjs "$TMP/manifest.json" --site=http://localhost:8091 | grep -E "^\[[0-9]+0/|Stopped|finished" || true
  else
    echo "CMS-Aktarim klasörü bulunamadı; kopya boş başlıyor."
  fi
  docker compose exec -T wp touch /var/www/html/.ready
fi
echo "Hazır: http://localhost:8091/wp-login.php"
