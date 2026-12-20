"""Unit tests for global and per-workspace custom prompt settings."""

from pathlib import Path
import shutil
import unittest
import uuid

from gemini_bridge.native_host import dispatch
from gemini_bridge.settings import (
    MAX_CUSTOM_PROMPT_LENGTH,
    get_custom_prompts,
    prune_custom_prompts,
    resolve_custom_prompt,
    set_custom_prompt,
)


def _make_local_dir():
    base = Path(__file__).resolve().parent / f".tmp_custom_prompts_{uuid.uuid4().hex[:8]}"
    base.mkdir(parents=True, exist_ok=True)
    return base


class CustomPromptsTests(unittest.TestCase):
    def test_global_and_project_override_and_clear(self):
        directory = _make_local_dir()
        try:
            empty = get_custom_prompts(directory)
            self.assertEqual(empty, {"global": "", "projects": {}})

            after_global = set_custom_prompt(directory, "  全局说明\r\n第二行  ")
            self.assertEqual(after_global, {"global": "全局说明\n第二行", "projects": {}})
            self.assertEqual(resolve_custom_prompt(after_global, "proj-a"), "全局说明\n第二行")
            self.assertEqual(resolve_custom_prompt(after_global, None), "全局说明\n第二行")

            after_proj = set_custom_prompt(directory, "仅工作区 A", project_id="proj-a")
            self.assertEqual(after_proj["global"], "全局说明\n第二行")
            self.assertEqual(after_proj["projects"], {"proj-a": "仅工作区 A"})
            self.assertEqual(resolve_custom_prompt(after_proj, "proj-a"), "仅工作区 A")
            self.assertEqual(resolve_custom_prompt(after_proj, "proj-b"), "全局说明\n第二行")

            cleared_proj = set_custom_prompt(directory, "   \r\n  ", project_id="proj-a")
            self.assertEqual(cleared_proj["projects"], {})
            self.assertEqual(resolve_custom_prompt(cleared_proj, "proj-a"), "全局说明\n第二行")

            cleared_global = set_custom_prompt(directory, "")
            self.assertEqual(cleared_global, {"global": "", "projects": {}})
        finally:
            shutil.rmtree(directory, ignore_errors=True)

    def test_length_limit_and_invalid_inputs(self):
        directory = _make_local_dir()
        try:
            ok_text = "x" * MAX_CUSTOM_PROMPT_LENGTH
            saved = set_custom_prompt(directory, ok_text)
            self.assertEqual(len(saved["global"]), MAX_CUSTOM_PROMPT_LENGTH)

            with self.assertRaises(ValueError):
                set_custom_prompt(directory, "x" * (MAX_CUSTOM_PROMPT_LENGTH + 1))

            with self.assertRaises(ValueError):
                set_custom_prompt(directory, "hello", project_id="   ")
        finally:
            shutil.rmtree(directory, ignore_errors=True)

    def test_prune_removes_deleted_workspace_entries(self):
        directory = _make_local_dir()
        try:
            set_custom_prompt(directory, "keep global")
            set_custom_prompt(directory, "keep A", project_id="proj-a")
            set_custom_prompt(directory, "drop B", project_id="proj-b")

            pruned = prune_custom_prompts(directory, {"proj-a"})
            self.assertEqual(pruned, {"global": "keep global", "projects": {"proj-a": "keep A"}})
            self.assertEqual(get_custom_prompts(directory), pruned)

            pruned_all = prune_custom_prompts(directory, set())
            self.assertEqual(pruned_all, {"global": "keep global", "projects": {}})
        finally:
            shutil.rmtree(directory, ignore_errors=True)

    def test_native_host_set_custom_prompt_and_dashboard_expose(self):
        directory = _make_local_dir()
        try:
            res = dispatch(
                {"v": 1, "op": "prefs.setCustomPrompt", "text": "全局默认"},
                directory=directory,
            )
            self.assertTrue(res["ok"])
            self.assertEqual(res["data"]["customPrompts"]["global"], "全局默认")

            res_proj = dispatch(
                {"v": 1, "op": "prefs.setCustomPrompt", "text": "工作区 X", "projectId": "proj-x"},
                directory=directory,
            )
            self.assertTrue(res_proj["ok"])
            self.assertEqual(res_proj["data"]["customPrompts"]["projects"], {"proj-x": "工作区 X"})

            bad = dispatch(
                {"v": 1, "op": "prefs.setCustomPrompt", "text": "a" * (MAX_CUSTOM_PROMPT_LENGTH + 1)},
                directory=directory,
            )
            self.assertFalse(bad["ok"])
            self.assertEqual(bad["error"]["code"], "invalid_request")
        finally:
            shutil.rmtree(directory, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
