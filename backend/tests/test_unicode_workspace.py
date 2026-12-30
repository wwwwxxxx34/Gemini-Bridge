import unicodedata
import unittest
from pathlib import Path

from gemini_bridge.cli import NAME as TASK_NAME
from gemini_bridge.workspace_admin import NAME as WORKSPACE_NAME, workspace_name


class UnicodeWorkspaceNameTests(unittest.TestCase):
    def test_workspace_name_preserves_unicode_and_normalizes_nfc(self):
        self.assertEqual(workspace_name(Path("/tmp/我的项目")), "我的项目")
        nfd = unicodedata.normalize("NFD", "カフェ-app")
        result = workspace_name(Path(f"/tmp/{nfd}"))
        self.assertEqual(result, unicodedata.normalize("NFC", "カフェ-app"))
        self.assertTrue(WORKSPACE_NAME.fullmatch(result))

    def test_workspace_name_strips_disallowed_symbols_and_rejects_bad_ids(self):
        self.assertEqual(workspace_name(Path("/tmp/我的 项目 (v1)")), "我的-项目-v1")
        for bad in ("", "has space", "../escape", "a/b", "a\\b", "bad\x00id", "proj.name"):
            self.assertIsNone(WORKSPACE_NAME.fullmatch(bad), msg=f"should reject {bad!r}")

    def test_task_name_stays_ascii(self):
        self.assertTrue(TASK_NAME.fullmatch("build_test-1"))
        self.assertIsNone(TASK_NAME.fullmatch("构建"))


if __name__ == "__main__":
    unittest.main()
