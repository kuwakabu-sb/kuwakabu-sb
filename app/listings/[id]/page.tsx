"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams } from "next/navigation";
import { createClient } from "../../../client";

type Listing = {
  id: string; seller_id: string; title: string; category: string; species: string | null;
  price: number; description: string; photo_url: string; created_at: string;
};

export default function ListingDetailPage() {
  const params = useParams<{ id: string }>();
  const [item, setItem] = useState<Listing | null>(null);
  const [userId, setUserId] = useState("");
  const [message, setMessage] = useState("");
  const [inquiry, setInquiry] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const [{ data, error }, { data: { user } }] = await Promise.all([
          supabase.from("listings")
            .select("id,seller_id,title,category,species,price,description,photo_url,created_at")
            .eq("id", params.id).eq("status", "approved").single(),
          supabase.auth.getUser(),
        ]);
        if (error) throw error;
        if (active) {
          setItem(data as Listing);
          setUserId(user?.id ?? "");
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "商品を表示できません。");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [params.id]);

  async function sendInquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item) return;
    setSending(true);
    setMessage("");
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error("お問い合わせにはログインが必要です。");
      if (user.id === item.seller_id) throw new Error("自分の出品にはお問い合わせできません。");
      const { error: insertError } = await supabase.from("listing_inquiries").insert({
        listing_id: item.id,
        buyer_id: user.id,
        seller_id: item.seller_id,
        message: inquiry.trim(),
      });
      if (insertError) throw insertError;
      setInquiry("");
      setMessage("出品者へお問い合わせを送信しました。返信はマイページで確認できます。");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "送信できませんでした。");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="shell page-shell">
      <header className="topbar">
        <Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link>
        <nav><Link href="/listings">商品一覧</Link><Link href="/mypage">マイページ</Link></nav>
      </header>
      {loading ? <p className="muted">読み込み中...</p> : !item ?
        <div className="empty-market"><h2>商品が見つかりません</h2><p className="muted">{error}</p><Link className="button outline" href="/listings">商品一覧へ戻る</Link></div> :
        <article className="detail-layout">
          <img src={item.photo_url} alt={item.title} />
          <div>
            <p className="eyebrow">{item.category}</p>
            <h1>{item.title}</h1>
            {item.species && <p className="muted">{item.species}</p>}
            <p className="detail-price">¥{item.price.toLocaleString("ja-JP")}</p>
            <h3>商品説明</h3>
            <p className="detail-description">{item.description}</p>
            <section className="inquiry-panel">
              <h2>お支払いについて</h2>
              <p className="muted">クワカブSBの決済方針：PayPayまたは着払い。クレジットカード払いは取り扱いません。</p>
              <p className="form-hint">売買成立時、出品者の売上から商品価格の3％をクワカブSBの販売手数料とする方針です。決済会社の費用を含む最終的な請求・精算方法は、決済機能の導入前に確定します。</p>
              <p className="form-hint">現在、サイト内決済・購入確定機能はまだ準備中です。このページから代金を支払うことはできません。</p>
            </section>
            {userId === item.seller_id ? <p className="notice">これはあなたの出品です。</p> :
              <section className="inquiry-panel">
                <h2>出品者にお問い合わせ</h2>
                <p className="muted">質問や購入希望を送れます。送信内容は出品者とあなたのみが確認できます。</p>
                <form className="listing-form inquiry-form" onSubmit={sendInquiry}>
                  <label>メッセージ<textarea required minLength={5} maxLength={2000} rows={5} value={inquiry} onChange={e => setInquiry(e.target.value)} placeholder="商品の状態や発送方法について質問できます。" /></label>
                  <button className="button gold full" disabled={sending}>{sending ? "送信中..." : "お問い合わせを送信"}</button>
                </form>
                {message && <p className="notice" role="status">{message}</p>}
              </section>}
            <Link className="button outline" href="/listings">商品一覧へ戻る</Link>
          </div>
        </article>}
    </main>
  );
}
