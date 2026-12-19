import tempfile
import unittest
from pathlib import Path


from gemini_bridge.control_store import Problem, Store



class IndependentPolicyTests(unittest.TestCase):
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

    def read(self, cid, project="demo"):
        with self.store.read_tx() as db:
            return self.store.policy(db, cid, project)

    def test_independent_connections_and_conflicting_initialization(self):
        policy = dict(connectionId="a", read="allow", write="allow", command="allow",
                      commandAllowPrefixes=[], delete="ask", push="ask", power="ask",
                      tasks={"build": "ask"}, plugins={"web": "ask"})
        self.store.save("demo", policy, 0, self.projects, {"web"}, commands=True)
        saved = self.read("a")
        self.assertEqual(self.read("b"), (0, {}))
        with self.assertRaises(Problem) as conflict:
            self.store.save("demo", dict(policy, command="deny"), 0, self.projects, {"web"}, commands=True)
        self.assertEqual(conflict.exception.code, "revision_conflict")
        self.assertEqual(self.read("a"), saved)
