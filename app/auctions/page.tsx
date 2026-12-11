"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "../../client";

type Auction={id:string;listing_id:string;start_price:number;current_price:number;min_increment:number;starts_at:string;ends_at:string;status:string};
type Listing={id:string;title:string;category:string;species:string|null;photo_url:string};
export default function AuctionsPage(){
 const [rows,setRows]=useState<{auction:Auction;listing:Listing}[]>([]);
 const [loading,setLoading]=useState(true); const [error,setError]=useState("");
 useEffect(()=>{let live=true;(async()=>{try{
  const db=createClient();const {data,error}=await db.from("listing_auctions").select("id,listing_id,start_price,current_price,min_increment,starts_at,ends_at,status").in("status",["scheduled","active"]).order("ends_at");
  if(error)throw error;const auctions=(data??[]) as Auction[];const ids=auctions.map(a=>a.listing_id);
  const {data:listings,error:listError}=ids.length?await db.from("listings").select("id,title,category,species,photo_url").in("id",ids).eq("status","approved"):{data:[],error:null};
  if(listError)throw listError;const byId=new Map(((listings??[]) as Listing[]).map(l=>[l.id,l]));
  if(live)setRows(auctions.filter(a=>new Date(a.ends_at).getTime()>Date.now()&&byId.has(a.listing_id)).map(auction=>({auction,listing:byId.get(auction.listing_id)!})));
 }catch(e){if(live)setError(e instanceof Error?e.message:"オークションを読み込めませんでした。");}finally{if(live)setLoading(false);}})();return()=>{live=false}},[]);
 return <main className="shell page-shell">
  <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/listings">商品一覧</Link><Link href="/listings/new">出品する</Link><Link href="/auctions/new">オークションを作成</Link></nav></header>
  <section className="page-heading"><p className="eyebrow">LIVE AUCTIONS</p><h1>オークション</h1><p className="muted">承認済み商品の入札ページです。入札は取消しできません。出品者による入札取消しは理由と履歴が記録されます。</p></section>
  {loading?<p className="muted">読み込み中...</p>:error?<p className="notice">{error}</p>:rows.length===0?<div className="empty-market"><h2>開催中のオークションはありません</h2><p className="muted">出品者がオークションを作成すると、ここに表示されます。</p></div>:
   <div className="listing-grid">{rows.map(({auction,listing})=><Link className="listing-card" href={"/auctions/"+auction.id} key={auction.id}><img src={listing.photo_url} alt={listing.title}/><div className="listing-info"><span className="listing-category">{auction.status==="scheduled"?"開催予定":"開催中"}</span><h2>{listing.title}</h2><p className="muted">{listing.species||listing.category}</p><strong>現在価格 ¥{auction.current_price.toLocaleString("ja-JP")}</strong><p className="muted">終了：{new Date(auction.ends_at).toLocaleString("ja-JP")}</p></div></Link>)}</div>}
 </main>;
}