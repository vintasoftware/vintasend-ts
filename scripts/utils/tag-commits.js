import { execFileSync } from 'node:child_process';

/**
 * The commit a tag points to, locally and on a remote.
 *
 * The release tags are annotated (`git tag -a`), so the tag ref names a tag object, not the
 * commit. Comparing that object's hash with HEAD reports every existing release tag as being
 * on the wrong commit, which is how resuming the 1.1.0 release failed. These lookups return
 * the commit itself, and work the same for lightweight tags.
 */

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

/** The commit the local tag points to, or `null` when there is no such tag. */
function localTagCommit(dir, tag) {
  try {
    return git(['rev-parse', '--quiet', '--verify', `refs/tags/${tag}^{commit}`], dir) || null;
  } catch {
    return null;
  }
}

/**
 * The commit the tag points to on `remote`, or `null` when the remote has no such tag or
 * cannot be reached.
 *
 * `ls-remote` lists an annotated tag twice: the tag object under `refs/tags/<tag>`, and the
 * commit it points to under `refs/tags/<tag>^{}`. A lightweight tag has only the first line,
 * which is already the commit.
 */
function remoteTagCommit(dir, tag, remote = 'origin') {
  let output;
  try {
    output = git(['ls-remote', '--tags', remote, `refs/tags/${tag}`, `refs/tags/${tag}^{}`], dir);
  } catch {
    return null;
  }

  const shaByRef = new Map(
    output
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [sha, ref] = line.split(/\s+/);
        return [ref, sha];
      }),
  );
  return shaByRef.get(`refs/tags/${tag}^{}`) ?? shaByRef.get(`refs/tags/${tag}`) ?? null;
}

export { localTagCommit, remoteTagCommit };
