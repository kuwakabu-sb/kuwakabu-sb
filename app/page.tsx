"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { createClient } from "../client";

type Mode = "login" | "signup";
type PreviewListing = { id: string; title: string; category: string; species: string | null; price: number | null; photo_url: string; listing_type: "sale" | "trade" | "both" };

function authErrorMessage(error: unknown, mode: Mode) {
  const authError = error as { code?: string; message?: string };
  switch (authError?.code) {
    case "invalid_credentials":
      return "メールアドレスまたはパスワードが違います。入力内容を確認してください。メール確認がまだの場合は、確認メールを再送してください。";
    case "email_not_confirmed":
      return "メールアドレスの確認がまだ完了していません。確認メールを再送して、メール内のリンクを開いてください。";
    case "user_already_exists":
      return "このメールアドレスは登録済みです。ログインするか、確認メールを再送してください。";
    case "over_email_send_rate_limit":
      return "メール送信回数の上限に達しました。しばらく時間をおいてから再度お試しください。";
    case "otp_expired":
      return "確認リンクの有効期限が切れているか、すでに使用されています。新しい確認メールを再送してください。";
    case "weak_password":
      return "パスワードが弱すぎます。別のパスワードを設定してください。";
    case "email_address_invalid":
      return "メールアドレスの形式を確認してください。";
    case "email_exists":
      return "このメールアドレスはすでに登録されています。ログインをお試しください。";
    case "over_request_rate_limit":
    case "request_timeout":
      return "リクエストが集中しているか、通信に時間がかかっています。少し待ってから再度お試しください。";
    case "same_password":
      return "現在と同じパスワードは設定できません。別のパスワードを入力してください。";
    case "validation_failed":
      return "入力内容を確認してください。メールアドレスやパスワードの形式が正しくない可能性があります。";
    case "unexpected_failure":
      return "認証サービスで一時的な問題が発生しました。時間をおいて再度お試しください。";
    default: {
      const message = authError?.message?.toLowerCase() ?? "";
      if (message.includes("fetch") || message.includes("network") || message.includes("failed to connect")) {
        return "通信に失敗しました。インターネット接続を確認して、もう一度お試しください。";
      }
      return mode === "signup"
        ? "新規登録に失敗しました。入力内容を確認して、時間をおいて再度お試しください。"
        : "ログインに失敗しました。メールアドレスとパスワードを確認してください。";
    }
  }
}

