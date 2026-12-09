"use client";

import { useState } from "react";

export default function Home() {
  const [showLogin, setShowLogin] = useState(false);

  return (
    <main style={{ background: "#080808", color: "#d4af37", minHeight: "100vh", padding: 24 }}>
      <header style={{ textAlign: "center", padding: "35px 0" }}>
        <h1 style={{ fontSize: 36, fontWeight: "bold" }}>KUWAKABU SB</h1>
        <p>クワガタ・カブトムシ専門売買サイト</p>
      </header>

      <section style={{ textAlign: "center", marginTop: 50 }}>
        <h2>クワガタ・カブトムシを売る。買う。</h2>
        <p>お気に入りの一匹を見つけよう。</p>
        <button onClick={() => setShowLogin(true)} style={{ background: "#d4af37", color: "#080808", padding: 14, border: 0, borderRadius: 8 }}>
          会員登録・ログイン
        </button>
      </section>

      {showLogin && (
        <section style={{ textAlign: "center", marginTop: 30 }}>
          <p>会員登録・ログイン機能は次の開発ステップで接続します。</p>
          <button onClick={() => setShowLogin(false)}>閉じる</button>
        </section>
      )}
    </main>
  );
}
