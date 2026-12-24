"""EvidenceLens — evidence-first claim checking for research reading and writing."""

from .models import STATUS_META
from .verify import verify_claims

__all__ = ["STATUS_META", "verify_claims"]
__version__ = "0.10.0"
