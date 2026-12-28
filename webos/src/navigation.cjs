"use strict";
const {APP, eligible, isHome, managed} = require("./apps.cjs");

// RAM only. The caller never supplies a destination. A cold return is allowed
// only for the matching confirmed close that actually requested the PIN UI.
function navigation(clock) {
  let current, previous, requested, target, generation = 0;
  function reset() {
    current = previous = requested = target = null;
    generation++;
  }
  function expect(id) {
    if (eligible(id)) requested = {id, closed:true, until:clock().ms + 7000};
  }
  function observe(row, ms) {
    const id = row.appId;
    if (row.source === "running" && row.ids) {
      if (previous && !row.ids.includes(previous.id)) previous = null;
      if (target && !target.closed && !row.ids.includes(target.id)) { target = null; generation++; }
      if (current === APP && !row.ids.includes(APP)) reset();
      return;
    }
    if (row.source === "events") {
      if (["stop","crash","close"].includes(row.event)) {
        if (id === APP) reset();
        if (previous?.id === id) previous = null;
        if (target?.id === id && !target.closed) { target = null; generation++; }
      }
      if (["foreground","launch","relaunch"].includes(row.event) && id !== APP && !isHome(id)) {
        requested = null;
        if (previous && id !== previous.id) previous = null;
        if (current === APP) { target = null; generation++; }
      }
      if (["background","suspend","suspended"].includes(row.event)) {
        if (id === APP) reset();
        else if (id === previous?.id) previous.until = Math.min(previous.until, ms+12000);
      }
      return;
    }
    if (!["foreground", "snapshot"].includes(row.source) || current === id) return;
    generation++;
    if (id === APP) {
      const from = requested?.until >= ms ? requested : previous;
      target = from?.until >= ms ? {...from, until:ms+120000} : null;
      previous = requested = null;
    } else {
      target = null;
      if (eligible(id)) {
        requested = null;
        previous = {id, closed:false, until:Infinity};
      } else if (isHome(id) || id === "none") {
        if (previous) previous.until = Math.min(previous.until,ms+12000);
      } else previous = requested = null;
    }
    current = id;
  }
  async function resume(bus, state, allowed) {
    const item = target;
    if (!item || item.consumed || !eligible(item.id)) return "unknown";
    // Keep the item observable while getters are pending, but consume its
    // single return attempt even if a getter fails or the request is cancelled.
    item.consumed = true;
    const ticket = ++generation;
    const valid = () => ticket === generation && current === APP && clock().ms < item.until && allowed() &&
      (!state.enabled || !state.locked) && (!item.closed || managed(state,item.id));
    try {
      if (!valid()) return "cancelled";
      const [installed, info] = await Promise.all([bus.installed(item.id), bus.info(item.id)]);
      if (!installed || info.id !== item.id) return "missing";
      if (!valid()) return "cancelled";
      const fresh = await bus.snapshot(false);
      if (!valid() || fresh.appId !== APP) return "cancelled";
      const resident = fresh.ids.includes(item.id);
      if (!resident && !item.closed) return "closed";
      // webOS Application Manager owns reactivation of an existing instance.
      // No process spawn, deep link, second launch, or retry on an uncertain reply.
      const response = await bus.launch(item.id);
      if (response.appId !== "none" && response.appId !== item.id) return "failed";
      return resident ? "reactivated" : "reopened";
    } catch { return "failed"; }
  }
  return {reset, expect, observe, resume};
}
module.exports = {navigation};
