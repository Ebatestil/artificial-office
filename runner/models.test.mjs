import test from "node:test";
import assert from "node:assert/strict";
import { listedModels } from "./models.mjs";

test("model list shows only locally selectable Codex models in display order", () => {
  const models = listedModels({ models: [
    { slug: "hidden", display_name: "Hidden", visibility: "hide", supported_in_api: true, priority: 1 },
    { slug: "later", display_name: "Later", visibility: "list", supported_in_api: true, priority: 3 },
    { slug: "unsupported", visibility: "list", supported_in_api: false, priority: 0 },
    { slug: "first", display_name: "First", visibility: "list", supported_in_api: true, priority: 2 },
  ] });
  assert.deepEqual(models, [{ id: "first", name: "First" }, { id: "later", name: "Later" }]);
});
