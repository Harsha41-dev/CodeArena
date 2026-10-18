import { loadSandbox } from "../../sandbox.cjs";
import { VercelExecutor } from "../executors/VercelExecutor";
import type { ExecutionRequest } from "../executors/Executor";

jest.mock("../../sandbox.cjs", () => ({ loadSandbox: jest.fn() }));
const request = {
  profile: { languageKey: "python" },
  sourceCode: "print('hello')",
  stdin: "private input",
  memoryLimitMb: 256,
  timeLimitMs: 2000
} as unknown as ExecutionRequest;

test.each([
  [0, "ACCEPTED"],
  [90, "COMPILATION_ERROR"],
  [91, "TIME_LIMIT_EXCEEDED"],
  [92, "RUNTIME_ERROR"]
])("maps exit code %i and disposes the sandbox", async (exitCode, status) => {
  const previous = process.env.SANDBOX_SNAPSHOT_ID;
  process.env.SANDBOX_SNAPSHOT_ID = "test-snapshot";
  try {
    const runCommand = jest
      .fn()
      .mockResolvedValue({ exitCode, stdout: async () => "hello", stderr: async () => "diagnostic\n0.02 9000\n" });
    const stop = jest.fn().mockResolvedValue(undefined);
    const create = jest.fn().mockResolvedValue({ runCommand, stop, writeFiles: jest.fn() });
    (loadSandbox as jest.Mock).mockResolvedValue({ Sandbox: { create } });
    const result = await new VercelExecutor().execute(request);
    expect(result.status).toBe(status);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ networkPolicy: "deny-all", persistent: false }));
    const script = runCommand.mock.calls[0][0].args[1];
    expect(script).toContain("--no-new-privs");
    expect(script).not.toContain(request.stdin);
    expect(script).not.toContain(request.sourceCode);
    expect(stop).toHaveBeenCalledTimes(1);
  } finally {
    if (previous === undefined) delete process.env.SANDBOX_SNAPSHOT_ID;
    else process.env.SANDBOX_SNAPSHOT_ID = previous;
  }
});
