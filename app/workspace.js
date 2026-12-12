// Activation is permanent. An owner's current view is independent of activation.
export function workspace(config, isOwner, requested) {
  const sample = isOwner && (!config.live || requested === "demo");
  return {
    sample,
    ns: sample ? "demo" : "live",
    company:
      sample && config.live
        ? config.demoCompany || "FieldDesk"
        : config.company,
  };
}
export function workspaceUrl(sample, params = {}) {
  return (
    "/api/desk?" +
    new URLSearchParams({ mode: sample ? "demo" : "live", ...params })
  );
}
