"use client";

import Link from "next/link";
import { useEffect,useState } from "react";
import { createClient } from "../../../client";

type Inbox = { id:string; inbox_type:string; message:string; status:string; created_at:string; record_id:string|null; report_id:string|null };
type RecordItem = { id:string; species:string; sex:string; size_mm:number; evidence_photo_url:string; user_id:string; status:string };
type ReportItem = { id:string; record_id:string; reason:string; details:string|null; reporter_id:string; status:string };
const OWNER_ADMIN_ID = "b493159a-2749-4fba-a062-b2bdde68a47c";

export default function AdminRankingReviewPage() {
  const [allowed,setAllowed]=useState(false); const [loading,setLoading]=useState(true);
  const [inbox,setInbox]=useState<Inbox[]>([]); const [records,setRecords]=useState<RecordItem[]>([]); const [reports,setReports]=useState<ReportItem[]>([]);
  const [message,setMessage]=useState("");
  async function load() {
    const supabase=createClient(); const {data:{user}}=await supabase.auth.getUser();
    if(!user || user.id!==OWNER_ADMIN_ID || user.app_metadata?.role!=="admin"){setAllowed(false);setLoading(false);return;}
    setAllowed(true);
    const {data:items,error}=await supabase.from("beetle_size_admin_inbox").select("*").order("created_at",{ascending:false});
    if(error){setMessage("運営受信箱を読み込めませんでした。");setLoading(false);return;}
    const rows=(items??[]) as Inbox[];setInbox(rows);
    const recordIds=rows.map(x=>x.record_id).filter((x):x is string=>!!x);
    const reportIds=rows.map(x=>x.report_id).filter((x):x is string=>!!x);
    let reportRows:ReportItem[]=[];
    if(reportIds.length){const r=await supabase.from("beetle_size_reports").select("id,record_id,reason,details,reporter_id,status").in("id",reportIds);reportRows=(r.data??[]) as ReportItem[];setReports(reportRows);}
    const allRecordIds=Array.from(new Set([...recordIds,...reportRows.map(x=>x.record_id)]));
    if(allRecordIds.length){const r=await supabase.from("beetle_size_records").select("id,species,sex,size_mm,evidence_photo_url,user_id,status").in("id",allRecordIds);setRecords((r.data??[]) as RecordItem[]);}
    setLoading(false);
  }
  useEffect(()=>{void load();},[]);
  async function review(record:RecordItem, status:"published"|"rejected") {
    const supabase=createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return;
    const {error}=await supabase.from("beetle_size_records").update({status,review_reason:status==="rejected"?"運営確認により非掲載":null,reviewed_by:user.id,reviewed_at:new Date().toISOString()}).eq("id",record.id);
    if(error){setMessage("更新に失敗しました。");return;}setMessage(status==="published"?"ランキングに掲載しました。":"非掲載にしました。");await load();
  }
  async function handled(item:Inbox) {
    const {error}=await createClient().from("beetle_size_admin_inbox").update({status:"handled",handled_at:new Date().toISOString()}).eq("id",item.id);
    if(error){setMessage("処理済みにできませんでした。");return;}await load();
  }
  if(loading)return <main className="shell page-shell"><p>読み込み中...</p></main>;
  if(!allowed)return <main className="shell page-shell"><h1>アクセスできません</h1><p>運営者アカウントのみ利用できます。</p><Link href="/mypage">マイページへ戻る</Link></main>;
  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/rankings">ランキング</Link><Link href="/mypage">マイページ</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">ADMIN ONLY</p><h1>サイズランキング運営受信箱</h1><p className="muted">審査待ち登録と会員からの通報は、この運営者専用画面にだけ表示されます。</p></section>
    {inbox.length===0?<div className="empty-market">通知はありません。</div>:<div className="inquiry-list">{inbox.map(item=>{
      const record=records.find(x=>x.id===item.record_id);const report=reports.find(x=>x.id===item.report_id);const reportedRecord=report?records.find(x=>x.id===report.record_id):undefined;
      return <article className="inquiry-card" key={item.id}>
        <div className="inquiry-meta"><b>{item.inbox_type==="suspicious_record"?"審査が必要な登録":"会員からの通報"}</b><span>{item.status==="open"?"未対応":"対応済み"}</span></div>
        <p>{item.message}</p><small className="muted">{new Date(item.created_at).toLocaleString("ja-JP")}</small>
        {record&&<><p>{record.species} / {record.sex==="male"?"オス":"メス"} / {Number(record.size_mm).toFixed(1)}mm</p><img src={record.evidence_photo_url} alt="測定証拠写真" style={{maxWidth:"320px",width:"100%",borderRadius:"12px"}}/>{record.status==="needs_review"&&<div className="actions"><button className="button gold" onClick={()=>void review(record,"published")}>掲載する</button><button className="button outline" onClick={()=>void review(record,"rejected")}>非掲載にする</button></div>}</>}
        {report&&<>{reportedRecord&&<><p>対象個体：{reportedRecord.species} / {reportedRecord.sex==="male"?"オス":"メス"} / {Number(reportedRecord.size_mm).toFixed(1)}mm</p><img src={reportedRecord.evidence_photo_url} alt="通報対象の測定写真" style={{maxWidth:"320px",width:"100%",borderRadius:"12px"}}/></>}<p>通報理由：{report.reason==="size_exaggeration"?"サイズ誇張":report.reason==="wrong_species"?"種類違い":report.reason==="photo_or_measurement"?"写真・測定の問題":"その他"}{report.details?" / "+report.details:""}</p></>}
        {item.status==="open"&&<button className="button outline" onClick={()=>void handled(item)}>確認済みにする</button>}
      </article>;
    })}</div>}
    {message&&<p className="notice">{message}</p>}
  </main>;
}
