import { useState } from "react";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { isAxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import { authApi, getApiErrorMessage } from "../services/api";
import { useAuthStore } from "../stores/authStore";
import { Button } from "./Button";

export function GoogleSignIn() {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [credential, setCredential] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!clientId) return null;

  async function signIn(token: string, password?: string) {
    setBusy(true);
    setError("");
    try {
      const result = await authApi.google(token, password);
      setAuth(result);
      navigate("/problems", { replace: true });
    } catch (e) {
      if (isAxiosError(e) && e.response?.data?.error?.code === "LINK_PASSWORD_REQUIRED") setCredential(token);
      else setError(getApiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mb-5">
      {credential ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void signIn(credential, String(new FormData(event.currentTarget).get("password")));
          }}
        >
          <label className="block text-sm">
            Enter your existing CodeArena password to link Google and keep your progress.
            <input name="password" className="ca-input mt-2" type="password" required autoComplete="current-password" />
          </label>
          <Button className="w-full" type="submit" disabled={busy}>
            Link Google account
          </Button>
          <button
            type="button"
            className="text-sm underline"
            onClick={() => {
              setCredential("");
              setError("");
            }}
          >
            Cancel
          </button>
        </form>
      ) : (
        <div className="flex justify-center overflow-hidden">
          <GoogleOAuthProvider
            clientId={clientId}
            onScriptLoadError={() => setError("Google could not load. Use email or refresh the page.")}
          >
            <GoogleLogin
              text="continue_with"
              shape="pill"
              theme="outline"
              size="large"
              width="280"
              onSuccess={(response) =>
                response.credential ? void signIn(response.credential) : setError("Google sign-in failed. Try again.")
              }
              onError={() => setError("Google sign-in failed. Try again.")}
            />
          </GoogleOAuthProvider>
        </div>
      )}
      {busy && (
        <p role="status" className="mt-2 text-center text-sm">
          Signing in…
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-rose-500">
          {error}
        </p>
      )}
      <div className="mt-5 flex items-center gap-3 text-xs text-slate-500">
        <span className="flex-1 border-t border-slate-500/25" />
        or continue with email
        <span className="flex-1 border-t border-slate-500/25" />
      </div>
    </div>
  );
}
