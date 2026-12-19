import base64
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from mcp.server.fastmcp import FastMCP

from gemini_bridge.files import add_file_tools


class AdaptiveReadTests(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        self.path = root / "example.txt"
        mcp = FastMCP("read fixture")
        add_file_tools(mcp, root, root / "state")
        self.read = mcp._tool_manager.get_tool("read_file").fn

    def test_first_page_boundary_and_manual_override(self):
        for size in (0, 16385, 32768, 32769, 51381):
            with self.subTest(size=size):
                self.path.write_bytes(b"x" * size)
                page = self.read(str(self.path))
                self.assertEqual(len(page["content"]), size if size <= 32768 else 16384)
                self.assertEqual(page["next_offset"], None if size <= 32768 else 16384)
        self.assertIsNone(self.read(str(self.path), max_bytes=65536)["next_offset"])
        self.assertEqual(self.read(str(self.path), offset=1, max_bytes=7)["next_offset"], 8)

    def test_full_read_and_explicit_limit(self):
        self.path.write_bytes(b"x" * 102400)
        page = self.read(str(self.path), full=True)
        self.assertEqual(len(page["content"]), 102400)
        self.assertEqual((page["total_bytes"], page["remaining_bytes"]), (102400, 0))
        self.assertIsNone(page["next_offset"])
        limited = self.read(str(self.path), offset=5, full=True, max_bytes=10)
        self.assertEqual((limited["next_offset"], limited["remaining_bytes"]), (15, 102385))
        self.assertEqual(self.read(str(self.path), offset=102401, full=True)["remaining_bytes"], 0)

    def test_full_read_caps_bytes_without_splitting_utf8(self):
        boundary = 1024 * 1024 - 1
        text = "a" * boundary + "中文"
        self.path.write_bytes(text.encode())
        page = self.read(str(self.path), full=True)
        self.assertEqual((page["next_offset"], page["remaining_bytes"]), (boundary, 6))
        last = self.read(str(self.path), offset=page["next_offset"], full=True)
        self.assertEqual(last["remaining_bytes"], 0)
        self.assertEqual(page["content"] + last["content"], text)

    def test_continuations_reassemble_split_utf8(self):
        text = "x" * 16383 + "中文🌱" * 9000
        self.path.write_bytes(text.encode())
        first = self.read(str(self.path))
        self.assertEqual(first["next_offset"], 16383)
        second = self.read(str(self.path), offset=first["next_offset"])
        self.assertEqual(second["next_offset"], 16383 + 65536)
        last = self.read(str(self.path), offset=second["next_offset"])
        self.assertIsNone(last["next_offset"])
        self.assertEqual(first["content"] + second["content"] + last["content"], text)

    def test_base64_stays_bounded(self):
        data = bytes(range(256)) * 200
        self.path.write_bytes(data)
        whole = self.read(str(self.path), encoding="base64", full=True)
        self.assertEqual(base64.b64decode(whole["content"]), data)
        self.assertEqual((whole["total_bytes"], whole["remaining_bytes"]), (len(data), 0))
        for offset in (0, 16384):
            result = self.read(str(self.path), offset=offset, encoding="base64")
            self.assertEqual(base64.b64decode(result["content"]), data[offset:offset + 16384])
            self.assertEqual(result["next_offset"], offset + 16384)
