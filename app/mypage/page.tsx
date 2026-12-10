"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../client";

type MyListing = {
  id: string;
  title: string;
  category: string;
  price: number;
  status: "pending_review" | "approved" | "rejected" | "sold";
  created_at: string;
};

const statusLabels: Record<MyListing["status"], string> = {
  pending_review: "審査中",
  approved: "掲載中",
  rejected: "非承認",
  sold: "売却済み",
};

export default function MyPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [items, setItems] = useState<MyListing[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) {
          router.replace("/");
          return;
        }
        const { data, error } = await supabase
          .from("listings")
          .select("id,title,category,price,status,created_at")
          .eq("seller_id", user.id)
          .order("created_at", { ascending: false });
        if (error) throw error;
        if (active) {
          setEmail(user.email ?? "");
          setNickname(user.user_metadata?.nickname ?? "会員");
          setIsAdmin(user.app_metadata?.role === "admin");
          setItems((data ?? []) as MyListing[]);
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "情報を読み込めませんでした。");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [router]);

  async function cancelPending(item: MyListing) {
    if (!window.confirm(`「${item.title}」の出品申請を取り消しますか？`)) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().from("listings").delete()
        .eq("id", item.id).eq("status", "pending_review");
      if (error) throw error;
      setItems(current => current.filter(entry => entry.id !== item.id));
      setMessage("出品申請を取り消しました。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "取り消しに失敗しました。");
    } finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      router.replace("/");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ログアウトできませんでした。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell page-shell">
      <header className="topbar">
        <Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link>
        <nav><Link href="/listings">商品一覧</Link>{isAdmin && <Link href="/admin/review">出品審査</Link>}<Link className="button gold" href="/listings/new">出品する</Link></nav>
      </header>
      <section className="page-heading">
        <p className="eyebrow">MY ACCOUNT</p>
        <h1>マイページ</h1>
        <p className="muted">会員情報と出品状況を確認できます。</p>
      </section>
      {loading ? <p className="muted">読み込み中...</p> : <>
        <section className="auth-card" style={{ maxWidth: 700, marginBottom: 28 }}>
          <p className="eyebrow">ACCOUNT</p>
          <h2>{nickname} さん</h2>
          <div className="profile-line"><span>メールアドレス</span><b>{email}</b></div>
          <div className="actions">
            <Link className="button gold" href="/listings/new">商品を出品する</Link>
            <button className="button outline" onClick={signOut} disabled={busy}>{busy ? "処理中..." : "ログアウト"}</button>
          </div>
        </section>
        <section>
          <div className="section-heading"><div><p className="eyebrow">MY LISTINGS</p><h2>自分の出品</h2></div><span className="muted">{items.length} 件</span></div>
          {items.length === 0 ? <div className="empty-market"><h2>出品はまだありません</h2><p>最初の商品を出品してみましょう。</p><Link className="button gold" href="/listings/new">出品する</Link></div> :
            <div className="listing-grid">{items.map(item => <article className="listing-card" key={item.id}>
              <div className="listing-info">
                <span className="listing-category">{statusLabels[item.status]}</span>
                <h2>{item.title}</h2>
                <p className="muted">{item.category} ・ {new Date(item.created_at).toLocaleDateString("ja-JP")}</p>
                <strong>¥{item.price.toLocaleString("ja-JP")}</strong>
              </div>
            </article>)}</div>}
        </section>
      </>}
      {message && <p className="notice" role="status">{message}</p>}
    </main>
  );
}
