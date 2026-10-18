import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Trophy,
  Swords,
  CodeXml,
  ChevronRight,
  ChartNoAxesColumn,
  Timer,
  ListChecks
} from "lucide-react";
import { contestsApi, leaderboardApi, problemsApi } from "../services/api";
import { DifficultyBadge } from "../components/DifficultyBadge";
import { useAuthStore } from "../stores/authStore";

export function LandingPage() {
  const user = useAuthStore((s) => s.user);
  const problems = useQuery({
    queryKey: ["landing-problems", user?.id],
    queryFn: () => problemsApi.list({ limit: "8", sort: "frequency" })
  });
  const challenge = useQuery({ queryKey: ["landing-daily-challenge"], queryFn: problemsApi.dailyChallenge });
  const contests = useQuery({ queryKey: ["landing-contests"], queryFn: contestsApi.list });
  const board = useQuery({ queryKey: ["landing-leaderboard"], queryFn: leaderboardApi.global });
  const daily = challenge.data?.problem ?? problems.data?.[0];
  const popular = problems.data?.filter((p) => p.id !== daily?.id).slice(0, 5);
  const live = contests.data?.find((c) => c.status === "LIVE");
  const round = live ?? contests.data?.find((c) => c.status === "UPCOMING");
  return (
    <div className="arena-home">
      <section className="arena-hero">
        <div className="hero-copy">
          {live ? (
            <Link className="hero-tag" to={"/contests/" + live.id}>
              <i />
              Live now <span>·</span> {live.title} <ChevronRight size={14} />
            </Link>
          ) : (
            <span className="hero-tag">
              <CodeXml size={16} />
              Competitive programming
            </span>
          )}
          <h1>
            Practice code.
            <br />
            <span>Climb the ranks.</span>
          </h1>
          <p>Solve algorithm challenges, compete in timed contests, and track your progress with every submission.</p>
          <div className="hero-buttons">
            <Link to="/problems">
              Explore problems <ArrowRight size={18} />
            </Link>
            <Link to="/contests">
              <Swords size={18} />
              View contests
            </Link>
          </div>
        </div>
        <img className="arena-art" src="/arena-stack.svg" alt="" fetchPriority="high" />
      </section>
      <div className="spotlights">
        <Link to={daily ? "/problems/" + daily.slug : "/problems"} className="feature daily">
          <div className="feature-top">
            <CalendarDays size={18} />
            Daily challenge {daily && <DifficultyBadge difficulty={daily.difficulty} />}
          </div>
          <h2>{daily?.title ?? (challenge.isLoading ? "Loading challenge…" : "Pick a problem")}</h2>
          <p>
            {daily?.tags
              ?.slice(0, 3)
              .map((t) => t.name)
              .join("   ·   ") || "Practice algorithms at your own pace"}
          </p>
          <span className="feature-link">
            Solve challenge <ArrowRight size={16} />
          </span>
          <CodeXml className="feature-icon" strokeWidth={1.25} />
        </Link>
        <Link to={round ? "/contests/" + round.id : "/contests"} className="feature contest">
          <div className="feature-top">
            <Trophy size={18} />
            {live ? "Live contest" : round ? "Upcoming contest" : "Contests"}
            {live && (
              <span className="live-dot">
                <i />
                Live
              </span>
            )}
          </div>
          <h2>{round?.title ?? "Compete at your pace"}</h2>
          <p>
            {round ? (
              <>
                <ListChecks size={16} />
                {round.problems.length} problems <Timer size={15} />
                {live ? "Ends " : "Starts "}
                {new Date(live ? round.endTime : round.startTime).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric"
                })}
              </>
            ) : (
              "Try a previous round as a virtual contest"
            )}
          </p>
          <span className="feature-link">
            {live ? "Enter contest" : "View contests"} <ArrowRight size={16} />
          </span>
          <Trophy className="feature-icon" strokeWidth={1.25} />
        </Link>
      </div>
      <div className="arena-lists">
        <section>
          <header>
            <h2>
              <CodeXml />
              Popular problems
            </h2>
            <Link to="/problems">
              View all <ArrowUpRight />
            </Link>
          </header>
          {popular?.map((problem) => (
            <Link key={problem.id} className="arena-row" to={"/problems/" + problem.slug}>
              <strong>{problem.title}</strong>
              <small>{problem.tags?.[0]?.name}</small>
              <DifficultyBadge difficulty={problem.difficulty} />
              <ChevronRight size={16} />
            </Link>
          ))}
          {!popular?.length && <p>{problems.isLoading ? "Loading problems…" : "No problems available."}</p>}
        </section>
        <section>
          <header>
            <h2>
              <ChartNoAxesColumn />
              Leaderboard
            </h2>
            <Link to="/leaderboard">
              Full board <ArrowUpRight />
            </Link>
          </header>
          {board.data?.slice(0, 5).map((row) => (
            <Link className="arena-row" to={"/u/" + row.user.username} key={row.user.id}>
              <b>#{row.rank}</b>
              <strong>{row.user.displayName}</strong>
              <span>{row.solvedCount} solved</span>
            </Link>
          ))}
          {!board.data?.length && (
            <p>{board.isLoading ? "Loading rankings…" : "Solve a problem to join the leaderboard."}</p>
          )}
        </section>
      </div>
    </div>
  );
}
