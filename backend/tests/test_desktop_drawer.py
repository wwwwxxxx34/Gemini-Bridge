import sys
import threading
import unittest
from unittest.mock import Mock, patch

from gemini_bridge.desktop_drawer import DrawerHost, drawer_rect
from gemini_bridge import drawer_motion as motion


class DesktopDrawerTest(unittest.TestCase):
    @unittest.skipUnless(sys.platform == "win32", "Windows drawer")
    def test_closing_tracks_the_latest_dot_while_the_chip_grows(self):
        from PIL import Image

        card = Image.new("RGBa", (504, 280), "white")
        taskbar = Mock(dot_center=(614, 934))
        frames = []

        def paint(layer, image, pos):
            frames.append((image.size, pos))
            taskbar.dot_center = (540, 934)

        with (
            patch.object(motion, "capture_ready", return_value=card),
            patch.object(motion, "paint_layer", side_effect=paint),
            patch.object(motion.time, "perf_counter", side_effect=[0, 0.15, 0.31]),
            patch.object(motion.ctypes.windll.dwmapi, "DwmFlush"),
            patch("win32gui.GetWindowRect", return_value=(393, 620, 897, 900)),
            patch("win32gui.CreateWindowEx"),
            patch("win32gui.ShowWindow"),
            patch("win32gui.DestroyWindow"),
        ):
            motion.animate(Mock(), (600, 920, 690, 948), taskbar, False)
        self.assertEqual(frames[0], (card.size, (393, 620)))
        self.assertEqual(frames[-1], ((1, 1), (540, 934)))

    @unittest.skipUnless(sys.platform == "win32", "Windows notification animation")
    def test_notification_returns_to_original_slot_without_touching_taskbar(self):
        from PIL import Image
        from gemini_bridge.desktop_notifications import Transfer

        source = Transfer(Image.new("RGBa", (744, 296), "white"), (1100, 550), 2)
        card = Image.new("RGBa", (1008, 480), "white")
        taskbar = Mock(dot_center=(10, 10), handoff=None)
        with (
            patch.object(motion, "capture_ready", return_value=card),
            patch.object(motion, "paint_layer") as paint,
            patch.object(motion.time, "perf_counter", side_effect=[0, .18, .36, 1, 1.18, 1.36]),
            patch.object(motion.ctypes.windll.dwmapi, "DwmFlush"),
            patch("win32gui.GetWindowRect", return_value=(812, 342, 1820, 822)),
            patch("win32gui.CreateWindowEx"),
            patch("win32gui.ShowWindow"),
            patch("win32gui.DestroyWindow"),
            patch.object(motion, "opacity"),
        ):
            for opening in (True, False):
                motion.animate(Mock(), source.rect, taskbar, opening, source=source)
        frames = [call.args[1:] for call in paint.call_args_list]
        self.assertEqual(frames[0], (source.frame, source.pos))
        self.assertEqual(frames[2], frames[3])
        self.assertEqual(frames[-1][1], source.pos)
        self.assertEqual(frames[-1][0].size, source.frame.size)
        self.assertIsNone(frames[-1][0].getbbox())
        self.assertTrue(source.ready.is_set())

    @unittest.skipUnless(sys.platform == "win32", "Windows hit testing")
    def test_outside_click_excludes_notification_and_own_controls(self):
        import os

        host = DrawerHost(threading.Event())
        host.hwnd = 1
        host.taskbar = Mock()
        with (
            patch("win32gui.IsWindowVisible", return_value=True),
            patch("win32gui.GetWindowRect", return_value=(-500, 80, -30, 600)),
            patch("win32gui.WindowFromPoint", return_value=2),
            patch("win32process.GetWindowThreadProcessId", return_value=(1, os.getpid())) as process,
        ):
            host.request(owner="taskbar")
            host.outside_press((30, 30))
            self.assertEqual(host.owner, "taskbar")
            process.return_value = (1, 0)
            host.outside_press((-450, 90))
            self.assertEqual(host.owner, "taskbar")
            host.outside_press((30, 30))
            self.assertIsNone(host.owner)
            host.request(owner="island")
            host.outside_press((30, 30))
            self.assertIsNone(host.owner)
            for tab in ("setup", "name:a", "approval:b"):
                host.request(tab, owner="notification")
                host.outside_press((30, 30))
                self.assertEqual(host.owner, "notification")

    def test_origin_survives_until_close_and_cannot_clear_a_new_request(self):
        host = DrawerHost(threading.Event())
        host.taskbar = Mock()
        origin = Mock(return_value=(80, 120))
        host.request(owner="island", origin=origin)
        host.window = Mock()
        with patch("gemini_bridge.desktop_drawer.threading.Thread"):
            host.dismiss()
            self.assertIs(host.origin, origin)
            host._finish_close()
            self.assertIsNone(host.origin)
            host.request(owner="island", origin=origin)
            host._finish_close()
            self.assertIs(host.origin, origin)
            self.assertTrue(host.taskbar.pinned)

    @unittest.skipUnless(sys.platform == "win32", "Windows drawer")
    def test_expansion_keeps_the_visible_frame_and_grows_up(self):
        from PIL import Image

        small = (Image.new("RGBa", (300, 130), "white"), (250, 670))
        large = Image.new("RGBa", (500, 400), "white")
        target = (150, 400)
        self.assertEqual(motion.expand(small, large, target, 0), small)
        for progress in (0.2, 0.45, 0.8):
            image, (x, y) = motion.expand(small, large, target, progress)
            self.assertLess(y, 670)
            self.assertAlmostEqual(x + image.width / 2, 400, delta=1)
            self.assertEqual(y + image.height, 800)
        self.assertEqual(motion.expand(small, large, target, 1), (large, target))

    @unittest.skipUnless(sys.platform == "win32", "Windows drawer")
    def test_opacity_preserves_tool_window_style(self):
        import win32con as c

        window = Mock()
        window.native.Handle.ToInt64.return_value = 7
        initial = c.WS_EX_APPWINDOW | c.WS_EX_TOPMOST
        expected = c.WS_EX_TOOLWINDOW | c.WS_EX_LAYERED | c.WS_EX_TOPMOST
        with (
            patch("win32gui.GetWindowLong", side_effect=[initial, expected]),
            patch("win32gui.SetWindowLong") as style,
            patch("win32gui.SetLayeredWindowAttributes") as alpha,
        ):
            motion.opacity(window, 0)
            alpha.assert_called_with(7, 0, 0, c.LWA_ALPHA)
            motion.opacity(window, 1)
            alpha.assert_called_with(7, 0, 255, c.LWA_ALPHA)
            style.assert_called_once_with(7, c.GWL_EXSTYLE, expected)

    @patch.object(motion.time, "sleep")
    @patch.object(motion.time, "perf_counter", return_value=0)
    def test_waits_for_first_composited_frame(self, clock, sleep):
        frame = object()
        with patch.object(motion, "capture", side_effect=[None, OSError(), None, frame]) as capture:
            self.assertIs(motion.capture_ready(Mock(), True), frame)
        self.assertEqual(capture.call_count, 4)

    @patch.object(motion.time, "sleep")
    @patch.object(motion.time, "perf_counter", side_effect=[0, 1])
    def test_blank_capture_has_a_deadline(self, clock, sleep):
        with patch.object(motion, "capture", return_value=None) as capture:
            self.assertIsNone(motion.capture_ready(Mock(), True))
        capture.assert_called_once()

    def test_cancel_before_webview_is_ready(self):
        host = DrawerHost(threading.Event())
        host.taskbar = Mock()
        host.request(owner="taskbar", toggle=True)
        self.assertTrue(host.wake.is_set())
        self.assertTrue(host.taskbar.pinned)
        host.request(owner="taskbar", toggle=True)
        host.window = Mock()
        host.present()
        self.assertFalse(host.taskbar.pinned)
        host.window.show.assert_not_called()

    def test_grows_away_from_taskbar_at_double_scale(self):
        work = (0, 0, 3840, 2064)
        for height in (110, 155, 200, 650):
            x, y, width, h = drawer_rect(work, (3136, 2084, 3316, 2140), 2, height)
            self.assertEqual(x + width // 2, 3226)
            self.assertEqual(y + h, 2048)
            self.assertEqual(h, height * 2)

    def test_top_taskbar_on_left_monitor(self):
        rect = drawer_rect((-1280, 48, 0, 720), (-100, 10, -10, 38), 1, 400)
        self.assertEqual(rect, (-512, 56, 504, 400))

    @unittest.skipUnless(sys.platform == "win32", "Windows drawer")
    def test_apply_rect_disables_dwm_nc_frame_on_win10_fallback(self):
        host = DrawerHost(threading.Event())
        attrs = []

        def fake_set_attr(_hwnd, attr, _ptr, _size):
            attrs.append(attr)
            return -1 if attr == 33 else 0

        fake_dwm = Mock()
        fake_dwm.DwmSetWindowAttribute = fake_set_attr
        with (
            patch("win32gui.SetWindowPos"),
            patch("gemini_bridge.desktop_drawer.ctypes.windll.dwmapi", fake_dwm),
            patch("gemini_bridge.desktop_drawer.round_window", return_value=True) as round_mock,
        ):
            host._apply_rect(99, (10, 20, 504, 240), 1.0)
        self.assertEqual(attrs, [33, 2, 3])
        round_mock.assert_called_once_with(99, 504, 240, 10)

    def test_fit_skips_duplicate_rect_and_restores_pm_v2_dpi(self):
        import ctypes
        import sys
        import types
        from gemini_bridge.desktop_drawer import _pm_v2_dpi

        calls = []
        fake_user32 = Mock()
        fake_user32.GetDpiForWindow.return_value = 120
        fake_user32.SetThreadDpiAwarenessContext.side_effect = lambda ctx: (calls.append(ctx.value), ctypes.c_void_p(-2))[1]
        fake_dll = types.SimpleNamespace(user32=fake_user32)

        with (
            patch("gemini_bridge.desktop_drawer.sys.platform", "win32"),
            patch("ctypes.windll", fake_dll, create=True),
        ):
            with _pm_v2_dpi():
                pass
        self.assertEqual(
            fake_user32.SetThreadDpiAwarenessContext.argtypes, (ctypes.c_void_p,)
        )
        self.assertEqual(
            fake_user32.SetThreadDpiAwarenessContext.restype, ctypes.c_void_p
        )
        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[0], ctypes.c_void_p(-4).value)
        self.assertEqual(calls[1], ctypes.c_void_p(-2).value)

        fake_gui = types.ModuleType("win32gui")
        fake_gui.FindWindow = lambda *_: 0
        fake_gui.IsWindowVisible = lambda *_: True
        fake_gui.SetWindowPos = Mock()
        fake_api = types.ModuleType("win32api")
        fake_api.MonitorFromPoint = lambda *_: 1
        fake_api.GetMonitorInfo = lambda *_: {"Work": (0, 0, 1920, 1040)}
        fake_con = types.ModuleType("win32con")
        fake_con.MONITOR_DEFAULTTONEAREST = 2
        fake_con.HWND_TOPMOST = -1
        fake_con.SWP_NOACTIVATE = 16

        host = DrawerHost(Mock())
        host.taskbar = Mock()
        host.hwnd = 10
        host.owner = "taskbar"
        host.anchor = (1600, 1000, 1700, 1040)
        host._on_ui = lambda fn: fn()
        with (
            patch.dict(sys.modules, {"win32gui": fake_gui, "win32api": fake_api, "win32con": fake_con}),
            patch("gemini_bridge.desktop_drawer.round_window", return_value=True),
            patch("gemini_bridge.desktop_drawer.sys.platform", "win32"),
            patch("ctypes.windll", fake_dll, create=True),
        ):
            host.fit(320)
            host.fit(320)
        fake_gui.SetWindowPos.assert_called_once()
        host.owner = None
        host._finish_close()
        self.assertIsNone(host._last_rect)
