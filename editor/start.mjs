// npm run edit: сайт в режиме правки. Работает только на этом компьютере.
import { spawn } from 'node:child_process';
process.env.EDIT = '1';
process.env.ASTRO_TELEMETRY_DISABLED = '1';
const { dev } = await import('astro');
const server = await dev({ server: { port: Number(process.env.PORT) || 4340 }, logLevel: 'warn' });
const link = `http://localhost:${server.address.port}/__edit/`;
console.log(`\n  Редактор открыт: ${link}\n  Чтобы закончить, закройте это окно.\n`);
if (process.platform === 'win32' && !process.env.NO_OPEN) spawn('explorer', [link], { detached: true, stdio: 'ignore' }).unref();
