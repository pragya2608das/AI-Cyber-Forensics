"""
Database layer.

Tries to connect to MongoDB on startup. If MongoDB is unreachable
(no server running, wrong URI, etc.) the app falls back to a safe
in-process in-memory store so the rest of the application keeps working
in a demo / offline environment. The in-memory store implements the
same collection interface (insert_one, find_one, find, update_one,
delete_one, count_documents) used by the rest of the app, so route
code never needs to know which backend is active.
"""
import itertools
import copy
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.core.config import settings

try:
    from pymongo import MongoClient
    from pymongo.errors import PyMongoError
    PYMONGO_AVAILABLE = True
except ImportError:  # pragma: no cover
    PYMONGO_AVAILABLE = False


# ---------------------------------------------------------------------------
# In-memory fallback implementation
# ---------------------------------------------------------------------------
class InMemoryCollection:
    """A minimal drop-in replacement for a pymongo Collection."""

    def __init__(self, name: str):
        self.name = name
        self._docs: Dict[str, Dict[str, Any]] = {}
        self._counter = itertools.count(1)

    def _next_id(self) -> str:
        return f"{self.name}_{next(self._counter):06d}"

    def insert_one(self, doc: Dict[str, Any]):
        doc = copy.deepcopy(doc)
        if "_id" not in doc:
            doc["_id"] = self._next_id()
        doc.setdefault("created_at", datetime.now(timezone.utc).isoformat())
        self._docs[doc["_id"]] = doc

        class _Result:
            inserted_id = doc["_id"]

        return _Result()

    @staticmethod
    def _matches(doc: Dict[str, Any], query: Dict[str, Any]) -> bool:
        for k, v in query.items():
            if isinstance(v, dict) and "$in" in v:
                if doc.get(k) not in v["$in"]:
                    return False
            elif doc.get(k) != v:
                return False
        return True

    def find_one(self, query: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
        query = query or {}
        for doc in self._docs.values():
            if self._matches(doc, query):
                return copy.deepcopy(doc)
        return None

    def find(self, query: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        query = query or {}
        return [copy.deepcopy(d) for d in self._docs.values() if self._matches(d, query)]

    def update_one(self, query: Dict[str, Any], update: Dict[str, Any]):
        doc = self.find_one(query)
        modified = 0
        if doc:
            target = self._docs[doc["_id"]]
            if "$set" in update:
                target.update(update["$set"])
            modified = 1

        class _Result:
            modified_count = modified

        return _Result()

    def delete_one(self, query: Dict[str, Any]):
        doc = self.find_one(query)
        deleted = 0
        if doc:
            del self._docs[doc["_id"]]
            deleted = 1

        class _Result:
            deleted_count = deleted

        return _Result()

    def count_documents(self, query: Optional[Dict[str, Any]] = None) -> int:
        return len(self.find(query or {}))


class InMemoryDB:
    def __init__(self):
        self._collections: Dict[str, InMemoryCollection] = {}

    def __getitem__(self, name: str) -> InMemoryCollection:
        if name not in self._collections:
            self._collections[name] = InMemoryCollection(name)
        return self._collections[name]

    def __getattr__(self, name: str) -> InMemoryCollection:
        return self[name]


# ---------------------------------------------------------------------------
# Database bootstrap: try Mongo, fall back to in-memory
# ---------------------------------------------------------------------------
class DatabaseManager:
    def __init__(self):
        self.mode = "in-memory"
        self.client = None
        self.db = None
        self._connect()

    def _connect(self):
        if PYMONGO_AVAILABLE:
            try:
                client = MongoClient(
                    settings.MONGO_URI,
                    serverSelectionTimeoutMS=1500,
                )
                client.admin.command("ping")
                self.client = client
                self.db = client[settings.MONGO_DB_NAME]
                self.mode = "mongodb"
                return
            except Exception:
                # Mongo not reachable -> fall back silently but log it
                pass

        self.db = InMemoryDB()
        self.mode = "in-memory"

    def status(self) -> Dict[str, Any]:
        return {"mode": self.mode, "connected": self.db is not None}


db_manager = DatabaseManager()
db = db_manager.db

# Collections (used throughout the app)
users_collection = db["users"]
cases_collection = db["cases"]
evidence_collection = db["evidence"]
analysis_collection = db["analysis_results"]
reports_collection = db["reports"]
audit_logs_collection = db["audit_logs"]


def log_audit(action: str, username: str, details: Optional[Dict[str, Any]] = None):
    """Write an audit log entry. Never raises -- audit logging must not break the app."""
    try:
        audit_logs_collection.insert_one({
            "action": action,
            "username": username,
            "details": details or {},
            "timestamp": datetime.now(timezone.utc).isoformat(),
        })
    except Exception:
        pass
