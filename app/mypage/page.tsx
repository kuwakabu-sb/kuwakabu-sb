"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../client";

type MyListing = {
  id: string; title: string; category: string; price: number | null; listing_type: "sale" | "trade" | "both";
  status: "pending_review" | "approved" | "rejected" | "sold" | "exchanged"; created_at: string;
  photo_url: string; photo_urls: string[] | null; review_note: string | null;
};
type Favorite = { listing_id: string; listings: { title: string; price: number | null; photo_url: string } | null };
type MyFee = { id: string; fee_kind: "sale" | "exchange_difference"; base_amount: number; fee_amount: number; created_at: string; order_id: string | null; exchange_request_id: string | null; payment_reported_at: string | null; payment_report_reference: string | null };
type FeePaymentRequest = { id: string; fee_id: string; admin_reply: string | null; status: "open" | "replied" | "closed"; created_at: string; replied_at: string | null };
type MyOrder = {
  id: string; listing_title_snapshot: string; item_price: number; shipping_amount: number;
  shipping_payer: "buyer" | "seller" | "to_be_agreed"; payment_method: "paypay" | "cod";
  payment_status: string; order_status: string; buyer_id: string; seller_id: string; created_at: string;
};
type ExchangeRequest = {
  id: string; listing_id: string; offered_listing_id: string | null; requester_id: string; owner_id: string;
  offer_description: string; cash_from_requester: number; cash_from_owner: number; status: string;
  created_at: string; listings: { title: string } | null;
};
type Inquiry = {
  id: string; listing_id: string; buyer_id: string; message: string;
  created_at: string; read_at: string | null; seller_reply: string | null; replied_at: string | null;
  listings: { title: string } | null;
};

const statusLabels: Record<MyListing["status"], string> = {
  pending_review: "審査中", approved: "掲載中", rejected: "非承認", sold: "売却済み", exchanged: "交換済み",
};

