import fs from 'node:fs';
import path from 'node:path';
const table = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc(data) { let n = 0xffffffff; for (const b of data) n = table[(n ^ b) & 255] ^ (n >>> 8); return (n ^ 0xffffffff) >>> 0; }
export function zipFolder(folder, target) {
  const names = fs.readdirSync(folder).filter(n => fs.statSync(path.join(folder, n)).isFile()).sort();
  const fd = fs.openSync(target, 'w'), central = []; let offset = 0;
  try {
    for (const name of names) {
      const data = fs.readFileSync(path.join(folder, name)), fname = Buffer.from(name);
      const sum = crc(data), local = Buffer.alloc(30), dir = Buffer.alloc(46);
      if (offset + data.length >= 0xffffffff) throw new Error('PNG ZIP exceeds 4GB. Frames remain in the renders folder.');
      local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6);
      local.writeUInt32LE(sum, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(fname.length, 26);
      fs.writeSync(fd, local); fs.writeSync(fd, fname); fs.writeSync(fd, data);
      dir.writeUInt32LE(0x02014b50); dir.writeUInt16LE(20, 4); dir.writeUInt16LE(20, 6); dir.writeUInt16LE(0x800, 8);
      dir.writeUInt32LE(sum, 16); dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(data.length, 24); dir.writeUInt16LE(fname.length, 28); dir.writeUInt32LE(offset, 42);
      central.push(dir, fname); offset += local.length + fname.length + data.length;
    }
    const cd = Buffer.concat(central), end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50); end.writeUInt16LE(names.length, 8); end.writeUInt16LE(names.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
    fs.writeSync(fd, cd); fs.writeSync(fd, end);
  } finally { fs.closeSync(fd); }
}
