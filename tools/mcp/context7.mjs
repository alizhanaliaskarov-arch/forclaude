// Context7 MCP (official, Upstash): current docs for three.js, Vite and others.
// Key: set CONTEXT7_API_KEY locally (free at context7.com/dashboard). In Claude
// Code cloud the key is stored as an environment network secret and the proxy
// adds it to requests, so only a placeholder is passed here.
import { existsSync } from 'node:fs';
import { runPackage } from './run.mjs';

const env = {};
if (!process.env.CONTEXT7_API_KEY && existsSync('/root/.ccr/ca-bundle.crt')) {
  env.CONTEXT7_API_KEY = 'ctx7sk-placeholder-replaced-by-proxy';
}
runPackage('@upstash/context7-mcp@2.1.0', [], env);
