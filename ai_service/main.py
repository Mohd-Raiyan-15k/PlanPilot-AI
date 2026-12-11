"""FastAPI microservice: AI features for PlanPilot AI.
Uses Claude when ANTHROPIC_API_KEY is set; otherwise falls back to simple rule-based
output so the whole app still works without a key."""
import json
import os
import re

from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="PlanPilot AI Service")

MODEL = os.getenv("AI_MODEL", "claude-sonnet-5-5")
API_KEY = os.getenv("ANTHROPIC_API_KEY")
client = None
if API_KEY:
    import anthropic
    client = anthropic.Anthropic(api_key=API_KEY)


def ask(system: str, prompt: str, max_tokens: int = 700) -> str:
    msg = client.messages.create(
        model=MODEL, max_tokens=max_tokens, system=system,
        messages=[{"role": "user", "content": prompt}],
    )
    return "".join(b.text for b in msg.content if b.type == "text").strip()


class TaskIn(BaseModel):
    title: str
    status: str = "todo"
    priority: str = "medium"
    due_date: str | None = None


class SummaryIn(BaseModel):
    project_name: str
    description: str = ""
    tasks: list[TaskIn] = []


class BreakdownIn(BaseModel):
    title: str
    description: str = ""


@app.get("/health")
def health():
    return {"ok": True, "llm_enabled": client is not None, "model": MODEL}


@app.post("/summarize")
def summarize(body: SummaryIn):
    total = len(body.tasks)
    counts = {s: sum(t.status == s for t in body.tasks) for s in ("todo", "in_progress", "done")}
    if client and total:
        prompt = (f"Project: {body.project_name}\n{body.description}\n\nTasks:\n" +
                  "\n".join(f"- [{t.status}] ({t.priority}) {t.title} due={t.due_date}" for t in body.tasks))
        text = ask("You are a concise project manager. Write a 3-5 sentence status summary: "
                   "progress, risks (overdue or high-priority items not started), and the next best action.", prompt)
        return {"summary": text, "source": "llm"}
    high = [t.title for t in body.tasks if t.priority == "high" and t.status != "done"]
    text = (f"{body.project_name}: {counts['done']}/{total} tasks done, "
            f"{counts['in_progress']} in progress, {counts['todo']} not started."
            if total else f"{body.project_name} has no tasks yet.")
    if high:
        text += " High-priority items still open: " + ", ".join(high[:3]) + "."
    return {"summary": text, "source": "rules"}


@app.post("/breakdown")
def breakdown(body: BreakdownIn):
    if client:
        text = ask("Break the task into 3-6 concrete, actionable subtasks. "
                   "Reply with ONLY a JSON array of short strings.",
                   f"Task: {body.title}\nDetails: {body.description}", 400)
        match = re.search(r"\[.*\]", text, re.S)
        try:
            return {"subtasks": [str(s) for s in json.loads(match.group(0))], "source": "llm"}
        except (AttributeError, json.JSONDecodeError):
            pass
    return {"subtasks": [f"Plan: {body.title}", f"Build: {body.title}",
                         f"Test: {body.title}", f"Review & ship: {body.title}"], "source": "rules"}
