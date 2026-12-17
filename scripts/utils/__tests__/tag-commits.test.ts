/**
 * `localTagCommit` / `remoteTagCommit`: the commit a release tag points to, which the release
 * script compares with HEAD before pushing a tag. Resuming the 1.1.0 release failed because it
 * compared the annotated tag's object hash instead, so these run against real repositories: a
 * working repository and a bare "origin" it pushes its tags to.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// @ts-expect-error -- plain JS module without type declarations
import { localTagCommit, remoteTagCommit } from '../tag-commits.js';

// Keep the user's own git config (signing, hooks) out of the scratch repositories.
const gitEnv = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Release Test',
  GIT_AUTHOR_EMAIL: 'release-test@example.com',
  GIT_COMMITTER_NAME: 'Release Test',
  GIT_COMMITTER_EMAIL: 'release-test@example.com',
};

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' }).trim();
}

let tmp: string;
let repo: string;
let head: string;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tag-commits-'));
  const origin = path.join(tmp, 'origin.git');
  repo = path.join(tmp, 'repo');
  git(tmp, 'init', '--quiet', '--bare', origin);
  git(tmp, 'init', '--quiet', repo);
  git(repo, 'remote', 'add', 'origin', origin);
  git(repo, 'commit', '--quiet', '--allow-empty', '-m', 'Release vintasend-example@1.1.0');
  head = git(repo, 'rev-parse', 'HEAD');
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('an annotated tag, as the release script creates', () => {
  beforeEach(() => {
    git(repo, 'tag', '-a', 'v1.1.0', '-m', 'Release vintasend-example@1.1.0');
    git(repo, 'push', '--quiet', 'origin', 'refs/tags/v1.1.0');
  });

  it('resolves to the tagged commit, not the tag object', () => {
    const tagObject = git(repo, 'rev-parse', 'refs/tags/v1.1.0');
    expect(tagObject).not.toBe(head);

    expect(localTagCommit(repo, 'v1.1.0')).toBe(head);
    expect(remoteTagCommit(repo, 'v1.1.0')).toBe(head);
  });

  it('still reports a tag that is on another commit', () => {
    git(repo, 'commit', '--quiet', '--allow-empty', '-m', 'a later commit');

    expect(localTagCommit(repo, 'v1.1.0')).toBe(head);
    expect(remoteTagCommit(repo, 'v1.1.0')).toBe(head);
    expect(git(repo, 'rev-parse', 'HEAD')).not.toBe(head);
  });
});

it('resolves a lightweight tag to its commit', () => {
  git(repo, 'tag', 'v1.1.0');
  git(repo, 'push', '--quiet', 'origin', 'refs/tags/v1.1.0');

  expect(localTagCommit(repo, 'v1.1.0')).toBe(head);
  expect(remoteTagCommit(repo, 'v1.1.0')).toBe(head);
});

it('returns null for a tag that does not exist', () => {
  git(repo, 'tag', '-a', 'v1.0.2', '-m', 'an older release');
  git(repo, 'push', '--quiet', 'origin', 'refs/tags/v1.0.2');

  expect(localTagCommit(repo, 'v1.1.0')).toBeNull();
  expect(remoteTagCommit(repo, 'v1.1.0')).toBeNull();
});

it('returns null when the remote cannot be reached', () => {
  git(repo, 'remote', 'set-url', 'origin', path.join(tmp, 'missing.git'));

  expect(remoteTagCommit(repo, 'v1.1.0')).toBeNull();
});
