import { loadSandbox } from "../../sandbox.cjs";
import type { Executor, ExecutionRequest, ExecutionResult } from "./Executor";

// Only these fixed commands run in the VM. User source and input travel as files.
function toolchain(request: ExecutionRequest) {
  const profile = request.profile;
  const mb = Math.min(512, Math.max(32, Math.floor(request.memoryLimitMb)));
  const limit = "prlimit --as=" + mb * 1048576 + " -- ";
  switch (profile?.languageKey) {
    case "c":
      return { file: "main.c", compile: "gcc -std=c11 -O2 main.c -o main -lm", run: limit + "./main" };
    case "cpp": {
      const std = profile.version === "C++ 23" ? 23 : profile.version === "C++ 20" ? 20 : 17;
      return { file: "main.cpp", compile: "g++ -std=c++" + std + " -O2 main.cpp -o main", run: limit + "./main" };
    }
    case "java":
      return {
        file: "Main.java",
        compile: "javac --release " + (profile.version === "Java 21" ? 21 : 17) + " Main.java",
        run: "java -XX:-UsePerfData -Xmx" + mb + "m Main"
      };
    case "python":
      return { file: "main.py", run: limit + "python3 -I main.py" };
    case "javascript":
      return { file: "main.js", run: "node --max-old-space-size=" + mb + " main.js" };
  }
}

export class VercelExecutor implements Executor {
  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    const failure: ExecutionResult = {
      status: "INTERNAL_ERROR",
      stdout: "",
      stderr: "Judge unavailable. Please try again later.",
      runtimeMs: 0,
      memoryKb: 0
    };
    const tools = toolchain(request);
    const snapshotId = process.env.SANDBOX_SNAPSHOT_ID;
    if (!tools || !snapshotId) return failure;
    const seconds = Math.min(10, Math.max(0.1, request.timeLimitMs / 1000));
    const user =
      "setpriv --reuid=nobody --regid=nogroup --clear-groups --no-new-privs --bounding-set=-all env -i PATH=/usr/local/bin:/usr/bin:/bin HOME=/tmp";
    const script = [
      "set -eu",
      "mkdir /tmp/job",
      "cd /tmp/job",
      "cp /vercel/source " + tools.file,
      "chmod 644 " + tools.file,
      "chown nobody:nogroup .",
      "ulimit -c 0 -u 64 -f 16384",
      tools.compile
        ? "timeout -k 1 15 " +
          user +
          " " +
          tools.compile +
          " >/vercel/build 2>&1 || { head -c 65536 /vercel/build >&2; exit 90; }"
        : "",
      "rc=0",
      "/usr/bin/time -f '%e %M' -o /vercel/stats timeout -k 1 " +
        seconds +
        " " +
        user +
        " " +
        tools.run +
        " </vercel/input >/vercel/out 2>/vercel/err || rc=$?",
      "head -c 65536 /vercel/out",
      "head -c 65536 /vercel/err >&2",
      "echo >&2",
      "tail -1 /vercel/stats >&2",
      'if [ "$rc" = 124 ] || [ "$rc" = 137 ]; then exit 91; fi',
      'if [ "$rc" != 0 ] || [ "$(stat -c %s /vercel/out)" -gt 65536 ]; then exit 92; fi'
    ].join("\n");
    let stage = "load";
    try {
      // Keep native import() for ESM dependencies when TypeScript outputs CommonJS.
      const { Sandbox } = await loadSandbox();
      stage = "create";
      const vm = await Sandbox.create({
        source: { type: "snapshot", snapshotId },
        timeout: 45000,
        networkPolicy: "deny-all",
        persistent: false
      });
      try {
        stage = "write";
        await vm.writeFiles([
          { path: "/vercel/source", content: Buffer.from(request.sourceCode) },
          { path: "/vercel/input", content: Buffer.from(request.stdin) }
        ]);
        stage = "run";
        const command = await vm.runCommand({ cmd: "bash", args: ["-c", script], sudo: true });
        const [stdout, diagnostic] = await Promise.all([command.stdout(), command.stderr()]);
        if (command.exitCode === 90)
          return { status: "COMPILATION_ERROR", compileOutput: diagnostic, stdout: "", runtimeMs: 0, memoryKb: 0 };
        const stats = /\n([\d.]+) (\d+)\s*$/.exec(diagnostic);
        if (!stats) return failure;
        const memoryKb = Number(stats[2]);
        const status =
          command.exitCode === 91
            ? "TIME_LIMIT_EXCEEDED"
            : memoryKb > request.memoryLimitMb * 1024
              ? "MEMORY_LIMIT_EXCEEDED"
              : command.exitCode === 92
                ? "RUNTIME_ERROR"
                : command.exitCode === 0
                  ? "ACCEPTED"
                  : "INTERNAL_ERROR";
        return {
          status,
          stdout,
          stderr: diagnostic.slice(0, stats.index),
          runtimeMs: Math.round(Number(stats[1]) * 1000),
          memoryKb
        };
      } finally {
        await vm.stop().catch(() => undefined);
      }
    } catch (error) {
      // Keep provider tokens, request bodies and submitted code out of logs.
      const detail = error as { code?: string; status?: number; response?: { statusCode?: number } };
      console.warn(
        "Sandbox unavailable",
        stage,
        detail?.code,
        detail?.status ?? detail?.response?.statusCode,
        error instanceof Error
          ? error.message
              .split("\n")[0]
              .replace(/[\w.=+-]{20,}/g, "***")
              .slice(0, 110)
          : "unknown"
      );
      return failure;
    }
  }
}
