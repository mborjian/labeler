#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API_DIR = path.join(ROOT, "backend");
const WEB_DIR = path.join(ROOT, "frontend");
const API_HOST = process.env.API_HOST ?? "127.0.0.1";
const API_PORT = process.env.API_PORT ?? "8010";
const WEB_PORT = process.env.WEB_PORT ?? "3000";
const IS_WINDOWS = process.platform === "win32";
const SHUTDOWN_GRACE_MS = 1500;

const COLORS = { api: "\u001b[35m", web: "\u001b[36m", dev: "\u001b[33m" };
const RESET = "\u001b[0m";

function devLog(message) {
  process.stdout.write(`${COLORS.dev}dev${RESET} | ${message}\n`);
}

function resolvePython() {
  const venv = path.join(
    API_DIR,
    ".venv",
    IS_WINDOWS ? "Scripts" : "bin",
    IS_WINDOWS ? "python.exe" : "python",
  );
  if (existsSync(venv)) return venv;
  return IS_WINDOWS ? "python" : "python3";
}

const WEB_COMMAND = `npm run dev -- --port ${WEB_PORT}`;

const TASKS = [
  {
    name: "api",
    command: resolvePython(),
    args: ["-m", "uvicorn", "app.main:app", "--host", API_HOST, "--port", API_PORT],
    cwd: API_DIR,
    env: { ...process.env, PYTHONUNBUFFERED: "1" },
  },
  IS_WINDOWS
    ? {
        name: "web",
        command: process.env.ComSpec ?? "cmd.exe",
        args: ["/d", "/s", "/c", WEB_COMMAND],
        cwd: WEB_DIR,
        env: { ...process.env, PORT: WEB_PORT },
      }
    : {
        name: "web",
        command: "npm",
        args: ["run", "dev", "--", "--port", WEB_PORT],
        cwd: WEB_DIR,
        env: { ...process.env, PORT: WEB_PORT },
      },
];

function portIsFree(host, port) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.once("error", reject);
    probe.listen({ host, port: Number(port) }, () => {
      probe.close((error) => (error ? reject(error) : resolve()));
    });
  });
}

async function preflight() {
  const problems = [];

  if (!existsSync(path.join(WEB_DIR, "node_modules"))) {
    problems.push("frontend/node_modules is missing - run `npm install` in frontend first");
  }

  for (const [label, host, port, knob] of [
    ["web", "127.0.0.1", WEB_PORT, "WEB_PORT"],
    ["api", API_HOST, API_PORT, "API_PORT"],
  ]) {
    try {
      await portIsFree(host, port);
    } catch (error) {
      if (error.code !== "EADDRINUSE") throw error;
      problems.push(`port ${port} (${label}) is in use - stop that process or set ${knob} to a free port`);
    }
  }

  for (const problem of problems) devLog(problem);
  return problems.length === 0;
}

const running = [];
let shuttingDown = false;

function prefix(stream, name) {
  const label = `${COLORS[name] ?? ""}${name.padEnd(3)}${RESET} | `;
  let residual = "";

  stream.setEncoding("utf8");
  stream.on("data", (chunk) => {
    residual += chunk;
    const lines = residual.split("\n");
    residual = lines.pop() ?? "";
    for (const line of lines) process.stdout.write(`${label}${line}\n`);
  });

  return () => {
    if (residual !== "") process.stdout.write(`${label}${residual}\n`);
    residual = "";
  };
}

function hasExited(child) {
  return child.exitCode !== null || child.signalCode !== null;
}

function signalGroup(child, signalName) {
  if (IS_WINDOWS) {
    if (!hasExited(child)) spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
    return;
  }
  try {
    process.kill(-child.pid, signalName);
  } catch {
    if (!hasExited(child)) child.kill(signalName);
  }
}

function groupIsGone(child) {
  if (IS_WINDOWS) return hasExited(child);
  try {
    process.kill(-child.pid, 0);
    return false;
  } catch (error) {
    return error.code === "ESRCH";
  }
}

function stopAll(exitCode) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const { child } of running) signalGroup(child, "SIGTERM");

  const forceKill = setTimeout(() => {
    for (const { child } of running) signalGroup(child, "SIGKILL");
    process.exit(exitCode);
  }, SHUTDOWN_GRACE_MS);

  const poll = setInterval(() => {
    if (!running.every(({ child }) => groupIsGone(child))) return;
    clearTimeout(forceKill);
    clearInterval(poll);
    process.exit(exitCode);
  }, 100);
}

function spawnTask(task) {
  const child = spawn(task.command, task.args, {
    cwd: task.cwd,
    env: task.env,
    stdio: ["ignore", "pipe", "pipe"],
    detached: !IS_WINDOWS,
  });

  const flushStdout = prefix(child.stdout, task.name);
  const flushStderr = prefix(child.stderr, task.name);

  child.on("error", (error) => {
    process.stderr.write(`${task.name} could not start: ${error.message}\n`);
    stopAll(1);
  });

  child.on("exit", (code, signalName) => {
    flushStdout();
    flushStderr();
    if (shuttingDown) return;
    process.stderr.write(`${task.name} exited (${signalName ?? code}); stopping the other service.\n`);
    stopAll(code ?? 1);
  });

  running.push({ child });
}

for (const signalName of ["SIGINT", "SIGTERM"]) {
  process.on(signalName, () => {
    process.stdout.write(`\nReceived ${signalName}; stopping both services.\n`);
    stopAll(0);
  });
}

const ready = await preflight();
if (!ready) {
  process.exitCode = 1;
} else {
  for (const task of TASKS) spawnTask(task);
  devLog(`api http://${API_HOST}:${API_PORT}`);
  devLog(`web http://127.0.0.1:${WEB_PORT}`);
  devLog("press Ctrl+C to stop both services");
}
