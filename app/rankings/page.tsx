"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { createClient } from "../../client";

type RecordItem = {
  id: string; user_id: string; species: string; sex: "male" | "female";
  size_mm: number; origin: string | null; bloodline: string | null;
  evidence_photo_url: string; created_at: string;
};

export default function RankingsPage() {
  const [records,setRecords] = useState<RecordItem[]>([]);
  const [species,setSpecies] = useState("すべて");
  const [sex,setSex] = useState("all");
  const [userId,setUserId] = useState("");
  const [reporting,setReporting] = useState("");
  const [reason,setReason] = useState("size_exaggeration");
  const [details,setDetails] = useState("");
  const [message,setMessage] = useState("");
  const [loading,setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    void Promise.all([
      supabase.from("beetle_size_records").select("id,user_id,species,sex,size_mm,origin,bloodline,evidence_photo_url,created_at").eq("status","published").order("size_mm",{ascending:false}),
      supabase.auth.getUser()
    ]).then(([result,auth]) => {
      if (!active) return;
      if (!result.error) setRecords((result.data ?? []) as RecordItem[]);
      setUserId(auth.data.user?.id ?? "");
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const speciesOptions = useMemo(() => ["すべて",...Array.from(new Set(records.map(r=>r.species))).sort((a,b)=>a.localeCompare(b,"ja"))],[records]);
  const visible = records.filter(r => (species === "すべて" || r.species === species) && (sex === "all" || r.sex === sex)).sort((a,b) => a.species.localeCompare(b.species,"ja") || a.sex.localeCompare(b.sex) || Number(b.size_mm)-Number(a.size_mm));
  async function sendReport(e: FormEvent<HTMLFormElement>, recordId: string) {
    e.preventDefault();
    const {error} = await createClient().from("beetle_size_reports").insert({record_id:recordId,reporter_id:userId,reason,details:details.trim() || null});
    if (error) { setMessage(error.code === "23505" ? "この個体はすでに通報済みです。" : "通報を送信できませんでした。ログイン状態を確認してください。"); return; }
    setMessage("通報を運営に送信しました。通報内容は運営者だけが確認できます。");
    setReporting(""); setDetails("");
  }

  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/listings">商品一覧</Link><Link href="/rankings/new">飼育個体を登録</Link><Link href="/mypage">マイページ</Link>{userId === "b493159a-2749-4fba-a062-b2bdde68a47c" && <Link href="/rankings/admin">運営管理</Link>}</nav></header>
    <section className="page-heading"><p className="eyebrow">BEETLE SIZE RANKING</p><h1>種類別サイズランキング</h1><p className="muted">出品していない飼育個体も参加できます。同じ種類・性別の中で大きい順に表示します。</p><Link className="button gold" href="/rankings/new">飼育個体を登録する</Link></section>
    <section className="inbox-section">
      <div className="actions">
        <label>種類<select value={species} onChange={e=>setSpecies(e.target.value)}>{speciesOptions.map(s=><option key={s}>{s}</option>)}</select></label>
        <label>性別<select value={sex} onChange={e=>setSex(e.target.value)}><option value="all">オス・メス両方</option><option value="male">オス</option><option value="female">メス</option></select></label>
      </div>
      {loading ? <p className="muted">ランキングを読み込み中...</p> : visible.length === 0 ? <div className="empty-market"><h2>まだランキング登録がありません</h2><p>最初の飼育個体を登録してみましょう。</p></div> :
        <div className="listing-grid">{visible.map(item => <article className="listing-card" key={item.id}>
          <img src={item.evidence_photo_url} alt={item.species+"のサイズ測定写真"} loading="lazy"/>
          <div className="listing-info"><span className="listing-category">{records.filter(r=>r.species===item.species && r.sex===item.sex && Number(r.size_mm)>Number(item.size_mm)).length+1} 位</span><h2>{item.species}</h2><strong>大きさ：{Number(item.size_mm).toFixed(1)} mm</strong><p className="muted">{item.sex === "male" ? "オス" : "メス"}{item.origin ? " ・ "+item.origin : ""}</p>{item.bloodline && <p className="muted">血統：{item.bloodline}</p>}
            {userId && userId !== item.user_id && <button className="button outline" type="button" onClick={()=>{setReporting(reporting===item.id?"":item.id);setMessage("");}}>この個体を通報</button>}
            {reporting===item.id && <form className="listing-form inquiry-form" onSubmit={e=>void sendReport(e,item.id)}>
              <label>通報理由<select value={reason} onChange={e=>setReason(e.target.value)}><option value="size_exaggeration">サイズ誇張</option><option value="wrong_species">種類違い</option><option value="photo_or_measurement">写真・測定の問題</option><option value="other">その他</option></select></label>
              <label>詳細（任意）<textarea rows={3} maxLength={1500} value={details} onChange={e=>setDetails(e.target.value)} placeholder="気になった点を入力してください。"/></label>
              <button className="button gold">通報する</button>
            </form>}
          </div>
        </article>)}</div>}
      {message && <p className="notice" role="status">{message}</p>}
    </section>
  </main>;
}
