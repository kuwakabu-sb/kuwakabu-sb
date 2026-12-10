"use client";

import Link from "next/link";
import { useEffect,useState } from "react";
import { useParams } from "next/navigation";
import { createClient } from "../../../client";

type Listing={id:string;title:string;category:string;species:string|null;price:number;description:string;photo_url:string;created_at:string};
export default function ListingDetailPage(){
 const params=useParams<{id:string}>(); const [item,setItem]=useState<Listing|null>(null); const [error,setError]=useState(""); const [loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;(async()=>{try{const {data,error}=await createClient().from("listings").select("id,title,category,species,price,description,photo_url,created_at").eq("id",params.id).eq("status","approved").single();if(error)throw error;if(active)setItem(data as Listing);}catch(e){if(active)setError(e instanceof Error?e.message:"商品を表示できません。");}finally{if(active)setLoading(false);}})();return()=>{active=false;};},[params.id]);
 return <main className="shell page-shell"><header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/listings">商品一覧</Link></nav></header>{loading?<p className="muted">読み込み中...</p>:error||!item?<div className="empty-market"><h2>商品が見つかりません</h2><p className="muted">{error}</p><Link className="button outline" href="/listings">商品一覧へ戻る</Link></div>:<article className="detail-layout"><img src={item.photo_url} alt={item.title}/><div><p className="eyebrow">{item.category}</p><h1>{item.title}</h1>{item.species&&<p className="muted">{item.species}</p>}<p className="detail-price">¥{item.price.toLocaleString("ja-JP")}</p><h3>商品説明</h3><p className="detail-description">{item.description}</p><p className="form-hint">購入・支払い機能は安全な決済と利用条件の確認後に追加予定です。</p><Link className="button outline" href="/listings">商品一覧へ戻る</Link></div></article>}</main>;
}
