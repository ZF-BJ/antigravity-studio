/**
 * Antigravity Studio — Zero-Dependency Pure Node.js ASAR Reader & Surgical Patcher
 * Spec-compliant Chromium Pickle 4-byte aligned header + SHA256 block integrity.
 */

import fs from 'node:fs';
import crypto from 'node:crypto';

const BLOCK_SIZE = 4 * 1024 * 1024; // 4 MiB standard Electron ASAR integrity block size

function align4(n) {
  return (n + 3) & ~3;
}

function computeIntegrity(buf) {
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  const blocks = [];
  if (buf.length === 0) {
    blocks.push(hash);
  } else {
    for (let offset = 0; offset < buf.length; offset += BLOCK_SIZE) {
      const slice = buf.subarray(offset, Math.min(offset + BLOCK_SIZE, buf.length));
      blocks.push(crypto.createHash('sha256').update(slice).digest('hex'));
    }
  }
  return {
    algorithm: 'SHA256',
    hash,
    blockSize: BLOCK_SIZE,
    blocks,
  };
}

export function readAsarHeader(asarPath) {
  const fd = fs.openSync(asarPath, 'r');
  try {
    const pre = Buffer.alloc(16);
    fs.readSync(fd, pre, 0, 16, 0);
    const headerBufSize = pre.readUInt32LE(4);
    const jsonSize = pre.readUInt32LE(12);
    const jsonBuf = Buffer.alloc(jsonSize);
    fs.readSync(fd, jsonBuf, 0, jsonSize, 16);
    const header = JSON.parse(jsonBuf.toString('utf8'));
    const dataOffset = 8 + headerBufSize;
    return { header, dataOffset };
  } finally {
    fs.closeSync(fd);
  }
}

function resolveNode(header, relPath) {
  const parts = relPath.replace(/\\/g, '/').split('/').filter(Boolean);
  let cur = header;
  for (const part of parts) {
    if (!cur || !cur.files || !Object.prototype.hasOwnProperty.call(cur.files, part)) {
      return null;
    }
    cur = cur.files[part];
  }
  return cur;
}

export function readFileFromAsar(asarPath, relPath) {
  const { header, dataOffset } = readAsarHeader(asarPath);
  const node = resolveNode(header, relPath);
  if (!node || node.files || node.unpacked || node.link) return null;
  const fd = fs.openSync(asarPath, 'r');
  try {
    const out = Buffer.alloc(node.size);
    fs.readSync(fd, out, 0, node.size, dataOffset + Number(node.offset));
    return out;
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Rebuilds `sourceAsarPath` into `targetAsarPath`, replacing only files present in `replacements`
 * (`Map<string, Buffer>` keyed by POSIX path like `'dist/preload.js'`).
 * Preserves all untouched files, unpacked flags, executable bits, symlinks, and integrity metadata.
 */
export function patchAsar(sourceAsarPath, targetAsarPath, replacements) {
  const { header: srcHeader, dataOffset: srcDataOffset } = readAsarHeader(sourceAsarPath);
  const newHeader = structuredClone(srcHeader);

  // Collect ordered list of packed file write operations
  const entries = [];
  let nextOffset = 0;

  function walk(node, prefix = '') {
    if (!node || !node.files) return;
    for (const [name, child] of Object.entries(node.files)) {
      const fullPath = prefix ? `${prefix}/${name}` : name;
      if (child.files) {
        walk(child, fullPath);
      } else if (child.unpacked || child.link !== undefined) {
        // Keep metadata untouched
      } else if (replacements.has(fullPath)) {
        const buf = replacements.get(fullPath);
        child.size = buf.length;
        child.offset = String(nextOffset);
        child.integrity = computeIntegrity(buf);
        entries.push({ type: 'buffer', buf });
        nextOffset += buf.length;
      } else {
        const origOffset = Number(child.offset);
        const origSize = child.size;
        child.offset = String(nextOffset);
        entries.push({ type: 'copy', srcOffset: srcDataOffset + origOffset, size: origSize });
        nextOffset += origSize;
      }
    }
  }

  walk(newHeader);

  const jsonBuf = Buffer.from(JSON.stringify(newHeader), 'utf8');
  const paddedJsonLen = align4(jsonBuf.length);
  const padLen = paddedJsonLen - jsonBuf.length;

  const headerPickle = Buffer.alloc(16 + paddedJsonLen);
  headerPickle.writeUInt32LE(4, 0);
  headerPickle.writeUInt32LE(8 + paddedJsonLen, 4);
  headerPickle.writeUInt32LE(4 + paddedJsonLen, 8);
  headerPickle.writeUInt32LE(jsonBuf.length, 12);
  jsonBuf.copy(headerPickle, 16);
  if (padLen > 0) {
    headerPickle.fill(0, 16 + jsonBuf.length, 16 + paddedJsonLen);
  }

  const srcFd = fs.openSync(sourceAsarPath, 'r');
  const dstFd = fs.openSync(targetAsarPath, 'w');
  const chunkBuf = Buffer.allocUnsafe(2 * 1024 * 1024);

  try {
    fs.writeSync(dstFd, headerPickle);
    for (const item of entries) {
      if (item.type === 'buffer') {
        fs.writeSync(dstFd, item.buf);
      } else {
        let remaining = item.size;
        let readPos = item.srcOffset;
        while (remaining > 0) {
          const toRead = Math.min(remaining, chunkBuf.length);
          const bytesRead = fs.readSync(srcFd, chunkBuf, 0, toRead, readPos);
          if (bytesRead <= 0) break;
          fs.writeSync(dstFd, chunkBuf, 0, bytesRead);
          readPos += bytesRead;
          remaining -= bytesRead;
        }
      }
    }
  } finally {
    fs.closeSync(srcFd);
    fs.closeSync(dstFd);
  }

  return {
    totalPackedBytes: nextOffset,
    headerBytes: headerPickle.length,
    replacedCount: replacements.size,
  };
}
