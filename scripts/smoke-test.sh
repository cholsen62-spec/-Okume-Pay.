#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://localhost:3000}"
: "${OKP_WEBHOOK_SECRET:?Définissez OKP_WEBHOOK_SECRET avec le même secret que le serveur.}"
PAYLOAD='{"type":"payment.update","ref":"PAY_SMOKE_TEST"}'
SIGNATURE="$(printf '%s' "$PAYLOAD" | openssl dgst -sha256 -hmac "$OKP_WEBHOOK_SECRET" | awk '{print $2}')"

printf 'Healthcheck: '
curl --fail --silent --show-error "${BASE_URL}/api/health"
printf '\nRéférence de démonstration: '
curl --fail --silent --show-error -X POST "${BASE_URL}/api/checkout-link" \
  -H 'Content-Type: application/json' \
  -d '{"amount":25000,"currency":"XAF","description":"Test OKOUMÉ PAY"}'
printf '\nWebhook signé (accusé de réception, sans traitement): '
curl --fail --silent --show-error -X POST "${BASE_URL}/api/webhooks/psp" \
  -H 'Content-Type: application/json' \
  -H "X-Signature-256: sha256=${SIGNATURE}" \
  -d "$PAYLOAD"
printf '\n'
