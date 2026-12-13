"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { api, downloadFile, messageOf } from "@/lib/api";
import { dateKey, groupByDay, monthGrid } from "@/lib/calendar";

type Post = {
  id: string;
  platform: string;
  body: string;
  status: "draft" | "approved" | "scheduled" | "published_manually";
  scheduled_for: string | null;
};

const PLATFORMS = ["linkedin", "instagram", "facebook", "x", "youtube"];

export default function PlannerPage() {
  return (
    <AppShell title="Social media planner">
      <PlannerView />
    </AppShell>
  );
}

function PlannerView() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [platform, setPlatform] = useState("linkedin");
  const [body, setBody] = useState("");
  const [when, setWhen] = useState("");
  const [slots, setSlots] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const load = useCallback(async () => {
    try {
      const calendar = await api<{ items: Post[] }>("/api/v1/social/calendar", { org: true });
      setPosts(calendar.items);
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function run(path: string, success: string, method = "POST", payload?: unknown) {
    setError(null);
    setNotice(null);
    try {
      await api(path, { method, org: true, body: payload ? JSON.stringify(payload) : undefined });
      setNotice(success);
      await load();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run("/api/v1/social/posts", "Draft saved. Approval is needed before it can be scheduled.", "POST", {
      platform,
      body,
      scheduled_for: when ? new Date(when).toISOString() : undefined,
    });
    setBody("");
    setWhen("");
  }

  return (
    <>
      <p className="panel muted">
        GrowthPilot does not publish to any platform. Scheduled posts are reminders on this calendar; publish them yourself and mark them as published here.
      </p>
      {notice && <p className="muted">{notice}</p>}
      {error && <p className="error">{error}</p>}

      <div className="grid-2" style={{ marginTop: 16 }}>
        <section className="panel">
          <h2>New post</h2>
          <form className="stack" onSubmit={create}>
            <label>
              Platform
              <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
                {PLATFORMS.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </label>
            <label>
              Text
              <textarea rows={4} required value={body} onChange={(e) => setBody(e.target.value)} />
            </label>
            <label>
              Planned time (optional)
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </label>
            <button className="primary" type="submit">Save draft</button>
          </form>
        </section>

        <section className="panel">
          <div className="row spread">
            <h2>Calendar</h2>
            <button onClick={() => downloadFile("/api/v1/social/calendar/export", "content-calendar.csv").catch((err) => setError(messageOf(err)))}>
              Export CSV
            </button>
          </div>
          {posts.length === 0 && <p className="muted">No posts yet.</p>}
          <CalendarMonth month={month} posts={posts} onMonth={setMonth} />
          <h3 style={{ marginTop: 16 }}>All posts</h3>
          <ul className="list">
            {posts.map((post) => (
              <li key={post.id}>
                <div className="row spread">
                  <strong>{post.platform}</strong>
                  <span className="badge">{post.status.replace(/_/g, " ")}</span>
                </div>
                <p>{post.body.length > 140 ? `${post.body.slice(0, 140)}…` : post.body}</p>
                {post.scheduled_for && <p className="muted">Planned: {new Date(post.scheduled_for).toLocaleString()}</p>}
                <div className="row">
                  {post.status === "draft" && (
                    <button onClick={() => run(`/api/v1/social/posts/${post.id}/approve`, "Approved.")}>Approve</button>
                  )}
                  {post.status === "approved" && (
                    <>
                      <input
                        type="datetime-local"
                        value={slots[post.id] ?? ""}
                        onChange={(e) => setSlots({ ...slots, [post.id]: e.target.value })}
                      />
                      <button
                        disabled={!slots[post.id]}
                        onClick={() => run(`/api/v1/social/posts/${post.id}/schedule`, "Scheduled on the calendar.", "POST", {
                          scheduled_for: new Date(slots[post.id]).toISOString(),
                        })}
                      >
                        Schedule
                      </button>
                    </>
                  )}
                  {post.status === "scheduled" && (
                    <button onClick={() => run(`/api/v1/social/posts/${post.id}/mark-published`, "Marked as published by you.")}>
                      I published this
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function CalendarMonth({ month, posts, onMonth }: { month: Date; posts: Post[]; onMonth: (date: Date) => void }) {
  const cells = monthGrid(month);
  const byDay = groupByDay(posts);
  const todayKey = dateKey(new Date());
  const label = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (
    <section aria-label="Content calendar">
      <div className="row spread">
        <button onClick={() => onMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>Previous</button>
        <strong>{label}</strong>
        <button onClick={() => onMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>Next</button>
      </div>
      <div className="calendar" style={{ marginTop: 8 }}>
        {weekdays.map((day) => (
          <div key={day} className="calendar-head">{day}</div>
        ))}
        {cells.map((day) => {
          const key = dateKey(day);
          const dayPosts = byDay[key] ?? [];
          const classes = ["calendar-cell"];
          if (day.getMonth() !== month.getMonth()) classes.push("outside");
          if (key === todayKey) classes.push("today");
          return (
            <div key={key} className={classes.join(" ")} data-date={key}>
              <div className="muted">{day.getDate()}</div>
              {dayPosts.map((post) => (
                <span key={post.id} className="calendar-post" title={post.body}>
                  {post.platform}: {post.body}
                </span>
              ))}
            </div>
          );
        })}
      </div>
      <p className="muted">Unscheduled posts are listed under All posts. Times shown on this calendar are your local time.</p>
    </section>
  );
}
