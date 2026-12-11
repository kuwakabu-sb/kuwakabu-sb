"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { createClient } from "../../../client";

export default function NewRankingRecordPage() {
  const [species,setSpecies]=useState(""); const [sex,setSex]=useState<"male"|"female">("male");
  const [size,setSize]=useState(""); const [origin,setOrigin]=useState(""); const [bloodline,setBloodline]=useState("");
  const [photo,setPhoto]=useState<File|null>(null); const [measurementVisible,setMeasurementVisible]=useState(false);
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");

  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      const supabase=createClient(); const {data:{user},error:authError}=await supabase.auth.getUser();
      if(authError) throw authError; if(!user) throw new Error("登録にはログインが必要です。");
      if(!photo) throw new Error("測定写真を選択してください。");
      if(!["image/jpeg","image/png","image/webp"].includes(photo.type) || photo.size>5*1024*1024) throw new Error("写真はJPEG・PNG・WebP形式、5MB以下にしてください。");
      const path=user.id+"/ranking-"+crypto.randomUUID()+"."+((photo.name.split(".").pop()||"jpg").toLowerCase());
      const {error:uploadError}=await supabase.storage.from("listing-photos").upload(path,photo,{upsert:false,contentType:photo.type});
      if(uploadError) throw uploadError;
      const url=supabase.storage.from("listing-photos").getPublicUrl(path).data.publicUrl;
      const {data,error}=await supabase.from("beetle_size_records").insert({
        user_id:user.id,species:species.trim(),sex,size_mm:Number(size),origin:origin.trim()||null,
        bloodline:bloodline.trim()||null,evidence_photo_url:url,measurement_visible:measurementVisible
      }).select("status").single();
      if(error) throw error;
      setMessage(data.status==="published" ? "ランキングに掲載しました！" : "登録を受け付けました。確認が必要なため、運営者に送信しました。");
      setSpecies("");setSize("");setOrigin("");setBloodline("");setPhoto(null);setMeasurementVisible(false);
      const input=document.getElementById("ranking-photo") as HTMLInputElement|null;if(input)input.value="";
    } catch(err) { setMessage(err instanceof Error?err.message:"登録に失敗しました。"); }
    finally { setBusy(false); }
  }
  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/rankings">ランキング</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">REGISTER YOUR BEETLE</p><h1>飼育個体をランキングに登録</h1><p className="muted">出品しなくても参加できます。ノギスの表示・目盛りが読み取れる写真を登録してください。</p></section>
    <form className="listing-form" onSubmit={submit}>
      <label>種類<input required maxLength={120} value={species} onChange={e=>setSpecies(e.target.value)} placeholder="例：スマトラオオヒラタクワガタ"/></label>
      <label>性別<select value={sex} onChange={e=>setSex(e.target.value as "male"|"female")}><option value="male">オス</option><option value="female">メス</option></select></label>
      <label>大きさ（mm）<input required type="number" min="0.01" max="1000" step="0.01" value={size} onChange={e=>setSize(e.target.value)} placeholder="例：105.0"/></label>
      <label>産地（任意）<input maxLength={120} value={origin} onChange={e=>setOrigin(e.target.value)} placeholder="例：アチェ"/></label>
      <label>血統（任意）<input maxLength={120} value={bloodline} onChange={e=>setBloodline(e.target.value)} placeholder="例：大型血統"/></label>
      <label>ノギス・目盛りが確認できる測定写真（必須）<input id="ranking-photo" required type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setPhoto(e.target.files?.[0]??null)}/></label>
      <label className="checkbox-label"><input type="checkbox" checked={measurementVisible} onChange={e=>setMeasurementVisible(e.target.checked)}/> 写真内でノギスの数値または目盛りがはっきり確認できます。</label>
      <p className="form-hint">写真があり、測定確認にチェックが入り、入力サイズが一般的な確認範囲内（1〜200mm）なら自動掲載します。それ以外は運営者だけが確認できる審査待ちになります。写真の内容をAIが自動判定しているわけではありません。</p>
      <button className="button gold full" disabled={busy}>{busy?"登録中...":"ランキングに登録する"}</button>
      {message && <p className="notice" role="status">{message}</p>}
    </form>
  </main>;
}
