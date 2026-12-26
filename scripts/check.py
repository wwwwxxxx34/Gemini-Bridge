"""Run the core tests and verify both browser extension packages."""
import importlib.util
import os
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]


def main():
    env = os.environ.copy()
    env["PYTHONPATH"] = os.pathsep.join(filter(None, (str(ROOT / "backend"), env.get("PYTHONPATH"))))
    env["PYTHON"] = sys.executable
    commands = [
        ([sys.executable, "-m", "unittest", "discover", "-s", "backend/tests", "-v"], env),
    ]
    if importlib.util.find_spec("playwright") is not None and (ROOT / "plugins" / "web" / "tests").is_dir():
        web_env = env.copy()
        web_env["PYTHONPATH"] = os.pathsep.join(
            filter(None, (str(ROOT / "plugins" / "web"), web_env.get("PYTHONPATH")))
        )
        commands.append(([sys.executable, "-m", "unittest", "discover", "-s", "plugins/web/tests", "-v"], web_env))
    commands.extend([
        (["node", "extension/sync_assets.mjs", "--check"], env),
        (["node", "extension/test_frontend.mjs"], env),
        (["node", "extension/build.mjs"], env),
    ])
    for cmd, cmd_env in commands:
        subprocess.run(cmd, cwd=ROOT, env=cmd_env, check=True)
    for target in ("firefox", "chromium"):
        manifest = ROOT / "extension" / f"manifest.{target}.json"
        with ZipFile(ROOT / "dist" / f"gemini-bridge-{target}.zip") as package:
            if package.testzip() or package.read("manifest.json") != manifest.read_bytes():
                raise ValueError(f"Invalid {target} extension package")
    print("[check] Backend, frontend and both extension ZIPs passed.")


if __name__ == "__main__":
    main()
