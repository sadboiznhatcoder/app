import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  canTransitionOrderStatus,
  getAllowedNextStatuses,
  requiresRefundReason,
} from "../lib/order-state";
import type { OrderStatus } from "../lib/types";

const ROOT = process.cwd();
const readFile = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

/**
 * In-memory transactional model mirroring migrations 005/006/007.
 * Serializes critical sections through an async queue mutex to mirror
 * PostgreSQL row-level `FOR UPDATE` & `pg_advisory_xact_lock`.
 */
interface MockOrder {
  id: string;
  status: OrderStatus;
  phone: string;
  ipHash: string | null;
  productId: number;
  qty: number;
  expiresAtMs: number;
  restockedAtMs: number | null;
  refundReason: string | null;
  needsAttention: boolean;
  attentionReason: string | null;
}

function createInventorySimulator(initialStock: number, opts?: { maxPhone?: number; maxIp?: number; ttlMs?: number }) {
  let stock = initialStock;
  const maxPhone = opts?.maxPhone ?? 3;
  const maxIp = opts?.maxIp ?? 5;
  const ttlMs = opts?.ttlMs ?? 45 * 60 * 1000;
  const orders = new Map<string, MockOrder>();
  const returnedQty = new Map<string, number>();
  let lock = Promise.resolve();

  const withTx = <T>(fn: () => T): Promise<T> => {
    const run = lock.then(fn, fn);
    lock = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  return {
    getStock: () => stock,
    getOrder: (id: string) => orders.get(id),
    createOrder: (input: { id: string; phone: string; ipHash?: string | null; productId: number; qty: number; nowMs?: number }) =>
      withTx(() => {
        const now = input.nowMs ?? Date.now();
        const activePendingPhone = [...orders.values()].filter(
          (o) => o.phone === input.phone && o.status === "pending" && o.expiresAtMs > now,
        ).length;
        if (activePendingPhone >= maxPhone) {
          throw new Error("PENDING_LIMIT_PHONE");
        }
        if (input.ipHash) {
          const activePendingIp = [...orders.values()].filter(
            (o) => o.ipHash === input.ipHash && o.status === "pending" && o.expiresAtMs > now,
          ).length;
          if (activePendingIp >= maxIp) {
            throw new Error("PENDING_LIMIT_IP");
          }
        }
        if (stock < input.qty) {
          throw new Error("OUT_OF_STOCK");
        }
        stock -= input.qty;
        const order: MockOrder = {
          id: input.id,
          status: "pending",
          phone: input.phone,
          ipHash: input.ipHash ?? null,
          productId: input.productId,
          qty: input.qty,
          expiresAtMs: now + ttlMs,
          restockedAtMs: null,
          refundReason: null,
          needsAttention: false,
          attentionReason: null,
        };
        orders.set(order.id, order);
        return { orderId: order.id, expiresAtMs: order.expiresAtMs };
      }),
    transition: (input: { id: string; to: OrderStatus; refundReason?: string; latePayment?: boolean; note?: string; nowMs?: number }) =>
      withTx(() => {
        const o = orders.get(input.id);
        if (!o) throw new Error("ORDER_NOT_FOUND");
        const now = input.nowMs ?? Date.now();
        if (o.status === "cancelled" && input.to === "paid" && input.latePayment) {
          o.needsAttention = true;
          o.attentionReason = input.note || "Tiền về sau hủy";
          return { changed: false, needsAttention: true, restocked: false };
        }
        if (o.status === input.to) {
          return { changed: false, needsAttention: o.needsAttention, restocked: false };
        }
        if (!canTransitionOrderStatus(o.status, input.to)) {
          throw new Error(o.status === "shipped" ? "RETURN_RECEIPT_REQUIRED" : "INVALID_TRANSITION");
        }
        if (requiresRefundReason(o.status, input.to) && !input.refundReason?.trim()) {
          throw new Error("REFUND_REASON_REQUIRED");
        }
        let restocked = false;
        if (input.to === "cancelled" && o.restockedAtMs === null) {
          stock += o.qty;
          o.restockedAtMs = now;
          restocked = true;
        }
        o.status = input.to;
        if (input.refundReason?.trim()) o.refundReason = input.refundReason.trim();
        return { changed: true, needsAttention: o.needsAttention, restocked };
      }),
    expirePending: (nowMs: number) =>
      withTx(() => {
        let count = 0;
        for (const o of orders.values()) {
          if (o.status === "pending" && o.expiresAtMs <= nowMs) {
            if (o.restockedAtMs === null) {
              stock += o.qty;
              o.restockedAtMs = nowMs;
            }
            o.status = "cancelled";
            count += 1;
          }
        }
        return count;
      }),
    createReturn: (orderId: string, qty: number, reason: string) =>
      withTx(() => {
        const o = orders.get(orderId);
        if (!o) throw new Error("ORDER_NOT_FOUND");
        if (o.status !== "shipped" && o.status !== "completed") throw new Error("INVALID_RETURN_ORDER");
        if (!reason.trim()) throw new Error("REASON_REQUIRED");
        const prev = returnedQty.get(orderId) ?? 0;
        if (qty <= 0 || prev + qty > o.qty) throw new Error("RETURN_QTY_EXCEEDED");
        returnedQty.set(orderId, prev + qty);
        stock += qty;
        return { returnedTotal: prev + qty };
      }),
  };
}

describe("Order state machine rules", () => {
  test("enforces exact allowed transitions", () => {
    assert.deepEqual(getAllowedNextStatuses("pending"), ["paid", "cancelled"]);
    assert.deepEqual(getAllowedNextStatuses("paid"), ["shipped", "cancelled"]);
    assert.deepEqual(getAllowedNextStatuses("shipped"), ["completed"]);
    assert.deepEqual(getAllowedNextStatuses("completed"), []);
    assert.deepEqual(getAllowedNextStatuses("cancelled"), []);
    assert.equal(canTransitionOrderStatus("pending", "shipped"), false);
    assert.equal(canTransitionOrderStatus("shipped", "cancelled"), false);
    assert.equal(requiresRefundReason("paid", "cancelled"), true);
    assert.equal(requiresRefundReason("pending", "cancelled"), false);
  });
});

describe("Inventory & order lifecycle invariants", () => {
  test("cancelling the same order twice (sequential & concurrent) restocks only once", async () => {
    const sim = createInventorySimulator(5);
    await sim.createOrder({ id: "ord-1", phone: "0912258461", productId: 1, qty: 2 });
    assert.equal(sim.getStock(), 3);

    const [r1, r2] = await Promise.all([
      sim.transition({ id: "ord-1", to: "cancelled" }),
      sim.transition({ id: "ord-1", to: "cancelled" }),
    ]);
    assert.equal(sim.getStock(), 5);
    assert.equal([r1.restocked, r2.restocked].filter(Boolean).length, 1);

    const r3 = await sim.transition({ id: "ord-1", to: "cancelled" });
    assert.equal(r3.restocked, false);
    assert.equal(sim.getStock(), 5);
  });

  test("two concurrent buyers for the last item: only one succeeds, stock never negative", async () => {
    const sim = createInventorySimulator(1);
    const results = await Promise.allSettled([
      sim.createOrder({ id: "buyer-a", phone: "0912000001", ipHash: "ip-a", productId: 9, qty: 1 }),
      sim.createOrder({ id: "buyer-b", phone: "0912000002", ipHash: "ip-b", productId: 9, qty: 1 }),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const fail = results.filter((r) => r.status === "rejected");
    assert.equal(ok.length, 1);
    assert.equal(fail.length, 1);
    assert.equal(sim.getStock(), 0);
  });

  test("expired pending order is auto-cancelled and restocked exactly once", async () => {
    const sim = createInventorySimulator(4, { ttlMs: 45 * 60 * 1000 });
    const t0 = 1_700_000_000_000;
    await sim.createOrder({ id: "exp-1", phone: "0912258461", productId: 1, qty: 2, nowMs: t0 });
    assert.equal(sim.getStock(), 2);

    assert.equal(await sim.expirePending(t0 + 44 * 60 * 1000), 0);
    assert.equal(sim.getStock(), 2);

    assert.equal(await sim.expirePending(t0 + 45 * 60 * 1000), 1);
    assert.equal(sim.getOrder("exp-1")?.status, "cancelled");
    assert.equal(sim.getStock(), 4);

    assert.equal(await sim.expirePending(t0 + 60 * 60 * 1000), 0);
    assert.equal(sim.getStock(), 4);
  });

  test("pending limits block stock hoarding per phone and IP, late payment flags needs_attention, returns capped", async () => {
    const sim = createInventorySimulator(20, { maxPhone: 2, maxIp: 3 });
    await sim.createOrder({ id: "p1", phone: "0912111111", ipHash: "ip-1", productId: 1, qty: 1 });
    await sim.createOrder({ id: "p2", phone: "0912111111", ipHash: "ip-1", productId: 1, qty: 1 });
    await assert.rejects(() => sim.createOrder({ id: "p3", phone: "0912111111", ipHash: "ip-1", productId: 1, qty: 1 }), /PENDING_LIMIT_PHONE/);
    await sim.createOrder({ id: "p4", phone: "0912222222", ipHash: "ip-1", productId: 1, qty: 1 });
    await assert.rejects(() => sim.createOrder({ id: "p5", phone: "0912333333", ipHash: "ip-1", productId: 1, qty: 1 }), /PENDING_LIMIT_IP/);

    await sim.transition({ id: "p1", to: "cancelled" });
    const late = await sim.transition({ id: "p1", to: "paid", latePayment: true, note: "CK MB #123" });
    assert.equal(late.needsAttention, true);
    assert.equal(sim.getOrder("p1")?.needsAttention, true);

    await sim.transition({ id: "p2", to: "paid" });
    await assert.rejects(() => sim.transition({ id: "p2", to: "cancelled" }), /REFUND_REASON_REQUIRED/);
    await sim.transition({ id: "p2", to: "shipped" });
    await assert.rejects(() => sim.transition({ id: "p2", to: "cancelled" }), /RETURN_RECEIPT_REQUIRED/);
    await sim.createReturn("p2", 1, "Khách hoàn hàng");
    await assert.rejects(() => sim.createReturn("p2", 1, "Trả quá số lượng"), /RETURN_QTY_EXCEEDED/);
  });
});

describe("SQL migrations & new admin API security contracts", () => {
  test("migrations 004-007 avoid destructive DDL and enforce locking + search_path", () => {
    const m4 = readFile("supabase/migrations/004_inventory_settings_and_returns.sql");
    const m5 = readFile("supabase/migrations/005_order_lifecycle_rpcs.sql");
    const m6 = readFile("supabase/migrations/006_order_lifecycle_and_cron.sql");
    const m7 = readFile("supabase/migrations/007_stock_return_receipt_rpc.sql");
    for (const sql of [m4, m5, m6, m7]) {
      assert.ok(!/^\s*(DROP TABLE|TRUNCATE|DELETE\s+FROM)/im.test(sql));
      assert.ok(sql.includes("CÁCH HOÀN TÁC"));
    }
    assert.ok(m5.includes("pg_advisory_xact_lock"));
    assert.ok(m5.includes("SET search_path = ''"));
    assert.ok(m6.includes("FOR UPDATE"));
    assert.ok(m6.includes("FOR UPDATE SKIP LOCKED"));
    assert.ok(m6.includes("restocked_at IS NULL"));
    assert.ok(m6.includes("pg_cron"));
    assert.ok(m7.includes("RETURN_QTY_EXCEEDED"));
  });

  test("new admin routes enforce requireAdminApi and isSameOriginRequest", () => {
    for (const rel of ["app/api/admin/settings/route.ts", "app/api/admin/stock-returns/route.ts"]) {
      const src = readFile(rel);
      assert.ok(src.includes("requireAdminApi"));
      assert.ok(src.includes("isSameOriginRequest"));
    }
    const returnsSrc = readFile("app/api/admin/stock-returns/route.ts");
    assert.ok(returnsSrc.includes('status === 500'));
  });
});
