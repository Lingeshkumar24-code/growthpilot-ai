"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { api, ApiError, clearSession } from "@/lib/api";
import { CreatedInvitation, Invitation, Member, ROLE_LABELS, ROLES, Role } from "@/lib/types";
import { useSession } from "@/lib/useSession";
import { TourLaunchButton } from "@/components/TourLaunchButton";

export default function TeamPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("sales_rep");
  const [created, setCreated] = useState<CreatedInvitation | null>(null);

  const me = members.find((member) => member.email === session?.email);
  const isOwner = me?.role === "owner";
  const canManage = isOwner || me?.role === "admin";

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        clearSession();
        router.replace("/login");
        return;
      }
      setError(err instanceof Error ? err.message : "Something went wrong");
    },
    [router],
  );

  const loadMembers = useCallback(async () => {
    try {
      const data = await api<{ items: Member[] }>("/api/v1/members", { org: true });
      setMembers(data.items);
      setError(null);
    } catch (err) {
      handleError(err);
    }
  }, [handleError]);

  const loadInvitations = useCallback(async () => {
    try {
      setInvitations(await api<Invitation[]>("/api/v1/invitations", { org: true }));
    } catch (err) {
      handleError(err);
    }
  }, [handleError]);

  useEffect(() => {
    if (ready && session) loadMembers();
  }, [ready, session, loadMembers]);

  useEffect(() => {
    if (canManage) loadInvitations();
  }, [canManage, loadInvitations]);

  async function changeRole(member: Member, role: Role) {
    try {
      await api(`/api/v1/members/${member.membership_id}`, { method: "PATCH", org: true, body: JSON.stringify({ role }) });
      setNotice(`${member.name} is now ${ROLE_LABELS[role]}.`);
      await loadMembers();
    } catch (err) {
      handleError(err);
    }
  }

  async function removeMember(member: Member) {
    if (!window.confirm(`Remove ${member.name} from this organization?`)) return;
    try {
      await api(`/api/v1/members/${member.membership_id}`, { method: "DELETE", org: true });
      setNotice(`${member.name} was removed.`);
      await loadMembers();
    } catch (err) {
      handleError(err);
    }
  }

  async function sendInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const result = await api<CreatedInvitation>("/api/v1/invitations", {
        method: "POST",
        org: true,
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      setCreated(result);
      setInviteEmail("");
      setNotice(null);
      await loadInvitations();
    } catch (err) {
      handleError(err);
    }
  }

  async function revokeInvitation(invitation: Invitation) {
    try {
      await api(`/api/v1/invitations/${invitation.id}`, { method: "DELETE", org: true });
      await loadInvitations();
    } catch (err) {
      handleError(err);
    }
  }

  function inviteLink(token: string): string {
    return `${window.location.origin}/invite?token=${encodeURIComponent(token)}`;
  }

  if (!ready || !session) {
    return <p className="container">Loading…</p>;
  }

  return (
    <>
      <header className="topbar">
        <Link href="/dashboard" className="brand">← Pipeline</Link>
        <span className="muted">{session.name || session.email}</span>
        <TourLaunchButton />
      </header>

      <main className="container">
        <h1>Team</h1>
        {error && <p className="error">{error}</p>}
        {notice && <p className="muted">{notice}</p>}

        <section className="panel" style={{ marginBottom: 16 }} data-tour="team-members">
          <h2>Members</h2>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr className="muted" style={{ textAlign: "left" }}>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const locked = !canManage || (member.role === "owner" && !isOwner);
                return (
                  <tr key={member.membership_id} style={{ borderTop: "1px solid var(--border)" }}>
                    <td>{member.name}{member.email === session.email && <span className="muted"> (you)</span>}</td>
                    <td>{member.email}</td>
                    <td>
                      <select
                        aria-label={`Role for ${member.name}`}
                        value={member.role}
                        disabled={locked}
                        onChange={(event) => changeRole(member, event.target.value as Role)}
                        style={{ width: "auto" }}
                      >
                        {ROLES.filter((role) => role !== "owner" || isOwner || member.role === "owner").map((role) => (
                          <option key={role} value={role}>{ROLE_LABELS[role]}</option>
                        ))}
                      </select>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <button disabled={locked} onClick={() => removeMember(member)}>Remove</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {canManage && (
          <div className="grid-2">
            <section className="panel">
              <h2>Invite someone</h2>
              <form className="stack" onSubmit={sendInvitation}>
                <label>
                  Email
                  <input type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
                </label>
                <label>
                  Role
                  <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as Role)}>
                    {ROLES.filter((role) => role !== "owner" || isOwner).map((role) => (
                      <option key={role} value={role}>{ROLE_LABELS[role]}</option>
                    ))}
                  </select>
                </label>
                <button className="primary" type="submit">Send invitation</button>
              </form>

              {created && (
                <div style={{ marginTop: 16 }}>
                  <p>
                    Invitation created for <strong>{created.email}</strong>. Share this link. It is shown only once and expires in 7 days.
                  </p>
                  <code style={{ display: "block", wordBreak: "break-all", padding: 8, background: "var(--bg)", borderRadius: 8 }}>
                    {inviteLink(created.token)}
                  </code>
                  <div className="row" style={{ marginTop: 8 }}>
                    <button onClick={() => navigator.clipboard?.writeText(inviteLink(created.token))}>Copy link</button>
                    <button onClick={() => setCreated(null)}>Dismiss</button>
                  </div>
                </div>
              )}
            </section>

            <section className="panel">
              <h2>Pending invitations</h2>
              <ul className="list">
                {invitations.length === 0 && <li className="muted">No pending invitations.</li>}
                {invitations.map((invitation) => (
                  <li key={invitation.id} className="row spread">
                    <span>
                      {invitation.email} <span className="muted">· {ROLE_LABELS[invitation.role]}</span>
                    </span>
                    <button onClick={() => revokeInvitation(invitation)}>Revoke</button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
