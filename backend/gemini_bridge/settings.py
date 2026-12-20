"""Owner configuration and service state live outside the source tree."""
import json
import os
import sys
from contextlib import contextmanager
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urlsplit

DEFAULT_PORT = 47645


def state_dir():
    value = os.environ.get("GEMINI_BRIDGE_STATE_DIR")
    if value:
        return Path(value).expanduser().resolve()
    if os.name == "nt":
        return Path(os.environ["LOCALAPPDATA"]) / "GeminiBridge"
    if sys.platform == "darwin":
        return Path.home() / "Library/Application Support/Gemini Bridge"
    return Path(os.environ.get("XDG_STATE_HOME") or Path.home() / ".local/state") / "gemini-bridge"


def read_json(path, default):
    try:
        with path.open(encoding="utf-8") as source:
            return json.load(source)
    except FileNotFoundError:
        return default


def write_json(path, data):
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as out:
        temporary = Path(out.name)
        try:
            json.dump(data, out, ensure_ascii=False, indent=2)
            out.write("\n")
            out.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


LOCAL_SETTINGS_FILE = "local_settings.json"
MAX_CUSTOM_PROMPT_LENGTH = 4000


def _normalize_custom_prompt(value) -> str:
    if not isinstance(value, str):
        raise ValueError("Custom prompt must be a string.")
    text = value.replace("\r\n", "\n").replace("\r", "\n").strip()
    if len(text) > MAX_CUSTOM_PROMPT_LENGTH:
        raise ValueError(f"Custom prompt must be at most {MAX_CUSTOM_PROMPT_LENGTH} characters.")
    return text


def _clean_stored_prompt(value) -> str:
    if not isinstance(value, str):
        return ""
    return value.replace("\r\n", "\n").replace("\r", "\n").strip()[:MAX_CUSTOM_PROMPT_LENGTH]


def _extract_custom_prompts(data) -> dict:
    if not isinstance(data, dict):
        return {"global": "", "projects": {}}
    global_text = _clean_stored_prompt(data.get("custom_prompt_global"))
    raw_projects = data.get("custom_prompt_projects")
    projects = {}
    if isinstance(raw_projects, dict):
        for key, value in raw_projects.items():
            if not isinstance(key, str) or not key.strip():
                continue
            cleaned = _clean_stored_prompt(value)
            if cleaned:
                projects[key] = cleaned
    return {"global": global_text, "projects": projects}


def get_custom_prompts(directory=None) -> dict:
    root = Path(directory) if directory is not None else state_dir()
    try:
        data = read_json(root / LOCAL_SETTINGS_FILE, {})
    except (OSError, ValueError, RecursionError):
        return {"global": "", "projects": {}}
    return _extract_custom_prompts(data)


def set_custom_prompt(directory, text: str, project_id: str | None = None) -> dict:
    normalized = _normalize_custom_prompt(text)
    if project_id is not None and (not isinstance(project_id, str) or not project_id.strip()):
        raise ValueError("projectId must be a non-empty string.")
    directory = Path(directory)
    path = directory / LOCAL_SETTINGS_FILE
    with state_lock(directory, name="local_settings.lock", blocking=True):
        data = read_json(path, {})
        if not isinstance(data, dict):
            raise ValueError("Invalid local_settings.json")
        if project_id is None:
            if normalized:
                data["custom_prompt_global"] = normalized
            else:
                data.pop("custom_prompt_global", None)
        else:
            existing = data.get("custom_prompt_projects")
            projects = dict(existing) if isinstance(existing, dict) else {}
            if normalized:
                projects[project_id] = normalized
            else:
                projects.pop(project_id, None)
            if projects:
                data["custom_prompt_projects"] = projects
            else:
                data.pop("custom_prompt_projects", None)
        write_json(path, data)
        return _extract_custom_prompts(data)


