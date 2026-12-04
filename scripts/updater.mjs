/**
 * Antigravity Studio v2.9 — Zero-Dependency GitHub Update Checker & Dual-Mode Self-Updater
 *
 * Supports BOTH:
 *   1. Git Clone installations (`git fetch` + auto-stash + `git pull --ff-only`)
 *   2. Downloaded ZIP / Archive installations (pure Node.js HTTPS tarball download + gunzip + PAX/USTAR tar extraction, zero git/tar binary required!)
 */

import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import zlib from 'node:zlib';
import { execSync } from 'node:child_process';

export const DEFAULT_REPO_SLUG = 'ZF-BJ/antigravity-studio';
export const DEFAULT_BRANCH = 'main';

/**
 * Parses semver-like strings ("v2.9.0", "2.10.1-beta.1") and returns:
 *   1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareVersions(a, b) {
  const cleanA = String(a || '0.0.0').trim().replace(/^v/i, '');
  const cleanB = String(b || '0.0.0').trim().replace(/^v/i, '');
  const [coreA, preA] = cleanA.split('-', 2);
  const [coreB, preB] = cleanB.split('-', 2);

  const partsA = coreA.split('.').map((n) => parseInt(n, 10) || 0);
  const partsB = coreB.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(partsA.length, partsB.length, 3);

  for (let i = 0; i < len; i++) {
    const numA = partsA[i] || 0;
    const numB = partsB[i] || 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }

  // Stable release > pre-release with same core version (e.g. 2.9.0 > 2.9.0-beta.1)
  if (!preA && preB) return 1;
  if (preA && !preB) return -1;
  if (preA && preB && preA !== preB) return preA > preB ? 1 : -1;
  return 0;
}

/**
 * Resolves the GitHub "owner/repo" slug from explicit arg, env var, git remote, or package.json.
 */
export function resolveRepoSlug(studioDir, customRepo) {
  if (customRepo && /^[\w.-]+\/[\w.-]+$/.test(customRepo.trim())) {
    return customRepo.trim();
  }
  if (process.env.AGY_STUDIO_REPO && /^[\w.-]+\/[\w.-]+$/.test(process.env.AGY_STUDIO_REPO.trim())) {
    return process.env.AGY_STUDIO_REPO.trim();
  }

  if (studioDir) {
    // Try git remote origin URL first (supports forks automatically!)
    if (fs.existsSync(path.join(studioDir, '.git'))) {
      try {
        const remoteUrl = execSync('git remote get-url origin', {
          cwd: studioDir,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
        const m = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/i.exec(remoteUrl);
        if (m && m[1]) return m[1];
      } catch {
        // No origin configured yet — continue to package.json / default
      }
    }

    // Try package.json repository field
    const pkgPath = path.join(studioDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        const repoField = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url || '';
        const m = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/i.exec(repoField);
        if (m && m[1]) return m[1];
      } catch {}
    }
  }

  return DEFAULT_REPO_SLUG;
}

/**
 * Zero-dependency HTTPS GET with automatic redirect following & timeout.
 * Uses globalThis.fetch when available (respects system/env proxy in modern Node)
 * with seamless fallback to node:https.
 */
export async function fetchBuffer(url, { timeoutMs = 10000, headers = {} } = {}) {
  const mergedHeaders = {
    'User-Agent': 'Antigravity-Studio-Updater',
    Accept: 'application/vnd.github+json, application/json, */*',
    ...headers,
  };

  if (typeof globalThis.fetch === 'function') {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await globalThis.fetch(url, {
        headers: mergedHeaders,
        redirect: 'follow',
        signal: ctrl.signal,
      });
      const arrayBuf = await res.arrayBuffer();
      return {
        statusCode: res.status,
        buffer: Buffer.from(arrayBuf),
      };
    } catch (err) {
      // Fallback to node:https below if fetch fails
      void err;
    } finally {
      clearTimeout(timer);
    }
  }

  return new Promise((resolve, reject) => {
    const requestWithRedirects = (targetUrl, redirectsLeft) => {
      const req = https.get(targetUrl, { headers: mergedHeaders, timeout: timeoutMs }, (res) => {
        const code = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('重定向次数过多'));
            return;
          }
          const nextUrl = new URL(res.headers.location, targetUrl).toString();
          requestWithRedirects(nextUrl, redirectsLeft - 1);
          return;
        }

        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({ statusCode: code, buffer: Buffer.concat(chunks) });
        });
      });

      req.on('timeout', () => {
        req.destroy(new Error(`连接超时 (${timeoutMs}ms)`));
      });
      req.on('error', reject);
    };

    requestWithRedirects(url, 5);
  });
}

