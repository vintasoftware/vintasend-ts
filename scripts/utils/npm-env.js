/**
 * Environment for an `npm install` the release scripts start themselves.
 *
 * Under `npm run`, npm exports every configured setting to the script as an
 * `npm_config_*` variable, and a nested npm reads those back as if they had
 * been passed on its command line. `allow-scripts` is accepted in a user's
 * `~/.npmrc` but refused as a flag of a project install ("--allow-scripts is
 * not allowed in project-scoped installs", EALLOWSCRIPTS), so a script started
 * through `npm run` cannot install anything for someone who sets it. The
 * nested npm still reads `~/.npmrc` itself, so dropping the variable changes
 * nothing else.
 */

/** Settings that a nested project install refuses when they arrive from the environment. */
const REFUSED_SETTINGS = new Set(['allow_scripts']);

/**
 * A copy of `env` without the `npm_config_*` variables a nested `npm install` refuses.
 *
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {NodeJS.ProcessEnv}
 */
export function npmInstallEnv(env = process.env) {
  const result = {};
  for (const [key, value] of Object.entries(env)) {
    const match = /^npm_config_(.+)$/i.exec(key);
    if (match && REFUSED_SETTINGS.has(match[1].toLowerCase().replace(/-/g, '_'))) continue;
    result[key] = value;
  }
  return result;
}
