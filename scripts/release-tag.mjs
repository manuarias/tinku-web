#!/usr/bin/env node
// Computes and creates the next semver tag from Conventional Commits since the last tag.
// Usage: node scripts/release-tag.mjs [--dry-run] [--version X.Y.Z]
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RANK = { patch: 1, minor: 2, major: 3 };

export function classifyCommit(subject, body = '') {
  const m = /^([a-zA-Z]+)(?:\([^)]*\))?(!)?:\s+\S/.exec(String(subject).trim());
  if (!m) return null;
  const type = m[1].toLowerCase();
  const breaking = !!m[2] || /BREAKING[ -]CHANGE:/.test(String(body));
  if (breaking) return 'major';
  if (type === 'feat') return 'minor';
  if (type === 'fix' || type === 'perf' || type === 'hotfix') return 'patch';
  return null;
}

export function nextRelease(lastTag, commits) {
  let bump = null;
  for (const c of commits) {
    const b = classifyCommit(c.subject, c.body);
    if (b && (!bump || RANK[b] > RANK[bump])) bump = b;
  }
  if (!bump) return null;
  const base = lastTag ? String(lastTag).replace(/^v/, '') : '0.0.0';
  const [major, minor, patch] = base.split('.').map(Number);
  const version = bump === 'major' ? `${major + 1}.0.0`
    : bump === 'minor' ? `${major}.${minor + 1}.0`
    : `${major}.${minor}.${patch + 1}`;
  return { bump, version };
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const versionIdx = args.indexOf('--version');
  const forced = versionIdx >= 0 ? args[versionIdx + 1] : null;
  if (versionIdx >= 0 && !forced) {
    console.error('Falta el valor de --version (formato X.Y.Z, por ejemplo 1.2.3).');
    process.exit(1);
  }
  if (forced !== null && !/^\d+\.\d+\.\d+$/.test(String(forced).replace(/^v/, ''))) {
    console.error(`Versión inválida: "${forced}". Usá el formato X.Y.Z (por ejemplo 1.2.3).`);
    process.exit(1);
  }

  let lastTag = null;
  try { lastTag = git(['describe', '--tags', '--abbrev=0']); } catch { /* no tags yet */ }
  const range = lastTag ? `${lastTag}..HEAD` : 'HEAD';
  const raw = git(['log', range, '--no-merges', '--format=%s%x1f%b%x1e']);
  const commits = raw.split('\x1e').map(s => s.trim()).filter(Boolean).map(entry => {
    const [subject, ...body] = entry.split('\x1f');
    return { subject, body: body.join('\x1f') };
  });

  const next = forced ? { bump: 'manual', version: String(forced).replace(/^v/, '') } : nextRelease(lastTag, commits);
  if (!next) {
    console.log('Sin cambios que ameriten release (no hay feat/fix/perf/breaking).');
    return;
  }
  const tag = `v${next.version}`;
  let exists = false;
  try { git(['rev-parse', '-q', '--verify', `refs/tags/${tag}`]); exists = true; } catch { /* new tag */ }
  if (exists) {
    console.log(`El tag ${tag} ya existe; nada que hacer.`);
    return;
  }
  console.log(`Release ${tag} (${next.bump}) desde ${lastTag ?? 'el inicio'}.`);
  if (dryRun) return;
  git(['tag', '-a', tag, '-m', `Release ${tag}`]);
  git(['push', 'origin', tag]);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `tag=${tag}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