/**
 * Checks GitHub for the latest version of Antigravity Studio.
 * Tries GitHub REST Contents API first (better CDN reachability), then raw.githubusercontent.com.
 */
export async function checkRemoteUpdate({
  currentVersion,
  studioDir,
  repoSlug,
  branch = DEFAULT_BRANCH,
  timeoutMs = 8000,
} = {}) {
  const slug = resolveRepoSlug(studioDir, repoSlug);
  const repoUrl = `https://github.com/${slug}`;

  const endpoints = [
    {
      kind: 'github-api',
      url: `https://api.github.com/repos/${slug}/contents/package.json?ref=${encodeURIComponent(branch)}`,
    },
    {
      kind: 'github-raw',
      url: `https://raw.githubusercontent.com/${slug}/${encodeURIComponent(branch)}/package.json`,
    },
  ];

  let remotePkg = null;
  let saw404 = false;
  let lastError = null;

  for (const ep of endpoints) {
    try {
      const { statusCode, buffer } = await fetchBuffer(ep.url, { timeoutMs });
      if (statusCode === 404) {
        saw404 = true;
        continue;
      }
      if (statusCode < 200 || statusCode >= 300) {
        lastError = new Error(`HTTP ${statusCode}`);
        continue;
      }

      const rawText = buffer.toString('utf8');
      if (ep.kind === 'github-api') {
        const apiJson = JSON.parse(rawText);
        if (apiJson && apiJson.content) {
          const decoded = Buffer.from(String(apiJson.content).replace(/\s+/g, ''), 'base64').toString('utf8');
          remotePkg = JSON.parse(decoded);
          break;
        }
      } else {
        remotePkg = JSON.parse(rawText);
        break;
      }
    } catch (err) {
      lastError = err;
    }
  }

  if (!remotePkg || !remotePkg.version) {
    if (saw404) {
      return {
        ok: false,
        notPublishedYet: true,
        repoSlug: slug,
        repoUrl,
        currentVersion,
        message: `远程仓库 (${slug}) 尚未公开或尚未推送首个版本`,
      };
    }
    return {
      ok: false,
      notPublishedYet: false,
      repoSlug: slug,
      repoUrl,
      currentVersion,
      message: `无法连接 GitHub 检查更新：${lastError ? lastError.message : '未知网络错误'}`,
    };
  }

  const remoteVersion = String(remotePkg.version).trim();
  const hasUpdate = compareVersions(remoteVersion, currentVersion) > 0;

  // Optionally fetch latest commit summary (best-effort, non-fatal)
  let latestCommit = null;
  try {
    const commitRes = await fetchBuffer(
      `https://api.github.com/repos/${slug}/commits/${encodeURIComponent(branch)}`,
      { timeoutMs: 4000 }
    );
    if (commitRes.statusCode === 200) {
      const cJson = JSON.parse(commitRes.buffer.toString('utf8'));
      if (cJson && cJson.sha) {
        latestCommit = {
          sha: String(cJson.sha).slice(0, 7),
          date: cJson.commit?.committer?.date || null,
          summary: String(cJson.commit?.message || '').split(/\r?\n/)[0].slice(0, 100),
        };
      }
    }
  } catch {
    // Ignore commit metadata timeout
  }

  return {
    ok: true,
    hasUpdate,
    currentVersion,
    remoteVersion,
    latestCommit,
    repoSlug: slug,
    repoUrl,
  };
}

/**
 * Parses POSIX PAX extended header records ("<byteLen> <key>=<value>\n") with UTF-8 byte accuracy.
 */
