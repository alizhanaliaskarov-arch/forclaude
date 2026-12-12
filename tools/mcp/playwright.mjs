// Playwright MCP (official, Microsoft): drive the game in a real browser.
import { existsSync } from 'node:fs';
import { runPackage } from './run.mjs';

const args = ['--isolated', '--timeout-action', '20000', '--output-dir', '.playwright-mcp'];
// Claude Code cloud containers ship Chromium here and block browser downloads.
const cloudChromium = '/opt/pw-browsers/chromium';
if (existsSync(cloudChromium)) {
  args.push('--headless', '--browser', 'chromium', '--executable-path', cloudChromium, '--no-sandbox');
}
runPackage('@playwright/mcp@0.0.87', args);
