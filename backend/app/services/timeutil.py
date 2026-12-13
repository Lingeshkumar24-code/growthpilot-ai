import datetime as dt


def as_utc(value: dt.datetime | None) -> dt.datetime | None:
    """Return an aware UTC datetime. Naive values are treated as UTC.

    SQLite returns naive datetimes even for timezone-aware columns, so every
    comparison goes through this helper.
    """
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=dt.timezone.utc)
    return value.astimezone(dt.timezone.utc)
