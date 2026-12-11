"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect,useState } from "react";
import { createClient } from "../../../client";
type Auction={id:string;listing_id:string;seller_id:string;start_price:number;current_price:number;min_increment:number;starts_at:string;ends_at:string;status:string;winner_exists:boolean};
type Listing={title:string;category:string;species:string|null;photo_url:string;description:string};
type Bid={bid_id:string;amount:number;status:string;created_at:string;cancellation_reason:string|null};
export default function AuctionDetailPage(){
 const params=useParams<{id:string}>();const [auction,setAuction]=useState<Auction|null>(null);const [listing,setListing]=useState<Listing|null>(null);
 const [bids,setBids]=useState<Bid[]>([]);const [userId,setUserId]=useState("");const [amount,setAmount]=useState("");const [reason,setReason]=useState("");
 const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function load(){const db=createClient();const {data:{user}}=await db.auth.getUser();setUserId(user?.id??"");
  const {data:a,error}=await db.from("listing_auctions").select("id,listing_id,seller_id,start_price,current_price,min_increment,starts_at,ends_at,status,winner_exists").eq("id",params.id).single();if(error)throw error;
  let current=a as Auction;if(user&&new Date(current.ends_at).getTime()<=Date.now()&&current.status!=="ended"&&current.status!=="cancelled"){await db.rpc("close_listing_auction",{p_auction_id:current.id});const {data:updated}=await db.from("listing_auctions").select("id,listing_id,seller_id,start_price,current_price,min_increment,starts_at,ends_at,status,winner_exists").eq("id",params.id).single();if(updated)current=updated as Auction;}
  const {data:l,error:le}=await db.from("listings").select("title,category,species,photo_url,description").eq("id",current.listing_id).single();if(le)throw le;
  setAuction(current);setListing(l as Listing);
  if(user){const {data:h,error:he}=await db.rpc("get_auction_bid_history",{p_auction_id:current.id});if(!he)setBids((h??[]) as Bid[]);}
 }
 useEffect(()=>{let active=true;(async()=>{try{await load()}catch(e){if(active)setMessage(e instanceof Error?e.message:"読み込めませんでした。")}finally{if(active)setLoading(false)}})();return()=>{active=false}},[params.id]);
 const now=Date.now();const open=!!auction&&["scheduled","active"].includes(auction.status)&&now>=new Date(auction.starts_at).getTime()&&now<new Date(auction.ends_at).getTime();
 const minBid=auction?(bids.some(b=>b.status==="active")?auction.current_price+auction.min_increment:auction.start_price):0;
 async function placeBid(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(!auction)return;setBusy(true);setMessage("");try{const n=Number(amount);if(!Number.isInteger(n)||n<minBid)throw new Error("最低入札額は"+minBid.toLocaleString("ja-JP")+"円です。");const {error}=await createClient().rpc("place_auction_bid",{p_auction_id:auction.id,p_amount:n});if(error)throw error;setAmount("");setMessage("入札を受け付けました。");await load();}catch(e){setMessage(e instanceof Error?e.message:"入札できませんでした。");}finally{setBusy(false)}}
 async function cancelBid(id:string){const why=window.prompt("入札を取り消す理由を5〜500文字で入力してください。");if(why===null)return;setBusy(true);try{const {error}=await createClient().rpc("cancel_auction_bid_by_seller",{p_bid_id:id,p_reason:why});if(error)throw error;setMessage("入札を取り消しました。理由と履歴を保存しました。");await load();}catch(e){setMessage(e instanceof Error?e.message:"取り消せませんでした。");}finally{setBusy(false)}}
 return <main className="shell page-shell"><header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/auctions">オークション一覧</Link><Link href="/listings">商品一覧</Link></nav></header>
 {loading?<p className="muted">読み込み中...</p>:!auction||!listing?<div className="empty-market"><h2>オークションが見つかりません</h2><p>{message}</p></div>:<article className="detail-layout"><div className="detail-gallery"><img className="detail-main-photo" src={listing.photo_url} alt={listing.title}/></div><div>
 <p className="eyebrow">{listing.category}・{auction.status==="ended"?"終了":auction.status==="scheduled"?"開催予定":auction.status==="cancelled"?"中止":"開催中"}</p><h1>{listing.title}</h1>{listing.species&&<p className="muted">{listing.species}</p>}
 <p className="detail-price">現在価格 ¥{auction.current_price.toLocaleString("ja-JP")}</p><p>開始価格：¥{auction.start_price.toLocaleString("ja-JP")} / 入札単位：¥{auction.min_increment.toLocaleString("ja-JP")}</p>
 <p>開始：{new Date(auction.starts_at).toLocaleString("ja-JP")}</p><p>終了：{new Date(auction.ends_at).toLocaleString("ja-JP")}</p>
 <p className="detail-description">{listing.description}</p>
 {open&&userId&&userId!==auction.seller_id&&<form className="listing-form inquiry-form" onSubmit={placeBid}><label>入札額（円）<input type="number" min={minBid} max="99999999" step="1" required value={amount} onChange={e=>setAmount(e.target.value)}/></label><p className="form-hint">最低入札額：¥{minBid.toLocaleString("ja-JP")}</p><button className="button gold full" disabled={busy}>入札する</button></form>}
 {open&&!userId&&<p className="notice">入札にはログインが必要です。</p>}
 {auction.status==="ended"&&<div className="notice">{auction.winner_exists?"落札者が決定しました。落札者は出品者にお問い合わせし、支払い・発送条件を確認してください。":"入札なしで終了しました。"}</div>}
 {userId===auction.seller_id&&<section className="inquiry-panel"><h2>入札履歴・出品者操作</h2><p className="form-hint">不正・規約違反など、正当な理由がある場合のみ取り消してください。取消し理由は記録され、入札者以外にも表示される場合があります。</p>{bids.length===0?<p className="muted">入札はまだありません。</p>:bids.map(b=><div className="inquiry-card" key={b.bid_id}><strong>¥{b.amount.toLocaleString("ja-JP")}</strong><p className="muted">{new Date(b.created_at).toLocaleString("ja-JP")}・{b.status==="active"?"有効":"取消済み"}</p>{b.status==="active"&&open&&<><label>取消理由<input value={reason} onChange={e=>setReason(e.target.value)} placeholder="例：不正な入札と判断したため"/></label><button type="button" className="button outline" disabled={busy||reason.trim().length<5} onClick={async()=>{setBusy(true);try{const {error}=await createClient().rpc("cancel_auction_bid_by_seller",{p_bid_id:b.bid_id,p_reason:reason});if(error)throw error;setReason("");setMessage("入札を取り消しました。");await load()}catch(e){setMessage(e instanceof Error?e.message:"取消しに失敗しました。")}finally{setBusy(false)}}}>この入札を取り消す</button></>}{b.cancellation_reason&&<p className="form-hint">取消理由：{b.cancellation_reason}</p>}</div>)}</section>}
 {userId!==auction.seller_id&&userId&&<section className="inquiry-panel"><h2>入札履歴</h2>{bids.length===0?<p className="muted">有効な入札はありません。</p>:bids.map(b=><p key={b.bid_id}>¥{b.amount.toLocaleString("ja-JP")} ・ {new Date(b.created_at).toLocaleString("ja-JP")}</p>)}</section>}
 {message&&<p className="notice" role="status">{message}</p>}<Link className="button outline" href={"/listings/"+auction.listing_id}>元の商品ページへ</Link>
 </div></article>}</main>;
}