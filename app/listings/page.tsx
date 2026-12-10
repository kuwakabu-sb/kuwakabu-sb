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
  const [locationQuery, setLocationQuery] = useState("");
  const [category, setCategory] = useState("すべて");
  const [tradeFilter, setTradeFilter] = useState("すべて");
  const [maxPrice, setMaxPrice] = useState("");
  const [minSize, setMinSize] = useState("");
  const [sortOrder, setSortOrder] = useState("price_asc");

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
    const searchable = [item.title, item.species ?? "", item.description].join(" ").toLowerCase();
    const q = keyword.trim().toLowerCase();
    const place = locationQuery.trim().toLowerCase();
    const matchesCategory = category === "すべて" || item.category === category;
    const matchesText = !q || searchable.includes(q);
    const matchesLocation = !place || searchable.includes(place);
    const matchesTrade = tradeFilter === "すべて" || (tradeFilter === "販売" && item.listing_type !== "trade") || (tradeFilter === "交換" && item.listing_type !== "sale");
    const matchesPrice = !maxPrice || item.price === null || item.price <= Number(maxPrice);
    const sizes = Array.from(searchable.matchAll(/(?:^|\\D)(\\d{2,3}(?:\\.\\d)?)\\s*mm/gi), match => Number(match[1]));
    const matchesSize = !minSize || sizes.some(size => size >= Number(minSize));
    return matchesCategory && matchesText && matchesLocation && matchesTrade && matchesPrice && matchesSize;
  }).sort((a, b) => {
    if (sortOrder === "newest") return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    if (a.price === null) return b.price === null ? 0 : 1;
    if (b.price === null) return -1;
    return a.price - b.price;
  });

  return <main className="shell page-shell">
    <header className="topbar"><Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link><nav><Link href="/">トップ</Link><Link href="/exchange">交換広場</Link><Link className="button gold" href="/listings/new">出品する</Link></nav></header>
    <section className="page-heading"><p className="eyebrow">MARKETPLACE</p><h1>商品を探す</h1><p className="muted">クワガタ・カブトムシと飼育用品</p></section>
    <section className="listing-form" aria-label="商品検索条件">
      <label>商品名・種類<input value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="例：スマトラオオヒラタ" /></label>
      <label>産地<input value={locationQuery} onChange={e => setLocationQuery(e.target.value)} placeholder="例：アチェ、フローレス" /></label>
      <label>カテゴリ<select value={category} onChange={e => setCategory(e.target.value)}><option>すべて</option><option>クワガタ</option><option>カブトムシ</option><option>幼虫</option><option>用品</option></select></label>
      <label>販売方式<select value={tradeFilter} onChange={e => setTradeFilter(e.target.value)}><option>すべて</option><option>販売</option><option>交換</option></select></label>
      <label>価格上限（円）<input type="number" min="1" step="1" value={maxPrice} onChange={e => setMaxPrice(e.target.value)} placeholder="指定なし" /></label>
      <label>サイズ下限（mm）<input type="number" min="1" step="0.1" value={minSize} onChange={e => setMinSize(e.target.value)} placeholder="指定なし" /></label>
      <label>並び替え<select value={sortOrder} onChange={e => setSortOrder(e.target.value)}><option value="price_asc">価格が安い順</option><option value="newest">新着順</option></select></label>
      <button className="button outline full" type="button" onClick={() => { setKeyword(""); setLocationQuery(""); setCategory("すべて"); setTradeFilter("すべて"); setMaxPrice(""); setMinSize(""); setSortOrder("price_asc"); }}>検索条件をクリア</button>
    </section>
    <p className="muted">検索結果：{filtered.length}件</p>
    {loading ? <p className="muted">商品を読み込み中...</p> : error ? <p className="notice">{error}<br/>Supabaseのテーブル設定が必要な場合は、同梱の supabase/schema.sql を実行してください。</p> : filtered.length === 0 ? <div className="empty-market"><div className="empty-icon">✧</div><h2>掲載中の商品はまだありません</h2><p>最初の商品を出品して、マーケットを盛り上げましょう。</p><Link className="button gold" href="/listings/new">出品してみる</Link></div> :
      <div className="listing-grid">{filtered.map(item => <Link className="listing-card" href={"/listings/"+item.id} key={item.id}><img src={item.photo_url} alt={item.title}/><div className="listing-info"><span className="listing-category">{item.category}</span><h2>{item.title}</h2>{item.species && <p className="muted">{item.species}</p>}<strong>{item.listing_type === "trade" ? "交換希望" : item.price === null ? "価格未設定" : "¥"+item.price.toLocaleString("ja-JP")}</strong>{item.listing_type === "both" && <span className="listing-category">販売・交換</span>}</div></Link>)}</div>}
  </main>;
}
