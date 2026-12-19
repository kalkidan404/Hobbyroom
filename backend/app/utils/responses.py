from flask import jsonify


def ok(data, status: int = 200, meta: dict | None = None):
    payload = {"data": data}
    if meta is not None:
        payload["meta"] = meta
    return jsonify(payload), status


def created(data):
    return ok(data, status=201)


def error(code: str, message: str, status: int = 400, details: dict | None = None):
    payload = {
        "error": {
            "code": code,
            "message": message,
        }
    }
    if details:
        payload["error"]["details"] = details
    return jsonify(payload), status


def paginate_query(query, page: int = 1, per_page: int = 20):
    page = max(1, page)
    per_page = min(max(1, per_page), 50)
    pagination = query.paginate(page=page, per_page=per_page, error_out=False)
    meta = {
        "page": pagination.page,
        "per_page": pagination.per_page,
        "total": pagination.total,
        "pages": pagination.pages,
        "has_next": pagination.has_next,
    }
    return pagination.items, meta
