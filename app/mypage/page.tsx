"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../client";

type MyListing = {
  id: string; title: string; category: string; price: number;
  status: "pending_review" | "approved" | "rejected" | "sold"; created_at: string;
};
type Inquiry = {
  id: string; listing_id: string; buyer_id: string; message: string;
  created_at: string; read_at: string | null;
  listings: { title: string } | null;
};

const statusLabels: Record<MyListing["status"], string> = {
  pending_review: "審査中", approved: "掲載中", rejected: "非承認", sold: "売却済み",
};

export default function MyPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [items, setItems] = useState<MyListing[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [message, setMessage] = useState("");

  async function loadAccount() {
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) { router.replace("/"); return; }
    const [{ data, error }, { data: inquiryData, error: inquiryError }] = await Promise.all([
      supabase.from("listings").select("id,title,category,price,status,created_at")
        .eq("seller_id", user.id).order("created_at", { ascending: false }),
      supabase.from("listing_inquiries")
        .select("id,listing_id,buyer_id,message,created_at,read_at,listings(title)")
        .eq("seller_id", user.id).order("created_at", { ascending: false }).limit(50),
    ]);
    if (error) throw error;
    if (inquiryError) setMessage("お問い合わせ受信箱の設定が未完了です。Supabaseで supabase/marketplace.sql を実行してください。");
    setEmail(user.email ?? "");
    setNickname(user.user_metadata?.nickname ?? "会員");
    setIsAdmin(user.app_metadata?.role === "admin");
    setItems((data ?? []) as MyListing[]);
    setInquiries((inquiryData ?? []) as unknown as Inquiry[]);
  }

  useEffect(() => {
    let active = true;
    async function load() {
      try { await loadAccount(); }
      catch (error) { if (active) setMessage(error instanceof Error ? error.message : "情報を読み込めませんでした。"); }
      finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, [router]);

  async function cancelPending(item: MyListing) {
    if (!window.confirm(`「${item.title}」の出品申請を取り消しますか？`)) return;
    setBusyId(item.id); setMessage("");
    try {
      const { error } = await createClient().from("listings").delete()
        .eq("id", item.id).eq("status", "pending_review");
      if (error) throw error;
      setItems(current => current.filter(entry => entry.id !== item.id));
      setMessage("出品申請を取り消しました。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "取り消しに失敗しました。"); }
    finally { setBusyId(""); }
  }

  async function markSold(item: MyListing) {
    if (!window.confirm(`「${item.title}」を売却済みにしますか？`)) return;
    setBusyId(item.id); setMessage("");
    try {
      const { error } = await createClient().from("listings").update({ status: "sold" })
        .eq("id", item.id).eq("status", "approved");
      if (error) throw error;
      setItems(current => current.map(entry => entry.id === item.id ? { ...entry, status: "sold" } : entry));
      setMessage("売却済みに変更しました。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "変更できませんでした。"); }
    finally { setBusyId(""); }
  }

  async function markRead(item: Inquiry) {
    if (item.read_at) return;
    try {
      const now = new Date().toISOString();
      const { error } = await createClient().from("listing_inquiries").update({ read_at: now })
        .eq("id", item.id).is("read_at", null);
      if (error) throw error;
      setInquiries(current => current.map(entry => entry.id === item.id ? { ...entry, read_at: now } : entry));
    } catch (error) { setMessage(error instanceof Error ? error.message : "既読にできませんでした。"); }
  }

  async function signOut() {
    setBusy(true); setMessage("");
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      router.replace("/"); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "ログアウトできませんでした。"); }
    finally { setBusy(false); }
  }

  return (
    <main className="shell page-shell">
      <header className="topbar">
        <Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link>
        <nav><Link href="/listings">商品一覧</Link>{isAdmin && <Link href="/admin/review">出品審査</Link>}<Link className="button gold" href="/listings/new">出品する</Link></nav>
      </header>
      <section className="page-heading"><p className="eyebrow">MY ACCOUNT</p><h1>マイページ</h1><p className="muted">会員情報・出品状況・お問い合わせを確認できます。</p></section>
      {loading ? <p className="muted">読み込み中...</p> : <>
        <section className="auth-card profile-card">
          <p className="eyebrow">ACCOUNT</p><h2>{nickname} さん</h2>
          <div className="profile-line"><span>メールアドレス</span><b>{email}</b></div>
          <div className="actions"><Link className="button gold" href="/listings/new">商品を出品する</Link><button className="button outline" onClick={signOut} disabled={busy}>{busy ? "処理中..." : "ログアウト"}</button></div>
        </section>
        <section>
          <div className="section-heading"><div><p className="eyebrow">MY LISTINGS</p><h2>自分の出品</h2></div><span className="muted">{items.length} 件</span></div>
          {items.length === 0 ? <div className="empty-market"><h2>出品はまだありません</h2><p>最初の商品を出品してみましょう。</p><Link className="button gold" href="/listings/new">出品する</Link></div> :
            <div className="listing-grid">{items.map(item => <article className="listing-card my-listing-card" key={item.id}>
              <div className="listing-info"><span className="listing-category">{statusLabels[item.status]}</span><h2>{item.title}</h2>
                <p className="muted">{item.category} ・ {new Date(item.created_at).toLocaleDateString("ja-JP")}</p><strong>¥{item.price.toLocaleString("ja-JP")}</strong>
                <div className="actions">
                  {item.status === "pending_review" && <button className="button outline" disabled={!!busyId} onClick={() => cancelPending(item)}>{busyId === item.id ? "処理中..." : "申請を取り消す"}</button>}
                  {item.status === "approved" && <><Link className="button outline" href={`/listings/${item.id}`}>商品ページ</Link><button className="button gold" disabled={!!busyId} onClick={() => markSold(item)}>{busyId === item.id ? "処理中..." : "売却済みにする"}</button></>}
                </div>
              </div>
            </article>)}</div>}
        </section>
        <section className="inbox-section">
          <div className="section-heading"><div><p className="eyebrow">INQUIRIES</p><h2>購入希望・お問い合わせ</h2></div><span className="muted">{inquiries.filter(item => !item.read_at).length} 件未読</span></div>
          {inquiries.length === 0 ? <div className="empty-market"><p>お問い合わせはまだありません。</p></div> :
            <div className="inquiry-list">{inquiries.map(item => <article className={item.read_at ? "inquiry-card read" : "inquiry-card unread"} key={item.id}>
              <div className="inquiry-meta"><b>{item.listings?.title ?? "出品商品"}</b><span className="muted">{new Date(item.created_at).toLocaleString("ja-JP")}</span></div>
              <p>{item.message}</p><small className="muted">送信者ID：{item.buyer_id.slice(0, 8)}…</small>
              {!item.read_at && <button className="button outline" onClick={() => markRead(item)}>既読にする</button>}
            </article>)}</div>}
        </section>
      </>}
      {message && <p className="notice" role="status">{message}</p>}
    </main>
  );
}
