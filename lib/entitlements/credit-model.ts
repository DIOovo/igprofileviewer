import { CREDIT_PACKS, PLAN_LIMITS, type PlanId } from "./plans";
import type { CreditAllocation, Reservation, ReserveResult } from "./types";

export interface CreditGrant {
  id: string;
  accountId: string;
  source: "monthly" | keyof typeof CREDIT_PACKS;
  total: number;
  remaining: number;
  expiresAt: Date;
  createdAt: Date;
}

/** Deterministic in-memory model used to verify the same rules implemented by the SQL RPCs. */
export class CreditLedgerModel {
  private grants: CreditGrant[] = [];
  private reservations = new Map<string, { reservation: Reservation; status: "reserved" | "committed" | "released" }>();
  private queue: Promise<void> = Promise.resolve();

  addMonthlyGrant(accountId: string, plan: Exclude<PlanId, "free">, startsAt: Date, endsAt: Date, id: string) {
    const credits = PLAN_LIMITS[plan].monthlyCredits;
    this.grants.push({ id, accountId, source: "monthly", total: credits, remaining: credits, expiresAt: endsAt, createdAt: startsAt });
  }

  addPackGrant(accountId: string, pack: keyof typeof CREDIT_PACKS, purchasedAt: Date, id: string) {
    const config = CREDIT_PACKS[pack];
    const expiresAt = new Date(purchasedAt);
    expiresAt.setUTCMonth(expiresAt.getUTCMonth() + config.validityMonths);
    this.grants.push({ id, accountId, source: pack, total: config.credits, remaining: config.credits, expiresAt, createdAt: purchasedAt });
  }

  getGrant(id: string): Readonly<CreditGrant> | undefined {
    return this.grants.find((grant) => grant.id === id);
  }

  reserve(accountId: string, operationId: string, credits: number, now = new Date()): Promise<ReserveResult> {
    return this.serial(async () => {
      const prior = this.reservations.get(operationId);
      if (prior) return { ok: true, reservation: prior.reservation };
      const eligible = this.grants
        .filter((grant) => grant.accountId === accountId && grant.remaining > 0 && grant.expiresAt > now)
        .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime()
          || a.createdAt.getTime() - b.createdAt.getTime()
          || a.id.localeCompare(b.id));
      if (eligible.reduce((sum, grant) => sum + grant.remaining, 0) < credits) {
        return { ok: false, reason: "limit_reached" };
      }
      let needed = credits;
      const allocations: CreditAllocation[] = [];
      for (const grant of eligible) {
        if (!needed) break;
        const take = Math.min(needed, grant.remaining);
        grant.remaining -= take;
        needed -= take;
        allocations.push({ grantId: grant.id, credits: take, expiresAt: grant.expiresAt.toISOString() });
      }
      const reservation = { id: operationId, credits, allocations };
      this.reservations.set(operationId, { reservation, status: "reserved" });
      return { ok: true, reservation };
    });
  }

  commit(reservation: Reservation): Promise<void> {
    return this.serial(async () => {
      const stored = this.reservations.get(reservation.id);
      if (stored?.status === "reserved") stored.status = "committed";
    });
  }

  release(reservation: Reservation): Promise<void> {
    return this.serial(async () => {
      const stored = this.reservations.get(reservation.id);
      if (!stored || stored.status !== "reserved") return;
      for (const allocation of stored.reservation.allocations) {
        const grant = this.grants.find(({ id }) => id === allocation.grantId);
        if (grant) grant.remaining += allocation.credits;
      }
      stored.status = "released";
    });
  }

  private async serial<T>(work: () => Promise<T>): Promise<T> {
    const previous = this.queue;
    let unlock!: () => void;
    this.queue = new Promise<void>((resolve) => { unlock = resolve; });
    await previous;
    try {
      return await work();
    } finally {
      unlock();
    }
  }
}
