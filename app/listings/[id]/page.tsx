"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "../../../client";

type Listing = {
  id: string; seller_id: string; title: string; category: string; species: string | null;
  price: number | null; description: string; photo_url: string; photo_urls?: string[] | null; created_at: string;
  listing_type: "sale" | "trade" | "both"; trade_want: string | null; allow_cash_difference: boolean; payment_methods?: string[] | null;
};

export default function ListingDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [item, setItem] = useState<Listing | null>(null);
  const [activePhoto, setActivePhoto] = useState(0);
  const [userId, setUserId] = useState("");
  const [message, setMessage] = useState("");
  const [inquiry, setInquiry] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [favorite, setFavorite] = useState(false);
  const [reportReason, setReportReason] = useState("商品説明・写真の問題");
  const [reportDetails, setReportDetails] = useState("");
  const [reportMessage, setReportMessage] = useState("");
  const [exchangeOffer, setExchangeOffer] = useState("");
  const [myExchangeListings, setMyExchangeListings] = useState<{id:string;title:string;photo_url:string}[]>([]);
  const [offeredListingId, setOfferedListingId] = useState("");
  const [exchangeCash, setExchangeCash] = useState("0");
  const [exchangeCashDirection, setExchangeCashDirection] = useState<"requester" | "owner">("requester");
  const [exchangeMessage, setExchangeMessage] = useState("");
  const [exchangeBusy, setExchangeBusy] = useState(false);
  const [exchangeCount, setExchangeCount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<"paypay" | "cod">("cod");
  const [purchaseBusy, setPurchaseBusy] = useState(false);
  const [purchaseMessage, setPurchaseMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const [{ data, error }, { data: { user } }] = await Promise.all([
          supabase.from("listings")
            .select("id,seller_id,title,category,species,price,description,photo_url,photo_urls,created_at,listing_type,trade_want,allow_cash_difference,payment_methods")
            .eq("id", params.id).eq("status", "approved").single(),
          supabase.auth.getUser(),
        ]);
        if (error) throw error;
        if (active) {
          setItem(data as Listing);
          try {
            const storageKey = "kuwakabu_sb_recently_viewed_v1";
            const current = JSON.parse(window.localStorage.getItem(storageKey) || "[]");
            const ids = Array.isArray(current) ? current.filter((id): id is string => typeof id === "string") : [];
            window.localStorage.setItem(storageKey, JSON.stringify([params.id, ...ids.filter(id => id !== params.id)].slice(0, 12)));
          } catch {
            // Browsing history is optional; the listing page should work if storage is unavailable.
          }
          setUserId(user?.id ?? "");
          if (user) {
            const { data: ownExchangeItems } = await supabase.from("listings").select("id,title,photo_url").eq("seller_id", user.id).eq("status", "approved").in("listing_type", ["trade", "both"]).order("created_at", { ascending: false });
            if (active) setMyExchangeListings((ownExchangeItems ?? []) as {id:string;title:string;photo_url:string}[]);
            const { data: saved } = await supabase.from("listing_favorites").select("listing_id").eq("user_id", user.id).eq("listing_id", params.id).maybeSingle();
            if (active) setFavorite(!!saved);
          }
          const { data: counts } = await supabase.rpc("get_exchange_interest_counts", { p_listing_ids: [params.id] });
          if (active) setExchangeCount(Number(counts?.[0]?.interest_count ?? 0));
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

  async function toggleFavorite() {
    if (!userId) { setReportMessage("お気に入り登録にはログインが必要です。"); return; }
    const supabase = createClient();
    const result = favorite
      ? await supabase.from("listing_favorites").delete().eq("user_id", userId).eq("listing_id", params.id)
      : await supabase.from("listing_favorites").insert({ user_id: userId, listing_id: params.id });
    if (result.error) { setReportMessage(result.error.message); return; }
    setFavorite(!favorite);
  }

  async function sendReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) { setReportMessage("通報にはログインが必要です。"); return; }
    if (reportDetails.trim().length < 5 || reportDetails.trim().length > 1500) { setReportMessage("通報の詳細は空白を除いて5〜1500文字で入力してください。"); return; }
    const { error } = await createClient().from("listing_reports").insert({ listing_id: params.id, reporter_id: userId, reason: reportReason, details: reportDetails.trim() });
    setReportMessage(error ? (error.code === "23505" ? "この商品はすでに通報済みです。" : error.message) : "通報を受け付けました。管理者が確認します。");
    if (!error) setReportDetails("");
  }

  async function sendExchangeRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setExchangeBusy(true); setExchangeMessage("");
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error("交換申請にはログインが必要です。");
      if (!item || user.id === item.seller_id) throw new Error("自分の出品には交換申請できません。");
      if (!offeredListingId) throw new Error("交換に出す自分の商品を選んでください。");
      if (exchangeOffer.trim().length < 5 || exchangeOffer.trim().length > 1500) throw new Error("交換する商品の補足は空白を除いて5〜1500文字で入力してください。");
      const cash = Number(exchangeCash || "0");
      if (!Number.isInteger(cash) || cash < 0 || cash > 99999999) throw new Error("差額は0〜99,999,999円で入力してください。");
      const { error } = await supabase.from("exchange_requests").insert({ listing_id: item.id, offered_listing_id: offeredListingId || null, owner_id: item.seller_id, requester_id: user.id, offer_description: exchangeOffer.trim(), cash_from_requester: exchangeCashDirection === "requester" ? cash : 0, cash_from_owner: exchangeCashDirection === "owner" ? cash : 0, status: "pending" });
      if (error) { if (error.code === "23505") throw new Error("この出品には交換申請済みです。"); throw error; }
      setExchangeOffer(""); setExchangeCash("0");
      setExchangeMessage("交換申請を送信しました。出品者が選ぶと専用チャットで交渉できます。");
    } catch (e) { setExchangeMessage(e instanceof Error ? e.message : "交換申請を送信できませんでした。"); }
    finally { setExchangeBusy(false); }
  }
  async function createOrder() {
    if (!item) return;
    if (!userId) { setPurchaseMessage("購入申請にはログインが必要です。"); return; }
    if (userId === item.seller_id) { setPurchaseMessage("自分の出品は購入できません。"); return; }
    setPurchaseBusy(true);
    setPurchaseMessage("");
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId: item.id, paymentMethod }),
      });
      const result = await response.json().catch(() => ({})) as { orderId?: string; error?: string };
      if (!response.ok || !result.orderId) throw new Error(result.error || "購入申請を作成できませんでした。");
      router.push("/orders/" + result.orderId);
    } catch (e) {
      setPurchaseMessage(e instanceof Error ? e.message : "購入申請を作成できませんでした。");
    } finally {
      setPurchaseBusy(false);
    }
  }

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
      if (inquiry.trim().length < 5 || inquiry.trim().length > 2000) throw new Error("お問い合わせは空白を除いて5〜2000文字で入力してください。");
      const { data: existingInquiry, error: lookupError } = await supabase.from("listing_inquiries")
        .select("id").eq("listing_id", item.id).eq("buyer_id", user.id).maybeSingle();
      if (lookupError) throw lookupError;
      if (existingInquiry) {
        router.push("/inquiries/" + existingInquiry.id);
        return;
      }
      const { data: createdInquiry, error: insertError } = await supabase.from("listing_inquiries").insert({
        listing_id: item.id,
        buyer_id: user.id,
        seller_id: item.seller_id,
        message: inquiry.trim(),
      }).select("id").single();
      if (insertError) {
        if (insertError.code === "23505") {
          const { data: concurrentInquiry, error: concurrentLookupError } = await supabase.from("listing_inquiries")
            .select("id").eq("listing_id", item.id).eq("buyer_id", user.id).maybeSingle();
          if (concurrentLookupError) throw concurrentLookupError;
          if (concurrentInquiry) {
            router.push("/inquiries/" + concurrentInquiry.id);
            return;
          }
        }
        throw insertError;
      }
      if (!createdInquiry) throw new Error("お問い合わせを作成できませんでした。");
      setInquiry("");
      router.push("/inquiries/" + createdInquiry.id);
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
        <nav><Link href="/listings">商品一覧</Link><Link href="/exchange">交換広場</Link><Link href="/mypage">マイページ</Link></nav>
      </header>
      {loading ? <p className="muted">読み込み中...</p> : !item ?
        <div className="empty-market"><h2>商品が見つかりません</h2><p className="muted">{error}</p><Link className="button outline" href="/listings">商品一覧へ戻る</Link></div> :
        <article className="detail-layout">
          <div className="detail-gallery"><img className="detail-main-photo" src={(item.photo_urls?.length ? item.photo_urls : [item.photo_url])[activePhoto] || item.photo_url} alt={item.title} />{(item.photo_urls?.length ?? 0) > 1 && <div className="detail-thumbnails">{item.photo_urls!.map((url,index)=><button type="button" key={url} className={activePhoto===index?"detail-thumbnail active":"detail-thumbnail"} onClick={()=>setActivePhoto(index)} aria-label={`写真 ${index+1} を表示`}><img src={url} alt=""/></button>)}</div>}</div>
          <div>
            <p className="eyebrow">{item.category}</p>
            <h1>{item.title}</h1>
            {item.species && <p className="muted">{item.species}</p>}
            {item.listing_type !== "trade" && item.price !== null && <p className="detail-price">¥{item.price.toLocaleString("ja-JP")}</p>}
            {item.listing_type === "trade" && <p className="detail-price">交換希望</p>}
            {item.listing_type === "both" && <p className="form-hint">販売・交換どちらも相談可能</p>}
            <div className="actions"><button className="button outline" onClick={toggleFavorite}>{favorite ? "♥ お気に入り済み" : "♡ お気に入りに追加"}</button>{userId && userId === item.seller_id && <Link className="button outline" href={`/listings/${item.id}/edit`}>編集</Link>}</div>
            {item.listing_type !== "sale" && <section className="inquiry-panel">
              <h2>交換希望条件</h2><p className="detail-description">{item.trade_want}</p>
              <p className="form-hint">現在の交換希望者：{exchangeCount}人</p>
              {item.allow_cash_difference && <p className="form-hint">差額の現金調整も相談可能です。現在は無料期間中のため、差額が発生しても運営手数料は0円です。</p>}
              <p className="form-hint">無料期間中は交換の運営手数料は0円です。送料は原則としてお互いが自分の発送分を負担します。</p>
              {userId === item.seller_id && <div className="inquiry-panel"><h3>交換希望者</h3><p className="muted">現在 {exchangeCount} 人が交換を希望しています。</p><Link className="button gold" href={`/exchange/${item.id}/applicants`}>希望者を比較して選ぶ</Link></div>}
              {userId !== item.seller_id && (!userId ? <div className="inquiry-panel"><p>交換申請にはログインが必要です。</p><Link className="button gold" href="/">トップページでログイン</Link></div> :
                myExchangeListings.length === 0 ? <p className="form-hint">交換申請には、先に自分の商品を出品して審査承認を受けてください。</p> :
                <form className="listing-form inquiry-form" onSubmit={sendExchangeRequest}>
                  <h3>この商品に交換を申し込む</h3>
                  <label>自分が交換に出す商品<select required value={offeredListingId} onChange={e=>setOfferedListingId(e.target.value)}><option value="">交換に出す自分の出品を選択</option>{myExchangeListings.map(own=><option key={own.id} value={own.id}>{own.title}</option>)}</select></label>
                  <label>交換する商品の補足<textarea required minLength={5} maxLength={1500} rows={4} value={exchangeOffer} onChange={e=>setExchangeOffer(e.target.value)} placeholder="種類、サイズ、産地、羽化日、状態などを入力してください。"/></label>
                  {item.allow_cash_difference && <><label>差額を追加で支払う人<select value={exchangeCashDirection} onChange={e=>setExchangeCashDirection(e.target.value as "requester" | "owner")}><option value="requester">自分（交換希望者）から出品者へ</option><option value="owner">出品者から自分へ</option></select></label><label>現金差額（円）<input type="number" min="0" max="99999999" step="1" value={exchangeCash} onChange={e=>setExchangeCash(e.target.value)}/></label></>}
                  <button className="button gold full" disabled={exchangeBusy||!offeredListingId}>{exchangeBusy ? "申請中..." : "交換を申し込む"}</button>
                </form>)}{exchangeMessage && <p className="notice" role="status">{exchangeMessage}</p>}
            </section>}
            <h3>商品説明</h3>
            <p className="detail-description">{item.description}</p>
            {item.listing_type !== "trade" && item.price !== null && userId !== item.seller_id && <section className="inquiry-panel">
              <h2>購入申請</h2>
              <p className="muted">支払い方法を選んで、出品者へ購入申請を送れます。クレジットカード払いはありません。</p>
              <label>支払い方法
                <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as "paypay" | "cod")}>
                  <option value="paypay" disabled>PayPay（準備中・現在利用不可）</option>
                  <option value="cod">代金引換（配送会社の集金機能・未接続）</option>
                </select>
              </label>
              <p className="form-hint">商品価格：¥{item.price.toLocaleString("ja-JP")} ／ 運営手数料：0円（無料期間中）</p>
              <p className="form-hint">クワカブSBは代金を預かったり決済したりしません。支払い条件に双方が合意してから取引を進めてください。</p>
              {!userId && <p className="form-hint">購入申請にはログインが必要です。</p>}
              <button className="button gold full" type="button" onClick={createOrder} disabled={purchaseBusy || !userId}>
                {purchaseBusy ? "申請中..." : "購入を申請する"}
              </button>
              {purchaseMessage && <p className="notice" role="status">{purchaseMessage}</p>}
            </section>}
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
            {userId !== item.seller_id && <section className="inquiry-panel"><h2>この商品を通報する</h2><form className="listing-form inquiry-form" onSubmit={sendReport}><label>通報理由<select value={reportReason} onChange={e => setReportReason(e.target.value)}><option>禁止商品・法令違反の疑い</option><option>商品説明・写真の問題</option><option>価格・取引条件の問題</option><option>詐欺・迷惑行為</option><option>その他</option></select></label><label>詳細<textarea required minLength={5} maxLength={1500} rows={4} value={reportDetails} onChange={e => setReportDetails(e.target.value)} placeholder="問題の内容を具体的に入力してください。" /></label><button className="button outline">通報を送信</button></form>{reportMessage && <p className="notice" role="status">{reportMessage}</p>}</section>}
            <Link className="button outline" href="/listings">商品一覧へ戻る</Link>
          </div>
        </article>}
    </main>
  );
}
