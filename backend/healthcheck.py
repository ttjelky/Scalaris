"""Перевірка для Docker HEALTHCHECK: 0 — сервер відповідає і база з кешем доступні."""
import os
import sys
import urllib.request

# Django приймає лише хости з ALLOWED_HOSTS, тож представляємося першим із них
host = os.environ.get('ALLOWED_HOSTS', 'localhost').split(',')[0].strip().lstrip('.') or 'localhost'
if host == '*':
    host = 'localhost'
request = urllib.request.Request(
    f"http://127.0.0.1:{os.environ.get('PORT', '8000')}/api/health/", headers={'Host': host},
)
try:
    with urllib.request.urlopen(request, timeout=4) as response:
        sys.exit(0 if response.status == 200 else 1)
except Exception as exc:
    print(exc, file=sys.stderr)
    sys.exit(1)
