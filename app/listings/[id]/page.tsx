"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "../../../client";

type Listing = {
  id: string; seller_id: string; title: string; category: string; species: string | null;
  price: number | null; description: string; photo_url: string; photo_urls?: string[] | null; created_at: string;
  listing_type: "sale" | "trade" | "both"; trade_want: string | null; allow_cash_difference: boolean; payment_methods?: string[] | null; shipping_methods?: string[] | null; dead_on_arrival_policy?: "not_specified" | "guarantee" | "no_guarantee"; dead_on_arrival_details?: string | null;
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
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderMessage, setOrderMessage] = useState("");
  const [buyerNote, setBuyerNote] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const [{ data, error }, { data: { user } }] = await Promise.all([
          supabase.from("listings")
            .select("id,seller_id,title,category,species,price,description,photo_url,photo_urls,created_at,listing_type,trade_want,allow_cash_difference,payment_methods,shipping_methods,dead_on_arrival_policy,dead_on_arrival_details")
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

  async function createPurchaseRequest() {
    if (!item) return;
    setOrderBusy(true);
    setOrderMessage("");
    try {
      const { data: { user }, error: authError } = await createClient().auth.getUser();
      if (authError) throw authError;
      if (!user) throw new Error("購入申請にはログインが必要です。");
      if (user.id === item.seller_id) throw new Error("自分の出品には購入申請できません。");
      if (item.listing_type === "trade" || item.price === null) throw new Error("この商品は購入申請できません。");
      if (!item.payment_methods?.includes("代金引換")) throw new Error("この出品は代金引換に対応していません。購入前に出品者へお問い合わせください。");
      if (buyerNote.trim().length > 1000) throw new Error("購入時メモは1000文字以内で入力してください。");

      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId: item.id, paymentMethod: "cod", buyerNote: buyerNote.trim() }),
      });
      const result = await response.json().catch(() => ({})) as { orderId?: string; error?: string };
      if (!response.ok) throw new Error(result.error || "購入申請を送信できませんでした。");
      if (!result.orderId) throw new Error("注文番号を取得できませんでした。");
      router.push("/orders/" + result.orderId);
    } catch (e) {
      setOrderMessage(e instanceof Error ? e.message : "購入申請を送信できませんでした。");
    } finally {
      setOrderBusy(false);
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
            <div className="actions"><button className="button outline" onClick={toggleFavorite}>{favorite ? "♥ お気に入り済み" : "♡ お気に入りに追加"}</button>{userId && userId === item.seller_id && <><Link className="button outline" href={`/listings/${item.id}/edit`}>編集</Link><Link className="button gold" href="/auctions/new">オークションに出品</Link></>}</div>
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
                        <section className="inquiry-panel"><h2>発送方法</h2><p className="muted">出品者が選択した対応可能な発送方法です。生体の種類や配送会社の規約によって利用できない場合があるため、送料・発送日・梱包方法を取引成立前に確認してください。</p><div className="payment-method-options"><strong>出品者が選択した方法</strong>{(item.shipping_methods?.length ? item.shipping_methods : ["要相談"]).map(method=><span className="payment-method-chip" key={method}>{method}</span>)}</div></section>
            {item.category !== "用品" && <section className="inquiry-panel"><h2>死着保証</h2><p><strong>{item.dead_on_arrival_policy === "guarantee" ? "死着保証あり" : item.dead_on_arrival_policy === "no_guarantee" ? "死着保証なし" : "保証条件の記載なし（購入前に必ず確認してください）"}</strong></p>{item.dead_on_arrival_details && <p className="detail-description">{item.dead_on_arrival_details}</p>}<p className="form-hint">保証条件・連絡期限・必要な証拠・返金等の対応を、購入前に出品者と確認してください。</p></section>}
            <h3>商品説明</h3>
            <p className="detail-description">{item.description}</p>
            {item.listing_type !== "trade" && item.price !== null && userId !== item.seller_id && <section className="inquiry-panel">
              <h2>支払い方法</h2>
              <p className="muted">出品者が出品時に選択した対応可能な方法です。取引成立前に支払い方法・支払時期・送料を必ず相談してください。</p>
              <div className="payment-method-options"><strong>出品者が選択した方法</strong>{(item.payment_methods?.length ? item.payment_methods : ["要相談"]).map(method=><span className="payment-method-chip" key={method}>{method}</span>)}</div>
              <p className="form-hint">クワカブSBは代金を受領・預かり・分配しません。支払い条件に双方が合意してから取引を進めてください。個人向け送金サービスの個人間送金が商品代金の受け取りに使えるとは限りません。利用するサービスの規約を確認し、認められた方法を選んでください。安全性やアカウント停止がないことは保証されません。</p>
              {userId !== item.seller_id && item.listing_type !== "trade" && item.price !== null && <div className="inquiry-panel">
                <h3>購入申請</h3>
                {!userId ? <p className="form-hint">購入申請・購入条件の相談にはログインが必要です。<Link href="/">ログインはこちら</Link></p> : item.payment_methods?.includes("代金引換") ? <>
                  <p className="form-hint">この出品は代金引換を選択しています。購入申請を送ると出品者の承認待ちになります。申請だけでは支払い・配送の手配は行われません。代金引換の利用契約や集金方法は、出品者が配送会社に確認してください。</p>
                  <label>出品者へのメモ（任意）<textarea rows={3} maxLength={1000} value={buyerNote} onChange={e => setBuyerNote(e.target.value)} placeholder="発送希望日や確認したいことなど"/></label>
                  <button type="button" className="button gold full" disabled={orderBusy} onClick={() => void createPurchaseRequest()}>{orderBusy ? "申請中..." : "代金引換で購入申請する"}</button>
                </> : <>
                  <p className="form-hint">この出品はサイト内の購入申請に対応する代金引換が選択されていません。銀行振込・現金手渡しなど、出品者が表示している方法で購入したい場合は、下のお問い合わせから条件を相談してください。</p>
                  <button type="button" className="button outline full" onClick={() => {
                    setInquiry("この商品を購入希望です。支払い方法・送料・発送日について相談させてください。");
                    document.getElementById("seller-inquiry")?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}>購入条件を相談する</button>
                </>}
                {orderMessage && <p className="notice" role="status">{orderMessage}</p>}
              </div>}
            </section>}
            {userId === item.seller_id ? <p className="notice">これはあなたの出品です。</p> :
              <section id="seller-inquiry" className="inquiry-panel">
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
