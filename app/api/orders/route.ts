import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet: { name: string; value: string; options: Parameters<typeof cookieStore.set>[2] }[]) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options);
              });
            } catch {
              // Route handlers normally permit cookie writes; ignore only when
              // the current request context is read-only.
            }
          },
        },
      },
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return json({ error: "注文にはログインが必要です。" }, 401);

    const body = await request.json().catch(() => null) as
      | { listingId?: unknown; paymentMethod?: unknown; buyerNote?: unknown }
      | null;
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!body || typeof body.listingId !== "string" || !uuidPattern.test(body.listingId)) {
      return json({ error: "商品情報が正しくありません。" }, 400);
    }
    if (body.paymentMethod !== "paypay" && body.paymentMethod !== "cod") {
      return json({ error: "支払い方法を選択してください。" }, 400);
    }
    // PayPay remains unavailable until merchant onboarding, verified checkout,
    // payment status handling, and marketplace settlement are approved.
    if (body.paymentMethod === "paypay") {
      return json({ error: "PayPay決済は現在準備中です。実際の決済接続が完了するまで選択できません。代金引換を選択してください。" }, 409);
    }
    if (body.buyerNote !== undefined && body.buyerNote !== null &&
        (typeof body.buyerNote !== "string" || body.buyerNote.trim().length > 1000)) {
      return json({ error: "購入時メモは1000文字以内で入力してください。" }, 400);
    }

    const { data: orderId, error } = await supabase.rpc("create_marketplace_order", {
      p_listing_id: body.listingId,
      p_payment_method: body.paymentMethod,
      p_buyer_note: typeof body.buyerNote === "string" ? body.buyerNote.trim() : null,
    });

    if (error) {
      if (error.code === "23505") return json({ error: error.message }, 409);
      if (error.code === "42501") return json({ error: error.message }, 403);
      if (error.code === "P0001" || error.code === "22023") return json({ error: error.message }, 400);
      return json({ error: "注文を作成できませんでした。時間をおいて再度お試しください。" }, 500);
    }
    if (typeof orderId !== "string") return json({ error: "注文番号を取得できませんでした。" }, 500);
    return json({ orderId }, 201);
  } catch {
    return json({ error: "注文処理中にエラーが発生しました。" }, 500);
  }
}
