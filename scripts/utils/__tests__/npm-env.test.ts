/**
 * `npmInstallEnv`: the environment the release scripts give a nested `npm install`. Under
 * `npm run`, an `allow-scripts` setting from ~/.npmrc reaches the nested npm as
 * `npm_config_allow_scripts`, which it refuses (EALLOWSCRIPTS); the 1.0.0 release stopped there.
 */
import { describe, expect, it } from 'vitest';

// @ts-expect-error -- plain JS module without type declarations
import { npmInstallEnv } from '../npm-env.js';

describe('npmInstallEnv', () => {
  it('drops allow-scripts in every spelling npm exports it', () => {
    const env = npmInstallEnv({
      npm_config_allow_scripts: '["esbuild"]',
      NPM_CONFIG_ALLOW_SCRIPTS: '["esbuild"]',
      'npm_config_allow-scripts': '["esbuild"]',
    });

    expect(env).toEqual({});
  });

  it('keeps every other variable, npm settings included', () => {
    const input = {
      PATH: '/usr/bin',
      HOME: '/home/release',
      npm_config_registry: 'https://registry.npmjs.org/',
      npm_config_ignore_scripts: 'true',
      allow_scripts: 'not an npm setting',
    };

    expect(npmInstallEnv(input)).toEqual(input);
  });

  it('does not change the environment it was given', () => {
    const input = { npm_config_allow_scripts: '["esbuild"]', PATH: '/usr/bin' };

    npmInstallEnv(input);

    expect(input).toEqual({ npm_config_allow_scripts: '["esbuild"]', PATH: '/usr/bin' });
  });
});
