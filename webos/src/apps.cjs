"use strict";
// Exact, case-sensitive launcher IDs only. The PIN screen and system surfaces
// must never be close targets. An appId is never a URI or a command line.
const YT = "youtube.leanback.v4", HOME = "com.homebrew.openlauncher", APP = "com.local.tvtimewatch";
// Community Home reports a normal, lockable card even when it is the TV's launcher.
// Its helper must never be selected, but it is not a stable Home foreground.
const COMMUNITY_HOME = "com.mbs.communityhome";
const homePackages = new Set([COMMUNITY_HOME, "com.mbs.communityhomehelper"]);
const community = id => typeof id === "string" && homePackages.has(id.toLowerCase());
const homes = new Set([HOME, COMMUNITY_HOME, "com.webos.app.home", "com.webos.app.launcher", "com.palm.app.launcher"]);
const isHome = id => homes.has(id);
const idOK = id => typeof id === "string" && id.length <= 64 && /^[a-zA-Z0-9][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*$/.test(id);
const eligible = id => idOK(id) && !isHome(id) && !community(id) && id.toLowerCase() !== APP &&
  !/^(?:none$|other$|system$|home$|launcher$|screensaver$|com\.(?:webos|palm|lge|lg|webosbrew|homebrew)(?:\.|$)|(?:org\.)?webos(?:\.|$))/i.test(id) &&
  !/(?:^|[.\-_])(?:screensaver|screen-saver|launcher|openlauncher)(?:[.\-_]|$)/i.test(id) &&
  !["io.github.xrogers.lgtvassist", "com.lginputmapper.app"].includes(id.toLowerCase());
const labelOK = text => typeof text === "string" && text.length > 0 && text.length <= 32 && text.trim() === text &&
  !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(text);
// Accept a previously persisted Community Home row only when decoding schema 2.
// Keep both copies byte-stable on read; omit these rows from the effective policy.
const validStoredApps = items => Array.isArray(items) && items.length <= 12 && items.every(a =>
  a && typeof a === "object" && Object.keys(a).sort().join() === "id,name,track" && (eligible(a.id) || community(a.id)) &&
  (a.name === a.id || labelOK(a.name)) && typeof a.track === "boolean") && new Set(items.map(a => a.id)).size === items.length;
const validApps = items => validStoredApps(items) && !items.some(a => community(a.id));
const defaults = Object.freeze([Object.freeze({id:YT, name:"YouTube", track:true})]);
const apps = state => state.apps?.filter(a => !community(a.id)) ?? defaults;
const managed = (state,id) => (state.apps ?? defaults).some(a => a.track && a.id === id) && eligible(id);
module.exports = {YT, HOME, APP, isHome, idOK, eligible, labelOK, validApps, validStoredApps, apps, managed};
