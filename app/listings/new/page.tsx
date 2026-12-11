"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { createClient } from "../../../client";

export default function NewListingPage() {
  const [title,setTitle]=useState(""); const [category,setCategory]=useState("クワガタ");
  const [listingType,setListingType]=useState<"sale"|"trade"|"both">("sale");
  const [tradeWant,setTradeWant]=useState(""); const [allowCashDifference,setAllowCashDifference]=useState(false);
  const [species,setSpecies]=useState(""); const [price,setPrice]=useState("");
  const [paymentMethods,setPaymentMethods]=useState<string[]>(["要相談"]);
  const [shippingMethods,setShippingMethods]=useState<string[]>(["要相談"]);
  const [deadPolicy,setDeadPolicy]=useState<"guarantee"|"no_guarantee">("guarantee");
  const [deadDetails,setDeadDetails]=useState("");
  const [description,setDescription]=useState(""); const [photos,setPhotos]=useState<File[]>([]);
  const [photoPreviews,setPhotoPreviews]=useState<string[]>([]);
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");

  useEffect(() => {
    const urls = photos.map(file => URL.createObjectURL(file));
    setPhotoPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [photos]);

  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMessage("");
    let supabaseClient: ReturnType<typeof createClient> | null = null;
    const uploadedStoragePaths: string[] = [];
    let listingCreated = false;
    let listingInsertAttempted = false;
    let attemptedListingId = "";
    try {
      const trimmedTitle = title.trim();
      const trimmedDescription = description.trim();
      if (trimmedTitle.length < 1 || trimmedTitle.length > 100) throw new Error("商品名は1〜100文字で入力してください。");
      if (trimmedDescription.length < 10 || trimmedDescription.length > 3000) throw new Error("商品説明は空白を除いて10〜3000文字で入力してください。");
      if (listingType !== "sale" && (tradeWant.trim().length < 5 || tradeWant.trim().length > 1000)) throw new Error("交換希望条件は空白を除いて5〜1000文字で入力してください。");
      if (photos.length === 0) throw new Error("商品写真を1枚以上選択してください。");
      if (listingType !== "trade" && paymentMethods.length === 0) throw new Error("支払い方法を1つ以上選択してください。");
      if (shippingMethods.length === 0) throw new Error("発送方法を1つ以上選択してください。");
      if (category !== "用品" && deadPolicy === "guarantee" && deadDetails.trim().length < 5) throw new Error("死着保証の条件を5文字以上で入力してください。");
      if (photos.length > 5) throw new Error("写真は最大5枚までです。");
      if (listingType !== "sale" && tradeWant.trim().length < 5) throw new Error("交換希望条件を5文字以上で入力してください。");
      if (listingType !== "trade") { const amount = Number(price); if (!price || !Number.isInteger(amount) || amount < 1 || amount > 99999999) throw new Error("販売価格は1〜99,999,999円の整数で入力してください。"); }
      if (photos.some(file => !["image/jpeg","image/png","image/webp"].includes(file.type))) throw new Error("写真はJPEG・PNG・WebP形式にしてください。");
      if (photos.some(file => file.size > 5*1024*1024)) throw new Error("写真1枚につき5MB以下にしてください。");
      const supabase=createClient();
      supabaseClient = supabase;
      const {data:{user},error:authError}=await supabase.auth.getUser();
      if(authError) throw authError;
      if(!user) throw new Error("出品にはログインが必要です。トップページからログインしてください。");
      const photoUrls:string[]=[];
      for (const file of photos) {
        const ext=file.name.split(".").pop()?.toLowerCase() || "jpg";
        const path=user.id+"/"+crypto.randomUUID()+"."+ext;
        const {error:uploadError}=await supabase.storage.from("listing-photos").upload(path,file,{upsert:false,contentType:file.type});
        if(uploadError) throw uploadError;
        uploadedStoragePaths.push(path);
        photoUrls.push(supabase.storage.from("listing-photos").getPublicUrl(path).data.publicUrl);
      }
      const publicUrl=photoUrls[0];
      attemptedListingId = crypto.randomUUID();
      listingInsertAttempted = true;
      const {data:createdListing,error:insertError}=await supabase.from("listings").insert({
        id:attemptedListingId,seller_id:user.id,title:title.trim(),category,species:species.trim()||null,
        price:listingType === "trade" ? null : Number(price),description:description.trim(),photo_url:publicUrl,photo_urls:photoUrls,
        listing_type:listingType,trade_want:listingType === "sale" ? null : tradeWant.trim(),allow_cash_difference:listingType !== "sale" && allowCashDifference,payment_methods:listingType === "trade" ? [] : paymentMethods,shipping_methods:shippingMethods,dead_on_arrival_policy:category === "用品" ? "not_specified" : deadPolicy,dead_on_arrival_details:category !== "用品" && deadPolicy === "guarantee" ? deadDetails.trim() : null
      }).select("status").single();
      if(insertError) throw insertError;
      listingCreated = true;
      setMessage(createdListing?.status === "approved" ? "出品が完了しました。商品一覧に公開されています。" : "出品を受け付けました。価格などの確認が必要なため、管理者の確認後に公開されます。");
      setTitle("");setSpecies("");setPrice("");setPaymentMethods(["要相談"]);setShippingMethods(["要相談"]);setDescription("");setPhotos([]);setTradeWant("");setListingType("sale");setAllowCashDifference(false);setDeadPolicy("guarantee");setDeadDetails("");
      const input=document.getElementById("listing-photo") as HTMLInputElement|null;
      if(input) input.value="";
    } catch(err) {
      if (listingInsertAttempted && supabaseClient && attemptedListingId) {
        const { data: persistedListing, error: lookupError } = await supabaseClient.from("listings")
          .select("id").eq("id", attemptedListingId).maybeSingle();
        if (persistedListing) {
          listingCreated = true;
          setMessage("出品は登録されています。マイページで公開状況を確認してください。");
          return;
        }
        if (lookupError) {
          listingCreated = true;
          setMessage("登録結果を確認できませんでした。写真は削除せず残しています。マイページを再読み込みして確認してください。");
          return;
        }
      }
      if (!listingCreated && supabaseClient && uploadedStoragePaths.length > 0) {
        const { error: cleanupError } = await supabaseClient.storage.from("listing-photos").remove(uploadedStoragePaths);
        if (cleanupError) console.error("出品失敗後の写真クリーンアップに失敗しました。", cleanupError);
      }
      setMessage(err instanceof Error?err.message:"出品に失敗しました。");
    }
    finally { setBusy(false); }
  }

  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/listings">商品一覧</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">SELL ON KUWAKABU SB</p><h1>商品を出品する</h1><p className="muted">商品写真を1〜5枚登録してください。問題がなければ自動で公開され、価格確認が必要な場合のみ管理者の審査に回ります。</p></section>
    <form className="listing-form" onSubmit={submit}>
      <label>商品名<input required maxLength={100} value={title} onChange={e=>setTitle(e.target.value)} placeholder="例：スマトラオオヒラタ 成虫ペア"/></label>
      <label>カテゴリ<select value={category} onChange={e=>setCategory(e.target.value)}><option>クワガタ</option><option>カブトムシ</option><option>幼虫</option><option>用品</option></select></label>
      <label>種類・産地・血統など<input value={species} onChange={e=>setSpecies(e.target.value)} maxLength={120} placeholder="例：アチェ産 CBF1"/></label>
      <label>取引方法<select value={listingType} onChange={e=>setListingType(e.target.value as "sale"|"trade"|"both")}><option value="sale">販売のみ</option><option value="trade">交換のみ</option><option value="both">販売・交換どちらも可</option></select></label>
      <fieldset className="payment-method-options"><legend>対応できる発送方法（必須）</legend>{["ゆうパック","ゆうパケット・ゆうパケットプラス","レターパック","定形外郵便","ヤマト運輸（宅急便）","佐川急便","手渡し","その他（事前相談）","要相談"].map(method=><label className="checkbox-label" key={method}><input type="checkbox" checked={shippingMethods.includes(method)} onChange={e=>setShippingMethods(current=>e.target.checked?[...current.filter(value=>value!=="要相談"),method]:current.filter(value=>value!==method))}/>{method}</label>)}<small>実際に発送できる方法だけ選択してください。生体の種類・季節・配送会社の規約により利用できない場合があります。送料や発送日も取引成立前に相談してください。</small></fieldset>
      {listingType !== "trade" && <><label>販売価格（円）<input required type="number" min="1" max="99999999" step="1" value={price} onChange={e=>setPrice(e.target.value)} placeholder="例：5000"/></label><fieldset className="payment-method-options"><legend>対応できる支払い方法（必須）</legend>{["銀行振込","代金引換","現金手渡し","その他（事前相談）","要相談"].map(method=><label className="checkbox-label" key={method}><input type="checkbox" checked={paymentMethods.includes(method)} onChange={e=>setPaymentMethods(current=>e.target.checked?[...current.filter(value=>value!=="要相談"),method]:current.filter(value=>value!==method))}/>{method}</label>)}<small>購入者が取引成立前に確認できるよう、実際に対応できる方法だけ選んでください。PayPayなどの個人向け送金サービスは、商品代金の受け取りに利用できるとは限りません。各サービスの規約・加盟店向け条件を確認し、認められた方法だけを当事者間で合意してください。クワカブSBは送金の安全性やアカウント停止が起きないことを保証しません。</small></fieldset></>}
      {listingType !== "sale" && <><label>交換希望条件<textarea required minLength={5} maxLength={1000} rows={4} value={tradeWant} onChange={e=>setTradeWant(e.target.value)} placeholder="例：スマトラオオヒラタ大型血統の成虫、サイズ90mm以上を希望"/></label><label className="checkbox-label"><input type="checkbox" checked={allowCashDifference} onChange={e=>setAllowCashDifference(e.target.checked)}/> 差額の現金調整も相談可能</label></>}
      {category !== "用品" && <fieldset className="payment-method-options"><legend>死着保証（必須）</legend><label className="checkbox-label"><input type="radio" name="dead-policy" checked={deadPolicy === "guarantee"} onChange={()=>setDeadPolicy("guarantee")}/> 死着保証あり</label><label className="checkbox-label"><input type="radio" name="dead-policy" checked={deadPolicy === "no_guarantee"} onChange={()=>setDeadPolicy("no_guarantee")}/> 死着保証なし</label>{deadPolicy === "guarantee" && <label>保証条件（連絡期限・必要な写真・返金等の対応）<textarea required minLength={5} maxLength={1000} rows={4} value={deadDetails} onChange={e=>setDeadDetails(e.target.value)} placeholder="例：到着当日中に写真付きで連絡。確認後、商品代金を返金します。"/></label>}<small>保証なしを選んでも、虚偽説明や不適切な梱包など、法律上の責任まで免除されるものではありません。</small></fieldset>}
      <label>商品説明<textarea required minLength={10} maxLength={3000} rows={6} value={description} onChange={e=>setDescription(e.target.value)} placeholder="サイズ、羽化日、状態、発送方法などを記入してください。"/></label>
      <div className="photo-upload"><span className="photo-upload-title">商品写真 <span>必須・最大5枚・各5MB以下</span></span><label className="photo-picker" htmlFor="listing-photo">{photoPreviews.length ? <div className="photo-preview-grid">{photoPreviews.map((url,index)=><img className="photo-preview" src={url} alt={`商品写真 ${index+1}`} key={url}/>)}</div> : <span className="photo-placeholder"><b>＋</b><strong>写真を選択</strong><small>JPEG・PNG・WebP / 最大5枚</small></span>}<input id="listing-photo" required type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e=>setPhotos(Array.from(e.target.files??[]))}/></label>{photos.length>0 && <div className="photo-file-row"><span>{photos.length}枚選択中：{photos.map(file=>file.name).join("、")}</span><button type="button" className="text-button" onClick={()=>{setPhotos([]);const input=document.getElementById("listing-photo") as HTMLInputElement|null;if(input)input.value="";}}>写真を選び直す</button></div>}</div>
      <p className="form-hint">生体の販売・譲渡に関する法令、輸入規制、飼育・発送条件を確認し、適法な商品だけを出品してください。</p>
      <button className="button gold full" disabled={busy}>{busy?"送信中...":"出品申請する"}</button>
      {message && <p className="notice" role="status">{message}</p>}
    </form>
  </main>;
}
