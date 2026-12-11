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
  const [species,setSpecies]=useState(""); const [price,setPrice]=useState(""); const [paymentMethods,setPaymentMethods]=useState<string[]>(["要相談"]); const [shippingMethods,setShippingMethods]=useState<string[]>(["要相談"]);
  const [listingType,setListingType]=useState<"sale"|"trade"|"both">("sale"); const [tradeWant,setTradeWant]=useState(""); const [allowCashDifference,setAllowCashDifference]=useState(false);
  const [description,setDescription]=useState(""); const [status,setStatus]=useState("");
  const [deadPolicy,setDeadPolicy]=useState<"not_specified"|"guarantee"|"no_guarantee">("not_specified"); const [deadDetails,setDeadDetails]=useState("");
  const [loading,setLoading]=useState(true); const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");

  useEffect(()=>{ let active=true; (async()=>{
    try {
      const supabase=createClient();
      const {data:{user}}=await supabase.auth.getUser();
      if(!user) throw new Error("ログインしてください。");
      const {data,error}=await supabase.from("listings").select("seller_id,title,category,species,price,description,status,listing_type,trade_want,allow_cash_difference,payment_methods,shipping_methods,dead_on_arrival_policy,dead_on_arrival_details").eq("id",id).single();
      if(error) throw error;
      if(data.seller_id!==user.id) throw new Error("この商品を編集する権限がありません。");
      if(!["pending_review","approved","rejected"].includes(data.status)) throw new Error("この商品の状態では編集できません。");
      if(active){setTitle(data.title);setCategory(data.category);setSpecies(data.species??"");setPrice(data.price===null?"":String(data.price));setDescription(data.description);setStatus(data.status);setListingType(data.listing_type??"sale");setTradeWant(data.trade_want??"");setAllowCashDifference(!!data.allow_cash_difference);setPaymentMethods(Array.isArray(data.payment_methods)&&data.payment_methods.length?data.payment_methods:["要相談"]);setShippingMethods(Array.isArray(data.shipping_methods)&&data.shipping_methods.length?data.shipping_methods:["要相談"]);setDeadPolicy(data.dead_on_arrival_policy??"not_specified");setDeadDetails(data.dead_on_arrival_details??"");}
    } catch(e){if(active)setMessage(e instanceof Error?e.message:"読み込めませんでした。");}
    finally{if(active)setLoading(false);}
  })(); return ()=>{active=false;};},[id]);

  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setMessage("");
    try{
      const {data:{user},error:authError}=await createClient().auth.getUser();
      if(authError)throw authError;if(!user)throw new Error("ログインしてください。");
      if(title.trim().length<1||title.trim().length>100)throw new Error("商品名は1〜100文字で入力してください。");
      if(description.trim().length<10||description.trim().length>3000)throw new Error("商品説明は空白を除いて10〜3000文字で入力してください。");
      if(listingType!=="sale"&&(tradeWant.trim().length<5||tradeWant.trim().length>1000))throw new Error("交換希望条件は空白を除いて5〜1000文字で入力してください。");
      if(shippingMethods.length===0)throw new Error("発送方法を1つ以上選択してください。");
      if(category!=="用品"&&deadPolicy==="not_specified")throw new Error("死着保証の有無を選択してください。");
      if(category!=="用品"&&deadPolicy==="guarantee"&&deadDetails.trim().length<5)throw new Error("死着保証の条件を5文字以上で入力してください。");
      if(listingType!=="trade"){const amount=Number(price);if(!price||!Number.isInteger(amount)||amount<1||amount>99999999)throw new Error("販売価格は1〜99,999,999円の整数で入力してください。");if(paymentMethods.length===0)throw new Error("支払い方法を1つ以上選択してください。");}
      const {data:updated,error}=await createClient().from("listings").update({title:title.trim(),category,species:species.trim()||null,price:listingType==="trade"?null:Number(price),description:description.trim(),status:"pending_review",listing_type:listingType,trade_want:listingType==="sale"?null:tradeWant.trim(),allow_cash_difference:listingType!=="sale"&&allowCashDifference,payment_methods:listingType==="trade"?[]:paymentMethods,shipping_methods:shippingMethods,dead_on_arrival_policy:category==="用品"?"not_specified":deadPolicy,dead_on_arrival_details:category!=="用品"&&deadPolicy==="guarantee"?deadDetails.trim():null,updated_at:new Date().toISOString()}).eq("id",id).eq("seller_id",user.id).select("id,status").single();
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
      <p className="form-hint">現在の状態：{status==="approved"?"掲載中":status==="rejected"?"非承認":"審査中"}。{status==="rejected"?"内容を修正して再審査に提出できます。":status==="approved"?"掲載中の商品を編集すると再審査となり、承認まで一時的に非公開になります。":"審査中の内容を修正できます。"}</p>
      <label>商品名<input required maxLength={100} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label>カテゴリ<select value={category} onChange={e=>setCategory(e.target.value)}><option>クワガタ</option><option>カブトムシ</option><option>幼虫</option><option>用品</option></select></label>
      <label>種類・産地・血統など<input maxLength={120} value={species} onChange={e=>setSpecies(e.target.value)}/></label>
      <label>取引方法<select value={listingType} onChange={e=>setListingType(e.target.value as "sale"|"trade"|"both")}><option value="sale">販売のみ</option><option value="trade">交換のみ</option><option value="both">販売・交換どちらも可</option></select></label>
      {listingType!=="trade"&&<><label>販売価格（円）<input required type="number" min="1" max="99999999" step="1" value={price} onChange={e=>setPrice(e.target.value)}/></label><fieldset className="payment-method-options"><legend>対応できる支払い方法（必須）</legend>{["銀行振込","代金引換","現金手渡し","その他（事前相談）","要相談"].map(method=><label className="checkbox-label" key={method}><input type="checkbox" checked={paymentMethods.includes(method)} onChange={e=>setPaymentMethods(current=>e.target.checked?[...current.filter(value=>value!=="要相談"),method]:current.filter(value=>value!==method))}/>{method}</label>)}<small>実際に対応できる方法だけ選んでください。個人向け送金サービスは商品代金の受け取りに利用できるとは限りません。各サービスの規約・加盟店向け条件を確認してください。</small></fieldset></>}
      <fieldset className="payment-method-options"><legend>対応できる発送方法（必須）</legend>{["ゆうパック","ゆうパケット・ゆうパケットプラス","レターパック","定形外郵便","ヤマト運輸（宅急便）","佐川急便","手渡し","その他（事前相談）","要相談"].map(method=><label className="checkbox-label" key={method}><input type="checkbox" checked={shippingMethods.includes(method)} onChange={e=>setShippingMethods(current=>e.target.checked?[...current.filter(value=>value!=="要相談"),method]:current.filter(value=>value!==method))}/>{method}</label>)}<small>実際に発送できる方法だけ選択してください。生体の種類・季節・配送会社の規約により利用できない場合があります。送料や発送日も取引成立前に相談してください。</small></fieldset>
      {listingType!=="sale"&&<><label>交換希望条件<textarea required minLength={5} maxLength={1000} rows={4} value={tradeWant} onChange={e=>setTradeWant(e.target.value)}/></label><label className="checkbox-label"><input type="checkbox" checked={allowCashDifference} onChange={e=>setAllowCashDifference(e.target.checked)}/> 差額の現金調整も相談可能</label></>}
      {category !== "用品" && <fieldset className="payment-method-options"><legend>死着保証（必須）</legend><label className="checkbox-label"><input type="radio" name="dead-policy" checked={deadPolicy==="guarantee"} onChange={()=>setDeadPolicy("guarantee")}/> 死着保証あり</label><label className="checkbox-label"><input type="radio" name="dead-policy" checked={deadPolicy==="no_guarantee"} onChange={()=>setDeadPolicy("no_guarantee")}/> 死着保証なし</label>{deadPolicy==="guarantee"&&<label>保証条件（連絡期限・必要な写真・返金等の対応）<textarea required minLength={5} maxLength={1000} rows={4} value={deadDetails} onChange={e=>setDeadDetails(e.target.value)} placeholder="例：到着当日中に写真付きで連絡。確認後、商品代金を返金します。"/></label>}<small>保証なしを選んでも、虚偽説明や不適切な梱包など、法律上の責任まで免除されるものではありません。</small></fieldset>}
      <label>商品説明<textarea required minLength={10} maxLength={3000} rows={6} value={description} onChange={e=>setDescription(e.target.value)}/></label>
      <button className="button gold full" disabled={busy}>{busy?"保存中...":"変更を保存する"}</button>
      {message&&<p className="notice" role="status">{message}</p>}
    </form>}
  </main>;
}
