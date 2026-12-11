"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "../../client";

type Listing = {
  id: string;
  title: string;
  category: string;
  species: string | null;
  price: number | null;
  description: string;
  photo_url: string;
  created_at: string;
  listing_type: "sale" | "trade" | "both";
  payment_methods?: string[] | null;
  shipping_methods?: string[] | null;
};

const PAGE_SIZE = 500;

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
  const [sortOrder, setSortOrder] = useState<"price_asc" | "newest">("price_asc");

  useEffect(() => {
    let active = true;
    const initialQuery = new URLSearchParams(window.location.search).get("q");
    if (initialQuery) setKeyword(initialQuery);

    async function load() {
      try {
        const supabase = createClient();
        const allListings: Listing[] = [];
        let offset = 0;

        while (active) {
          const { data, error } = await supabase
            .from("listings")
            .select("id,title,category,species,price,description,photo_url,created_at,listing_type,payment_methods,shipping_methods")
            .eq("status", "approved")
            .order("created_at", { ascending: false })
            .range(offset, offset + PAGE_SIZE - 1);

          if (error) throw error;
          const page = (data ?? []) as Listing[];
          allListings.push(...page);
          if (page.length < PAGE_SIZE) break;
          offset += PAGE_SIZE;
        }

        if (active) setItems(allListings);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "商品を読み込めませんでした。");
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLocaleLowerCase();
    const place = locationQuery.trim().toLocaleLowerCase();
    const priceLimit = maxPrice.trim() === "" ? null : Number(maxPrice);
    const sizeLimit = minSize.trim() === "" ? null : Number(minSize);

    return items
      .filter((item) => {
        const searchable = [item.title, item.species ?? "", item.description]
          .join(" ")
          .toLocaleLowerCase();
        const matchesCategory = category === "すべて" || item.category === category;
        const matchesText = !q || searchable.includes(q);
        const matchesLocation = !place || searchable.includes(place);
        const matchesTrade =
          tradeFilter === "すべて" ||
          (tradeFilter === "販売" && item.listing_type !== "trade") ||
          (tradeFilter === "交換" && item.listing_type !== "sale");

        const matchesPrice =
          priceLimit === null ||
          !Number.isFinite(priceLimit) ||
          item.listing_type === "trade" ||
          (item.price !== null && item.price <= priceLimit);

        const sizes = Array.from(
          searchable.matchAll(/(?:^|[^\d])(\d{2,3}(?:\.\d)?)\s*(?:mm|㎜)/gi),
          (match) => Number(match[1]),
        );
        const matchesSize =
          sizeLimit === null ||
          !Number.isFinite(sizeLimit) ||
          sizes.some((size) => size >= sizeLimit);

        return (
          matchesCategory &&
          matchesText &&
          matchesLocation &&
          matchesTrade &&
          matchesPrice &&
          matchesSize
        );
      })
      .sort((a, b) => {
        if (sortOrder === "newest") {
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
        if (a.price === null) return b.price === null ? 0 : 1;
        if (b.price === null) return -1;
        return a.price - b.price;
      });
  }, [items, keyword, locationQuery, category, tradeFilter, maxPrice, minSize, sortOrder]);

  function clearFilters() {
    setKeyword("");
    setLocationQuery("");
    setCategory("すべて");
    setTradeFilter("すべて");
    setMaxPrice("");
    setMinSize("");
    setSortOrder("price_asc");
  }

  return (
    <main className="shell page-shell">
      <header className="topbar">
        <Link className="brand" href="/">
          <span className="mark">K</span>
          <span>KUWAKABU <b>SB</b></span>
        </Link>
        <nav>
          <Link href="/">トップ</Link>
          <Link href="/exchange">交換広場</Link>
          <Link href="/auctions">オークション</Link>
          <Link className="button gold" href="/listings/new">出品する</Link>
        </nav>
      </header>

      <section className="page-heading">
        <p className="eyebrow">MARKETPLACE</p>
        <h1>商品を探す</h1>
        <p className="muted">クワガタ・カブトムシと飼育用品</p>
      </section>

      <section className="listing-form" aria-label="商品検索条件">
        <label>
          商品名・種類
          <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="例：スマトラオオヒラタ" />
        </label>
        <label>
          産地
          <input value={locationQuery} onChange={(e) => setLocationQuery(e.target.value)} placeholder="例：アチェ、フローレス" />
        </label>
        <label>
          カテゴリ
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option>すべて</option>
            <option>クワガタ</option>
            <option>カブトムシ</option>
            <option>幼虫</option>
            <option>用品</option>
          </select>
        </label>
        <label>
          販売方式
          <select value={tradeFilter} onChange={(e) => setTradeFilter(e.target.value)}>
            <option>すべて</option>
            <option>販売</option>
            <option>交換</option>
          </select>
        </label>
        <label>
          価格上限（円）
          <input type="number" min="1" step="1" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="指定なし" />
        </label>
        <label>
          サイズ下限（mm）
          <input type="number" min="1" step="0.1" value={minSize} onChange={(e) => setMinSize(e.target.value)} placeholder="指定なし" />
        </label>
        <label>
          並び替え
          <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as "price_asc" | "newest")}>
            <option value="newest">新着順</option>
            <option value="price_asc">価格が安い順</option>
          </select>
        </label>
        <button className="button outline full" type="button" onClick={clearFilters}>
          検索条件をクリア
        </button>
      </section>

      <p className="muted">検索結果：{loading ? "読み込み中..." : error ? "取得できません" : `${filtered.length}件`}</p>

      {loading ? (
        <p className="muted">商品を読み込み中...</p>
      ) : error ? (
        <div className="empty-market" role="alert"><p className="notice">{error}</p><p>通信状態を確認して、もう一度お試しください。</p><button className="button outline" type="button" onClick={() => window.location.reload()}>再読み込み</button></div>
      ) : filtered.length === 0 ? (
        <div className="empty-market">
          <div className="empty-icon">✧</div>
          <h2>条件に合う商品はありません</h2>
          <p>検索条件を変更するか、条件をクリアしてください。</p>
          <button className="button gold" type="button" onClick={clearFilters}>条件をクリア</button>
        </div>
      ) : (
        <div className="listing-grid">
          {filtered.map((item) => (
            <Link className="listing-card" href={"/listings/" + item.id} key={item.id}>
              <img src={item.photo_url} alt={item.title} />
              <div className="listing-info">
                <span className="listing-category">{item.category}</span>
                <h2>{item.title}</h2>
                {item.species && <p className="muted">{item.species}</p>}
                <strong>
                  {item.listing_type === "trade"
                    ? "交換希望"
                    : item.price === null
                      ? "価格未設定"
                      : "¥" + item.price.toLocaleString("ja-JP")}
                </strong>
                {item.listing_type === "both" && <span className="listing-category">販売・交換</span>}\n                {item.listing_type !== "trade" && <span className="listing-category">支払い：{(item.payment_methods?.length ? item.payment_methods : ["要相談"]).join("・")}</span>}
                <span className="listing-category">発送：{(item.shipping_methods?.length ? item.shipping_methods : ["要相談"]).join("・")}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
