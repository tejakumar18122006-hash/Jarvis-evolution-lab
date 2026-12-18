import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm, writeFile, access, cp, realpath, lstat, readFile, chmod, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { validatePatchBatch } from "./patch-guard.mjs";
import { isDevelopmentBranch, normalizeBranchName } from "../core/branch-policy.mjs";

const execFile = promisify(execFileCallback);
const MAX_TIMEOUT_MS = 300000;
const DEFAULT_TIMEOUT_MS = 120000;

async function makeWorkspaceReadable(root) {
  await chmod(root, 0o755);
  const entries = await readdir(root, { withFileTypes: true });
  for (const entry of entries) {
    const target = path.join(root, entry.name);
    const info = await lstat(target);
    if (info.isSymbolicLink()) throw new Error("Symlink rejected in disposable workspace: " + entry.name);
    if (info.isDirectory()) {
      await makeWorkspaceReadable(target);
    } else if (info.isFile()) {
      await chmod(target, 0o644);
    } else {
      throw new Error("Unsupported workspace entry: " + entry.name);
    }
  }
}

function validateImage(image) {
  return typeof image === "string" && /^node@sha256:[a-f0-9]{64}$/.test(image);
}

async function docker(args, options = {}) {
  const { stdout = "", stderr = "" } = await execFile("docker", args, {
    timeout: options.timeout ?? 30000,
    signal: options.signal,
    maxBuffer: 1024 * 1024,
    windowsHide: true,
    env: { PATH: process.env.PATH ?? "" }
  });
  return { stdout: stdout.trim(), stderr: stderr.trim() };
}

/**
 * Creates a real Docker-backed disposable workspace.
 * Docker daemon access is a privileged host capability and must be controlled.
 */