def prune_custom_prompts(directory, valid_project_ids) -> dict:
    root = Path(directory) if directory is not None else state_dir()
    path = root / LOCAL_SETTINGS_FILE
    try:
        preview = read_json(path, {})
    except (OSError, ValueError, RecursionError):
        return {"global": "", "projects": {}}
    if not isinstance(preview, dict):
        return {"global": "", "projects": {}}
    raw_projects = preview.get("custom_prompt_projects")
    if not isinstance(raw_projects, dict) or not raw_projects:
        return _extract_custom_prompts(preview)
    valid = set(valid_project_ids)
    if all(isinstance(k, str) and k in valid and _clean_stored_prompt(v) for k, v in raw_projects.items()):
        return _extract_custom_prompts(preview)
    with state_lock(root, name="local_settings.lock", blocking=True):
        data = read_json(path, {})
        if not isinstance(data, dict):
            return {"global": "", "projects": {}}
        current_projects = data.get("custom_prompt_projects")
        if isinstance(current_projects, dict):
            kept = {
                k: _clean_stored_prompt(v)
                for k, v in current_projects.items()
                if isinstance(k, str) and k in valid and _clean_stored_prompt(v)
            }
            if kept:
                data["custom_prompt_projects"] = kept
            else:
                data.pop("custom_prompt_projects", None)
            write_json(path, data)
        return _extract_custom_prompts(data)


def resolve_custom_prompt(custom_prompts, project_id: str | None = None) -> str:
    if not isinstance(custom_prompts, dict):
        return ""
    projects = custom_prompts.get("projects")
    if project_id and isinstance(projects, dict):
        text = _clean_stored_prompt(projects.get(project_id))
        if text:
            return text
    return _clean_stored_prompt(custom_prompts.get("global"))


def is_drive_root(value) -> bool:
    path = Path(value)
    return path.is_absolute() and path == Path(path.anchor)


def drive_roots_override() -> bool | None:
    override = os.environ.get("GEMINI_BRIDGE_ALLOW_DRIVE_ROOTS")
    if override is None:
        return None
    return override.strip().lower() in {"1", "true", "yes", "on"}


def drive_roots_allowed(directory=None) -> bool:
    """Only an explicit opt-in can enable whole-disk access."""
    override = drive_roots_override()
    return override if override is not None else stored_drive_roots_allowed(directory)


def stored_drive_roots_allowed(directory) -> bool:
    root = Path(directory) if directory is not None else state_dir()
    try:
        data = read_json(root / LOCAL_SETTINGS_FILE, {})
    except (OSError, ValueError, RecursionError):
        return False
    return isinstance(data, dict) and data.get("allow_drive_roots") is True


def set_drive_roots_allowed(directory, allowed: bool) -> bool:
    if type(allowed) is not bool:
        raise ValueError("allowed must be a boolean")
    override = drive_roots_override()
    if override is not None:
        return override
    directory = Path(directory)
    path = directory / LOCAL_SETTINGS_FILE
    # The service owns bridge.lock for its entire lifetime; live settings
    # updates must serialize with other writers, not the running service.
    with state_lock(directory, name="local_settings.lock", blocking=True):
        data = read_json(path, {})
        if not isinstance(data, dict):
            raise ValueError("Invalid local_settings.json")
        data["allow_drive_roots"] = allowed
        write_json(path, data)
    return allowed


@contextmanager
def state_lock(directory, *, name="bridge.lock", blocking=False):
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (directory / name).open("a") as lock:
        try:
            if os.name == "nt":
                import msvcrt
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK if blocking else msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX if blocking else fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            if blocking or (os.name != "nt" and not isinstance(exc, BlockingIOError)):
                raise
            raise ValueError("Cannot acquire the instance lock. Stop the running Gemini Bridge service first.") from exc
        yield


def port_number(value=None):
    port = int(value if value is not None else os.environ.get("GEMINI_BRIDGE_PORT", DEFAULT_PORT))
    if not 1024 <= port <= 65535:
        raise ValueError("Port must be between 1024 and 65535.")
    return port


def validate_origin(value, port):
    origin = value.rstrip("/") if value else f"http://127.0.0.1:{port}"
    url = urlsplit(origin)
    if (url.scheme != "https" and origin != f"http://127.0.0.1:{port}") or (
        not url.hostname or url.path or url.query or url.fragment or url.username or url.password
    ):
        raise ValueError("Use an HTTPS origin without an additional path, or the local loopback URL.")
    return origin
