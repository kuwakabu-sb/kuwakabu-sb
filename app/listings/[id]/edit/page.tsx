"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "../../../../client";

export default function EditListingPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [title,setTitle]=useState(""); const [category,setCategory]=useState("クワガタ");
  const [species,setSpecies]=useState(""); const [price,setPrice]=useState("");
  const [description,setDescription]=useState(""); const [status,setStatus]=useState("");
  const [loading,setLoading]=useState(true); const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");

  useEffect(()=>{ let active=true; (async()=>{
    try {
      const supabase=createClient();
      const {data:{user}}=await supabase.auth.getUser();
      if(!user) throw new Error("ログインしてください。");
      const {data,error}=await supabase.from("listings").select("seller_id,title,category,species,price,description,status").eq("id",id).single();
      if(error) throw error;
      if(data.seller_id!==user.id) throw new Error("この商品を編集する権限がありません。");
      if(!["pending_review","approved"].includes(data.status)) throw new Error("この商品の状態では編集できません。");
      if(active){setTitle(data.title);setCategory(data.category);setSpecies(data.species??"");setPrice(String(data.price));setDescription(data.description);setStatus(data.status);}
    } catch(e){if(active)setMessage(e instanceof Error?e.message:"読み込めませんでした。");}
    finally{if(active)setLoading(false);}
  })(); return ()=>{active=false;};},[id]);

  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setMessage("");
    try{
      const {data:{user},error:authError}=await createClient().auth.getUser();
      if(authError)throw authError;if(!user)throw new Error("ログインしてください。");
      const {data:updated,error}=await createClient().from("listings").update({title:title.trim(),category,species:species.trim()||null,price:Number(price),description:description.trim(),status:"pending_review",updated_at:new Date().toISOString()}).eq("id",id).eq("seller_id",user.id).select("id,status").single();
      if(error)throw error;
      if(!updated)throw new Error("更新対象が見つかりませんでした。");
      setMessage("出品内容を更新し、再審査に提出しました。");router.push("/mypage");router.refresh();
    }catch(e){setMessage(e instanceof Error?e.message:"更新できませんでした。");}
    finally{setBusy(false);}
  }

  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/mypage">マイページ</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">EDIT LISTING</p><h1>出品内容を編集</h1><p className="muted">写真は現在のものを引き継ぎます。内容を正確に記載してください。</p></section>
    {loading?<p className="muted">読み込み中...</p>:message && !title?<p className="notice">{message}</p>:<form className="listing-form" onSubmit={save}>
      <p className="form-hint">現在の状態：{status==="approved"?"掲載中":"審査中"}。掲載中の商品を編集すると再審査となり、承認まで一時的に非公開になります。</p>
      <label>商品名<input required maxLength={100} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label>カテゴリ<select value={category} onChange={e=>setCategory(e.target.value)}><option>クワガタ</option><option>カブトムシ</option><option>幼虫</option><option>用品</option></select></label>
      <label>種類・産地・血統など<input maxLength={120} value={species} onChange={e=>setSpecies(e.target.value)}/></label>
      <label>販売価格（円）<input required type="number" min="1" max="99999999" step="1" value={price} onChange={e=>setPrice(e.target.value)}/></label>
      <label>商品説明<textarea required minLength={10} maxLength={3000} rows={6} value={description} onChange={e=>setDescription(e.target.value)}/></label>
      <button className="button gold full" disabled={busy}>{busy?"保存中...":"変更を保存する"}</button>
      {message&&<p className="notice" role="status">{message}</p>}
    </form>}
  </main>;
}
