"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");

// This TV can restore the kernel boot_id while resetting uptime and clearing
// /tmp. A fresh runtime directory therefore requires a trusted time snapshot.
// Keep the same marker across watcher restarts within that runtime.
function bootKey(runtime, kernelId) {
  const file = path.join(runtime, "boot-marker");
  fs.mkdirSync(runtime, {recursive:true, mode:0o700});
  function check(st, directory) {
    if (!(directory ? st.isDirectory() : st.isFile() && st.nlink === 1 && st.size === 32) ||
        (process.platform === "linux" && (st.uid !== process.getuid() || (st.mode & 0o077))))
      throw Error("non-private clock marker");
  }
  check(fs.lstatSync(runtime), true);
  if (fs.realpathSync(runtime) !== runtime) throw Error("clock location");
  try {
    fs.writeFileSync(file, crypto.randomBytes(32), {flag:"wx", mode:0o600});
  } catch (e) { if (e.code !== "EEXIST") throw e; }
  check(fs.lstatSync(file), false);
  return crypto.createHash("sha256").update(kernelId).update(fs.readFileSync(file)).digest("hex");
}
module.exports = {bootKey};
