"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../client";

type FeePolicy = { fees_paused: boolean; fee_rate_basis_points: number; terms_version: string };

export default function FeePolicy() {
  const [policy, setPolicy] = useState<FeePolicy | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadPolicy() {
      const { data, error: policyError } = await createClient().rpc("get_current_platform_fee_policy");
      if (!active) return;
      if (policyError) {
        setError("現在の手数料ルールを取得できませんでした。");
        return;
      }
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        setError("現在の手数料ルールを確認できませんでした。");
        return;
      }
      setPolicy({
        fees_paused: Boolean(row.fees_paused),
        fee_rate_basis_points: Number(row.fee_rate_basis_points) || 500,
        terms_version: String(row.terms_version),
      });
    }
    void loadPolicy();
    return () => { active = false; };
  }, []);

  if (error) return <p>{error}。利用前に運営へ確認してください。</p>;
  if (!policy) return <p>現在の手数料ルールを確認しています...</p>;

  if (policy.fees_paused) {
    return <>
      <p>現在、クワカブSBは利用者の拡大を目的とした無料運営期間中です。売買・交換ともに運営手数料は0％で、利用者に運営への支払いを請求しません。</p>
      <p>将来、運営手数料を再開する場合は、適用開始日と内容を事前に告知し、利用者が改定後の規約に明示的に同意した後に成立する取引から適用します。再開日前の取引にさかのぼって請求することはありません。</p>
      <p>再開後の予定ルールは、売買の商品代金（送料除外）の5％、現金差額のある交換の差額の5％、商品同士のみの交換は0円です。</p>
    </>;
  }

  const rate = policy.fee_rate_basis_points / 100;
  return <>
    <p>現在の運営手数料は、売買の商品代金（送料除外）の{rate}％、現金差額のある交換の差額の{rate}％です。商品同士のみの交換は0円です。</p>
    <p>手数料の対象となる取引を完了する前に、利用者は現行の手数料ルールに明示的に同意する必要があります。同意前の取引に手数料をさかのぼって請求することはありません。</p>
  </>;
}
