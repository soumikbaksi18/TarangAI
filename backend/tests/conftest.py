"""Point storage at a throwaway folder before the app (and its SQLite shelf) is imported."""

import os
import tempfile

_tmp = tempfile.mkdtemp(prefix="tarang-test-")
os.environ["DATABASE_PATH"] = os.path.join(_tmp, "test.db")
os.environ["UPLOADS_DIR"] = os.path.join(_tmp, "uploads")
