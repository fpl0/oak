// electron-builder afterPack hook: copy the staged runtime into Oak.app/Contents/Resources/oak before
// signing. extraResources would drop node_modules (and bun's workspace symlinks), so rsync it as-is.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { verifyRuntime } = require("./verify-runtime.cjs");

const MH_MAGIC_64_LE = 0xfeedfacf;
const CPU_TYPE_ARM64 = 0x0100000c;
const FAT_MAGIC_BE = 0xcafebabe;
const FAT_MAGIC_64_BE = 0xcafebabf;
const FAT_CIGAM_BE = 0xbebafeca;
const FAT_CIGAM_64_BE = 0xbfbafeca;

function verifyBun(bunPath, platform = process.platform) {
  let stat;
  try {
    stat = fs.statSync(bunPath);
  } catch (err) {
    throw new Error(`Missing bundled Bun binary: ${bunPath} (${err.message})`);
  }
  if (!stat.isFile()) throw new Error(`Bundled Bun path is not a regular file: ${bunPath}`);
  if ((stat.mode & 0o111) === 0) throw new Error(`Bundled Bun binary is not executable: ${bunPath}`);
  if (platform !== "darwin") return;

  const fd = fs.openSync(bunPath, "r");
  try {
    const header = Buffer.alloc(8);
    if (fs.readSync(fd, header, 0, 8, 0) < 8)
      throw new Error(`Invalid bundled Bun binary (too small for Mach-O header): ${bunPath}`);
    const magicLE = header.readUInt32LE(0);
    const magicBE = header.readUInt32BE(0);

    if (magicLE === MH_MAGIC_64_LE) {
      const cpuType = header.readUInt32LE(4);
      if (cpuType !== CPU_TYPE_ARM64)
        throw new Error(
          `Bundled Bun binary has unexpected Mach-O cputype 0x${cpuType.toString(16)} (expected arm64): ${bunPath}`,
        );
      return;
    }

    const isFat =
      magicBE === FAT_MAGIC_BE ||
      magicBE === FAT_MAGIC_64_BE ||
      magicBE === FAT_CIGAM_BE ||
      magicBE === FAT_CIGAM_64_BE;
    if (isFat) {
      const isLE = magicBE === FAT_CIGAM_BE || magicBE === FAT_CIGAM_64_BE;
      const is64 = magicBE === FAT_MAGIC_64_BE || magicBE === FAT_CIGAM_64_BE;
      const count = isLE ? header.readUInt32LE(4) : header.readUInt32BE(4);
      const entrySize = is64 ? 32 : 20;
      if (count < 1 || count > 32)
        throw new Error(`Invalid universal Mach-O slice count (${count}) in bundled Bun binary: ${bunPath}`);
      const table = Buffer.alloc(count * entrySize);
      if (fs.readSync(fd, table, 0, table.length, 8) < table.length)
        throw new Error(`Truncated universal Mach-O header in bundled Bun binary: ${bunPath}`);
      let hasArm64 = false;
      for (let i = 0; i < count; i++) {
        const cpuType = isLE ? table.readUInt32LE(i * entrySize) : table.readUInt32BE(i * entrySize);
        if (cpuType === CPU_TYPE_ARM64) {
          hasArm64 = true;
          break;
        }
      }
      if (!hasArm64)
        throw new Error(`Universal bundled Bun binary does not contain an arm64 slice: ${bunPath}`);
      return;
    }

    throw new Error(`Bundled Bun binary is not a macOS Mach-O executable: ${bunPath}`);
  } finally {
    fs.closeSync(fd);
  }
}

exports.verifyBun = verifyBun;
exports.default = async function afterPack(ctx) {
  const app = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`);
  const dest = path.join(app, "Contents", "Resources", "oak");
  const bun = path.join(app, "Contents", "Resources", "bin", "bun");
  const src = path.join(__dirname, "..", "stage", "oak");
  execFileSync("rsync", ["-a", "--delete", `${src}/`, `${dest}/`], { stdio: "inherit" });
  verifyRuntime(dest);
  verifyBun(bun);
};
