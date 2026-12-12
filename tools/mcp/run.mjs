// Shared launcher for project MCP servers: runs a pinned npm package via npx
// and forwards stdio. Works on macOS, Linux, Windows and in Claude Code cloud.
import { spawn } from 'node:child_process';

export function runPackage(pkg, args, extraEnv = {}) {
  const env = { ...process.env, ...extraEnv };
  // Node's fetch ignores HTTPS_PROXY unless this is set (Node >= 22.21).
  if (env.HTTPS_PROXY || env.https_proxy) env.NODE_USE_ENV_PROXY ??= '1';
  const child = spawn('npx', ['-y', pkg, ...args], {
    stdio: 'inherit',
    env,
    shell: process.platform === 'win32',
  });
  child.on('exit', (code, signal) => process.exit(signal ? 1 : code ?? 0));
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => child.kill(s));
}
