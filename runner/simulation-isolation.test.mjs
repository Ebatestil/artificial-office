import assert from "node:assert/strict";
import test from "node:test";
import { withSimulationClosed } from "../src/lib/agents/with-simulation-closed.mjs";

test("real execution closes simulation before invoking the runner", async () => {
  let simulationOpen = true;
  let simulatedEvents = ["simulation event"];
  let received;
  const execute = withSimulationClosed(() => {
    simulationOpen = false;
    simulatedEvents = [];
  }, async (...args) => {
    assert.equal(simulationOpen, false);
    assert.deepEqual(simulatedEvents, []);
    received = args;
    return "started";
  });

  assert.equal(await execute("objective", ["agent"]), "started");
  assert.deepEqual(received, ["objective", ["agent"]]);
});

test("a simulation shutdown failure prevents real execution", () => {
  let executed = false;
  const execute = withSimulationClosed(() => {
    throw new Error("simulation could not stop");
  }, () => {
    executed = true;
  });

  assert.throws(execute, /simulation could not stop/);
  assert.equal(executed, false);
});
