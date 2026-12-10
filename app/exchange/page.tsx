"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "../../client";

type TradeListing = { id:string; title:string; category:string; species:string|null; price:number|null; photo_url:string; trade_want:string|null; allow_cash_difference:boolean; listing_type:"trade"|"both" };
export default function ExchangePage(){
  const [items,setItems]=useState<TradeListing[]>([]);
  const [loading,setLoading]=useState(true);
  const [keyword,setKeyword]=useState("");
  const [error,setError]=useState("");
  const [interestCounts,setInterestCounts]=useState<Record<string,number>>({});
  useEffect(()=>{let active=true;(async()=>{try{
    const {data,error}=await createClient().from("listings").select("id,title,category,species,price,photo_url,trade_want,allow_cash_difference,listing_type").eq("status","approved").in("listing_type",["trade","both"]).order("created_at",{ascending:false}).limit(100);
    if(error)throw error;
    const rows=(data??[]) as TradeListing[];
    if(active)setItems(rows);
    if(rows.length){const {data:counts}=await createClient().rpc("get_exchange_interest_counts",{p_listing_ids:rows.map(x=>x.id)});if(active)setInterestCounts(Object.fromEntries((counts??[]).map((x:{listing_id:string;interest_count:number})=>[x.listing_id,Number(x.interest_count)])));}
  }catch(e){if(active)setError(e instanceof Error?e.message:"交換商品を読み込めませんでした。");}finally{if(active)setLoading(false);}})();return()=>{active=false;};},[]);
  const filtered=items.filter(x=>[x.title,x.category,x.species??"",x.trade_want??""].join(" ").toLowerCase().includes(keyword.toLowerCase()));
  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/listings">商品一覧</Link><Link href="/mypage">マイページ</Link><Link className="button gold" href="/listings/new">交換に出品</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">KUWAKABU EXCHANGE</p><h1>交換広場</h1><p className="muted">交換したい生体・用品を探して、お互いの商品を見ながら相談できます。</p></section>
    <div className="searchbar"><span>⌕</span><input value={keyword} onChange={e=>setKeyword(e.target.value)} placeholder="種類・サイズ・産地・希望条件で検索"/></div>
    {loading?<p className="muted">交換商品を読み込み中...</p>:error?<div className="empty-market" role="alert"><p className="notice">{error}</p><p>通信状態を確認して、もう一度お試しください。</p><button className="button outline" type="button" onClick={() => window.location.reload()}>再読み込み</button></div>:filtered.length===0?<div className="empty-market"><h2>交換募集中の商品はまだありません</h2><p>最初の交換商品を出品してみましょう。</p><Link className="button gold" href="/listings/new">交換に出品する</Link></div>:
    <div className="listing-grid">{filtered.map(item=><Link className="listing-card" href={"/listings/"+item.id} key={item.id}><img src={item.photo_url} alt={item.title}/><div className="listing-info"><span className="listing-category">交換募集中</span><h2>{item.title}</h2><p className="muted">{item.category}{item.species?" ・ "+item.species:""}</p><strong>{item.listing_type==="both"?"販売・交換": "交換希望"}</strong><p className="muted">希望：{item.trade_want}</p><p className="muted">交換希望者：{interestCounts[item.id]??0}人</p>{item.allow_cash_difference&&<small className="muted">差額相談可</small>}</div></Link>)}</div>}
  </main>;
}