export function parsePaxExtendedHeader(buf) {
  const attrs = {};
  let offset = 0;
  while (offset < buf.length) {
    let spacePos = -1;
    for (let i = offset; i < buf.length; i++) {
      if (buf[i] === 0x20) {
        spacePos = i;
        break;
      }
    }
    if (spacePos === -1) break;
    const recLen = parseInt(buf.subarray(offset, spacePos).toString('ascii'), 10);
    if (!recLen || recLen <= 0 || offset + recLen > buf.length) break;

    const recordBody = buf.subarray(spacePos + 1, offset + recLen - 1).toString('utf8');
    const eqIdx = recordBody.indexOf('=');
    if (eqIdx > 0) {
      attrs[recordBody.slice(0, eqIdx)] = recordBody.slice(eqIdx + 1);
    }
    offset += recLen;
  }
  return attrs;
}

function readNullTerminatedString(buf, start, end) {
  let stop = start;
  while (stop < end && buf[stop] !== 0) stop++;
  return buf.subarray(start, stop).toString('utf8');
}

/**
 * Pure Node.js POSIX USTAR + PAX + GNU LongLink `.tar` extractor.
 * Strips the single top-level GitHub archive prefix directory (`repo-main/`) and blocks path traversal.
 */
export function extractTarBuffer(tarBuf, destDir) {
  const resolvedDest = path.resolve(destDir);
  let offset = 0;
  let nextPaxAttrs = {};
  let nextGnuLongName = null;
  let extractedFiles = 0;

  while (offset + 512 <= tarBuf.length) {
    const header = tarBuf.subarray(offset, offset + 512);
    offset += 512;

    // Empty 512-byte block signals end of archive
    let allZero = true;
    for (let i = 0; i < 512; i++) {
      if (header[i] !== 0) {
        allZero = false;
        break;
      }
    }
    if (allZero) break;

    const nameRaw = readNullTerminatedString(header, 0, 100);
    const sizeOctal = readNullTerminatedString(header, 124, 136).trim();
    const size = sizeOctal ? parseInt(sizeOctal, 8) || 0 : 0;
    const typeFlag = header[156] === 0 ? '0' : String.fromCharCode(header[156]);
    const prefixRaw = readNullTerminatedString(header, 345, 500);

    const dataBuf = tarBuf.subarray(offset, offset + size);
    const paddedSize = Math.ceil(size / 512) * 512;
    offset += paddedSize;

    // Global PAX header (e.g. git commit sha comment) -> skip
    if (typeFlag === 'g') {
      continue;
    }
    // Per-entry PAX extended header (used by GitHub for UTF-8 Chinese filenames & long paths!)
    if (typeFlag === 'x') {
      nextPaxAttrs = parsePaxExtendedHeader(dataBuf);
      continue;
    }
    // GNU LongLink filename extension
    if (typeFlag === 'L') {
      nextGnuLongName = readNullTerminatedString(dataBuf, 0, dataBuf.length);
      continue;
    }

    let fullEntryPath =
      nextPaxAttrs.path ||
      nextGnuLongName ||
      (prefixRaw ? `${prefixRaw}/${nameRaw}` : nameRaw);

    nextPaxAttrs = {};
    nextGnuLongName = null;

    // Normalize slashes and strip leading "./" and GitHub's single top-level "<repo>-<ref>/" folder
    fullEntryPath = fullEntryPath.replace(/\\/g, '/').replace(/^\.\//, '');
    const slashIdx = fullEntryPath.indexOf('/');
    if (slashIdx === -1) continue;
    const relPath = fullEntryPath.slice(slashIdx + 1).replace(/^\/+/, '');
    if (!relPath || relPath === '.git' || relPath.startsWith('.git/')) continue;

    // Strict path-traversal protection
    const targetPath = path.resolve(resolvedDest, relPath);
    if (targetPath !== resolvedDest && !targetPath.startsWith(resolvedDest + path.sep)) {
      throw new Error(`拦截不安全的压缩包路径: ${relPath}`);
    }

    if (typeFlag === '5' || fullEntryPath.endsWith('/')) {
      fs.mkdirSync(targetPath, { recursive: true });
    } else if (typeFlag === '0' || typeFlag === '') {
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, dataBuf);
      if (process.platform !== 'win32' && (relPath.endsWith('.sh') || relPath.endsWith('.command') || relPath === 'cli.mjs')) {
        try {
          fs.chmodSync(targetPath, 0o755);
        } catch {}
      }
      extractedFiles++;
    }
  }

  return { extractedFiles };
}

