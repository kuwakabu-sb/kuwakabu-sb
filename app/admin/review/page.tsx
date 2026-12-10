"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../client";

type ReviewItem = {
  id: string; title: string; category: string; species: string | null;
  price: number; description: string; photo_url: string; created_at: string;
};

export default function AdminReviewPage() {
  const router = useRouter();
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) { router.replace("/"); return; }
      if (user.app_metadata?.role !== "admin") {
        setMessage("このページを利用する権限がありません。");
        return;
      }
      const { data, error } = await supabase.from("listings")
        .select("id,title,category,species,price,description,photo_url,created_at")
        .eq("status", "pending_review").order("created_at", { ascending: true });
      if (error) throw error;
      setItems((data ?? []) as ReviewItem[]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "審査データを読み込めませんでした。");
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function decide(item: ReviewItem, status: "approved" | "rejected") {
    const label = status === "approved" ? "掲載を承認" : "非承認";
    if (!window.confirm(`「${item.title}」を${label}しますか？`)) return;
    setBusyId(item.id); setMessage("");
    try {
      const { error } = await createClient().from("listings")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", item.id).eq("status", "pending_review");
      if (error) throw error;
      setItems(current => current.filter(entry => entry.id !== item.id));
      setMessage(`「${item.title}」を${label}しました。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更新できませんでした。");
    } finally { setBusyId(""); }
  }

  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/mypage">マイページ</Link><Link href="/listings">商品一覧</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">ADMINISTRATION</p><h1>出品審査</h1><p className="muted">写真・商品説明・価格・法令上の問題を確認してから掲載してください。</p></section>
    {message && <p className="notice" role="status">{message}</p>}
    {loading ? <p className="muted">読み込み中...</p> : items.length === 0 ? <div className="empty-market"><h2>審査待ちの商品はありません</h2><p>新しい出品申請が届くとここに表示されます。</p></div> :
      <div className="review-list">{items.map(item => <article className="review-card" key={item.id}>
        <img src={item.photo_url} alt={item.title}/>
        <div className="review-content"><p className="eyebrow">{item.category} ・ ¥{item.price.toLocaleString("ja-JP")}</p><h2>{item.title}</h2>
          {item.species && <p className="muted">{item.species}</p>}<p className="review-description">{item.description}</p>
          <p className="form-hint">申請日：{new Date(item.created_at).toLocaleString("ja-JP")}</p>
          <div className="actions"><button className="button gold" disabled={!!busyId} onClick={() => decide(item, "approved")}>{busyId === item.id ? "処理中..." : "掲載を承認"}</button><button className="button outline" disabled={!!busyId} onClick={() => decide(item, "rejected")}>非承認</button></div>
        </div>
      </article>)}</div>}
  </main>;
}
