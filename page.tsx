 "use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const [nickname, setNickname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (nickname.trim().length < 1) return setMessage("ニックネームを入力してください。");
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      return setMessage("パスワードは8文字以上で、英字と数字を含めてください。");
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { nickname: nickname.trim() } }
      });
      if (error) throw error;
      setMessage("登録リクエストを受け付けました。確認メールが届いたら、メール内のリンクを開いてください。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "登録に失敗しました。入力内容を確認してください。");
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-shell"><Link href="/" className="back">← トップへ戻る</Link><section className="auth-card">
    <p className="eyebrow">JOIN KUWAKABU SB</p><h1>新規会員登録</h1><p className="muted">アカウントを作成して、クワカブSBを始めよう。</p>
    <form onSubmit={handleSubmit}>
      <label>ニックネーム<input value={nickname} onChange={e=>setNickname(e.target.value)} required maxLength={30} placeholder="例：クワカブ太郎"/></label>
      <label>メールアドレス<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="メールアドレス"/></label>
      <label>パスワード<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} placeholder="8文字以上・英字と数字"/></label>
      <button className="button gold full" disabled={busy}>{busy ? "登録中..." : "アカウントを作成"}</button>
    </form>
    {message && <p className="notice" role="status">{message}</p>}
    <p className="switch">すでにアカウントをお持ちですか？ <Link href="/login">ログイン</Link></p>
  </section></main>;
}
