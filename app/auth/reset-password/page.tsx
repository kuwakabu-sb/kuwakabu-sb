"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("メールの認証情報を確認しています...");

  useEffect(() => {
    let active = true;
    async function verifyRecoveryLink() {
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      if (code) {
        const { error } = await createClient().auth.exchangeCodeForSession(code);
        if (active) {
          setReady(!error);
          setMessage(error ? "再設定リンクが無効か、有効期限が切れています。もう一度再設定メールを送ってください。" : "新しいパスワードを設定してください。");
        }
        return;
      }

      const { data } = await createClient().auth.getSession();
      if (active) {
        setReady(Boolean(data.session));
        setMessage(data.session ? "新しいパスワードを設定してください。" : "再設定リンクが確認できません。メール内のリンクから開き直してください。");
      }
    }
    verifyRecoveryLink().catch(() => {
      if (active) setMessage("認証情報を確認できませんでした。再設定メールから開き直してください。");
    });
    return () => { active = false; };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmPassword) {
      setMessage("確認用パスワードが一致しません。");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) throw error;
      setMessage("パスワードを更新しました。ログイン画面へ移動します。");
      router.push("/");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "パスワードを更新できませんでした。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell">
      <section className="auth-card modal-card" style={{ maxWidth: 480, margin: "72px auto" }}>
        <p className="eyebrow">KUWAKABU SB</p>
        <h1>パスワード再設定</h1>
        <p className="muted">{message}</p>
        {ready && (
          <form onSubmit={handleSubmit}>
            <label>新しいパスワード
              <input type="password" minLength={6} required autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="6文字以上" />
            </label>
            <label>新しいパスワード（確認）
              <input type="password" minLength={6} required autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="もう一度入力" />
            </label>
            <button className="button gold full" disabled={busy}>{busy ? "更新中..." : "パスワードを更新"}</button>
          </form>
        )}
        <p className="switch"><a href="/">ログイン画面へ戻る</a></p>
      </section>
    </main>
  );
}
