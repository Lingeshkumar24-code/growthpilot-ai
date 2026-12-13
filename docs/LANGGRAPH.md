# LangGraph in GrowthPilot: what runs where

## The graph

`backend/app/agents/graph.py` compiles a LangGraph `StateGraph` with this shape (read from LangGraph at runtime by `GET /api/v1/agents/graph`):

```
supervisor ──► follow_up | lead_scoring | content | social | campaign | analytics | growth_advisor | lead_intelligence | unknown ──► END
```

- **supervisor** classifies the request. Rules run first. If an LLM provider is configured, it is asked for one label. Its answer is accepted only if it is one of the known labels. Otherwise the rule result is used, and the trace says why.
- **Specialist nodes** check the caller's permission from their membership role, never from the message. They read or write through the same logic the REST routes use.
- **Draft-only actions.** `follow_up` and `content` create drafts that need approval by a different team member. No node sends email, publishes posts or spends money.
- **Recursion limit** is 6 steps per run. The graph is linear, so this is a guard, not a loop.

## Which routes use the graph

| Route | Uses LangGraph? | Notes |
|---|---|---|
| `POST /api/v1/agents/run` | **Yes** | The only route that runs the supervisor and specialists. |
| `GET /api/v1/agents/graph` | **Yes** (introspection) | Lists nodes and edges of the compiled graph. |
| Every other route (leads, scoring, tasks, team, outreach, content, social, campaigns, analytics, pipeline, audit, invitations) | **No** | These call services directly, as in earlier releases. Their behavior is covered by the non-graph test suites. |

The Growth copilot page (`/copilot`) calls `POST /api/v1/agents/run`.

## What the graph does not do

- It does not reason with a model unless `LLM_PROVIDER` is set to a configured provider. With no provider, routing is rules-only and every answer is deterministic.
- It is not a conversational agent. Each request is one turn, with no memory between requests.
- Specialists do not call external services. Nothing is sent.
- `campaign` and `social` only report what is stored. They do not invent budgets or posts.

## Tests

`backend/tests/test_agents.py` covers:
- routing for each specialist, and the unknown branch;
- real-data behavior for lead scoring, lead priority, follow-up drafts, content drafts, analytics and advice;
- permission denial for an analyst, and organization isolation;
- the optional LLM classifier, with a **mock transport only**: a valid label, an invalid label, an HTTP error, a network timeout, and a check that the request text is sent as data.
