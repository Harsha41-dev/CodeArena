import { OAuth2Client } from "google-auth-library";
import { AuthService } from "../services/AuthService";
import { MemoryRepository } from "../repositories/MemoryRepository";

const original = process.env.VITE_GOOGLE_CLIENT_ID;
const credential = "test-google-id-token";
beforeEach(() => {
  process.env.VITE_GOOGLE_CLIENT_ID = "test-client";
});
afterEach(() => {
  jest.restoreAllMocks();
  if (original === undefined) delete process.env.VITE_GOOGLE_CLIENT_ID;
  else process.env.VITE_GOOGLE_CLIENT_ID = original;
});
function verified(email_verified = true) {
  return jest
    .spyOn(OAuth2Client.prototype, "verifyIdToken")
    .mockImplementation((async () => ({
      getPayload: () => ({ sub: "subject", email: "test@example.com", email_verified, name: "Tester" })
    })) as unknown as OAuth2Client["verifyIdToken"]);
}
test("uses the configured audience and reuses an active Google identity", async () => {
  const verify = verified();
  const repo = new MemoryRepository(false);
  const auth = new AuthService(repo);
  const first = await auth.google(credential);
  expect(verify).toHaveBeenCalledWith({ idToken: credential, audience: "test-client" });
  expect(first.user.role).toEqual("USER");
  expect(first.user).not.toHaveProperty("passwordHash");
  expect((await auth.google(credential)).user.id).toEqual(first.user.id);
  const user = await repo.findUserById(first.user.id);
  if (user) user.status = "INACTIVE";
  await expect(auth.google(credential)).rejects.toMatchObject({ statusCode: 403 });
});
test("requires the existing password to link a matching email", async () => {
  verified();
  const auth = new AuthService(new MemoryRepository(false));
  const first = await auth.register({
    email: "test@example.com",
    username: "tester",
    displayName: "Tester",
    password: "test-password"
  });
  await expect(auth.google(credential)).rejects.toMatchObject({ code: "LINK_PASSWORD_REQUIRED" });
  await expect(auth.google(credential, "incorrect")).rejects.toMatchObject({ statusCode: 401 });
  expect((await auth.google(credential, "test-password")).user.id).toBe(first.user.id);
  expect((await auth.google(credential)).user.id).toBe(first.user.id);
});
test("rejects unverified email", async () => {
  verified(false);
  await expect(new AuthService(new MemoryRepository(false)).google(credential)).rejects.toMatchObject({
    statusCode: 401
  });
});