export default function MyPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [email, setEmail] = useState("");
  const [nickname, setNickname] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [items, setItems] = useState<MyListing[]>([]);
  const [orders, setOrders] = useState<MyOrder[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [sentInquiries, setSentInquiries] = useState<Inquiry[]>([]);
  const [unreadMessageCounts, setUnreadMessageCounts] = useState<Record<string, number>>({});
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [dueFees, setDueFees] = useState<MyFee[]>([]);
  const [feeRequests, setFeeRequests] = useState<FeePaymentRequest[]>([]);
  const [feeRequestBusy, setFeeRequestBusy] = useState<string | null>(null);
  const [receivedExchanges, setReceivedExchanges] = useState<ExchangeRequest[]>([]);
  const [sentExchanges, setSentExchanges] = useState<ExchangeRequest[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [feePaymentReferences, setFeePaymentReferences] = useState<Record<string, string>>({});
  const [feeReportBusy, setFeeReportBusy] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsVersion, setTermsVersion] = useState("2026-12-11-0pct");
  const [feesPaused, setFeesPaused] = useState(true);
  const [feeRateBasisPoints, setFeeRateBasisPoints] = useState(300);
  const [termsBusy, setTermsBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function acceptCurrentTerms() {
    const consentLabel = feesPaused ? "無料期間中（運営手数料0％）の利用規約" : `運営手数料${feeRateBasisPoints / 100}％再開後の利用規約`;
    if (!window.confirm(`${consentLabel}を確認し、同意しますか？`)) return;
    setTermsBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().rpc("accept_current_terms", { p_terms_version: termsVersion });
      if (error) throw error;
      setTermsAccepted(true);
      setMessage("利用規約への同意を記録しました。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "同意を記録できませんでした。");
    } finally {
      setTermsBusy(false);
    }
  }

  async function requestFeePaymentGuidance(feeId: string) {
    if (feeRequestBusy) return;
    setFeeRequestBusy(feeId); setMessage("");
    try {
      const { error } = await createClient().from("platform_fee_payment_requests").insert({
        fee_id: feeId, payer_id: accountId,
        message: "この手数料の支払い方法・正式な支払先を案内してください。",
      });
      if (error) {
        if (error.code === "23505") throw new Error("この手数料についての問い合わせは既に送信済みです。返信をお待ちください。");
        throw error;
      }
      const { data, error: readError } = await createClient().from("platform_fee_payment_requests")
        .select("id,fee_id,admin_reply,status,created_at,replied_at").eq("fee_id", feeId).single();
      if (readError) throw readError;
      setFeeRequests(current => [...current.filter(item => item.fee_id !== feeId), data as FeePaymentRequest]);
      setMessage("運営へ支払い案内を依頼しました。マイページで返信を確認できます。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "問い合わせを送信できませんでした。"); }
    finally { setFeeRequestBusy(null); }
  }

  async function reportFeePayment(feeId: string) {
    const reference = (feePaymentReferences[feeId] ?? "").trim();
    if (reference.length < 3 || reference.length > 120) {
      setMessage("送金後に確認できる取引番号・振込名義などを3〜120文字で入力してください。");
      return;
    }
    if (!window.confirm("実際に運営が案内した支払先へ送金済みですか？送金前なら報告しないでください。")) return;
    setFeeReportBusy(feeId);
    setMessage("");
    try {
      const { error } = await createClient().rpc("report_platform_fee_payment", {
        p_fee_id: feeId,
        p_reference: reference,
      });
      if (error) throw error;
      setFeePaymentReferences(current => ({ ...current, [feeId]: "" }));
      await loadAccount();
      setMessage("支払い報告を受け付けました。運営が実際の入金を確認するまでは未精算のままです。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "支払い報告を送信できませんでした。");
    } finally {
      setFeeReportBusy(null);
    }
  }

  async function loadUnreadMessageCounts(userId: string, inquiryIds: string[]) {
    if (inquiryIds.length === 0) { setUnreadMessageCounts({}); return; }
    const supabase = createClient();
    const { data: incomingMessages, error: messagesError } = await supabase
      .from("listing_inquiry_messages").select("id,inquiry_id")
      .in("inquiry_id", inquiryIds).neq("sender_id", userId);
    if (messagesError) throw messagesError;
    const messageRows = incomingMessages ?? [];
    if (messageRows.length === 0) { setUnreadMessageCounts({}); return; }
    const { data: readRows, error: readsError } = await supabase
      .from("listing_inquiry_message_reads").select("message_id")
      .eq("reader_id", userId).in("message_id", messageRows.map(item => item.id));
    if (readsError) throw readsError;
    const readIds = new Set((readRows ?? []).map(item => item.message_id));
    const counts: Record<string, number> = {};
    for (const item of messageRows) {
      if (!readIds.has(item.id)) counts[item.inquiry_id] = (counts[item.inquiry_id] ?? 0) + 1;
    }
    setUnreadMessageCounts(counts);
  }

  async function loadAccount() {
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) { router.replace("/"); return; }
    let currentTermsVersion = "2026-12-11-0pct";
    const { data: feePolicyData, error: feePolicyError } = await supabase.rpc("get_current_platform_fee_policy");
    if (feePolicyError) {
      setMessage("現在の運営手数料ルールを確認できませんでした。ページを再読み込みしてください。");
    } else {
      const policy = Array.isArray(feePolicyData) ? feePolicyData[0] : feePolicyData;
      if (policy?.terms_version) {
        currentTermsVersion = policy.terms_version;
        setTermsVersion(policy.terms_version);
        setFeesPaused(Boolean(policy.fees_paused));
        setFeeRateBasisPoints(Number.isFinite(Number(policy.fee_rate_basis_points)) ? Number(policy.fee_rate_basis_points) : 300);
      }
    }
    const { data: termsAcceptance, error: termsAcceptanceError } = await supabase.from("terms_acceptances")
      .select("id").eq("user_id", user.id).eq("terms_version", currentTermsVersion).maybeSingle();
    if (termsAcceptanceError) setMessage("利用規約への同意状況を確認できませんでした。ページを再読み込みしてください。");
    else setTermsAccepted(Boolean(termsAcceptance));
    const { data: feeData, error: feeError } = await supabase.from("platform_fee_ledger")
      .select("id,fee_kind,base_amount,fee_amount,created_at,order_id,exchange_request_id,payment_reported_at,payment_report_reference")
      .eq("payer_id", user.id).eq("status", "due")
      .order("created_at", { ascending: false });
    if (feeError) setMessage("未払い手数料を読み込めませんでした。");
    const { data: feeRequestData, error: feeRequestError } = await supabase.from("platform_fee_payment_requests")
      .select("id,fee_id,admin_reply,status,created_at,replied_at").eq("payer_id", user.id);
    if (feeRequestError) setMessage("支払い問い合わせを読み込めませんでした。");
    const inquirySelect = "id,listing_id,buyer_id,message,created_at,read_at,seller_reply,replied_at,listings(title)";
    const [{ data, error }, { data: inquiryData, error: inquiryError }, { data: sentData, error: sentError }, { data: receivedOrderData, error: receivedOrderError }, { data: sentOrderData, error: sentOrderError }] = await Promise.all([
      supabase.from("listings").select("id,title,category,price,listing_type,status,created_at,photo_url,photo_urls,review_note")
        .eq("seller_id", user.id).order("created_at", { ascending: false }),
      supabase.from("listing_inquiries").select(inquirySelect)
        .eq("seller_id", user.id).order("created_at", { ascending: false }).limit(50),
      supabase.from("listing_inquiries").select(inquirySelect)
        .eq("buyer_id", user.id).order("created_at", { ascending: false }).limit(50),
      supabase.from("marketplace_orders").select("id,listing_title_snapshot,item_price,shipping_amount,shipping_payer,payment_method,payment_status,order_status,buyer_id,seller_id,created_at")
        .eq("seller_id", user.id).order("created_at", { ascending: false }).limit(50),
      supabase.from("marketplace_orders").select("id,listing_title_snapshot,item_price,shipping_amount,shipping_payer,payment_method,payment_status,order_status,buyer_id,seller_id,created_at")
        .eq("buyer_id", user.id).order("created_at", { ascending: false }).limit(50),
    ]);
    if (error) throw error;
    const { data: favoriteData, error: favoriteError } = await supabase.from("listing_favorites")
      .select("listing_id,listings(title,price,photo_url)").eq("user_id", user.id).order("created_at", { ascending: false });
    if (favoriteError) setMessage("お気に入り機能を使うには supabase/features.sql の実行が必要です。");
    const exchangeSelect = "id,listing_id,offered_listing_id,requester_id,owner_id,offer_description,cash_from_requester,cash_from_owner,status,created_at,listings(title)";
    const [{ data: receivedExchangeData, error: receivedExchangeError }, { data: sentExchangeData, error: sentExchangeError }] = await Promise.all([
      supabase.from("exchange_requests").select(exchangeSelect).eq("owner_id", user.id).order("created_at", { ascending: false }).limit(50),
      supabase.from("exchange_requests").select(exchangeSelect).eq("requester_id", user.id).order("created_at", { ascending: false }).limit(50),
    ]);
    if (receivedExchangeError || sentExchangeError) setMessage("交換機能のデータベース設定が未完了です。");
    if (receivedOrderError || sentOrderError) setMessage("注文履歴を読み込めませんでした。ページを再読み込みしてください。");
    if (inquiryError || sentError) {
      setMessage("お問い合わせ機能の設定が未完了です。Supabaseで supabase/marketplace.sql を実行してください。");
    }
    setAccountId(user.id);
    setEmail(user.email ?? "");
    setNickname(user.user_metadata?.nickname ?? "会員");
    setIsAdmin(user.app_metadata?.role === "admin");
    setItems((data ?? []) as MyListing[]);
    setOrders([...new Map([...(receivedOrderData ?? []), ...(sentOrderData ?? [])].map(order => [order.id, order])).values()] as MyOrder[]);
    setInquiries((inquiryData ?? []) as unknown as Inquiry[]);
    setSentInquiries((sentData ?? []) as unknown as Inquiry[]);
    await loadUnreadMessageCounts(user.id, [...new Set([...(inquiryData ?? []).map(item => item.id), ...(sentData ?? []).map(item => item.id)])]);
    setFavorites((favoriteData ?? []) as unknown as Favorite[]);
    setDueFees((feeData ?? []) as MyFee[]);
    setFeeRequests((feeRequestData ?? []) as FeePaymentRequest[]);
    setReceivedExchanges((receivedExchangeData ?? []) as unknown as ExchangeRequest[]);
    setSentExchanges((sentExchangeData ?? []) as unknown as ExchangeRequest[]);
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
  useEffect(() => {
    if (!accountId) return;
    const supabase = createClient();
    const refreshInquiries = async () => {
      const inquirySelect = "id,listing_id,buyer_id,message,created_at,read_at,seller_reply,replied_at,listings(title)";
      const [{ data: received, error: receivedError }, { data: sent, error: sentError }] = await Promise.all([
        supabase.from("listing_inquiries").select(inquirySelect)
          .eq("seller_id", accountId).order("created_at", { ascending: false }).limit(50),
        supabase.from("listing_inquiries").select(inquirySelect)
          .eq("buyer_id", accountId).order("created_at", { ascending: false }).limit(50),
      ]);
      if (receivedError || sentError) {
        setMessage("お問い合わせをリアルタイム更新できませんでした。ページを再読み込みしてください。");
        return;
      }
      setInquiries((received ?? []) as unknown as Inquiry[]);
      setSentInquiries((sent ?? []) as unknown as Inquiry[]);
      await loadUnreadMessageCounts(accountId, [...new Set([...(received ?? []).map(item => item.id), ...(sent ?? []).map(item => item.id)])]);
    };
    const channel = supabase.channel("listing-inquiries-" + accountId)
      .on("postgres_changes", { event: "*", schema: "public", table: "listing_inquiries" }, () => {
        void refreshInquiries();
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "listing_inquiry_messages" }, () => {
        void refreshInquiries();
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "listing_inquiry_message_reads" }, () => {
        void refreshInquiries();
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [accountId]);

  async function cancelPending(item: MyListing) {
    if (!window.confirm(`「${item.title}」の出品申請を取り消しますか？`)) return;
    setBusyId(item.id); setMessage("");
    try {
      const supabase = createClient();
      const { data: deletedListing, error } = await supabase.from("listings").delete()
        .eq("id", item.id).eq("status", "pending_review").select("id").maybeSingle();
      if (error) throw error;
      if (!deletedListing) throw new Error("この出品は審査中ではないため、取り消せません。ページを再読み込みしてください。");
      setItems(current => current.filter(entry => entry.id !== item.id));

      const marker = "/storage/v1/object/public/listing-photos/";
      const photoPaths = [...new Set([item.photo_url, ...(item.photo_urls ?? [])]
        .filter((url): url is string => typeof url === "string" && url.includes(marker))
        .map(url => decodeURIComponent(url.split(marker)[1].split("?")[0]))
        .filter(path => path.startsWith(accountId + "/")))];
      if (photoPaths.length > 0) {
        const { error: cleanupError } = await supabase.storage.from("listing-photos").remove(photoPaths);
        if (cleanupError) {
          console.error("申請取消後の写真削除に失敗しました。", cleanupError);
          setMessage("出品申請は取り消しましたが、写真の削除に失敗しました。時間をおいて管理者に連絡してください。");
          return;
        }
      }
      setMessage("出品申請を取り消し、登録写真も削除しました。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "取り消しに失敗しました。"); }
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

  async function sendReply(item: Inquiry) {
    const reply = (replyDrafts[item.id] ?? item.seller_reply ?? "").trim();
    if (reply.length < 1 || reply.length > 2000) {
      setMessage("返信は1〜2000文字で入力してください。");
      return;
    }
    setBusyId(item.id); setMessage("");
    try {
      const now = new Date().toISOString();
      const { data: updated, error } = await createClient().from("listing_inquiries")
        .update({ seller_reply: reply, replied_at: now, read_at: item.read_at ?? now })
        .eq("id", item.id).select("id").maybeSingle();
      if (error) throw error;
      if (!updated) throw new Error("お問い合わせが見つからないか、返信権限がありません。ページを再読み込みしてください。");
      setInquiries(current => current.map(entry => entry.id === item.id
        ? { ...entry, seller_reply: reply, replied_at: now, read_at: entry.read_at ?? now } : entry));
      setMessage("返信を送信しました。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "返信できませんでした。"); }
    finally { setBusyId(""); }
  }

  async function cancelExchange(item: ExchangeRequest) {
    if (!window.confirm("この交換希望を取り消しますか？")) return;
    setBusyId(item.id); setMessage("");
    try {
      const { error } = await createClient().rpc("cancel_exchange_request", { p_request_id: item.id });
      if (error) throw error;
      setSentExchanges(current => current.map(entry => entry.id === item.id ? { ...entry, status: "cancelled" } : entry));
      setMessage("交換希望を取り消しました。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "交換希望を取り消せませんでした。");
    } finally { setBusyId(""); }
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
        <nav><Link href="/listings">商品一覧</Link><Link href="/rankings">サイズランキング</Link><Link href="/exchange">交換広場</Link>{isAdmin && <><Link href="/admin/rankings">サイズ審査・通報</Link><Link href="/admin/review">出品審査</Link><Link href="/admin/orders">注文管理</Link><Link href="/admin/fees">手数料台帳</Link></>}<Link className="button gold" href="/listings/new">出品する</Link></nav>
      </header>
      <section className="page-heading"><p className="eyebrow">MY ACCOUNT</p><h1>マイページ</h1><p className="muted">会員情報・出品状況・お問い合わせ・交換の連絡を確認できます。</p></section>
      {loading ? <p className="muted">読み込み中...</p> : <>
        <section className="auth-card profile-card">
          <p className="eyebrow">ACCOUNT</p><h2>{nickname} さん</h2>{isAdmin && <p className="listing-category" aria-label="運営者アカウント" style={{ color: "#D4AF37", fontWeight: 700 }}>運営者</p>}
          <div className="profile-line"><span>メールアドレス</span><b>{email}</b></div>
          <div className="actions"><Link className="button gold" href="/listings/new">商品を出品する</Link><button className="button outline" onClick={signOut} disabled={busy}>{busy ? "処理中..." : "ログアウト"}</button></div>
        </section>
        <section className="auth-card" aria-labelledby="terms-acceptance-heading">
          <p className="eyebrow">TERMS ACCEPTANCE</p>
          <h2 id="terms-acceptance-heading">運営手数料ルールの同意状況</h2>
          {termsAccepted ? <p className="form-hint">{feesPaused ? "無料期間中（0％）の利用規約への同意を記録済みです。" : `運営手数料${feeRateBasisPoints / 100}％の現行規約への同意を記録済みです。`}</p> : <>
            <p className="form-hint">{feesPaused ? "現在は無料期間中です。売買・交換ともに運営手数料は0％で、運営への支払いはありません。" : `運営手数料${feeRateBasisPoints / 100}％の再開後ルールへの同意が必要です。同意するまで手数料対象の取引完了はできません。`}</p>
            <Link className="button outline" href="/terms">利用規約を確認する</Link>
            <button className="button gold" disabled={termsBusy} onClick={() => void acceptCurrentTerms()}>{termsBusy ? "記録中..." : feesPaused ? "無料期間中の規約に同意する" : "手数料再開後の規約に同意する"}</button>
          </>}
        </section>
        <section className="auth-card" aria-label="運営手数料">
          <p className="eyebrow">PLATFORM FEES</p>
          <h2>運営手数料：{feesPaused ? "現在0％" : `${feeRateBasisPoints / 100}％`}</h2>
          {feesPaused
            ? <p className="form-hint">無料期間中の売買・交換に運営手数料はかかりません。未払い手数料を理由に新しい出品・購入・交換を制限することもありません。</p>
            : <p className="form-hint">売買は商品代金（送料除外）の${feeRateBasisPoints / 100}％、現金差額のある交換は差額の${feeRateBasisPoints / 100}％、商品同士のみの交換は0円です。この料率の規約に同意するまで、手数料対象の取引完了はできません。</p>}
        </section>
        <section className="inbox-section">
          <div className="section-heading"><div><p className="eyebrow">MY ORDERS</p><h2>注文・購入履歴</h2></div><span className="muted">{orders.length} 件</span></div>
          {orders.length === 0 ? <div className="empty-market"><p>注文履歴はまだありません。</p></div> : <div className="inquiry-list">
            {orders.map(order => <article className="inquiry-card" key={order.id}>
              <div className="inquiry-meta"><b>{order.listing_title_snapshot}</b><span className="muted">{order.buyer_id === accountId ? "購入者" : "出品者"}</span></div>
              <p>商品価格：{"¥" + order.item_price.toLocaleString("ja-JP")} ／ {order.payment_method === "paypay" ? "PayPay" : "着払い"}</p>
              <p className="muted">状態：{order.order_status === "pending_seller_acceptance" ? "出品者の承認待ち" : order.order_status === "accepted" ? "承認済み" : order.order_status === "shipped" ? "発送済み" : order.order_status === "completed" ? "取引完了" : order.order_status === "rejected" ? "辞退" : order.order_status === "cancelled" ? "キャンセル" : order.order_status}</p>
              <Link className="button outline" href={"/orders/" + order.id}>注文内容を開く</Link>
            </article>)}
          </div>}
        </section>
        <section>
          <div className="section-heading"><div><p className="eyebrow">MY LISTINGS</p><h2>自分の出品</h2></div><span className="muted">{items.length} 件</span></div>
          {items.length === 0 ? <div className="empty-market"><h2>出品はまだありません</h2><p>最初の商品を出品してみましょう。</p><Link className="button gold" href="/listings/new">出品する</Link></div> :
            <div className="listing-grid">{items.map(item => <article className="listing-card my-listing-card" key={item.id}>
              <div className="listing-info"><span className="listing-category">{statusLabels[item.status]}</span><h2>{item.title}</h2>
                <p className="muted">{item.category} ・ {new Date(item.created_at).toLocaleDateString("ja-JP")}</p><strong>{item.price === null ? "交換希望" : `¥${item.price.toLocaleString("ja-JP")}`}</strong>
                {item.status === "rejected" && item.review_note && <p className="form-hint">運営からのコメント：{item.review_note}</p>}
                <div className="actions">
                  {item.status === "pending_review" && <button className="button outline" disabled={!!busyId} onClick={() => cancelPending(item)}>{busyId === item.id ? "処理中..." : "申請を取り消す"}</button>}
                  {item.status === "approved" && <><Link className="button outline" href={`/listings/${item.id}`}>商品ページ</Link><Link className="button outline" href={`/listings/${item.id}/edit`}>編集</Link><span className="form-hint">売買成立時は注文手続きから完了してください。</span></> }
                  {(item.status === "pending_review" || item.status === "rejected") && <Link className="button outline" href={`/listings/${item.id}/edit`}>{item.status === "rejected" ? "修正して再申請" : "編集"}</Link>}
                  {item.status === "rejected" && <p className="form-hint">非承認の商品です。内容を修正して再審査に提出できます。</p>}
                </div>
              </div>
            </article>)}</div>}
        </section>
        <section className="inbox-section">
          <div className="section-heading"><div><p className="eyebrow">SAVED ITEMS</p><h2>お気に入り</h2></div><span className="muted">{favorites.length} 件</span></div>
          {favorites.length === 0 ? <div className="empty-market"><p>お気に入り登録した商品はありません。</p></div> :
            <div className="listing-grid">{favorites.map(f => f.listings && <Link className="listing-card" href={`/listings/${f.listing_id}`} key={f.listing_id}><img src={f.listings.photo_url} alt={f.listings.title}/><div className="listing-info"><h2>{f.listings.title}</h2><strong>{f.listings.price === null ? "交換希望" : `¥${f.listings.price.toLocaleString("ja-JP")}`}</strong></div></Link>)}</div>}
        </section>
        <section className="inbox-section">
          <div className="section-heading"><div><p className="eyebrow">SALES HISTORY</p><h2>販売履歴</h2></div><span className="muted">{items.filter(item => item.status === "sold").length} 件</span></div>
          {items.filter(item => item.status === "sold").length === 0 ? <div className="empty-market"><p>売却済みの商品はまだありません。</p></div> :
            <div className="inquiry-list">{items.filter(item => item.status === "sold").map(item => <article className="inquiry-card" key={item.id}><div className="inquiry-meta"><b>{item.title}</b><span className="muted">売却済み</span></div><p>{item.category} ・ {item.price === null ? "価格未設定" : `¥${item.price.toLocaleString("ja-JP")}`}</p><small className="muted">出品日：{new Date(item.created_at).toLocaleDateString("ja-JP")}</small></article>)}</div>}
        </section>
        <section className="inbox-section">
          <div className="section-heading"><div><p className="eyebrow">INBOX</p><h2>届いたお問い合わせ</h2></div><span className="muted">{inquiries.filter(item => !item.read_at).length} 件未読</span></div>
          {inquiries.length === 0 ? <div className="empty-market"><p>お問い合わせはまだありません。</p></div> :
            <div className="inquiry-list">{inquiries.map(item => <article className={item.read_at ? "inquiry-card read" : "inquiry-card unread"} key={item.id}>
              <div className="inquiry-meta"><b>{item.listings?.title ?? "出品商品"}</b><span className="muted">{new Date(item.created_at).toLocaleString("ja-JP")}</span></div>
              <p>{item.message}</p><small className="muted">送信者ID：{item.buyer_id.slice(0, 8)}…</small><div className="actions"><Link className="button outline" href={`/inquiries/${item.id}`}>チャットを開く{(unreadMessageCounts[item.id] ?? 0) > 0 ? `（未読 ${unreadMessageCounts[item.id]}）` : ""}</Link></div>
              <label className="reply-label">出品者からの返信<textarea rows={3} maxLength={2000} value={replyDrafts[item.id] ?? item.seller_reply ?? ""} onChange={e => setReplyDrafts(current => ({ ...current, [item.id]: e.target.value }))} placeholder="質問への回答を入力" /></label>
              <div className="actions">
                {!item.read_at && <button className="button outline" onClick={() => markRead(item)}>既読にする</button>}
                <button className="button gold" disabled={busyId === item.id} onClick={() => sendReply(item)}>{busyId === item.id ? "送信中..." : item.seller_reply ? "返信を更新" : "返信を送信"}</button>
              </div>
            </article>)}</div>}
        </section>
        <section className="inbox-section">
          <div className="section-heading"><div><p className="eyebrow">SENT MESSAGES</p><h2>自分から送ったお問い合わせ</h2></div><span className="muted">{sentInquiries.length} 件</span></div>
          {sentInquiries.length === 0 ? <div className="empty-market"><p>送信したお問い合わせはありません。</p></div> :
            <div className="inquiry-list">{sentInquiries.map(item => <article className="inquiry-card" key={item.id}>
              <div className="inquiry-meta"><b>{item.listings?.title ?? "出品商品"}</b><span className="muted">{new Date(item.created_at).toLocaleString("ja-JP")}</span></div>
              <p>{item.message}</p>
              <div className="actions"><Link className="button outline" href={`/inquiries/${item.id}`}>チャットを開く</Link></div>
              {item.seller_reply ? <div className="seller-reply"><b>出品者からの返信</b><p>{item.seller_reply}</p><small className="muted">{item.replied_at ? new Date(item.replied_at).toLocaleString("ja-JP") : ""}</small></div> : <p className="muted">出品者からの返信をお待ちください。</p>}
            </article>)}</div>}
        </section>
        <section className="inbox-section">
          <div className="section-heading"><div><p className="eyebrow">EXCHANGE WAITING ROOM</p><h2>届いた交換希望者</h2></div><span className="muted">{receivedExchanges.filter(item => ["pending","negotiating"].includes(item.status)).length} 件</span></div>
          {receivedExchanges.length === 0 ? <div className="empty-market"><p>交換希望者はまだいません。</p></div> :
            <div className="inquiry-list">{Array.from(new Map(receivedExchanges.map(item => [item.listing_id, item])).values()).map(item => {
              const count = receivedExchanges.filter(entry => entry.listing_id === item.listing_id && ["pending","negotiating"].includes(entry.status)).length;
              return <article className="inquiry-card" key={item.listing_id}>
                <div className="inquiry-meta"><b>{item.listings?.title ?? "交換出品"}</b><span className="muted">希望者 {count} 人</span></div>
                <Link className="button gold" href={`/exchange/${item.listing_id}/applicants`}>希望者を比較して選ぶ</Link>
              </article>;
            })}</div>}
        </section>
        <section className="inbox-section">
          <div className="section-heading"><div><p className="eyebrow">MY EXCHANGE REQUESTS</p><h2>自分が申し込んだ交換</h2></div><span className="muted">{sentExchanges.length} 件</span></div>
          {sentExchanges.length === 0 ? <div className="empty-market"><p>申し込んだ交換はありません。</p></div> : <div className="inquiry-list">{sentExchanges.map(item => <article className="inquiry-card" key={item.id}>
            <div className="inquiry-meta"><b>{item.listings?.title ?? "交換希望商品"}</b><span className="muted">{item.status === "pending" ? "出品者の選考待ち" : item.status === "negotiating" ? "交渉中" : item.status === "failed" ? "交渉失敗" : item.status === "not_selected" ? "今回は選ばれませんでした" : item.status === "cancelled" ? "申請取消" : item.status === "completed" ? "交換完了" : item.status}</span></div>
            <p>{item.offer_description}</p><p className="muted">差額提案：{item.cash_from_requester>0 ? `希望者から出品者へ ¥${item.cash_from_requester.toLocaleString("ja-JP")}` : item.cash_from_owner>0 ? `出品者から希望者へ ¥${item.cash_from_owner.toLocaleString("ja-JP")}` : "現金差額なし"}</p>
            {["negotiating","failed","completed"].includes(item.status) && <Link className="button outline" href={`/exchange/${item.id}`}>交換チャットを開く</Link>}
            {item.status === "pending" && <div className="actions"><p className="form-hint">出品者が候補を選ぶまでお待ちください。</p><button className="button outline" disabled={!!busyId} onClick={() => cancelExchange(item)}>{busyId === item.id ? "処理中..." : "申請を取り消す"}</button></div>}
          </article>)}</div>}
        </section>
      </>}
      {message && <p className="notice" role="status">{message}</p>}
    </main>
  );
}
