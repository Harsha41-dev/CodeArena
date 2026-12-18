import { cacheKey, cached } from "../utils/readCache";
import { ApiError } from "../errors/ApiError";
import type { AppRepository } from "../repositories/AppRepository";

// global + per-problem leaderboards, and the daily snapshot job
export class LeaderboardService {
  constructor(private readonly repository: AppRepository) {}

  async global() {
    return cached(cacheKey("global", []), 15, () => this.repository.getGlobalLeaderboard());
  }

  async problem(slug: string) {
    const problem = await this.repository.findProblemBySlug(slug);
    if (!problem || problem.visibility !== "PUBLIC") {
      throw ApiError.notFound("Problem not found");
    }

    return cached(cacheKey("leaderboard", problem.id), 15, () => this.repository.getProblemLeaderboard(problem.id));
  }

  async snapshot() {
    // snapshot date is always "today" at midnight UTC
    const now = new Date();
    const isoDate = now.toISOString().slice(0, 10);
    const snapshotDate = new Date(`${isoDate}T00:00:00.000Z`);

    const snapshots = await this.repository.generateLeaderboardSnapshot(snapshotDate);
    return snapshots;
  }
}
