"""Tests for early foreground handoff in run_command and long-polling in command_status."""

import asyncio
import sys
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from gemini_bridge import command_runtime
from gemini_bridge.permission_scope import Scope
from gemini_bridge.service import server_instructions


class _ToolRegistrar:
    """Minimal MCP/ToolContext double that captures registered command tools."""

    def __init__(self, cwd: Path, cid: str = "chat-1", project: str = "demo"):
        self.tools = {}
        self.shutdown = []
        self._cwd = cwd
        self._cid = cid
        self._project = project
        self.mcp = SimpleNamespace(tool=self._tool_decorator, permissions=SimpleNamespace())

    def _tool_decorator(self, **_kwargs):
        def register(fn):
            self.tools[fn.__name__] = fn
            return fn
        return register

    def current_call(self):
        scope = Scope(self._project, ("command",), [str(self._cwd)], "run_command")
        return self._cid, scope, None

    def register_tools(self, _actions, _resolve):
        pass


def _sleep_cmd(seconds: float, marker: str = "done") -> str:
    # Works under both PowerShell (Windows) and /bin/sh (POSIX).
    py = sys.executable.replace("\\", "\\\\")
    return f'& "{sys.executable}" -c "import time; time.sleep({seconds}); print({marker!r})"' if sys.platform == "win32" else (
        f'"{py}" -c "import time; time.sleep({seconds}); print({marker!r})"'
    )


class CommandHandoffTests(unittest.TestCase):
    def test_incremental_output_is_replayable_and_preserves_unicode(self):
        job = command_runtime.Job("j", "c", "demo", Path("."), SimpleNamespace(returncode=1))
        data = "编译".encode()
        job.stdout.extend(data[:4])
        first = job.result()
        self.assertEqual(first.stdout_tail, "编")
        self.assertEqual(job.result(cursor=first.cursor).stdout_tail, "")
        job.stdout.extend(data[4:] + b"abc")
        job.stderr.extend(b"error")
        job.done.set()
        for _ in range(2):
            page = job.result(4, first.cursor)
            self.assertEqual((page.stdout_tail, page.stderr_tail), ("译a", "erro"))
            self.assertTrue(page.more_output)
            last = job.result(4, page.cursor)
            self.assertEqual((last.stdout_tail, last.stderr_tail), ("bc", "r"))
            self.assertFalse(last.more_output)
            self.assertEqual(last.state, "failed")
        with self.assertRaises(ValueError):
            job.result(cursor="999:0")

    def test_repeated_lines_and_retained_log_recovery(self):
        log = command_runtime.LogBuffer()
        data = b"building target\n" * 100 + b"error 1\nerror 2\n"
        log.extend(data)
        folded, pos, more = log.read(None, 8000, True, False)
        self.assertIn("99 more times", folded)
        self.assertTrue(folded.endswith("error 1\nerror 2\n"))
        self.assertFalse(more)
        self.assertEqual(log.read(0, 8000, True, True)[0], data.decode())
        log.extend(b"x" * (command_runtime.LOG_LIMIT + 3))
        self.assertEqual(len(log.data), command_runtime.LOG_LIMIT)
        self.assertEqual(log.read(pos, 4, True, False), ("[3 earlier bytes omitted]\nxxxx", pos + 7, True))

    def test_run_command_caps_foreground_wait_and_command_status_long_polls(self):
        async def scenario():
            with tempfile.TemporaryDirectory() as tmp:
                ctx = _ToolRegistrar(Path(tmp))
                command_runtime.register_commands(ctx)
                run_command = ctx.tools["run_command"]
                command_status = ctx.tools["command_status"]
                stop_command = ctx.tools["stop_command"]
                try:
                    with patch.object(command_runtime, "FOREGROUND_WAIT_CAP", 0.2):
                        t0 = time.monotonic()
                        # Request a large timeout_seconds; it must be clamped to FOREGROUND_WAIT_CAP.
                        first = await run_command(command=_sleep_cmd(1.2, "finished-ok"), timeout_seconds=300)
                        handoff_elapsed = time.monotonic() - t0

                    self.assertEqual(first.state, "running")
                    self.assertTrue(first.job_id)
                    self.assertLess(handoff_elapsed, 1.0)

                    # wait_seconds=0 returns immediately without blocking.
                    t1 = time.monotonic()
                    immediate = await command_status(job_id=first.job_id, wait_seconds=0)
                    self.assertEqual(immediate.state, "running")
                    self.assertLess(time.monotonic() - t1, 0.3)

                    # Short wait_seconds times out cleanly while job is still running.
                    t2 = time.monotonic()
                    partial = await command_status(job_id=first.job_id, wait_seconds=0.15)
                    self.assertEqual(partial.state, "running")
                    self.assertGreaterEqual(time.monotonic() - t2, 0.1)

                    # Sufficient wait_seconds wakes up as soon as the job exits.
                    t3 = time.monotonic()
                    final = await command_status(job_id=first.job_id, wait_seconds=5.0)
                    self.assertEqual(final.state, "succeeded")
                    self.assertEqual(final.exit_code, 0)
                    self.assertIn("finished-ok", final.stdout_tail)
                    self.assertLess(time.monotonic() - t3, 4.0)
                    unchanged = await command_status(first.job_id, cursor=final.cursor)
                    self.assertEqual((unchanged.stdout_tail, unchanged.stderr_tail), ("", ""))
                    replay = await command_status(first.job_id, raw=True, tail_bytes=64000)
                    self.assertIn("finished-ok", replay.stdout_tail)
                finally:
                    for cb in ctx.shutdown:
                        await cb()

        asyncio.run(scenario())

    def test_run_command_honors_smaller_timeout_than_cap(self):
        async def scenario():
            with tempfile.TemporaryDirectory() as tmp:
                ctx = _ToolRegistrar(Path(tmp))
                command_runtime.register_commands(ctx)
                run_command = ctx.tools["run_command"]
                stop_command = ctx.tools["stop_command"]
                try:
                    t0 = time.monotonic()
                    res = await run_command(command=_sleep_cmd(2.0), timeout_seconds=0.15)
                    elapsed = time.monotonic() - t0
                    self.assertEqual(res.state, "running")
                    self.assertLess(elapsed, 1.5)
                    stopped = await stop_command(job_id=res.job_id)
                    self.assertNotEqual(stopped.state, "running")
                finally:
                    for cb in ctx.shutdown:
                        await cb()

        asyncio.run(scenario())

    def test_server_instructions_include_command_status_polling_exception(self):
        text = server_instructions()
        self.assertIn("command_status(job_id, wait_seconds=35)", text)
        self.assertIn("background=true", text)
        self.assertIn("常驻服务", text)


if __name__ == "__main__":
    unittest.main()
