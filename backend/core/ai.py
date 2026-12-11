import requests
from django.conf import settings
from rest_framework.exceptions import APIException


class AIUnavailable(APIException):
    status_code = 503
    default_detail = "AI service is unavailable."


def call_ai(path, payload):
    """Forward a request to the FastAPI AI microservice."""
    try:
        r = requests.post(f"{settings.AI_SERVICE_URL}{path}", json=payload, timeout=60)
        r.raise_for_status()
        return r.json()
    except requests.RequestException as exc:
        raise AIUnavailable(f"AI service error: {exc}")
