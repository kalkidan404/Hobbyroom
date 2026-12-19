import re

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
USERNAME_RE = re.compile(r"^[a-zA-Z0-9_]{3,30}$")
SLUG_RE = re.compile(r"[^a-z0-9]+")


def is_valid_email(email: str) -> bool:
    return bool(email and EMAIL_RE.match(email.strip()))


def is_valid_username(username: str) -> bool:
    return bool(username and USERNAME_RE.match(username.strip()))


def slugify(text: str) -> str:
    slug = SLUG_RE.sub("-", text.strip().lower()).strip("-")
    return slug or "item"


def is_valid_url(url: str) -> bool:
    return bool(url and (url.startswith("http://") or url.startswith("https://")))
