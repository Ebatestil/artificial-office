export function withSimulationClosed(closeSimulation, execute) {
  return (...args) => {
    closeSimulation();
    return execute(...args);
  };
}
