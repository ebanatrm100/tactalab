import { spawn } from 'node:child_process';

const api = spawn('npm', ['run', 'dev:api'], { stdio: 'inherit', shell: true });
const web = spawn('npm', ['run', 'dev'], { stdio: 'inherit', shell: true });

let exiting = false;
function shutdown(code = 0) {
  if (exiting) return;
  exiting = true;
  try { api.kill(); } catch { /* ignore */ }
  try { web.kill(); } catch { /* ignore */ }
  process.exit(code);
}

api.on('exit', (code) => {
  if (!exiting) shutdown(code ?? 0);
});
web.on('exit', (code) => {
  if (!exiting) shutdown(code ?? 0);
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
