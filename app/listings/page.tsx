"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "../../client";

type Listing = {
  id: string; title: string; category: string; species: string | null;
  price: number | null; description: string; photo_url: string; created_at: string; listing_type: "sale" | "trade" | "both";
};

export default function ListingsPage() {
  const [items, setItems] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState("すべて");
  const [tradeFilter, setTradeFilter] = useState("すべて");

  useEffect(() => {
    let active = true;
    const initialQuery = new URLSearchParams(window.location.search).get("q");
    if (initialQuery) setKeyword(initialQuery);
    async function load() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase.from("listings")
          .select("id,title,category,species,price,description,photo_url,created_at,listing_type")
          .eq("status", "approved").order("created_at", { ascending: false }).limit(60);
        if (error) throw error;
        if (active) setItems((data ?? []) as Listing[]);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "商品を読み込めませんでした。");
      } finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, []);

  const filtered = items.filter((item) => {
    const matchesCategory = category === "すべて" || item.category === category;
    const q = keyword.trim().toLowerCase();
    const matchesText = !q || [item.title, item.species ?? "", item.description].join(" ").toLowerCase().includes(q);
    const matchesTrade = tradeFilter === "すべて" || (tradeFilter === "販売" && item.listing_type !== "trade") || (tradeFilter === "交換" && item.listing_type !== "sale");
    return matchesCategory && matchesText && matchesTrade;
  });

  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/">トップ</Link><Link href="/exchange">交換広場</Link><Link className="button gold" href="/listings/new">出品する</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">MARKETPLACE</p><h1>商品を探す</h1><p className="muted">クワガタ・カブトムシと飼育用品</p></section>
    <div className="searchbar"><span>⌕</span><input value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="種類・産地・商品名で検索" /><button className="button gold" onClick={() => setKeyword(keyword.trim())}>検索</button></div>
    <div className="category-list">{["すべて","クワガタ","カブトムシ","幼虫","用品"].map(c => <button key={c} className={category === c ? "category active" : "category"} onClick={() => setCategory(c)}>{c}</button>)}</div>
    <div className="category-list" aria-label="取引方法">{["すべて","販売","交換"].map(c => <button key={c} className={tradeFilter === c ? "category active" : "category"} onClick={() => setTradeFilter(c)}>{c}</button>)}</div>
    {loading ? <p className="muted">商品を読み込み中...</p> : error ? <p className="notice">{error}<br/>Supabaseのテーブル設定が必要な場合は、同梱の supabase/schema.sql を実行してください。</p> : filtered.length === 0 ? <div className="empty-market"><div className="empty-icon">✧</div><h2>掲載中の商品はまだありません</h2><p>最初の商品を出品して、マーケットを盛り上げましょう。</p><Link className="button gold" href="/listings/new">出品してみる</Link></div> :
      <div className="listing-grid">{filtered.map(item => <Link className="listing-card" href={"/listings/"+item.id} key={item.id}><img src={item.photo_url} alt={item.title}/><div className="listing-info"><span className="listing-category">{item.category}</span><h2>{item.title}</h2>{item.species && <p className="muted">{item.species}</p>}<strong>{item.listing_type === "trade" ? "交換希望" : item.price === null ? "価格未設定" : "¥"+item.price.toLocaleString("ja-JP")}</strong>{item.listing_type === "both" && <span className="listing-category">販売・交換</span>}</div></Link>)}</div>}
  </main>;
}
