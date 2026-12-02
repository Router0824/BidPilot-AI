from datetime import timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_
from app.domain.models import Project, ProjectFact, Requirement, ConfirmationTask, Document, RiskLevel, ConfirmStatus
from app.schemas import ProjectCreate, ProjectUpdate


def utc_deadline(value):
    # SQLite stores these DateTime values without a timezone.
    return value.astimezone(timezone.utc).replace(tzinfo=None) if value and value.tzinfo else value


class ProjectService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def list_projects(self, status: str | None = None, owner_id: str | None = None) -> list[dict]:
        documents = select(Document.project_id, func.count().label("total")).group_by(Document.project_id).subquery()
        requirements = select(
            Requirement.project_id,
            func.count().label("total"),
            func.count().filter(Requirement.risk_level == RiskLevel.HIGH.value).label("high_risk"),
        ).group_by(Requirement.project_id).subquery()
        confirmations = select(ConfirmationTask.project_id, func.count().label("pending")).where(
            ConfirmationTask.status == ConfirmStatus.PENDING.value
        ).group_by(ConfirmationTask.project_id).subquery()
        facts = select(ProjectFact.project_id, func.count().label("pending")).where(
            or_(
                ProjectFact.confirmation_status.is_(None),
                ProjectFact.confirmation_status.not_in((
                    ConfirmStatus.CONFIRMED.value, ConfirmStatus.MODIFIED.value, ConfirmStatus.REJECTED.value,
                )),
            )
        ).group_by(ProjectFact.project_id).subquery()
        q = (select(Project, documents.c.total, requirements.c.total, requirements.c.high_risk,
                    confirmations.c.pending, facts.c.pending)
             .outerjoin(documents, documents.c.project_id == Project.id)
             .outerjoin(requirements, requirements.c.project_id == Project.id)
             .outerjoin(confirmations, confirmations.c.project_id == Project.id)
             .outerjoin(facts, facts.c.project_id == Project.id))
        if status:
            q = q.where(Project.status == status)
        if owner_id:
            q = q.where(Project.owner_id == owner_id)
        q = q.order_by(Project.updated_at.desc())
        resp = []
        for p, doc_count, req_count, high_risk, pending, pending_facts in await self.db.execute(q):
            resp.append({
                "id": p.id, "name": p.name, "project_type": p.project_type,
                "owner_id": p.owner_id, "owner_name": p.owner_name,
                "deadline": p.deadline, "status": p.status,
                "workflow_status": p.workflow_status, "description": p.description,
                "document_count": doc_count or 0,
                "requirement_count": req_count or 0, "high_risk_count": high_risk or 0,
                "pending_confirmation_count": pending or 0, "pending_fact_count": pending_facts or 0,
                "outline_completion": 0.0,
                "created_at": p.created_at, "updated_at": p.updated_at,
            })
        return resp

    async def get_project(self, project_id: str) -> Project | None:
        result = await self.db.execute(select(Project).where(Project.id == project_id))
        return result.scalar_one_or_none()

    async def create_project(self, data: ProjectCreate, user: dict) -> Project:
        project = Project(
            name=data.name,
            project_type=data.project_type,
            description=data.description,
            deadline=utc_deadline(data.deadline),
            owner_id=data.owner_id or user["id"],
            owner_name=user.get("display_name", user["username"]),
        )
        self.db.add(project)
        await self.db.flush()
        return project

    async def update_project(self, project_id: str, data: ProjectUpdate) -> Project | None:
        project = await self.get_project(project_id)
        if not project:
            return None
        for k, v in data.model_dump(exclude_unset=True).items():
            setattr(project, k, utc_deadline(v) if k == "deadline" else v)
        await self.db.flush()
        return project

    async def delete_project(self, project_id: str) -> bool:
        project = await self.get_project(project_id)
        if not project:
            return False
        await self.db.delete(project)
        await self.db.flush()
        return True
