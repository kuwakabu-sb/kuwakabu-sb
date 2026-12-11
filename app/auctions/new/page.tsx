"use client";
import Link from "next/link";
import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../client";
type Listing={id:string;title:string;category:string;price:number|null;listing_type:string};
function localDate(d:Date){const p=(n:number)=>String(n).padStart(2,"0");return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes())}
export default function NewAuctionPage(){
 const router=useRouter();const [listings,setListings]=useState<Listing[]>([]);const [listingId,setListingId]=useState("");
 const [startPrice,setStartPrice]=useState("");const [increment,setIncrement]=useState("100");
 const [startsAt,setStartsAt]=useState(localDate(new Date(Date.now()+5*60000)));const [endsAt,setEndsAt]=useState(localDate(new Date(Date.now()+24*60*60000)));
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 useEffect(()=>{(async()=>{const db=createClient();const {data:{user}}=await db.auth.getUser();if(!user){setMessage("オークション作成にはログインが必要です。");return;}const {data,error}=await db.from("listings").select("id,title,category,price,listing_type").eq("seller_id",user.id).eq("status","approved").in("listing_type",["sale","both"]).order("created_at",{ascending:false});if(error){setMessage(error.message);return;}setListings((data??[]) as Listing[]);})();},[]);
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setMessage("");try{
  const db=createClient();const {data:{user}}=await db.auth.getUser();if(!user)throw new Error("ログインが必要です。");
  if(!listingId)throw new Error("対象商品を選択してください。");
  const s=Number(startPrice),inc=Number(increment);if(!Number.isInteger(s)||s<1||s>99999999||!Number.isInteger(inc)||inc<1||inc>9999999)throw new Error("開始価格・入札単位を確認してください。");
  const {data,error}=await db.rpc("create_listing_auction",{p_listing_id:listingId,p_start_price:s,p_min_increment:inc,p_starts_at:new Date(startsAt).toISOString(),p_ends_at:new Date(endsAt).toISOString()});
  if(error)throw error;router.push("/auctions/"+data);
 }catch(e){setMessage(e instanceof Error?e.message:"作成できませんでした。");}finally{setBusy(false)}}
 return <main className="shell page-shell"><header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/auctions">オークション一覧</Link></nav></header>
 <section className="page-heading"><p className="eyebrow">CREATE AUCTION</p><h1>オークションを作成</h1><p className="muted">承認済みの自分の販売出品から選択してください。入札取消しは出品者のみが理由を記録して行えます。</p></section>
 <form className="listing-form" onSubmit={submit}><label>対象商品<select required value={listingId} onChange={e=>setListingId(e.target.value)}><option value="">商品を選択</option>{listings.map(l=><option key={l.id} value={l.id}>{l.title}（{l.category}）</option>)}</select></label>
 <label>開始価格（円）<input type="number" min="1" max="99999999" required value={startPrice} onChange={e=>setStartPrice(e.target.value)} placeholder="例：1000"/></label>
 <label>最低入札単位（円）<input type="number" min="1" max="9999999" required value={increment} onChange={e=>setIncrement(e.target.value)}/></label>
 <label>開始日時<input type="datetime-local" required value={startsAt} onChange={e=>setStartsAt(e.target.value)}/></label>
 <label>終了日時<input type="datetime-local" required value={endsAt} onChange={e=>setEndsAt(e.target.value)}/></label>
 <p className="form-hint">開始は30日以内、開催期間は1時間超〜14日以内です。入札者が入札した後、入札者自身は取消しできません。出品者の取消しは理由を記録し、入札履歴に残します。取引・支払いは落札後に当事者間で条件を確認してください。</p>
 <button className="button gold full" disabled={busy||listings.length===0}>{busy?"作成中...":"オークションを作成"}</button>{message&&<p className="notice" role="status">{message}</p>}
 </form></main>;
}