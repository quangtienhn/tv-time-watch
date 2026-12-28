"use strict";
// HA decodes the single frame before transmission. Here we check structure,
// dimensions and boundaries independently, keeping compressed data verbatim.
const fs = require("fs").promises, path = require("path"), crypto = require("crypto");
const MAX = 8 * 1024 * 1024;
const pngSignature = Buffer.from("89504e470d0a1a0a", "hex");
function check(ok) { if (!ok) throw Error("invalid"); }
function size(w, h) { check(w && h && w <= 4096 && h <= 4096 && w*h <= 8847360); }
const tag = (b, i) => b.toString("latin1", i, i+4);

function png(b) {
  const keep = [pngSignature];
  let image = false, count = 0;
  for (let p=8; p<b.length;) {
    const n=b.readUInt32BE(p), key=tag(b,p+4), end=p+n+12;
    check(++count <= 4096 && end <= b.length && (key === "IHDR") === (p === 8));
    if (key === "IHDR") { check(n === 13); size(b.readUInt32BE(p+8),b.readUInt32BE(p+12)); }
    if (key === "IDAT" && n) image = true;
    if (["IHDR","PLTE","tRNS","IDAT","IEND","gAMA","sRGB","cHRM"].includes(key)) keep.push(b.subarray(p,end));
    else check(/^[a-z][a-zA-Z]{3}$/.test(key) && !["acTL","fcTL","fdAT"].includes(key));
    if (key === "IEND") { check(image && n === 0 && end === b.length); return Buffer.concat(keep); }
    p = end;
  }
  throw Error("invalid");
}

function jpeg(b) {
  const keep=[b.subarray(0,2)];
  let frame=false, scan=false, count=0;
  for (let p=2; p<b.length;) {
    check(++count <= 4096 && b[p] === 255);
    while (b[p+1] === 255) p++;
    const marker=b[p+1];
    if (marker === 217) {
      check(scan && p+2 === b.length);
      return Buffer.concat([...keep,b.subarray(p)]);
    }
    const n=b.readUInt16BE(p+2), end=p+2+n;
    check(n>=2 && end<=b.length && marker>0 && (marker<208 || marker>217));
    if ([192,193,194].includes(marker)) {
      check(!frame && n>=8); size(b.readUInt16BE(p+7), b.readUInt16BE(p+5)); frame=true;
    }
    // Keep JFIF and Adobe colour transform. Discard EXIF, XMP, IPTC,
    // comments and other nonessential APP segments even between scans.
    if (marker!==254 && (marker<=224 || marker===238 || marker>239)) keep.push(b.subarray(p,end));
    p=end;
    if (marker!==218) continue;
    check(frame && n>=6); scan=true;
    for (;;) {
      p=b.indexOf(255,p); check(p>=0 && p+1<b.length);
      if (b[p+1]!==0 && (b[p+1]<208 || b[p+1]>215)) break;
      p+=2;
    }
    check(p>end); keep.push(b.subarray(end,p));
  }
  throw Error("invalid");
}

function webp(b) {
  check(b.readUInt32LE(4)+8 === b.length && tag(b,8)==="WEBP");
  const keep=[Buffer.from(b.subarray(0,12))];
  let frame=false, count=0;
  for (let p=12;p<b.length;) {
    const key=tag(b,p), n=b.readUInt32LE(p+4), end=p+8+n+(n&1);
    check(++count<=64 && end<=b.length);
    if (key==="VP8X") {
      check(p===12 && n===10 && !(b[p+8]&2));
      size(b.readUIntLE(p+12,3)+1,b.readUIntLE(p+15,3)+1);
      const chunk=Buffer.from(b.subarray(p,end));
      chunk[8]&=~0x0c; // EXIF + XMP
      keep.push(chunk);
    } else if (["VP8 ","VP8L","ALPH","ICCP"].includes(key)) {
      if (key==="VP8 " || key==="VP8L") {
        check(!frame); frame=true;
        if (key==="VP8 ") {
          check(n>10 && b.readUIntBE(p+11,3)===0x9d012a);
          size(b.readUInt16LE(p+14)&16383,b.readUInt16LE(p+16)&16383);
        } else {
          check(n>5 && b[p+8]===47);
          const packed=b.readUInt32LE(p+9);
          size((packed&16383)+1,((packed>>>14)&16383)+1);
        }
      }
      keep.push(b.subarray(p,end));
    } else check(key==="EXIF" || key==="XMP ");
    p=end;
  }
  check(frame);
  const result=Buffer.concat(keep); result.writeUInt32LE(result.length-8,4); return result;
}

function image(b) {
  check(Buffer.isBuffer(b) && b.length>12 && b.length<=MAX);
  if (b.subarray(0,8).equals(pngSignature)) return ["image/png",png(b)];
  if (b.readUInt16BE(0)===0xffd8) return ["image/jpeg",jpeg(b)];
  if (tag(b,0)==="RIFF") return ["image/webp",webp(b)];
  throw Error("invalid");
}
function file(dir, id) {
  if (id===undefined) return path.join(dir,"wallpaper.jpg"); // 1.2 manual installation
  check(typeof id==="string" && /^[a-f0-9]{24}$/.test(id));
  return path.join(dir,"wallpaper-"+id);
}
async function read(dir,id) {
  const name=file(dir,id), st=await fs.lstat(name);
  check(st.isFile() && st.nlink===1 && st.size<=MAX);
  return image(await fs.readFile(name));
}
async function store(dir,raw) {
  if (!raw.length) return null;
  const [,bytes]=image(raw), id=crypto.randomBytes(12).toString("hex");
  const fd=await fs.open(file(dir,id),"wx",0o600);
  try { await fd.writeFile(bytes); await fd.sync(); } finally { await fd.close(); }
  return id;
}
async function retire(dir,id) {
  if (id) await fs.unlink(file(dir,id)).catch(()=>{});
}
module.exports={MAX, image, read, store, retire};
