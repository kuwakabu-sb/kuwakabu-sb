"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { createClient } from "../../../client";

type Item = { id:string; title:string; category:string; species:string|null; photo_url:string; price:number|null; trade_want:string|null };
type Msg = { id:string; sender_id:string; message:string; created_at:string };
type Req = { id:string; listing_id:string; offered_listing_id:string|null; owner_id:string; requester_id:string; offer_description:string; cash_from_requester:number; cash_from_owner:number; owner_confirmed_at:string|null; requester_confirmed_at:string|null; status:string };

export default function ExchangeChatPage() {
  const { id } = useParams<{id:string}>();
  const router = useRouter();
  const [request,setRequest] = useState<Req|null>(null);
  const [target,setTarget] = useState<Item|null>(null);
  const [offered,setOffered] = useState<Item|null>(null);
  const [messages,setMessages] = useState<Msg[]>([]);
  const [draft,setDraft] = useState("");
  const [userId,setUserId] = useState("");
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");

  async function load() {
    const supabase = createClient();
    const {data:{user},error:authError} = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) { router.replace("/"); return; }
    setUserId(user.id);
    const {data:er,error:erError} = await supabase.from("exchange_requests")
      .select("id,listing_id,offered_listing_id,owner_id,requester_id,offer_description,cash_from_requester,cash_from_owner,owner_confirmed_at,requester_confirmed_at,status")
      .eq("id",id).single();
    if (erError) throw erError;
    if (!er) throw new Error("交換情報が見つかりません。");
    if (user.id !== er.owner_id && user.id !== er.requester_id) throw new Error("この交換チャットを見る権限がありません。");
    setRequest(er as Req);
    const ids = [er.listing_id,er.offered_listing_id].filter(Boolean) as string[];
    const {data:items,error:itemError} = await supabase.from("listings")
      .select("id,title,category,species,photo_url,price,trade_want").in("id",ids);
    if (itemError) throw itemError;
    const rows = (items??[]) as Item[];
    setTarget(rows.find(x=>x.id===er.listing_id)??null);
    setOffered(rows.find(x=>x.id===er.offered_listing_id)??null);
    const {data:msgs,error:msgError} = await supabase.from("exchange_messages")
      .select("id,sender_id,message,created_at").eq("exchange_request_id",id)
      .order("created_at",{ascending:false}).limit(200);
    if (msgError) throw msgError;
    setMessages(((msgs??[]) as Msg[]).reverse());
  }

  useEffect(() => {
    let active = true;
    (async()=>{try{await load();}catch(e){if(active)setError(e instanceof Error?e.message:"交換チャットを読み込めません。");}
      finally{if(active)setLoading(false);}})();
    return ()=>{active=false;};
  },[id]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`exchange-messages-${id}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "exchange_messages",
        filter: `exchange_request_id=eq.${id}`,
      }, (payload) => {
        const incoming = payload.new as Msg;
        setMessages(current => current.some(item => item.id === incoming.id) ? current : [...current, incoming]);
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [id]);

  async function send(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!request || !draft.trim() || request.status!=="negotiating") return;
    setBusy(true); setError("");
    try {
      const {error} = await createClient().from("exchange_messages").insert({
        exchange_request_id:request.id,sender_id:userId,message:draft.trim()
      });
      if(error)throw error;
      setDraft("");
      await load();
    } catch(e) {setError(e instanceof Error?e.message:"メッセージを送信できませんでした。");}
    finally {setBusy(false);}
  }

  async function finish(action:"fail_exchange_negotiation"|"confirm_exchange_completion") {
    if(!request)return;
    const text = action==="fail_exchange_negotiation" ? "この交渉を「交渉失敗」として終了しますか？" : "交換が完了したことを確認しますか？双方が確認すると交換完了になります。";
    if(!window.confirm(text))return;
    setBusy(true);setError("");
    try {
      const {data,error} = await createClient().rpc(action,{p_request_id:request.id});
      if(error)throw error;
      await load();
      if(action==="confirm_exchange_completion")setError(data==="completed"?"双方の確認が完了し、交換が成立しました。":"あなたの確認を受け付けました。相手の確認を待っています。");
    } catch(e) {setError(e instanceof Error?e.message:"状態を更新できませんでした。");}
    finally {setBusy(false);}
  }

  const statusLabel = request?.status==="pending"?"選考待ち":request?.status==="negotiating"?"交渉中":
    request?.status==="failed"?"交渉失敗":request?.status==="completed"?"交換完了":
    request?.status==="not_selected"?"今回は選ばれませんでした":request?.status==="cancelled"?"申請取消":request?.status??"";

  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link>
      <nav><Link href="/exchange">交換広場</Link><Link href="/mypage">マイページ</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">PRIVATE EXCHANGE CHAT</p><h1>交換の相談</h1>
      <p className="muted">出品者が選んだ希望者と、その出品者だけが交渉できます。</p></section>
    {loading?<p className="muted">読み込み中...</p>:error&&!request?<p className="notice">{error}</p>:request&&<>
      <section className="inbox-section">
        <div className="section-heading"><div><p className="eyebrow">TRADE ITEMS</p><h2>交換する商品</h2></div><span className="muted">{statusLabel}</span></div>
        <div className="listing-grid">
          {target&&<article className="listing-card"><img src={target.photo_url} alt={target.title}/><div className="listing-info"><span className="listing-category">交換を募集している商品</span><h2>{target.title}</h2><p className="muted">{target.category} {target.species??""}</p><p>{target.trade_want}</p></div></article>}
          {offered&&<article className="listing-card"><img src={offered.photo_url} alt={offered.title}/><div className="listing-info"><span className="listing-category">希望者が交換に出す商品</span><h2>{offered.title}</h2><p className="muted">{offered.category} {offered.species??""}</p></div></article>}
        </div>
        <p className="form-hint">交換品の補足：{request.offer_description}</p>
        <p className="form-hint">差額提案：{request.cash_from_requester>0 ? `交換希望者から出品者へ ¥${request.cash_from_requester.toLocaleString("ja-JP")}` : request.cash_from_owner>0 ? `出品者から交換希望者へ ¥${request.cash_from_owner.toLocaleString("ja-JP")}` : "現金差額なし"}</p>
        {(request.cash_from_requester>0||request.cash_from_owner>0)&&<p className="form-hint">差額5％の運営手数料目安：¥{Math.round(Math.max(request.cash_from_requester,request.cash_from_owner)*0.05).toLocaleString("ja-JP")}（差額を支払う側の負担）。現在は手数料の記録のみで、自動徴収は未実装です。支払い方法は当事者間で確認してください。</p>}
        <div className="inquiry-panel"><h3>発送と手数料のルール</h3>
          <p className="muted">送料は原則として、お互いが自分の発送分を負担します。送料は運営手数料の計算に含めません。</p>
          <p className="muted">商品同士だけの交換は手数料0円。現金差額がある場合は差額の5％が運営手数料です。</p></div>
      </section>
      <section className="inbox-section">
        <div className="section-heading"><div><p className="eyebrow">PRIVATE MESSAGES</p><h2>メッセージ</h2></div><span className="muted">新着メッセージは自動で反映されます</span><button className="button outline" onClick={()=>load()}>再読み込み</button></div>
        <div className="inquiry-list">{messages.length===0?<p className="muted">まだメッセージはありません。</p>:messages.map(m=><article className="inquiry-card" key={m.id}>
          <div className="inquiry-meta"><b>{m.sender_id===userId?"あなた":"相手"}</b><span className="muted">{new Date(m.created_at).toLocaleString("ja-JP")}</span></div><p>{m.message}</p></article>)}</div>
        {request.status==="negotiating"?<form className="listing-form inquiry-form" onSubmit={send}>
          <label>メッセージ<textarea required minLength={1} maxLength={2000} rows={4} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="交換条件、発送方法、発送予定日などを相談できます。"/></label>
          <button className="button gold full" disabled={busy}>{busy?"送信中...":"メッセージを送る"}</button>
        </form>:<p className="form-hint">この交渉は終了しているため、新しいメッセージは送信できません。</p>}
        {request.status==="negotiating"&&<><div className="form-hint">出品者の完了確認：{request.owner_confirmed_at?"確認済み":"未確認"} ／ 希望者の完了確認：{request.requester_confirmed_at?"確認済み":"未確認"}</div><div className="actions">
          <button className="button outline" disabled={busy} onClick={()=>finish("fail_exchange_negotiation")}>交渉失敗にする</button>
          <button className="button gold" disabled={busy} onClick={()=>finish("confirm_exchange_completion")}>交換完了を確認する</button>
        </div></>}
        {request.status==="failed"&&request.owner_id===userId&&target&&<Link className="button outline" href={`/exchange/${target.id}/applicants`}>次の希望者を選ぶ</Link>}
        {error&&<p className="notice">{error}</p>}
      </section>
    </>}
  </main>;
}