export function createDockerWorkspaceProvider(options = {}) {
  const sourceDirectory = path.resolve(options.sourceDirectory ?? process.cwd());
  const image = options.image;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!validateImage(image)) throw new TypeError("A pinned Node image digest is required (node@sha256:<64 lowercase hex characters>)");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > MAX_TIMEOUT_MS) {
    throw new RangeError("timeoutMs must be between 1000 and 300000");
  }

  const workspaces = new Map();

  return {
    async provision({ branch, network, secrets, ephemeral }) {
      if (!isDevelopmentBranch(branch)) throw new Error("Invalid or protected branch refused");
      if (network !== "disabled" || secrets !== "none" || ephemeral !== true) {
        throw new Error("Unsafe workspace request refused");
      }
      await access(path.join(sourceDirectory, "package.json"));
      await docker(["pull", image], { timeout: 180000 });
      const directory = await mkdtemp(path.join(tmpdir(), "jarvis-evolution-"));
      const id = "jarvis-" + path.basename(directory);
      let containerId;
      try {
        await cp(path.join(sourceDirectory, "src"), path.join(directory, "src"), { recursive: true });
        await cp(path.join(sourceDirectory, "test"), path.join(directory, "test"), { recursive: true });
        await cp(path.join(sourceDirectory, "package.json"), path.join(directory, "package.json"));
        // Docker may execute as an unprivileged image user; mkdtemp defaults to 0700.
        // Make only the allowlisted disposable copy traversable/readable, never the source repo.
        await makeWorkspaceReadable(directory);
        const mount = "type=bind,src=" + directory + ",dst=/workspace";
        const created = await docker([
          "create", "--name", id, "--network", "none", "--read-only",
          "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
          "--user", `${typeof process.getuid === "function" ? process.getuid() : 1000}:${typeof process.getgid === "function" ? process.getgid() : 1000}`,
          "--env", "npm_config_cache=/tmp/npm-cache",
          "--pids-limit", "128", "--memory", "512m", "--cpus", "1",
          "--tmpfs", "/tmp:rw,noexec,nosuid,size=64m",
          
          "--mount", mount, "--workdir", "/workspace",
          "--entrypoint", "node", image, "-e", "setInterval(() => {}, 60000)"
        ]);
        containerId = created.stdout;
        const inspected = await docker(["inspect", "--format", "{{json .}}", containerId]);
        const inspection = JSON.parse(inspected.stdout);
        const hostConfig = inspection.HostConfig;
        const mounts = inspection.Mounts ?? [];
        const secureMount = mounts.some(value => value.Source === directory && value.Destination === "/workspace" && value.RW === true);
        const expectedUser = `${typeof process.getuid === "function" ? process.getuid() : 1000}:${typeof process.getgid === "function" ? process.getgid() : 1000}`;
        const secureConfig = inspection.Config?.User === expectedUser &&
          hostConfig.NetworkMode === "none" &&
          hostConfig.ReadonlyRootfs === true &&
          Array.isArray(hostConfig.CapDrop) && hostConfig.CapDrop.includes("ALL") &&
          Array.isArray(hostConfig.SecurityOpt) && (hostConfig.SecurityOpt.includes("no-new-privileges:true") || hostConfig.SecurityOpt.includes("no-new-privileges")) &&
          hostConfig.PidsLimit === 128 && hostConfig.Memory === 536870912 &&
          hostConfig.NanoCpus === 1000000000 && secureMount;
        if (!secureConfig) throw new Error("Docker isolation verification failed: " + JSON.stringify({ network: hostConfig.NetworkMode, readOnly: hostConfig.ReadonlyRootfs, capDrop: hostConfig.CapDrop, security: hostConfig.SecurityOpt, pids: hostConfig.PidsLimit, memory: hostConfig.Memory, nanoCpus: hostConfig.NanoCpus, mounts }));
        await docker(["start", containerId]);
        const workspace = {
          id,
          isolated: true,
          ephemeral: true,
          networkDisabled: true,
          secretsAvailable: false
        };
        workspaces.set(id, { workspace, directory, containerId, branch });
        return workspace;
      } catch (error) {
        if (containerId) await docker(["rm", "-f", containerId]).catch(() => {});
        await rm(directory, { recursive: true, force: true });
        throw error;
      }
    },


    async readTextFile({ workspace, filePath }) {
      const state = workspaces.get(workspace?.id);
      if (!state || state.workspace !== workspace) throw new Error("Unknown workspace");
      if (typeof filePath !== "string" || !/^(src|test)\/[A-Za-z0-9_./-]+\.(mjs|json)$/.test(filePath) ||
          filePath.split("/").some(part => !part || part === "." || part === "..")) {
        throw new Error("Read path rejected");
      }
      const target = path.resolve(state.directory, filePath);
      if (!target.startsWith(state.directory + path.sep)) throw new Error("Read path escaped workspace");
      const resolved = await realpath(target);
      if (!resolved.startsWith(state.directory + path.sep) || (await lstat(target)).isSymbolicLink()) throw new Error("Read path escaped workspace");
      return readFile(resolved, "utf8");
    },

    async applyPatches({ workspace, patches, branch }) {
      const state = workspaces.get(workspace?.id);
      if (!state || state.workspace !== workspace) return { ok: false, reason: "Unknown workspace" };
      if (branch !== state.branch || !isDevelopmentBranch(branch)) return { ok: false, reason: "Branch mismatch or invalid/protected branch" };
      const guard = validatePatchBatch(patches, { branch });
      if (!guard.valid) return { ok: false, reason: guard.errors.join("; ") };
      for (const patch of patches) {
        const destination = path.resolve(state.directory, patch.path);
        if (!destination.startsWith(state.directory + path.sep)) return { ok: false, reason: "Path escaped workspace" };
        const parent = path.dirname(destination);
        const resolvedParent = await realpath(parent);
        if (!resolvedParent.startsWith(state.directory + path.sep)) return { ok: false, reason: "Patch parent escaped workspace" };
        if (patch.operation === "update") {
          try {
            const info = await lstat(destination);
            const resolvedTarget = await realpath(destination);
            if (!info.isFile() || info.isSymbolicLink() || !resolvedTarget.startsWith(state.directory + path.sep)) return { ok: false, reason: "Update target is not a regular workspace file" };
          } catch { return { ok: false, reason: "Update target does not exist: " + patch.path }; }
        }
        await writeFile(destination, patch.content, { encoding: "utf8", flag: patch.operation === "add" ? "wx" : "w" });
      }
      return { ok: true, workspace };
    },

    async execute({ workspace, command, timeoutMs: requestedTimeout, signal, network, secrets }) {
      const state = workspaces.get(workspace?.id);
      if (!state || state.workspace !== workspace) return { ok: false, summary: "Unknown workspace" };
      const allowed = (command?.length === 3 && command[0] === "npm" && command[1] === "run" && command[2] === "check") ||
        (command?.length === 2 && command[0] === "npm" && command[1] === "test");
      if (!allowed || network !== "disabled" || secrets !== "none") {
        return { ok: false, summary: "Command or execution policy rejected" };
      }
      if (signal?.aborted) return { ok: false, summary: "Execution aborted" };
      const timeout = Math.min(requestedTimeout ?? timeoutMs, timeoutMs, MAX_TIMEOUT_MS);
      try {
        const result = await docker(["exec", "--workdir", "/workspace", state.containerId, ...command], { timeout, signal });
        return { ok: true, exitCode: 0, summary: result.stdout || "Command passed" };
      } catch (error) {
        return {
          ok: false,
          exitCode: typeof error.code === "number" ? error.code : 1,
          timedOut: error.killed === true,
          summary: String(error.stderr || error.message || "Docker command failed").slice(0, 4000)
        };
      }
    },

    async destroy({ workspace }) {
      const state = workspaces.get(workspace?.id);
      if (!state || state.workspace !== workspace) return;
      try {
        await docker(["rm", "-f", state.containerId]);
      } finally {
        workspaces.delete(workspace.id);
        await rm(state.directory, { recursive: true, force: true });
      }
    }
  };
}
