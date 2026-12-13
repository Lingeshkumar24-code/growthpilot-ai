import csv
import io
from datetime import datetime

from pydantic import ValidationError

from app.models import Lead
from app.schemas import LeadIn

MAX_IMPORT_BYTES = 1_000_000
MAX_IMPORT_ROWS = 1000
ALLOWED_FIELDS = set(LeadIn.model_fields)
EXPORT_COLUMNS = [
    "name", "email", "company", "source", "stage", "notes",
    "profile_fit", "engagement", "purchase_intent", "budget_suitability", "recent_activity",
    "score", "classification", "created_at",
]
# Cells starting with these characters can run as spreadsheet formulas (CSV injection).
FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


class CsvError(ValueError):
    pass


def parse_leads_csv(text: str) -> tuple[list[tuple[int, dict]], list[dict]]:
    """Validate CSV text. Returns (valid rows with their line numbers, issues for rejected rows)."""
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise CsvError("CSV is empty")
    headers = {h.strip().lower() for h in reader.fieldnames if h}
    if "name" not in headers:
        raise CsvError("CSV must include a 'name' column")

    rows: list[tuple[int, dict]] = []
    issues: list[dict] = []
    for row_number, raw in enumerate(reader, start=2):  # line 1 is the header
        if row_number - 1 > MAX_IMPORT_ROWS:
            raise CsvError(f"CSV exceeds {MAX_IMPORT_ROWS} rows")
        cleaned: dict[str, str] = {}
        for key, value in raw.items():
            if not key or value is None:
                continue
            field = key.strip().lower()
            value = value.strip()
            if field in ALLOWED_FIELDS and value:
                cleaned[field] = value
        try:
            lead = LeadIn(**cleaned)
        except ValidationError as exc:
            first = exc.errors()[0]
            location = ".".join(str(part) for part in first["loc"])
            issues.append({"row": row_number, "reason": f"{location}: {first['msg']}"})
            continue
        rows.append((row_number, lead.model_dump()))
    return rows, issues


def _safe_cell(value) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.isoformat()
    text = str(value)
    if text.startswith(FORMULA_PREFIXES):
        return "'" + text
    return text


def export_leads_csv(leads: list[Lead]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(EXPORT_COLUMNS)
    for lead in leads:
        writer.writerow([_safe_cell(getattr(lead, column)) for column in EXPORT_COLUMNS])
    return buffer.getvalue()
