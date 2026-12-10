"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { createClient } from "../../../client";

type Inquiry = {
  id: string; listing_id: string; buyer_id: string; seller_id: string;
  message: string; created_at: string; seller_reply: string | null; replied_at: string | null;
  listings: { title: string } | null;
};
type ChatMessage = { id: string; inquiry_id: string; sender_id: string; body: string; created_at: string };
type MessageRead = { message_id: string; reader_id: string; read_at: string };

export default function InquiryConversationPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [accountId, setAccountId] = useState("");
  const [inquiry, setInquiry] = useState<Inquiry | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageReads, setMessageReads] = useState<MessageRead[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");

  const loadMessages = useCallback(async (readerId?: string) => {
    const supabase = createClient();
    const { data, error } = await supabase.from("listing_inquiry_messages")
      .select("id,inquiry_id,sender_id,body,created_at")
      .eq("inquiry_id", params.id).order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    const loadedMessages = ((data ?? []) as ChatMessage[]).reverse();
    setMessages(loadedMessages);
    if (loadedMessages.length === 0) { setMessageReads([]); return; }

    const currentReaderId = readerId ?? accountId;
    if (!currentReaderId) return;
    const { data: existingReads, error: readsError } = await supabase
      .from("listing_inquiry_message_reads").select("message_id,reader_id,read_at")
      .in("message_id", loadedMessages.map(item => item.id));
    if (readsError) throw readsError;
    const readRows = (existingReads ?? []) as MessageRead[];
    const alreadyRead = new Set(readRows.filter(item => item.reader_id === currentReaderId).map(item => item.message_id));
    const incomingUnread = loadedMessages.filter(item => item.sender_id !== currentReaderId && !alreadyRead.has(item.id));
    if (incomingUnread.length) {
      const { error: markError } = await supabase.from("listing_inquiry_message_reads").upsert(
        incomingUnread.map(item => ({ message_id: item.id, reader_id: currentReaderId })),
        { onConflict: "message_id,reader_id", ignoreDuplicates: true }
      );
      if (markError) throw markError;
      const { data: refreshedReads, error: refreshError } = await supabase
        .from("listing_inquiry_message_reads").select("message_id,reader_id,read_at")
        .in("message_id", loadedMessages.map(item => item.id));
      if (refreshError) throw refreshError;
      setMessageReads((refreshedReads ?? []) as MessageRead[]);
    } else {
      setMessageReads(readRows);
    }
  }, [params.id, accountId]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const [{ data: { user }, error: authError }, { data, error }] = await Promise.all([
          supabase.auth.getUser(),
          supabase.from("listing_inquiries")
            .select("id,listing_id,buyer_id,seller_id,message,created_at,seller_reply,replied_at,listings(title)")
            .eq("id", params.id).maybeSingle(),
        ]);
        if (authError) throw authError;
        if (!user) { router.replace("/"); return; }
        if (error) throw error;
        if (!data || (data.buyer_id !== user.id && data.seller_id !== user.id)) throw new Error("このお問い合わせを表示する権限がありません。");
        if (!active) return;
        setAccountId(user.id);
        setInquiry(data as unknown as Inquiry);
        if (data.seller_id === user.id) {
          const { error: readError } = await supabase.from("listing_inquiries")
            .update({ read_at: new Date().toISOString() })
            .eq("id", data.id).is("read_at", null);
          if (readError) throw readError;
        }
        await loadMessages(user.id);
      } catch (e) {
        if (active) setNotice(e instanceof Error ? e.message : "会話を読み込めませんでした。");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [params.id, router, loadMessages]);

  useEffect(() => {
    if (!accountId || !inquiry) return;
    const supabase = createClient();
    const channel = supabase.channel("inquiry-conversation-" + inquiry.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "listing_inquiry_messages", filter: "inquiry_id=eq." + inquiry.id }, () => {
        void loadMessages().catch(() => setNotice("新着メッセージを取得できませんでした。再読み込みしてください。"));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "listing_inquiry_message_reads" }, () => {
        void loadMessages(accountId).catch(() => setNotice("既読状態を更新できませんでした。再読み込みしてください。"));
      }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [accountId, inquiry, loadMessages]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!inquiry || !body || body.length > 2000) return;
    setSending(true); setNotice("");
    try {
      const { error } = await createClient().from("listing_inquiry_messages")
        .insert({ inquiry_id: inquiry.id, sender_id: accountId, body });
      if (error) throw error;
      setDraft("");
      await loadMessages(accountId);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "メッセージを送信できませんでした。");
    } finally { setSending(false); }
  }

  return (
    <main className="shell page-shell">
      <header className="topbar">
        <Link className="brand" href="/"><span className="mark">K</span><span>KUWAKABU <b>SB</b></span></Link>
        <nav><Link href="/listings">商品一覧</Link><Link href="/mypage">マイページ</Link></nav>
      </header>
      <section className="page-heading"><p className="eyebrow">PRIVATE MESSAGES</p><h1>お問い合わせチャット</h1>
        <p className="muted">{inquiry?.listings?.title ?? "商品についての会話"}</p>
      </section>
      {loading ? <p className="muted">読み込み中...</p> : inquiry ? <>
        <section className="inquiry-panel">
          <article className="inquiry-card">
            <div className="inquiry-meta"><b>{inquiry.buyer_id === accountId ? "あなた（購入希望者）" : "購入希望者"} の最初のメッセージ</b><span className="muted">{new Date(inquiry.created_at).toLocaleString("ja-JP")}</span></div>
            <p className="detail-description">{inquiry.message}</p>
          </article>
          {inquiry.seller_reply && !messages.some(message => message.sender_id === inquiry.seller_id && message.body === inquiry.seller_reply) && <article className="inquiry-card">
            <div className="inquiry-meta"><b>出品者からの以前の返信</b><span className="muted">{inquiry.replied_at ? new Date(inquiry.replied_at).toLocaleString("ja-JP") : ""}</span></div>
            <p className="detail-description">{inquiry.seller_reply}</p>
          </article>}
          <div className="inquiry-list">
            {messages.map(message => <article className="inquiry-card" key={message.id}>
              <div className="inquiry-meta"><b>{message.sender_id === accountId ? "あなた" : "相手"}</b><span className="muted">{new Date(message.created_at).toLocaleString("ja-JP")}</span></div>
              <p className="detail-description">{message.body}</p>
              {message.sender_id === accountId && messageReads.some(read => read.message_id === message.id && read.reader_id !== accountId) && <small className="muted">既読</small>}
            </article>)}
          </div>
          <form className="listing-form inquiry-form" onSubmit={sendMessage}>
            <label>メッセージ<textarea required minLength={1} maxLength={2000} rows={4} value={draft} onChange={e => setDraft(e.target.value)} placeholder="相手へのメッセージを入力してください。" /></label>
            <button className="button gold full" disabled={sending || !draft.trim()}>{sending ? "送信中..." : "メッセージを送信"}</button>
          </form>
        </section>
      </> : null}
      {notice && <p className="notice" role="status">{notice}</p>}
      <Link className="button outline" href="/mypage">マイページに戻る</Link>
    </main>
  );
}
