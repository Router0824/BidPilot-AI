# BidPilot-AI Demo Guide

This guide is for a local Mock-mode demonstration. It does not require an LLM API key.

## Demo Safety Notice

The demo accounts are only for local Mock demonstration and must not be used in production.

## Start In Mock Mode

```bash
cp .env.example .env
BIDPILOT_LLM_PROVIDER=mock ./start.sh
```

When prompted by the starter, choose `n` for the real DeepSeek API question.

Open:

- Frontend: http://localhost:5173
- Backend docs: http://localhost:8000/docs
- Readiness check: http://localhost:8000/health/ready

## Seed Demo Data

```bash
python scripts/seed_demo_data.py
```

The command creates or reuses a project named `BidPilot-AI Mock 演示项目` with:

- One main tender text file.
- One addendum text file that changes the schedule from 120 days to 90 days.
- One qualification material that intentionally lacks the project manager certificate.
- One audited knowledge chunk for local RAG retrieval.

## Demo Login

| Username | Password | Role |
| --- | --- | --- |
| `admin` | `admin123` | System admin |
| `bid_manager` | `bid123` | Bid manager |
| `writer` | `write123` | Writer |
| `reviewer` | `review123` | Reviewer |

These accounts are only for local Mock demonstration and must not be used in production.

## Run the sample project

1. Log in as `bid_manager` and open `BidPilot-AI Mock 演示项目`.
2. Open **Agent 工作流** and start a run. Review the selected and skipped steps in **执行概览**.
3. When execution pauses, check the linked project facts or requirements. In **人工确认**, compare the original and addendum values, verify the source page, and record a decision. Return to the run and select **确认并继续**.
4. After uploading an addendum, open **变更影响**, select the affected file, and calculate its impact. Confirm any high-risk changes before starting the incremental run.
5. Use **执行记录** to review previous runs. When the current node fails, correct the cause and select **重试当前节点**.
6. Check the response evidence and review findings, then open **Word 交付** to download a working draft or a final copy when the delivery checks pass.

## Troubleshooting

- If the frontend cannot call the API, confirm the backend is on `http://localhost:8000` and Vite is on `http://localhost:5173`.
- If login fails, make sure the backend was restarted after changing `BIDPILOT_SECRET_KEY`.
- If readiness fails, delete a corrupted local demo database only when you no longer need its data: `rm bidpilot.db`.
- If Docker frontend cannot reach the backend, use `docker compose up --build` so the nginx config and backend service start together.
- If a real model call fails, switch back to `BIDPILOT_LLM_PROVIDER=mock` and rerun the workflow.