/**
 * Updates the local `studioDir` source tree from GitHub:
 *   - Uses `git pull` if `.git` exists and `git` CLI is available
 *   - Otherwise downloads & extracts GitHub's `.tar.gz` archive using pure Node.js
 */
export async function downloadStudioUpdate({
  studioDir,
  repoSlug,
  branch = DEFAULT_BRANCH,
  timeoutMs = 25000,
} = {}) {
  const slug = resolveRepoSlug(studioDir, repoSlug);
  const gitUrl = `https://github.com/${slug}.git`;
  const hasDotGit = fs.existsSync(path.join(studioDir, '.git'));

  if (hasDotGit) {
    let gitAvailable = false;
    try {
      execSync('git --version', { stdio: 'ignore' });
      gitAvailable = true;
    } catch {}

    if (gitAvailable) {
      let stashed = false;
      try {
        // Ensure `origin` remote exists; if not, configure it automatically
        try {
          execSync('git remote get-url origin', { cwd: studioDir, stdio: 'ignore' });
        } catch {
          execSync(`git remote add origin ${gitUrl}`, { cwd: studioDir, stdio: 'ignore' });
        }

        const dirty = execSync('git status --porcelain', {
          cwd: studioDir,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();

        if (dirty) {
          execSync('git stash push -u -m "antigravity-studio-auto-update"', {
            cwd: studioDir,
            stdio: 'ignore',
          });
          stashed = true;
        }

        execSync(`git fetch origin ${branch}`, {
          cwd: studioDir,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        execSync(`git pull --ff-only origin ${branch}`, {
          cwd: studioDir,
          stdio: ['ignore', 'pipe', 'pipe'],
        });

        if (stashed) {
          try {
            execSync('git stash pop', { cwd: studioDir, stdio: 'ignore' });
          } catch {
            // Leave in git stash list if conflict occurs so user's custom edits are never lost
          }
        }

        const pkg = JSON.parse(fs.readFileSync(path.join(studioDir, 'package.json'), 'utf8'));
        return { method: 'git', updatedVersion: pkg.version, repoSlug: slug };
      } catch {
        // Fall through to pure-JS tarball updater if git pull fails (e.g. diverged history or shallow clone)
      }
    }
  }

  // Fallback / ZIP user path: Pure Node.js HTTPS tarball download + gunzip + tar extraction
  const tarUrls = [
    `https://codeload.github.com/${slug}/tar.gz/refs/heads/${encodeURIComponent(branch)}`,
    `https://api.github.com/repos/${slug}/tarball/${encodeURIComponent(branch)}`,
  ];

  let gzBuf = null;
  let lastErr = null;
  for (const url of tarUrls) {
    try {
      const res = await fetchBuffer(url, { timeoutMs });
      if (res.statusCode === 200 && res.buffer.length > 512) {
        gzBuf = res.buffer;
        break;
      }
      lastErr = new Error(`HTTP ${res.statusCode}`);
    } catch (err) {
      lastErr = err;
    }
  }

  if (!gzBuf) {
    throw new Error(`下载最新源码包失败：${lastErr ? lastErr.message : '网络不可达'}`);
  }

  const tarBuf = zlib.gunzipSync(gzBuf);
  const { extractedFiles } = extractTarBuffer(tarBuf, studioDir);
  if (extractedFiles < 5) {
    throw new Error('解压后的更新文件不完整，已中止覆盖');
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(studioDir, 'package.json'), 'utf8'));
  return { method: 'tarball', updatedVersion: pkg.version, extractedFiles, repoSlug: slug };
}
