import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from gemini_bridge.control_store import Problem, Store
from gemini_bridge.native_host import dispatch


class TrustedGroupTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name)
        self.store = Store(self.directory / "control.sqlite3")
        self.links = {k: k for k in "abcd"}
        self.store.sync_links("live", self.links)
        self.projects = {key: {"root": str(self.directory / key), "tasks": {"build": {}}}
                         for key in ("demo", "private")}
        self.projects["disk"] = {"root": self.directory.anchor, "tasks": {}}
        self.config = dict(projects=self.projects, capabilities={"command": True},
                           plugins=[{"permissionKey": "web"}])
        self.store.register_catalog("live", self.config, self.links)
        self.selected = {"demo": self.projects["demo"]["root"]}

    def read(self, cid, project="demo"):
        with self.store.read_tx() as db:
            return self.store.policy(db, cid, project)

    def test_native_group_and_scoped_edits(self):
        with patch("gemini_bridge.native_host.health", return_value=("live", {})):
            reply = dispatch(dict(v=1, op="policy.group", members=list("abc"),
                                  projects=self.selected, revision=0), directory=self.directory)
        self.assertTrue(reply["ok"], reply)
        for cid in "abc":
            rev, policy = self.read(cid)
            self.assertEqual(rev, 1)
            self.assertEqual(policy, dict(connectionId=cid, read="allow", write="allow",
                command="allow", commandAllowPrefixes=[], delete="ask", push="ask", power="ask",
                tasks={"build": "ask"}, plugins={"web": "ask"}))
            self.assertEqual(self.read(cid, "private"), (0, {}))
        self.assertEqual(self.read("d"), (0, {}))
        # Simulate a persistent local card grant before an unrelated settings edit.
        with self.store.tx() as db:
            self.store.put_policy(db, "a", "demo", dict(policy, push="allow", tasks={"build": "allow"}, commandAllowPrefixes=["npm"]))
        revision, source = self.read("a")
        self.store.save("demo", dict(source, write="ask"), revision, self.projects, {"web"}, commands=True)
        self.assertEqual(self.read("b")[1]["write"], "ask")
        self.assertEqual(self.read("c")[1]["push"], "ask")
        self.assertEqual(self.read("c")[1]["tasks"]["build"], "ask")
        self.assertEqual(self.read("c")[1]["commandAllowPrefixes"], [])
        self.assertEqual(self.read("a")[1]["push"], "allow")
        self.assertEqual(self.read("d"), (0, {}))

    def test_new_workspace_initialization_preserves_concurrent_policy(self):
        self.store.configure_group("live", list("abc"), self.selected, 0)
        policy = dict(self.read("a")[1], connectionId="d", read="ask", write="ask", command="ask")
        self.store.save("demo", dict(policy, command="deny"), 0, self.projects, {"web"}, commands=True)
        saved = self.read("d")
        with self.assertRaises(Problem) as conflict:
            self.store.save("demo", policy, 0, self.projects, {"web"}, commands=True)
        self.assertEqual(conflict.exception.code, "revision_conflict")
        self.assertEqual(self.read("d"), saved)

    def test_new_projects_and_disband(self):
        self.store.configure_group("live", list("abc"), {}, 0)
        self.projects["added"] = dict(root=str(self.directory / "added"), tasks={})
        self.projects["drive"] = self.projects["disk"]
        self.store.register_catalog("live", self.config, self.links)
        self.assertEqual(self.read("b", "added")[1]["command"], "allow")
        self.assertEqual(self.read("b", "drive"), (0, {}))
        rev = self.store.dashboard("live")["trustedGroup"]["revision"]
        self.store.configure_group("live", [], {}, rev)
        self.assertEqual(self.read("b", "added")[1]["command"], "allow")
        self.assertEqual(self.store.dashboard("live")["trustedGroup"]["members"], [])

    def test_reject_invalid_selection_atomically(self):
        for members, projects, rev in [
            (["a", "a"], {}, 0), (["a", "z"], {}, 0), (list("abc"), self.selected, 1),
            (list("abc"), {"disk": self.directory.anchor}, 0),
            (list("abc"), {"demo": "stale"}, 0),
        ]:
            with self.assertRaises(Problem):
                self.store.configure_group("live", members, projects, rev)
        self.assertEqual(self.read("a"), (0, {}))
