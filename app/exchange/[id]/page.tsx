"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { createClient } from "../../../client";

type Item={id:string;title:string;category:string;species:string|null;photo_url:string;price:number|null;trade_want:string|null};
type Msg={id:string;sender_id:string;message:string;created_at:string};
type Req={id:string;listing_id:string;offered_listing_id:string|null;owner_id:string;requester_id:string;offer_description:string;cash_from_requester:number;status:string};

export default function ExchangeChatPage(){
 const {id}=useParams<{id:string}>();const router=useRouter();
 const [request,setRequest]=useState<Req|null>(null);const [target,setTarget]=useState<Item|null>(null);const [offered,setOffered]=useState<Item|null>(null);
 const [messages,setMessages]=useState<Msg[]>([]);const [draft,setDraft]=useState("");const [userId,setUserId]=useState("");const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function load(){
  const supabase=createClient();const {data:{user}}=await supabase.auth.getUser();if(!user){router.replace("/");return;}setUserId(user.id);
  const {data:er,error:erError}=await supabase.from("exchange_requests").select("id,listing_id,offered_listing_id,owner_id,requester_id,offer_description,cash_from_requester,status").eq("id",id).single();
  if(erError)throw erError;if(!er)throw new Error("交換情報が見つかりません。");if(user.id!==er.owner_id&&user.id!==er.requester_id)throw new Error("この交換チャットを見る権限がありません。");
  setRequest(er as Req);
  const ids=[er.listing_id,er.offered_listing_id].filter(Boolean) as string[];
  const {data:items,error:itemError}=await supabase.from("listings").select("id,title,category,species,photo_url,price,trade_want").in("id",ids);
  if(itemError)throw itemError;const rows=(items??[]) as Item[];setTarget(rows.find(x=>x.id===er.listing_id)??null);setOffered(rows.find(x=>x.id===er.offered_listing_id)??null);
  const {data:msgs,error:msgError}=await supabase.from("exchange_messages").select("id,sender_id,message,created_at").eq("exchange_request_id",id).order("created_at",{ascending:true});
  if(msgError)throw msgError;setMessages((msgs??[]) as Msg[]);
 }
 useEffect(()=>{let active=true;(async()=>{try{await load();}catch(e){if(active)setError(e instanceof Error?e.message:"交換チャットを読み込めません。");}finally{if(active)setLoading(false);}})();return()=>{active=false;};},[id]);
 async function send(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!request||!draft.trim())return;setBusy(true);setError("");try{
  const {error}=await createClient().from("exchange_messages").insert({exchange_request_id:request.id,sender_id:userId,message:draft.trim()});if(error)throw error;setDraft("");await load();
 }catch(e){setError(e instanceof Error?e.message:"メッセージを送信できませんでした。");}finally{setBusy(false);}}
 return <main className="shell page-shell">
  <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/exchange">交換広場</Link><Link href="/mypage">マイページ</Link></nav></header>
  <section className="page-heading"><p className="eyebrow">PRIVATE EXCHANGE CHAT</p><h1>交換の相談</h1><p className="muted">この交換の申請者と出品者だけが閲覧・送信できます。</p></section>
  {loading?<p className="muted">読み込み中...</p>:error&&!request?<p className="notice">{error}</p>:request&&<>
   <section className="inbox-section">
    <div className="section-heading"><div><p className="eyebrow">TRADE ITEMS</p><h2>交換する商品</h2></div><span className="muted">{request.status==="pending"?"返答待ち":request.status==="accepted"?"交換合意":"申請状況："+request.status}</span></div>
    <div className="listing-grid">
     {target&&<article className="listing-card"><img src={target.photo_url} alt={target.title}/><div className="listing-info"><span className="listing-category">相手が出している商品</span><h2>{target.title}</h2><p className="muted">{target.category} {target.species??""}</p><p>{target.trade_want}</p></div></article>}
     {offered&&<article className="listing-card"><img src={offered.photo_url} alt={offered.title}/><div className="listing-info"><span className="listing-category">あなたが交換に出す商品</span><h2>{offered.title}</h2><p className="muted">{offered.category} {offered.species??""}</p></div></article>}
    </div>
    <p className="form-hint">交換品の補足：{request.offer_description}</p><p className="form-hint">申請者からの差額提案：¥{request.cash_from_requester.toLocaleString("ja-JP")}</p>
   </section>
   <section className="inbox-section"><div className="section-heading"><div><p className="eyebrow">PRIVATE MESSAGES</p><h2>メッセージ</h2></div><button className="button outline" onClick={()=>load()}>更新</button></div>
    <div className="inquiry-list">{messages.length===0?<p className="muted">まだメッセージはありません。交換条件を相談しましょう。</p>:messages.map(m=><article className="inquiry-card" key={m.id}><div className="inquiry-meta"><b>{m.sender_id===userId?"あなた":"相手"}</b><span className="muted">{new Date(m.created_at).toLocaleString("ja-JP")}</span></div><p>{m.message}</p></article>)}</div>
    {request.status==="pending"||request.status==="accepted"?<form className="listing-form inquiry-form" onSubmit={send}><label>メッセージ<textarea required minLength={1} maxLength={2000} rows={4} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="交換条件、発送方法、日程などを相談できます。"/></label><button className="button gold full" disabled={busy}>{busy?"送信中...":"メッセージを送る"}</button></form>:<p className="form-hint">この交換は現在メッセージを送信できない状態です。</p>}
    {error&&<p className="notice">{error}</p>}
   </section>
  </>}
 </main>;
}
