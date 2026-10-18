const { Sandbox } = require("@vercel/sandbox");
require("dotenv").config({ path: ".env.local", quiet: true });
async function main() {
  // Install trusted compilers before locking the snapshot down. Never run submissions here.
  const box = await Sandbox.create({ timeout: 300000, persistent: false });
  try {
    const install = await box.runCommand({
      cmd: "bash",
      sudo: true,
      args: [
        "-ec",
        "export DEBIAN_FRONTEND=noninteractive; apt-get update -qq && apt-get install -y --no-install-recommends g++ openjdk-21-jdk-headless time && apt-get clean && rm -rf /var/lib/apt/lists/* && g++ --version && javac -version"
      ]
    });
    if (install.exitCode !== 0) throw Error((await install.stderr()).slice(-650));
    await box.update({ networkPolicy: "deny-all" });
    const snapshot = await box.snapshot({ expiration: 0 });
    console.log(snapshot.snapshotId);
  } finally {
    await box.stop().catch(() => {});
  }
}
main().catch((err) => {
  console.error(err.message.slice(-650));
  process.exitCode = 1;
});