export default function Home() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signup");
  const [showAuth, setShowAuth] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [nickname, setNickname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("すべて");
  const [recentListings, setRecentListings] = useState<PreviewListing[]>([]);
  const [recentViewedListings, setRecentViewedListings] = useState<PreviewListing[]>([]);
  const [marketLoading, setMarketLoading] = useState(true);
  const [marketError, setMarketError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (active) setIsLoggedIn(Boolean(data.user));
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setIsLoggedIn(Boolean(session?.user));
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const authStatus = new URLSearchParams(window.location.search).get("auth");
    if (authStatus === "callback_error") {
      setMode("login");
      setShowAuth(true);
      setMessage("メール確認を完了できませんでした。リンクの有効期限を確認して、もう一度お試しください。");
    }
  }, []);

  useEffect(() => {
    let active = true;
    setMarketLoading(true);
    setMarketError("");
    async function loadRecent() {
      try {
        let query = createClient().from("listings")
          .select("id,title,category,species,price,photo_url,listing_type")
          .eq("status", "approved");
        if (category !== "すべて") query = query.eq("category", category);
        const { data, error } = await query.order("created_at", { ascending: false }).limit(30);
        if (error) throw error;
        if (active) setRecentListings((data ?? []) as PreviewListing[]);
      } catch (error) {
        if (active) setMarketError(error instanceof Error ? error.message : "商品を読み込めませんでした。時間をおいて再度お試しください。");
      } finally { if (active) setMarketLoading(false); }
    }
    void loadRecent();
    return () => { active = false; };
  }, [category]);


  useEffect(() => {
    let active = true;
    async function loadRecentlyViewed() {
      try {
        const ids = JSON.parse(window.localStorage.getItem("kuwakabu_sb_recently_viewed_v1") || "[]");
        if (!Array.isArray(ids)) return;
        const safeIds = ids.filter((id): id is string => typeof id === "string").slice(0, 12);
        if (safeIds.length === 0) return;
        const { data, error } = await createClient().from("listings")
          .select("id,title,category,species,price,photo_url,listing_type")
          .eq("status", "approved").in("id", safeIds);
        if (error) throw error;
        if (active) {
          const byId = new Map(((data ?? []) as PreviewListing[]).map(item => [item.id, item]));
          setRecentViewedListings(safeIds.map(id => byId.get(id)).filter((item): item is PreviewListing => !!item));
        }
      } catch {
        if (active) setRecentViewedListings([]);
      }
    }
    void loadRecentlyViewed();
    return () => { active = false; };
  }, []);

  const visibleListings = recentListings.filter(item => category === "すべて" || item.category === category);

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "signup" && !nickname.trim()) {
      setMessage("ニックネームを入力してください。");
      return;
    }
    if (mode === "signup" && password.length < 12) {
      setMessage("新規登録のパスワードは12文字以上にしてください。ほかのサービスと同じパスワードは使わないでください。");
      return;
    }
    if (mode === "signup" && !acceptedTerms) {
      setMessage("利用規約を確認し、同意してください。");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const supabase = createClient();
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { nickname: nickname.trim(), accepted_terms_version: "2026-12-11-0pct" },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/mypage`,
          },
        });
        if (error) throw error;
        if (data.session) {
          router.push("/mypage");
          router.refresh();
          return;
        }
        setMessage("登録リクエストを受け付けました。確認メールが届かない場合は、下の「確認メールを再送する」をお試しください。");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        router.push("/mypage");
        router.refresh();
        return;
      }
    } catch (error) {
      setMessage(authErrorMessage(error, mode));
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    if (!email.trim()) {
      setMessage("先にメールアドレスを入力してください。");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().auth.resend({
        type: "signup",
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/mypage`,
        },
      });
      if (error) throw error;
      setMessage("確認メールの再送を受け付けました。メールが届かない場合は、迷惑メールフォルダも確認してください。");
    } catch (error) {
      setMessage(authErrorMessage(error, "signup"));
    } finally {
      setBusy(false);
    }
  }

  async function sendPasswordReset() {
    if (!email.trim()) {
      setMessage("先に登録したメールアドレスを入力してください。");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });
      if (error) throw error;
      setMessage("パスワード再設定のリクエストを受け付けました。登録メールアドレスをご確認ください。");
    } catch (error) {
      setMessage(authErrorMessage(error, "login"));
    } finally {
      setBusy(false);
    }
  }

  const categories = ["すべて", "クワガタ", "カブトムシ", "幼虫", "用品"];

  return (
    <main><div className="shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></a>
        <nav><a href="#market">商品を探す</a><Link href="/rankings">サイズランキング</Link><Link href="/exchange">交換広場</Link><a href="#about">サービス案内</a><Link href="/mypage">マイページ</Link><button className="button outline nav-button" onClick={() => { if (isLoggedIn) router.push("/mypage"); else { setMode("login"); setShowAuth(true); } }}>{isLoggedIn ? "マイページ" : "ログイン"}</button></nav>
      </header>
      <section className="hero">
        <p className="eyebrow">KUWAKABU SELL &amp; BUY</p>
        <h1>好きな一匹と、<br /><span>出会う場所。</span></h1>
        <p className="lead">クワガタ・カブトムシ好きのための専門マーケット。<br />国産・外国産の成虫、幼虫、卵、飼育用品まで。</p>
        <div className="actions"><button className="button gold" onClick={() => { setMode("signup"); setShowAuth(true); }}>無料ではじめる</button><a className="button outline" href="#market">出品・商品を見る</a><Link className="button outline" href="/exchange">交換する</Link></div>
        <p className="hero-note">昆虫好きがつながる、クワガタ・カブトムシ専門マーケット。</p>
      </section>
      <section className="free-period-banner" aria-label="現在の無料運営について">
        <div className="free-period-kicker">KUWAKABU SB FREE PERIOD</div>
        <h2>クワガタ・カブトムシ専門。今なら運営手数料 <strong>0％</strong></h2>
        <p>出品も購入も、現在は運営手数料なし。まずは無料で参加して、昆虫好き同士の売買・交換を楽しもう。</p>
        <div className="free-period-points"><span>専門ジャンル</span><span>出品・購入手数料0％</span><span>国産・外国産どちらも</span></div>
        <small>※無料期間中の表示です。将来、手数料を導入・変更する場合は事前に告知し、適用条件への同意を得た後の対象取引から適用します。過去の出品・取引には遡って請求しません。</small>
      </section>
      <section id="market" className="market-section">
        <div className="section-heading"><div><p className="eyebrow">MARKETPLACE</p><h2>商品を探す</h2></div><span className="muted">KUWAKABU SB</span></div>
        <div className="searchbar"><span aria-hidden="true">⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="種類・産地・商品名で検索" aria-label="商品を検索" /><Link className="button gold" href={"/listings?q="+encodeURIComponent(search)}>検索</Link></div>
        <div className="category-list">{categories.map((item) => <button key={item} className={category === item ? "category active" : "category"} onClick={() => setCategory(item)}>{item}</button>)}</div>
        {marketLoading ? <p className="muted">商品を読み込み中...</p> : marketError ? <div className="empty-market" role="alert"><h3>商品を読み込めませんでした</h3><p>通信状態を確認して、もう一度お試しください。</p><button className="button outline" onClick={() => { setMarketError(""); setMarketLoading(true); void (async () => { try { let query = createClient().from("listings").select("id,title,category,species,price,photo_url,listing_type").eq("status", "approved"); if (category !== "すべて") query = query.eq("category", category); const { data, error } = await query.order("created_at", { ascending: false }).limit(6); if (error) throw error; setRecentListings((data ?? []) as PreviewListing[]); } catch (error) { setMarketError(error instanceof Error ? error.message : "商品を読み込めませんでした。"); } finally { setMarketLoading(false); } })(); }}>再読み込み</button></div> : visibleListings.length > 0 ? <><div className="listing-grid home-listing-grid">{visibleListings.map(item => <Link className="listing-card" href={"/listings/"+item.id} key={item.id}><img src={item.photo_url} alt={item.title}/><div className="listing-info"><span className="listing-category">{item.category}</span><h2>{item.title}</h2>{item.species && <p className="muted">{item.species}</p>}<strong>{item.listing_type === "trade" ? "交換希望" : item.price === null ? "価格未設定" : "¥"+item.price.toLocaleString("ja-JP")}</strong>{item.listing_type === "both" && <span className="listing-category">販売・交換</span>}</div></Link>)}</div><div className="market-more"><Link className="button outline" href="/listings">すべての商品を見る</Link></div></> : <div className="empty-market"><div className="empty-icon">✧</div><h3>{recentListings.length === 0 ? "掲載中の商品はまだありません" : "このカテゴリの商品はありません"}</h3><p>最初の商品を出品して、マーケットを盛り上げましょう。</p><div className="actions centered"><Link className="button gold" href="/listings">商品一覧を見る</Link><Link className="button outline" href="/listings/new">出品する</Link></div></div>}
      </section>
      {recentViewedListings.length > 0 && <section className="recently-viewed-section" aria-labelledby="recently-viewed-title">
        <div className="section-heading"><div><p className="eyebrow">YOUR HISTORY</p><h2 id="recently-viewed-title">最近見た商品</h2></div><span className="muted">最大12件</span></div>
        <div className="listing-grid recently-viewed-grid">{recentViewedListings.map(item => <Link className="listing-card" href={"/listings/"+item.id} key={item.id}>
          <img src={item.photo_url} alt={item.title} loading="lazy" />
          <div className="listing-info"><span className="listing-category">{item.category}</span><h2>{item.title}</h2>
            <strong>{item.listing_type === "trade" ? "交換希望" : item.price === null ? "価格未設定" : "¥"+item.price.toLocaleString("ja-JP")}</strong>
          </div>
        </Link>)}</div>
      </section>}
      <section id="about" className="features">
        <article><small>01 / FIND</small><h2>見つける</h2><p>国産・外国産のクワガタやカブトムシを専門に探せる場所。</p></article>
        <article><small>02 / SELL</small><h2>出品する</h2><p>成虫・幼虫・卵・飼育用品。写真を添えて出品できます。</p></article>
        <article><small>03 / CONNECT</small><h2>つながる</h2><p>昆虫好き同士で情報を交換し、安心できる取引を目指します。</p></article>
      </section>
      <footer><span>© KUWAKABU SB</span><span>クワガタ・カブトムシ専門マーケットプレイス</span><Link href="/terms">利用規約</Link><Link href="/privacy">プライバシーポリシー</Link></footer>
    </div>
    {showAuth && <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowAuth(false); }}>
      <section className="auth-card modal-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="modal-close" onClick={() => setShowAuth(false)} aria-label="閉じる">×</button>
        <p className="eyebrow">WELCOME TO KUWAKABU SB</p><h2 id="auth-title">{mode === "signup" ? "無料会員登録" : "ログイン"}</h2>
        <p className="muted">{mode === "signup" ? "アカウントを作成してマーケットに参加しましょう。" : "登録したメールアドレスでログインしてください。"}</p>
        <form onSubmit={handleAuth}>
          {mode === "signup" && <label>ニックネーム<input required value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="例：クワカブ太郎" maxLength={24} /></label>}
          {mode === "signup" && <label className="terms-consent"><input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} /> <span><Link href="/terms" target="_blank">利用規約</Link>を確認し、現在の運営手数料は0％です。将来、手数料を導入・変更する場合は事前にお知らせし、適用条件への同意後の対象取引から適用します。過去の出品・取引には遡って請求しません。</span></label>}
          <label>メールアドレス<input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="メールアドレス" /></label>
          <label>パスワード<input required type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={mode === "signup" ? 12 : 6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === "signup" ? "12文字以上（使い回し不可）" : "パスワードを入力"} /></label>
          <button className="button gold full" disabled={busy}>{busy ? "処理中..." : mode === "signup" ? "アカウントを作成" : "ログイン"}</button>
        </form>
        <button type="button" className="button outline full" disabled={busy || !email.trim()} onClick={resendConfirmation}>確認メールを再送する</button>
        {mode === "login" && <button type="button" className="text-button" disabled={busy} onClick={sendPasswordReset}>パスワードを忘れた場合</button>}
        {message && <p className="notice" role="status">{message}</p>}
        <p className="switch">{mode === "signup" ? "すでにアカウントをお持ちですか？" : "アカウントをお持ちでないですか？"} <button className="text-button" disabled={busy} onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setMessage(""); }}>{mode === "signup" ? "ログイン" : "新規登録"}</button></p>
      </section>
    </div>}
    </main>
  );
}
