"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "../../../../client";

type Listing = { id: string; title: string; seller_id: string; status: string; listing_type: string };
type Request = {
  id: string; requester_id: string; offered_listing_id: string | null;
  offer_description: string; cash_from_requester: number; cash_from_owner: number; owner_confirmed_at: string | null; requester_confirmed_at: string | null; status: string; created_at: string;
};
type Offered = { id: string; title: string; category: string; species: string | null; photo_url: string; price: number | null };
type Profile = { id: string; nickname: string };

const labels: Record<string, string> = {
  pending: "選考待ち", negotiating: "交渉中", failed: "交渉失敗",
  not_selected: "今回は選ばれませんでした", cancelled: "申請取消", completed: "交換完了",
};

export default function ExchangeApplicantsPage() {
  const { listingId } = useParams<{ listingId: string }>();
  const router = useRouter();
  const [listing, setListing] = useState<Listing | null>(null);
  const [requests, setRequests] = useState<Request[]>([]);
  const [offered, setOffered] = useState<Record<string, Offered>>({});
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) { router.replace("/"); return; }
    const { data: target, error: targetError } = await supabase.from("listings")
      .select("id,title,seller_id,status,listing_type").eq("id", listingId).single();
    if (targetError) throw targetError;
    if (target.seller_id !== user.id) throw new Error("この交換希望者一覧を見る権限がありません。");
    setListing(target as Listing);
    const { data: rows, error: requestError } = await supabase.from("exchange_requests")
      .select("id,requester_id,offered_listing_id,offer_description,cash_from_requester,cash_from_owner,owner_confirmed_at,requester_confirmed_at,status,created_at")
      .eq("listing_id", listingId).order("created_at", { ascending: true });
    if (requestError) throw requestError;
    const requestRows = (rows ?? []) as Request[];
    setRequests(requestRows);
    const listingIds = [...new Set(requestRows.map(x => x.offered_listing_id).filter((x): x is string => !!x))];
    const userIds = [...new Set(requestRows.map(x => x.requester_id))];
    const [offerResult, profileResult] = await Promise.all([
      listingIds.length ? supabase.from("listings").select("id,title,category,species,photo_url,price").in("id", listingIds) : Promise.resolve({ data: [], error: null }),
      userIds.length ? supabase.from("profiles").select("id,nickname").in("id", userIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (offerResult.error) throw offerResult.error;
    if (profileResult.error) throw profileResult.error;
    setOffered(Object.fromEntries(((offerResult.data ?? []) as Offered[]).map(x => [x.id, x])));
    setProfiles(Object.fromEntries(((profileResult.data ?? []) as Profile[]).map(x => [x.id, x.nickname])));
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try { await load(); }
      catch (e) { if (active) setMessage(e instanceof Error ? e.message : "交換希望者を読み込めませんでした。"); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [listingId]);

  async function runAction(requestId: string, action: "select_exchange_candidate" | "fail_exchange_negotiation" | "confirm_exchange_completion") {
    const confirmText = action === "select_exchange_candidate" ? "この希望者を選んで交渉を開始しますか？" :
      action === "fail_exchange_negotiation" ? "この交渉を「交渉失敗」として終了しますか？" :
      "交換が完了したことを確認しますか？双方が確認すると交換完了になります。";
    if (!window.confirm(confirmText)) return;
    setBusyId(requestId); setMessage("");
    try {
      const { data, error } = await createClient().rpc(action, { p_request_id: requestId });
      if (error) throw error;
      await load();
      setMessage(action === "select_exchange_candidate" ? "希望者を選びました。専用チャットで交渉できます。" :
        action === "fail_exchange_negotiation" ? "交渉を失敗として終了しました。次の希望者を選べます。" :
        data === "completed" ? "双方の確認が完了し、交換が成立しました。" : "あなたの完了確認を受け付けました。相手の確認を待っています。");
    } catch (e) { setMessage(e instanceof Error ? e.message : "処理に失敗しました。"); }
    finally { setBusyId(""); }
  }

  const pendingCount = requests.filter(x => x.status === "pending").length;
  const negotiating = requests.find(x => x.status === "negotiating");

  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link>
      <nav><Link href="/exchange">交換広場</Link><Link href="/mypage">マイページ</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">EXCHANGE WAITING ROOM</p><h1>交換希望者一覧</h1>
      <p className="muted">{listing?.title ?? "交換商品"} ・ 希望者 {requests.filter(x => ["pending","negotiating"].includes(x.status)).length} 人</p>
      <p className="muted">候補を比較して1人を選ぶと、その相手との専用チャットが始まります。</p></section>
    {loading ? <p className="muted">読み込み中...</p> : <>
      {negotiating && <section className="inquiry-panel">
        <h2>現在交渉中の相手がいます</h2>
        <p>交渉がまとまらない場合は「交渉失敗」にすると、ほかの選考待ち候補を選べます。</p><p className="form-hint">出品者の完了確認：{negotiating.owner_confirmed_at ? "確認済み" : "未確認"} ／ 希望者の完了確認：{negotiating.requester_confirmed_at ? "確認済み" : "未確認"}</p>
        <Link className="button gold" href={`/exchange/${negotiating.id}`}>交渉チャットを開く</Link>
        <div className="actions"><button className="button outline" disabled={!!busyId} onClick={() => runAction(negotiating.id, "fail_exchange_negotiation")}>交渉失敗にする</button>
          <button className="button gold" disabled={!!busyId} onClick={() => runAction(negotiating.id, "confirm_exchange_completion")}>交換完了を確認する</button></div>
      </section>}
      <section className="inbox-section">
        <div className="section-heading"><div><p className="eyebrow">CANDIDATES</p><h2>選考待ちの希望者</h2></div><span className="muted">{pendingCount} 人</span></div>
        {pendingCount === 0 ? <div className="empty-market"><p>現在、選考待ちの希望者はいません。</p></div> :
          <div className="inquiry-list">{requests.filter(x => x.status === "pending").map((request, index) => {
            const offer = request.offered_listing_id ? offered[request.offered_listing_id] : undefined;
            return <article className="inquiry-card" key={request.id}>
              <div className="inquiry-meta"><b>{profiles[request.requester_id] || `希望者 ${index + 1}`}</b><span className="muted">{labels[request.status]}</span></div>
              {offer && <div className="listing-card"><img src={offer.photo_url} alt={offer.title}/><div className="listing-info"><h3>{offer.title}</h3><p className="muted">{offer.category}{offer.species ? " ・ " + offer.species : ""}</p>{offer.price !== null && <strong>参考出品価格：¥{offer.price.toLocaleString("ja-JP")}</strong>}</div></div>}
              <p>{request.offer_description}</p>
              <p className="muted">差額提案：{request.cash_from_requester>0 ? `希望者から出品者へ ¥${request.cash_from_requester.toLocaleString("ja-JP")}` : request.cash_from_owner>0 ? `出品者から希望者へ ¥${request.cash_from_owner.toLocaleString("ja-JP")}` : "現金差額なし"}</p>
              <small className="muted">申込日時：{new Date(request.created_at).toLocaleString("ja-JP")}</small>
              <div className="actions"><button className="button gold" disabled={!!busyId || !!negotiating} onClick={() => runAction(request.id, "select_exchange_candidate")}>{busyId === request.id ? "処理中..." : "この人を選ぶ"}</button></div>
            </article>;
          })}</div>}
      </section>
      <section className="inbox-section"><div className="section-heading"><div><p className="eyebrow">HISTORY</p><h2>過去の申請</h2></div></div>
        <div className="inquiry-list">{requests.filter(x => !["pending","negotiating"].includes(x.status)).map(request => <article className="inquiry-card" key={request.id}>
          <div className="inquiry-meta"><b>{profiles[request.requester_id] || "希望者"}</b><span className="muted">{labels[request.status] ?? request.status}</span></div>
          <p>{request.offer_description}</p>
          {request.status === "failed" && <p className="form-hint">交渉がまとまらなかったため、別の希望者を選べます。</p>}
          {request.status === "completed" && <p className="form-hint">この交換は完了しています。</p>}
        </article>)}</div>
      </section>
    </>}
    {message && <p className="notice" role="status">{message}</p>}
  </main>;
}
